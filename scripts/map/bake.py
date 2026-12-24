"""The map of Kazakhstan for the shifts: 20 regions of 2022, big lakes and rivers, eight places.

  npx mapshaper kaz_admin1.geojson -simplify 1.6% weighted keep-shapes -clean -o regions.json format=geojson
  npx mapshaper ne_50m_lakes.zip -o lakes.json format=geojson     (writes lakes2.json: the archive has two layers)
  npx mapshaper ne_10m_rivers_lake_centerlines.zip -o rivers.json format=geojson
  npx mapshaper ne_10m_ocean.zip -clip bbox=44,34,60,49 -o sea.json format=geojson
  python scripts/map/bake.py <folder>     needs shapely

Regions: UNHCR and OCHA from OpenStreetMap, CC BY-IGO. Water: Natural Earth, public domain. Addresses are in CREDITS.md.
"""
import json, math, sys
from pathlib import Path
from shapely.geometry import Point, shape, box
from shapely.ops import transform, unary_union

src, out = Path(sys.argv[1]), Path(__file__).resolve().parents[2] / 'packages/workspace/src/kz-map-shape.ts'
# Albers equal-area cone: no region looks larger than it is.
a, b, lon0 = math.radians(43), math.radians(53), 67
n = (math.sin(a) + math.sin(b)) / 2; c = math.cos(a) ** 2 + 2 * n * math.sin(a)
def cone(lon, lat, z=None):
    r = math.sqrt(c - 2 * n * math.sin(math.radians(lat))) / n; t = n * math.radians(lon - lon0)
    return r * math.sin(t), r * math.cos(t)
def each(lon, lat, z=None):
    pairs = [cone(x, y) for x, y in zip(lon, lat)] if hasattr(lon, '__len__') else [cone(lon, lat)]
    return tuple(zip(*pairs))
regions = {f['properties']['adm1_pcode']: (f['properties']['adm1_name'], transform(each, shape(f['geometry']).buffer(0))) for f in json.load(open(src / 'regions.json'))['features']}
land = unary_union([g.buffer(1e-5) for _, g in regions.values()]); x0, y0, x1, y1 = land.bounds; W, PAD = 1000, 14; k = (W - 2 * PAD) / (x1 - x0); H = round((y1 - y0) * k + 2 * PAD)
put = lambda x, y: (PAD + (x - x0) * k, PAD + (y - y0) * k)
def line(points, close):
    """Steps from point to point in tenths, not places: the same shape in fewer letters."""
    spots = []
    for x, y in points:
        p = tuple(round(v * 10) for v in put(x, y))
        if not spots or p != spots[-1]: spots.append(p)
    if len(spots) <= (2 if close else 1): return ''
    num = lambda v: f'{v / 10:g}'.replace('0.', '.', 1) if abs(v) < 10 else f'{v / 10:g}'
    pair = lambda x, y: num(x) + ('' if y < 0 else ' ') + num(y)
    steps = [pair(b[0] - a[0], b[1] - a[1]) for a, b in zip(spots, spots[1:])]
    return 'M' + pair(*spots[0]) + 'l' + ''.join(('' if i == 0 or s[0] == '-' else ' ') + s for i, s in enumerate(steps)) + ('z' if close else '')
def area(g, least=0):
    parts = getattr(g, 'geoms', [g]); return ''.join(line(ring.coords[:-1], True) for p in parts if p.geom_type == 'Polygon' and p.area * k * k > least for ring in [p.exterior, *[h for h in p.interiors if box(*h.bounds).area * k * k > 4]])
def path(g): return ''.join(line(p.coords, False) for p in getattr(g, 'geoms', [g]) if p.geom_type == 'LineString')
def read(name): return [(f['properties'], shape(f['geometry'])) for f in json.load(open(src / name))['features'] if f['geometry']]
frame = box(44, 39, 90, 57); view = box(x0 - PAD / k, y0 - PAD / k, x1 + PAD / k, y1 + PAD / k)
lakes = [transform(each, g.intersection(frame)) for p, g in read('lakes2.json') if g.intersects(frame)]
# The regions reach into the Caspian, so the sea lies above them.
sea = [transform(each, g.intersection(frame)) for _, g in read('sea2.json') if g.intersects(frame)]
water = unary_union(lakes + sea).intersection(view).simplify(.4 / k)
shore = land.buffer(-1e-5).difference(unary_union(sea))
flows = [(p.get('name_en') or p.get('name'), g) for p, g in read('rivers2.json') if g.intersects(frame) and (p.get('scalerank') or 9) <= 6]
rivers = unary_union([transform(each, g.intersection(frame)) for _, g in flows]).intersection(land).simplify(.5 / k)
places = {'astana': (71.4491, 51.1694), 'karaganda': (73.1094, 49.8047), 'almaty': (76.9286, 43.2567), 'talgar': (77.2406, 43.3036), 'baikonur': (63.32, 45.62), 'oskemen': (82.6278, 49.9483), 'atyrau': (51.8833, 47.1167), 'shymkent': (69.6, 42.3167)}
spots = {name: [round(v, 1) for v in put(*cone(*at))] for name, at in places.items()}
home = {'astana': 'Astana', 'karaganda': 'Karaganda Region', 'almaty': 'Almaty', 'talgar': 'Almaty Region', 'baikonur': 'Kyzylorda Region', 'oskemen': 'East Kazakhstan Region', 'atyrau': 'Atyrau Region', 'shymkent': 'Shymkent'}
for name, at in places.items():
    where = [r for r, g in regions.values() if g.buffer(.0004).contains(Point(cone(*at)))]; print(name, spots[name], where)
    assert home[name] in where or name == 'baikonur', name
text = f'''/** Baked by scripts/map/bake.py: Kazakhstan in an equal-area projection. Sources are in CREDITS.md. */
export const MAP = {{ width: {W}, height: {H} }}
export const land = '{area(shore, 6)}'
export const regions = {json.dumps([area(g, 1.5) for _, g in regions.values()])}
export const water = '{area(water, 6)}'
export const rivers = '{path(rivers)}'
export const spots = {json.dumps(spots)} as unknown as Record<'{"' | '".join(places)}', readonly [number, number]>
'''
out.write_text(text); print('height', H, 'bytes', len(text), 'regions', len(regions), 'holes', sum(len(p.interiors) for p in getattr(land, 'geoms', [land])))
