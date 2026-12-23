// The winter steppe with the garland. One picture for the film and for the live screen:
// nothing here has a clock of its own, a frame depends only on the state and on the time it is given.
export const W = 1920, H = 1080;
/** Sixteen lamps from the far pole to the near one: x, y, radius and the snow under the lamp. */
export const LAMPS = [
  [833, 582, 8.5, 828], [868, 584, 9.5, 834], [909, 576, 10.5, 840], [953, 558, 11.5, 847], [999, 533, 12.5, 854], [1044, 498, 13.5, 861],
  [1127, 473, 15, 876], [1190, 471, 16, 888], [1265, 457, 17, 902], [1350, 426, 19, 918], [1456, 373, 20.5, 936], [1553, 308, 22.5, 954],
  [1603, 521, 24, 968], [1688, 311, 25, 980], [1789, 335, 27, 992], [1902, 334, 29, 1002],
];
/** The rest of the line runs away to the villages. */
const FAR = [[782, 599, 8, 822], [759, 620, 7.5, 820], [734, 634, 7, 818], [709, 645, 6.5, 815], [687, 648, 6.5, 812], [667, 646, 6, 808], [633, 656, 5.5, 804], [619, 669, 5, 800], [605, 678, 5, 796], [590, 683, 4.5, 794], [577, 684, 4, 792], [565, 682, 4, 790],
  [542, 692, 3.5, 786], [522, 704, 3.5, 782], [513, 707, 3, 780], [504, 707, 3, 778], [495, 705, 3, 776], [477, 714, 3, 772], [461, 720, 3, 768], [446, 724, 2.5, 764], [430, 728, 2.5, 760], [412, 733, 2.5, 758], [396, 737, 2, 756], [380, 740, 2, 754]];
/** The snow leopard differs between the two pictures, everything around this outline is the same. */
const BARS = [[1246, 566], [1300, 516], [1338, 473], [1407, 416], [1536, 414], [1570, 440], [1596, 470], [1648, 470], [1648, 880], [1246, 880]];
/** Windows of the villages: they stay dark until the light is back. */
const WINDOWS = [[118, 746], [178, 747], [190, 747], [236, 745], [252, 745], [305, 747], [975, 747], [1026, 746], [1040, 746], [1130, 743], [1144, 743], [1204, 746]];

const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export async function loadArt(base = '') {
  const [dark, lit] = await Promise.all(['dark', 'lit'].map(async name => { const image = new Image(); image.src = base + name + '.webp'; await image.decode(); return image; }));
  const k = lit.naturalWidth / W, sheet = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.ceil(w * k), height: Math.ceil(h * k) });
  // A shining lamp is cut out of the lit picture together with its halo, so any of them can shine alone.
  const cut = ([x, y, r], wide = 3.1) => {
    const R = r * wide, c = sheet(R * 2, R * 2), g = c.getContext('2d'), m = c.width / 2; g.drawImage(lit, (R - x) * k, (R - y) * k);
    const soft = g.createRadialGradient(m, m, r * 1.3 * k, m, m, m); soft.addColorStop(0, '#000'); soft.addColorStop(1, '#0000');
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = soft; g.fillRect(0, 0, c.width, c.height); return { image: c, x: x - R, y: y - R, size: R * 2 };
  };
  const [left, top] = [1220, 390], happy = sheet(450, 510), mask = sheet(450, 510), g = happy.getContext('2d'), m = mask.getContext('2d');
  m.filter = `blur(${4 * k}px)`; m.beginPath(); for (const [x, y] of BARS) m.lineTo((x - left) * k, (y - top) * k); m.fill();
  g.drawImage(lit, -left * k, -top * k); g.globalCompositeOperation = 'destination-in'; g.drawImage(mask, 0, 0);
  return { dark, lamps: LAMPS.map((lamp, i) => cut(lamp, i === 12 ? 2.2 : 3.1)), far: FAR.map(lamp => cut(lamp)), happy: { image: happy, x: left, y: top, w: 450, h: 510 } };
}

/** A frame of the camera: the middle of what it sees and how close it is. It never looks past the edge of the picture. */
export function framed({ x, y, z }) { const w = W / 2 / z, h = H / 2 / z; return { x: clamp(x, w, W - w), y: clamp(y, h, H - h), z }; }
export const onScreen = (cam, x, y) => { const c = framed(cam); return [(x - c.x) * c.z + W / 2, (y - c.y) * c.z + H / 2]; };

export const NIGHT = { cam: { x: 960, y: 540, z: 1 }, light: Array(16).fill(0), far: 0, happy: 0, windows: 0, numbers: 0, marks: null, blink: true, snow: 1, sky: [], glow: 1, dim: 0 };

/** One rocket: it climbs, opens and fades. `age` is in seconds. */
function rocket(g, { x, y, size, color, seed = 1 }, age) {
  if (age < 0 || age > 3) return;
  if (age < .55) { const p = 1 - (1 - age / .55) ** 2, from = 742, at = from + (y - from) * p; g.strokeStyle = color; g.globalAlpha = .8; g.lineWidth = 3; g.beginPath(); g.moveTo(x + (1 - p) * 14, at + 34 * (1 - p) + 5); g.lineTo(x, at); g.stroke(); g.globalAlpha = 1; return; }
  const t = age - .55, open = 1 - Math.exp(-t * 4.2), fade = clamp(1 - (t - .75) / 1.5), rays = 22 + Math.round(hash(seed) * 8);
  g.lineCap = 'round';
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < rays; i++) {
    const a = (i + ring * .5) / rays * Math.PI * 2 + hash(seed) * 3, far = size * (ring ? .56 : 1) * (.86 + .2 * hash(seed + i * 3 + ring * 50)), r = far * open, tail = far * Math.max(0, open - .2 - t * .16), drop = 26 * t * t * (size / 130);
    g.globalAlpha = fade * (ring ? .75 : 1); g.strokeStyle = ring ? '#fff1cf' : color; g.lineWidth = size / (ring ? 46 : 30) * (.45 + .55 * fade);
    g.beginPath(); g.moveTo(x + Math.cos(a) * tail, y + Math.sin(a) * tail + drop * .7); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r + drop); g.stroke();
    if (i % 2) { g.fillStyle = ring ? '#fff' : color; g.beginPath(); g.arc(x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 1.1 + drop, g.lineWidth * .75, 0, 7); g.fill(); }
  }
  const glow = g.createRadialGradient(x, y, 0, x, y, size * 1.7); glow.addColorStop(0, color); glow.addColorStop(1, '#0000'); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .34 * Math.exp(-t * 2.4); g.fillStyle = glow; g.fillRect(x - size * 2, y - size * 2, size * 4, size * 4);
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
}

/** Draws one frame on a canvas of 1920 x 1080 units. */
export function draw(g, art, state, t) {
  const s = { ...NIGHT, ...state }, cam = framed(s.cam), k = g.canvas.width / W;
  g.setTransform(cam.z * k, 0, 0, cam.z * k, (W / 2 - cam.x * cam.z) * k, (H / 2 - cam.y * cam.z) * k);
  g.imageSmoothingQuality = 'high'; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.drawImage(art.dark, 0, 0, W, H);
  for (let i = 0; i < 26; i++) { const a = .5 + .5 * Math.sin(t * (1 + hash(i) * 2) + i * 5); g.globalAlpha = a * .75; g.fillStyle = '#fff'; g.beginPath(); g.arc(hash(i + 7) * 1440, 20 + hash(i + 90) ** 1.6 * 430, .8 + hash(i + 40) * 1.1, 0, 7); g.fill(); }
  for (const shot of s.sky) rocket(g, shot, t - shot.at);
  // The lantern breathes and lights the snow around it.
  const flame = .13 + .035 * Math.sin(t * 7.3) + .025 * Math.sin(t * 11.9 + 1), fire = g.createRadialGradient(1716, 950, 10, 1716, 950, 260); fire.addColorStop(0, '#ffb44d'); fire.addColorStop(1, '#ffb44d00');
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = flame; g.fillStyle = fire; g.fillRect(1440, 690, 480, 390); g.globalCompositeOperation = 'source-over';
  if (s.blink && s.happy <= .01) { const beat = t % 3.7, shut = beat < .15 || (t % 11.1 > 3.7 && t % 11.1 < 7.4 && beat > .28 && beat < .4); if (shut) { g.globalAlpha = 1; lids(g); } }
  if (s.dim) { g.globalAlpha = s.dim; g.fillStyle = '#050d1c'; g.fillRect(0, 0, W, H); }
  g.globalAlpha = 1;
  if (s.windows > .01) { g.globalAlpha = s.windows; g.fillStyle = '#ffc861'; for (const [x, y] of WINDOWS) g.fillRect(x - 2.6, y - 3, 5.2, 6); g.globalAlpha = 1; }
  if (s.happy > .01) { g.globalAlpha = s.happy; g.drawImage(art.happy.image, art.happy.x, art.happy.y, art.happy.w, art.happy.h); g.globalAlpha = 1; }
  const shine = (lamps, patch, power, i) => {
    if (power <= .004) return; const [x, y, r, ground] = lamps[i], b = clamp(power) * (1 - .03 * (.5 + .5 * Math.sin(t * 5 + i * 1.7)));
    g.globalAlpha = b; g.drawImage(patch.image, patch.x, patch.y, patch.size, patch.size);
    g.globalCompositeOperation = 'lighter';
    const halo = g.createRadialGradient(x, y, r * .6, x, y, r * 5.4); halo.addColorStop(0, '#ffb34733'); halo.addColorStop(.12, '#f29a35'); halo.addColorStop(.4, '#d9822b4d'); halo.addColorStop(1, '#d9822b00'); g.globalAlpha = b * .3 * s.glow + Math.max(0, power - 1) * .5; g.fillStyle = halo; g.fillRect(x - r * 6, y - r * 6, r * 12, r * 12);
    // Light falls on the snow below: a flat warm spot, weaker where lamps stand close together.
    g.globalCompositeOperation = 'soft-light'; g.save(); g.translate(x, ground + r); g.scale(1, .3); const wide = r * 12, near = lamps === FAR ? .22 : .3 + .05 * i, pool = g.createRadialGradient(0, 0, 0, 0, 0, wide); pool.addColorStop(0, '#ffb24d'); pool.addColorStop(.45, '#ff9c3388'); pool.addColorStop(1, '#ff9c3300'); g.globalAlpha = Math.min(1, b * near * s.glow); g.fillStyle = pool; g.fillRect(-wide, -wide, wide * 2, wide * 2); g.restore();
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  };
  FAR.forEach((_, i) => shine(FAR, art.far[i], clamp(s.far * (FAR.length + 6) - i, 0, 6) / 6, i));
  LAMPS.forEach((_, i) => shine(LAMPS, art.lamps[i], s.light[i], i));
  if (s.numbers > .01) numbers(g, s, cam, t);
  g.setTransform(k, 0, 0, k, 0, 0);
  if (s.snow) snowfall(g, t, cam, s.snow);
}

function lids(g) {
  // Fur over both eyes and a dark lash line, tilted like the face.
  for (const [x, y, w, h, fur] of [[1463, 535, 18.5, 19, '#a3b5c2'], [1529.5, 527, 14.5, 17.5, '#9fb1ba']]) { g.fillStyle = fur; g.beginPath(); g.ellipse(x, y, w + 6, h + 6, -.08, 0, 7); g.fill(); g.strokeStyle = '#14263d'; g.lineWidth = 3.4; g.lineCap = 'round'; g.beginPath(); g.ellipse(x, y - 2, w, h * .62, -.08, .25, Math.PI - .25); g.stroke(); }
}

function numbers(g, s, cam, t) {
  const px = 31 / cam.z; g.font = `800 ${px}px Head, Montserrat, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  LAMPS.forEach(([x, y, r], i) => {
    const mark = s.marks?.[i] ?? 'open', at = [i === 15 ? x - 12 : i === 12 ? x + 40 : x, i === 12 ? y - 46 : y + r + px * .86], show = clamp(s.numbers * 22 - i);
    if (mark === 'here' || mark === 'found') { g.globalAlpha = show; g.strokeStyle = mark === 'found' ? '#ff8f73' : '#fff'; g.lineWidth = 3.4 / cam.z; g.beginPath(); g.arc(x, y + 2, r + 7 / cam.z + Math.sin(t * 6) * 1.6 / cam.z, 0, 7); g.stroke(); }
    g.globalAlpha = show * (mark === 'out' ? .32 : 1); g.strokeStyle = '#0a1628'; g.lineWidth = 7 / cam.z; g.strokeText(i + 1, ...at); g.fillStyle = mark === 'whole' ? '#ffc46b' : mark === 'found' ? '#ff8f73' : '#fff'; g.fillText(i + 1, ...at);
  });
  g.globalAlpha = 1;
}

/** Three depths of snow. Near flakes move more when the camera comes closer. */
function snowfall(g, t, cam, amount) {
  g.fillStyle = '#fff';
  for (const [n, size, fall, side, alpha, depth] of [[110, 1.5, 34, 9, .5, .35], [64, 2.7, 62, 18, .66, .8], [22, 5.4, 118, 34, .42, 1.6]]) for (let i = 0; i < n * amount; i++) {
    const seed = i + n * 13, z = 1 + (cam.z - 1) * depth, x0 = hash(seed) * W, y0 = hash(seed + .5) * H, sway = Math.sin(t * (.5 + hash(seed + 2)) + seed) * side;
    const x = (((x0 + sway - t * fall * .22 - (cam.x - 960) * depth) % W) + W) % W, y = (((y0 + t * fall * (.75 + hash(seed + 3) * .5) - (cam.y - 540) * depth) % H) + H) % H;
    g.globalAlpha = alpha * (.55 + .45 * hash(seed + 4)); g.beginPath(); g.arc((x - W / 2) * z + W / 2, (y - H / 2) * z + H / 2, size * (.6 + .7 * hash(seed + 5)), 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}
