"""The Taurus–Littrow valley and the lunar globe, baked from NASA data for the 3D scenes.

  python -m venv v && v/bin/pip install numpy scipy pillow rasterio
  v/bin/python scripts/moon/bake.py <folder with the originals>

Originals, all public: addresses are in CREDITS.md
  dtm.tif               NAC_DTM_APOLLO17.TIF, heights every 5 m, LROC NAC
  lroc_color_2k.jpg     colour of the whole Moon, CGI Moon Kit
  ldem_16_uint.tif      heights of the whole Moon, CGI Moon Kit
The brightness of the ground is read over the network from the LROC WAC mosaic, 100 m.
"""
import base64, sys, warnings
from pathlib import Path
import numpy as np, rasterio
from PIL import Image
from rasterio.windows import Window
from scipy import ndimage as nd

Image.MAX_IMAGE_PIXELS = None
src, out = Path(sys.argv[1]), Path(__file__).resolve().parents[2] / 'packages/workspace/src/media/moon'
out.mkdir(parents=True, exist_ok=True)
R = 1737400
# The same sun as in moon-scene.ts: x east, y up, z south.
SUN = np.array([-90, 46, 34.]); SUN /= np.linalg.norm(SUN)
HALF, NEAR, GRID = 20000, 1600, 257   # metres, metres, points on a side
ROW, COL = 6960, 5120                 # near the landing place, in cells of 5 m

d = rasterio.open(src / 'dtm.tif'); a = d.read(1); hole = a < -1e30
# The flattest 100 m within a kilometre of the chosen point.
part = np.where(hole, np.nan, a)[ROW - 200:ROW + 200, COL - 200:COL + 200]
rough = nd.maximum_filter(part, 25) - nd.minimum_filter(part, 25)
far = np.hypot(*np.mgrid[-200:200, -200:200]) * .012
i, j = np.unravel_index(np.nanargmin(rough + far), rough.shape); ROW += i - 200; COL += j - 200
x0, y0 = d.xy(ROW, COL); lat = np.degrees(y0 / R); lon = 180 + np.degrees(x0 / (R * np.cos(np.radians(20))))
print(f'landing place {lat:.4f} N {lon:.4f} E, height {a[ROW, COL]:.1f} m, relief within 60 m {rough[i, j]:.1f} m')

def window(half, size):
    """A square around the landing place: size x size heights, holes filled smoothly."""
    n = int(half / 5); r0, c0 = ROW - n, COL - n; box = np.full((2 * n, 2 * n), np.nan, 'f4')
    rs, cs = slice(max(0, r0), min(a.shape[0], ROW + n)), slice(max(0, c0), min(a.shape[1], COL + n))
    box[rs.start - r0:rs.stop - r0, cs.start - c0:cs.stop - c0] = np.where(hole[rs, cs], np.nan, a[rs, cs])
    k = max(1, 2 * n // size); m = 2 * n // k
    with warnings.catch_warnings(): warnings.simplefilter('ignore'); small = np.nanmean(box[:m * k, :m * k].reshape(m, k, m, k), axis=(1, 3))
    bad = np.isnan(small)
    if bad.any():
        near = small[tuple(nd.distance_transform_edt(bad, return_distances=False, return_indices=True))]
        soft = nd.gaussian_filter(near, 24); w = np.clip(nd.distance_transform_edt(bad) / 40, 0, 1)
        small = np.where(bad, near * (1 - w) + soft * w, small)
    return nd.zoom(small, size / m, order=1) - a[ROW, COL]

def shade(h, half, outer=None):
    """Sunlight on real slopes relative to flat ground, with the long shadows of the mountains."""
    step = 2 * half / len(h); gy, gx = np.gradient(h, step)
    light = (-gx * SUN[0] - gy * SUN[2] + SUN[1]) / np.sqrt(1 + gx * gx + gy * gy) / SUN[1]
    lit = np.ones_like(h); flat = np.hypot(SUN[0], SUN[2]); ux, uz, up = SUN[0] / flat, SUN[2] / flat, SUN[1] / flat
    yy, xx = np.mgrid[:len(h), :len(h)].astype('f4')
    for k in np.unique(np.round(np.geomspace(1, 7000 / step, 90))):
        far = nd.map_coordinates(h, [yy + uz * k, xx + ux * k], order=1, mode='nearest')
        lit = np.minimum(lit, np.clip((h + up * k * step - far) / (step * .5 + k * step * .012) + .5, 0, 1))
    if outer is not None: lit = np.minimum(lit, outer)
    return np.clip(light, 0, 2.6) * lit, lit

def brightness(half, size):
    with rasterio.open('/vsicurl/https://planetarymaps.usgs.gov/mosaic/Lunar_LRO_LROC-WAC_Mosaic_global_100m_June2013.tif') as w:
        c = (np.radians(lon) * R + 5458203.076) / 100; r = (2729101.538 - np.radians(lat) * R) / 100; n = half / 100; nx = n / np.cos(np.radians(lat))
        g = w.read(1, window=Window(c - nx, r - n, 2 * nx, 2 * n), out_shape=(400, 400), boundless=True).astype('f4')
    g = nd.gaussian_filter(g, 5); g /= g[190:210, 190:210].mean()  # the mosaic has shadows of its own: only the broad tone is taken
    return nd.zoom(np.clip(1 + (g - 1) * .45, .75, 1.35), size / 400, order=1)

def save(light, name, q):
    # Slopes that face the sun keep their detail: the curve is straight up to 1 and bends above it.
    light = np.where(light > 1, 1 + .75 * (1 - np.exp(-(light - 1) / .75)), light)
    v = np.sqrt(np.clip(light, 0, 2) / 2); Image.fromarray((v * 255 + .5).astype('u1')).save(out / name, quality=q, method=6); print(name, (out / name).stat().st_size)

S = 1024
big = window(HALF, S * 2); lightBig, litBig = shade(big, HALF); tone = brightness(HALF, S * 2)
half = lambda z: z.reshape(S, 2, S, 2).mean(axis=(1, 3))
save(half(lightBig * tone), 'valley-far.webp', 80)
k = NEAR / HALF * S; crop = np.linspace(S - k, S + k, S)
pick = lambda z: nd.map_coordinates(z, np.meshgrid(crop, crop, indexing='ij'), order=1)
near = window(NEAR, 640); near = nd.zoom(near, S / 640, order=3); lightNear, _ = shade(near, NEAR, pick(litBig))
save(lightNear * pick(tone), 'valley-near.webp', 78)

# The grid of the ground: dense under the ship, sparse at the horizon. The same rule is in moon-scene.ts.
u = np.linspace(-1, 1, GRID); g = np.sign(u) * HALF * (.03 * np.abs(u) + .97 * np.abs(u) ** 3.4)
gx, gz = np.meshgrid(g, g); far = nd.map_coordinates(big, [(gz + HALF) / (2 * HALF) * (2 * S) - .5, (gx + HALF) / (2 * HALF) * (2 * S) - .5], order=1, mode='nearest')
close = nd.map_coordinates(near, [(gz + NEAR) / (2 * NEAR) * S - .5, (gx + NEAR) / (2 * NEAR) * S - .5], order=1, mode='nearest')
edge = np.clip((NEAR - np.maximum(abs(gx), abs(gz))) / 300, 0, 1); h = far * (1 - edge) + close * edge
h -= (gx ** 2 + gz ** 2) / (2 * R)  # the Moon is round: 115 m lower at the edge
raw = np.round(h * 4).astype('<i2').tobytes(); print('heights', len(raw), h.min(), h.max())
# A module, not a file to fetch: the applications let scripts load and nothing else.
(out / 'valley-heights.ts').write_text(f"/** Baked by scripts/moon/bake.py: {GRID} x {GRID} heights in quarters of a metre, 16 bits each. */\nexport const GRID = {GRID}\nexport const heights = '{base64.b64encode(raw).decode()}'\n")

# The globe: colour and slopes.
Image.open(src / 'lroc_color_2k.jpg').convert('RGB').save(out / 'globe-colour.webp', quality=80, method=6)
with rasterio.open(src / 'ldem_16_uint.tif') as w: z = w.read(1).astype('f4') / 2
z = nd.zoom(nd.gaussian_filter(z, .8, mode=['nearest', 'wrap']), (1024 / z.shape[0], 2048 / z.shape[1]), order=1); cell = np.pi * R / 1024
lats = np.radians(90 - (np.arange(1024) + .5) * 180 / 1024)[:, None]; gy, gx = np.gradient(z, cell); gx = gx / np.maximum(np.cos(lats), .15)
n = np.dstack([-gx * 3.2, gy * 3.2, np.ones_like(z)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
Image.fromarray(((n * .5 + .5) * 255 + .5).astype('u1')).save(out / 'globe-slopes.webp', quality=82, method=6)
for f in ('globe-colour.webp', 'globe-slopes.webp'): print(f, (out / f).stat().st_size)
