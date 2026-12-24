// The ground of the landing: the Taurus–Littrow valley from NASA heights. Baked by scripts/moon/bake.py.
// The mountains, the craters and their shadows are measured. Stones and craters smaller than a room are drawn.
import * as T from 'three'
import farLight from './media/moon/valley-far.webp'
import nearLight from './media/moon/valley-near.webp'
import { GRID, heights } from './media/moon/valley-heights'

/** Metres from the landing place to the edge of the far and of the near picture. */
const HALF = 20000, NEAR = 1600
type Keep = <X extends { dispose(): void }>(x: X) => X
const random = (seed: number) => () => { seed = Math.imul(seed, 48271) % 0x7fffffff; return Math.abs(seed) / 0x7fffffff }
/** The ship needs an even place: its feet stand on zero. */
const even = (r: number) => { const k = Math.min(1, Math.max(0, (r - 14) / 70)); return k * k * (3 - 2 * k) }

function terrain() {
  const raw = atob(heights), h = new Float32Array(GRID * GRID)
  for (let i = 0; i < h.length; i++) h[i] = ((raw.charCodeAt(i * 2) | raw.charCodeAt(i * 2 + 1) << 8) << 16 >> 16) / 4
  // The same rule as in bake.py: dense under the ship, sparse at the horizon.
  const line = Float32Array.from({ length: GRID }, (_, i) => { const u = i / (GRID - 1) * 2 - 1, k = Math.abs(u); return Math.sign(u) * HALF * (.03 * k + .97 * k ** 3.4) })
  const cell = (v: number) => { let a = 0, b = GRID - 2; while (a < b) { const m = a + b + 1 >> 1; if (line[m]! <= v) a = m; else b = m - 1 } return a }
  const at = (x: number, z: number) => {
    const i = cell(x), j = cell(z), u = (x - line[i]!) / (line[i + 1]! - line[i]!), v = (z - line[j]!) / (line[j + 1]! - line[j]!), q = (a: number, b: number) => h[b * GRID + a]!
    return ((q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v) * even(Math.hypot(x, z))
  }
  const place = new Float32Array(GRID * GRID * 3), up = new Float32Array(GRID * GRID * 3), faces = new Uint32Array((GRID - 1) ** 2 * 6)
  for (let j = 0, n = 0; j < GRID; j++) for (let i = 0; i < GRID; i++, n++) { place.set([line[i]!, h[n]! * even(Math.hypot(line[i]!, line[j]!)), line[j]!], n * 3); up[n * 3 + 1] = 1 }
  for (let j = 0, n = 0; j < GRID - 1; j++) for (let i = 0; i < GRID - 1; i++, n += 6) { const a = j * GRID + i; faces.set([a, a + GRID, a + 1, a + 1, a + GRID, a + GRID + 1], n) }
  const mesh = new T.BufferGeometry()
  // The light of the slopes is already in the pictures, so the grid itself looks straight up.
  mesh.setAttribute('position', new T.BufferAttribute(place, 3)); mesh.setAttribute('normal', new T.BufferAttribute(up, 3)); mesh.setIndex(new T.BufferAttribute(faces, 1))
  return { mesh, at }
}

/** A square of small craters and grains that repeats without a seam. Red and green are slopes, blue is height. */
function grain(size: number) {
  const next = random(20231), h = new Float32Array(size * size), wrap = (n: number) => (n % size + size) % size
  for (let cells = 8; cells <= size / 2; cells *= 2) {
    const knots = Float32Array.from({ length: cells * cells }, () => next() - .5), step = size / cells, force = .34 / cells ** .86
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = Math.floor(x / step), j = Math.floor(y / step), s = x / step - i, t = y / step - j, u = s * s * (3 - 2 * s), v = t * t * (3 - 2 * t), q = (a: number, b: number) => knots[(b % cells) * cells + a % cells]!
      h[y * size + x]! += ((q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v) * force
    }
  }
  for (let n = 0; n < 900; n++) {
    // Many small bowls, few big ones, and most of them worn by time.
    const r = size * Math.min(.1, .0046 / (next() + .02) ** .72), cx = next() * size, cy = next() * size, deep = r / size * (.12 + .62 * next() ** 2.4), reach = Math.ceil(r * 1.8)
    for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) {
      const px = Math.floor(cx) + x, py = Math.floor(cy) + y, k = Math.hypot(px - cx, py - cy) / r
      if (k < 1.8) h[wrap(py) * size + wrap(px)]! += k < 1 ? deep * (k * k * 1.3 - 1) : deep * .3 * ((1.8 - k) / .8) ** 2
    }
  }
  const out = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const q = (a: number, b: number) => h[wrap(b) * size + wrap(a)]!, dx = (q(x + 1, y) - q(x - 1, y)) * size / 2, dy = (q(x, y + 1) - q(x, y - 1)) * size / 2
    out.set([128 + 80 * Math.max(-1.55, Math.min(1.55, dx)), 128 + 80 * Math.max(-1.55, Math.min(1.55, dy)), 128 + Math.max(-120, Math.min(120, q(x, y) * 900)), 255], (y * size + x) * 4)
  }
  const map = new T.DataTexture(out, size, size); map.wrapS = map.wrapT = T.RepeatWrapping; map.magFilter = T.LinearFilter; map.minFilter = T.LinearMipmapLinearFilter; map.generateMipmaps = true; map.needsUpdate = true
  return map
}

export function moonGround(gl: T.WebGLRenderer, small: boolean, keep: Keep, ready: () => void) {
  const { mesh, at } = terrain(), group = new T.Group(), loader = new T.TextureLoader(), sharp = Math.min(small ? 4 : 8, gl.capabilities.getMaxAnisotropy())
  const picture = (url: string) => { const map = keep(loader.load(url, ready)); map.flipY = false; map.anisotropy = sharp; return map }
  const far = picture(farLight), near = picture(nearLight), fine = keep(grain(small ? 256 : 512)); fine.anisotropy = sharp
  const soil = keep(new T.MeshStandardMaterial({ color: '#8d8982', roughness: 1, metalness: 0 }))
  soil.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { farLight: { value: far }, nearLight: { value: near }, fine: { value: fine } })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 spot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nspot = position;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 spot; uniform sampler2D farLight, nearLight, fine;
// Each size of craters is turned by its own angle, so the eye does not find the repeat.
vec3 slope(vec2 p, float wide, float turn) {
  float c = cos(turn), s = sin(turn); vec3 t = texture2D(fine, mat2(c, s, -s, c) * p / wide).xyz * 2. - 1.;
  return vec3(mat2(c, -s, s, c) * t.xy, t.z);
}`).replace('#include <color_fragment>', `
float gone = length(spot.xz), rim = max(abs(spot.x), abs(spot.z)), away = length(vViewPosition);
float a = texture2D(farLight, spot.xz / ${HALF * 2}. + .5).r, b = texture2D(nearLight, spot.xz / ${NEAR * 2}. + .5).r;
float light = mix(b * b, a * a, smoothstep(${NEAR - 420}., ${NEAR - 40}., rim)) * 2.;
light = mix(1., light, smoothstep(6., 60., gone));
vec3 s1 = slope(spot.xz, 3.1, .4), s2 = slope(spot.xz + 7., 17., 1.9), s3 = slope(spot.xz + 31., 96., 2.8);
vec2 tilt = s1.xy * .6 * (1. - smoothstep(14., 60., away)) + s2.xy * .8 * (1. - smoothstep(90., 420., away)) + s3.xy * .62 * smoothstep(14., 60., gone) * (1. - smoothstep(500., 1900., away));
diffuseColor.rgb *= light * (1. + s1.z * .12 + s2.z * .14 + s3.z * .1);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vec3(-tilt.x, 1., -tilt.y)), 0.)).xyz);')
  }
  const land = new T.Mesh(keep(mesh), soil); land.receiveShadow = true; land.frustumCulled = false; group.add(land)

  // Stones: three broken shapes, many small ones, a few as tall as a person.
  const next = random(977), rock = keep(new T.MeshStandardMaterial({ color: '#8a867f', roughness: 1, metalness: 0, flatShading: true })), spin = new T.Object3D(), tone = new T.Color()
  for (let kind = 0; kind < 3; kind++) {
    const shape = keep(new T.IcosahedronGeometry(1, 1)), p = shape.attributes.position as T.BufferAttribute, bump = new Map<string, number>()
    for (let i = 0; i < p.count; i++) {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map(n => n.toFixed(2)).join(); if (!bump.has(key)) bump.set(key, .68 + next() * .5)
      const k = bump.get(key)!; p.setXYZ(i, p.getX(i) * k * 1.15, Math.max(-.35, p.getY(i) * k * .72), p.getZ(i) * k)
    }
    const many = small ? 130 : 260, stones = new T.InstancedMesh(shape, rock, many); keep(stones)
    for (let i = 0; i < many; i++) {
      const turn = next() * Math.PI * 2, r = 6.5 + next() ** 2.1 * 190, tall = Math.min(1.5, .055 / (next() + .025) ** .78) * (r < 11 ? .35 : 1), x = Math.cos(turn) * r, z = Math.sin(turn) * r
      spin.position.set(x, at(x, z) + tall * .12, z); spin.rotation.set(next() * .5, next() * 6.3, next() * .5); spin.scale.set(tall * (.8 + next() * .5), tall * (.7 + next() * .5), tall); spin.updateMatrix()
      stones.setMatrixAt(i, spin.matrix); stones.setColorAt(i, tone.setScalar(.8 + next() * .55))
    }
    stones.castShadow = stones.receiveShadow = true; stones.frustumCulled = false; group.add(stones)
  }
  return group
}
