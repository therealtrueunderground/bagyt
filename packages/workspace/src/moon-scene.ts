// The landing in 3D. Heights and speeds come from the model; this file only shows them.
import * as T from 'three'
import type { Descent } from './shift-model'

export type MoonScene = { fly: (flight: Descent, seconds: number, onStep: (index: number) => void, onEnd: () => void) => void; idle: () => void; dispose: () => void }

const SIZE = 44000, CELLS = 170
/** The same craters on every device. The place under the ship stays flat, so its feet stand on the ground. */
function heights() {
  let seed = 20231
  const next = () => { seed = Math.imul(seed, 48271) % 0x7fffffff; return Math.abs(seed) / 0x7fffffff }
  const bowls = Array.from({ length: 290 }, (_, i) => { const far = i > 170, r = far ? 260 + next() ** 3 * 1500 : 22 + next() ** 4 * 430, wide = far ? 21000 : 5200; return { x: (next() - .5) * wide, z: (next() - .5) * wide, r, d: r * (far ? .06 : .13) + r * next() * (far ? .04 : .1) } }).filter(b => Math.hypot(b.x, b.z) > b.r * 1.5 + 46)
  return (x: number, z: number) => {
    let h = Math.sin(x * .0021 + 1) * Math.cos(z * .0017) * 26 + Math.sin(x * .011) * Math.sin(z * .013 + 2) * 3.2
    for (const b of bowls) { const k = Math.hypot(x - b.x, z - b.z) / b.r; if (k < 1) h -= b.d * (1 - k * k) ** 1.5 - b.d * .34 * k ** 6; else if (k < 1.7) h += b.d * .34 * (1 - (k - 1) / .7) ** 2 }
    const flat = Math.min(1, Math.max(0, (Math.hypot(x, z) - 26) / 90)); return h * flat * flat
  }
}

export function moonScene(canvas: HTMLCanvasElement): MoonScene {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }), small = matchMedia('(pointer: coarse)').matches
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.1
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(46, 1, .6, 60000); scene.background = new T.Color('#04070d')
  const trash: { dispose(): void }[] = [gl], keep = <X extends { dispose(): void }>(x: X) => { trash.push(x); return x }
  const paint = (color: string, roughness: number, metalness: number) => keep(new T.MeshStandardMaterial({ color, roughness, metalness }))

  const ground = keep(new T.PlaneGeometry(SIZE, SIZE, CELLS, CELLS)); ground.rotateX(-Math.PI / 2)
  const at = heights(), p = ground.attributes.position as T.BufferAttribute, tint = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    // The grid is dense near the landing place and sparse at the horizon.
    const x = p.getX(i), z = p.getZ(i), pull = (n: number) => Math.sign(n) * (Math.abs(n) / (SIZE / 2)) ** 2.7 * SIZE / 2, gx = pull(x), gz = pull(z), h = at(gx, gz)
    p.setXYZ(i, gx, h, gz); const tone = .56 + Math.max(-.1, Math.min(.12, h / 260)) + Math.sin(gx * .7 + gz * 1.3) * .018; tint.set([tone, tone * .985, tone * .955], i * 3)
  }
  ground.setAttribute('color', new T.BufferAttribute(tint, 3)); ground.computeVertexNormals()
  const soil = new T.Mesh(ground, keep(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }))); soil.receiveShadow = true; scene.add(soil)

  const sun = new T.DirectionalLight('#fff4e0', 3.6); sun.position.set(-90, 46, 34); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .12
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 260 }); scene.add(sun, sun.target); scene.add(new T.HemisphereLight('#9fb6d8', '#3a3631', .34))
  const stars = keep(new T.BufferGeometry()), dots: number[] = []
  for (let i = 0, s = 7; i < 900; i++) { const n = () => { s = Math.imul(s, 16807) % 0x7fffffff; return Math.abs(s) / 0x7fffffff }; const a = n() * Math.PI * 2, b = Math.asin(n()); dots.push(Math.cos(a) * Math.cos(b) * 40000, Math.sin(b) * 40000, Math.sin(a) * Math.cos(b) * 40000) }
  stars.setAttribute('position', new T.Float32BufferAttribute(dots, 3)); const night = new T.Points(stars, keep(new T.PointsMaterial({ color: '#dfe8ff', size: small ? 2.4 : 1.8, sizeAttenuation: false }))); scene.add(night)
  const sea = document.createElement('canvas'); sea.width = 256; sea.height = 128
  const c = sea.getContext('2d')!; c.fillStyle = '#1c56a8'; c.fillRect(0, 0, 256, 128)
  for (let i = 0, s = 91; i < 130; i++) { const n = () => { s = Math.imul(s, 48271) % 0x7fffffff; return Math.abs(s) / 0x7fffffff }; c.fillStyle = i < 34 ? '#5d7f4d' : `rgba(255,255,255,${.25 + n() * .5})`; c.beginPath(); c.ellipse(n() * 256, 14 + n() * 100, 5 + n() * 26, 2 + n() * (i < 34 ? 12 : 4), n() * .7 - .35, 0, 7); c.fill() }
  const face = keep(new T.CanvasTexture(sea)); face.colorSpace = T.SRGBColorSpace
  const earth = new T.Mesh(keep(new T.SphereGeometry(1500, 40, 24)), keep(new T.MeshStandardMaterial({ map: face, roughness: .9 }))); earth.position.set(9500, 11500, -34000); scene.add(earth)

  // The ship, built in metres: its feet stand on y = 0.
  const ship = new T.Group(); scene.add(ship)
  const gold = paint('#c98f2e', .38, .72), grey = paint('#c9d0d6', .5, .35), dark = paint('#2b333b', .6, .4), glass = paint('#0f2338', .15, .6), bright = paint('#0b57d0', .5, .1)
  const add = (geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number) => { const m = new T.Mesh(keep(geometry), material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; ship.add(m); return m }
  add(new T.CylinderGeometry(2.15, 2.15, 1.55, 8), gold, 0, 2.55, 0); add(new T.CylinderGeometry(2.22, 2.22, .14, 8), dark, 0, 3.36, 0); add(new T.CylinderGeometry(2.22, 2.22, .14, 8), dark, 0, 1.76, 0)
  add(new T.CylinderGeometry(1.15, 1.6, 1.15, 8), grey, 0, 4.02, 0); add(new T.SphereGeometry(1.15, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), grey, 0, 4.58, 0)
  add(new T.CylinderGeometry(.42, .42, .14, 20), glass, 0, 4.25, 1.36).rotation.x = Math.PI / 2 - .36; add(new T.BoxGeometry(1.25, .42, .06), bright, 0, 2.72, 2.02)
  add(new T.CylinderGeometry(.045, .045, 1.5, 8), grey, .55, 6.2, 0); const dish = add(new T.SphereGeometry(.42, 18, 9, 0, Math.PI * 2, 0, 1.1), grey, .55, 7, 0); dish.rotation.x = Math.PI
  const bell = add(new T.CylinderGeometry(.34, .78, .95, 20, 1, true), dark, 0, 1.25, 0); bell.material = keep(new T.MeshStandardMaterial({ color: '#39424b', roughness: .5, metalness: .6, side: T.DoubleSide }))
  const legs: T.Group[] = []
  const bar = (leg: T.Group, a: T.Vector3, b: T.Vector3, r: number) => { const m = add(new T.CylinderGeometry(r, r, a.distanceTo(b), 8), grey, 0, 0, 0); m.position.copy(a).lerp(b, .5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()); m.position.y -= 3.1; leg.add(m) }
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, out = (r: number, y: number, turn = 0) => new T.Vector3(Math.cos(a + turn) * r, y, Math.sin(a + turn) * r), foot = out(3.75, .2)
    // A leg hangs on its upper joint, so a hard landing can fold it.
    const leg = new T.Group(); leg.position.y = 3.1; ship.add(leg); legs.push(leg)
    bar(leg, out(2.02, 3.1), foot, .1); bar(leg, out(1.98, 1.85, .3), foot, .065); bar(leg, out(1.98, 1.85, -.3), foot, .065); leg.add(add(new T.CylinderGeometry(.5, .56, .18, 16), gold, foot.x, .09 - 3.1, foot.z))
  }
  const fire = new T.Group(); ship.add(fire); fire.position.y = .8
  const soft = (w: number, h: number, fill: (c: CanvasRenderingContext2D) => CanvasGradient) => { const e = document.createElement('canvas'); e.width = w; e.height = h; const g = e.getContext('2d')!; g.fillStyle = fill(g); g.fillRect(0, 0, w, h); return keep(new T.CanvasTexture(e)) }
  const fade = soft(4, 128, g => { const x = g.createLinearGradient(0, 0, 0, 128); x.addColorStop(0, '#000'); x.addColorStop(.55, '#3a3a3a'); x.addColorStop(1, '#fff'); return x })
  const jet = (r: number, l: number, color: string, opacity: number) => { const m = new T.Mesh(keep(new T.ConeGeometry(r, l, 24, 1, true)), keep(new T.MeshBasicMaterial({ color, map: fade, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }))); m.rotation.x = Math.PI; m.position.y = -l / 2; fire.add(m) }
  jet(.8, 9, '#4f8dff', .55); jet(.5, 6, '#a9ccff', .7); jet(.26, 3, '#ffffff', .95)
  const glow = new T.PointLight('#a9ccff', 0, 90, 1.6); glow.position.y = -1; ship.add(glow)
  const grains = small ? 260 : 520, dust = keep(new T.BufferGeometry()), spots = new Float32Array(grains * 3), speeds = Array.from({ length: grains }, (_, i) => ({ a: i * 2.39996, s: .45 + (i * 7919 % 100) / 100, up: (i * 104729 % 100) / 100 }))
  dust.setAttribute('position', new T.BufferAttribute(spots, 3)); const cloud = keep(new T.PointsMaterial({ color: '#cfc8ba', size: small ? 1.5 : 1.2, map: soft(64, 64, g => { const x = g.createRadialGradient(32, 32, 0, 32, 32, 32); x.addColorStop(0, 'rgba(255,255,255,.9)'); x.addColorStop(1, 'rgba(255,255,255,0)'); return x }), transparent: true, opacity: 0, depthWrite: false })); const smoke = new T.Points(dust, cloud); smoke.frustumCulled = false; scene.add(smoke)
  let puff = -1, force = 1
  function blow(dt: number) {
    if (puff < 0) return
    puff += dt; cloud.opacity = Math.max(0, .62 * (1 - puff / 3.2)); if (puff > 3.2) { puff = -1; return }
    speeds.forEach(({ a, s, up }, i) => { const r = 3 + Math.min(14.5, s * force * 9) * (1 - Math.exp(-puff * 1.5)); spots.set([Math.cos(a) * r, .2 + up * force * 3.4 * Math.sin(Math.min(1, puff / 2.6) * Math.PI), Math.sin(a) * r], i * 3) }); dust.attributes.position!.needsUpdate = true
  }

  let flight: Descent | null = null, clock = 0, rate = 1, step = (_: number) => {}, end = () => {}, frame = 0, last = 0, visible = true, dirty = true, height = 1500, lean = 0, leanTo = 0, drift = 0
  const size = () => { const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return; gl.setPixelRatio(Math.min(small ? 1.6 : 2, devicePixelRatio || 1)); gl.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.updateProjectionMatrix(); dirty = true }
  function draw(dt: number) {
    let burn = 0
    if (flight) {
      clock += dt * rate; const { track } = flight, total = track.at(-1)!.t; let i = track.findIndex(m => m.t >= clock); if (i < 0) i = track.length - 1
      const b = track[i]!, a = track[Math.max(0, i - 1)]!, k = b.t > a.t ? Math.min(1, Math.max(0, (clock - a.t) / (b.t - a.t))) : 1; height = Math.max(0, a.h + (b.h - a.h) * k); burn = b.burn; step(i)
      if (burn && height < 45 && puff < 0) { puff = 0; force = 1 }
      if (clock >= total) { height = 0; if (flight.end !== 'soft') { leanTo = 1; puff = 0; force = 2.2 } flight = null; burn = 0; end() }
    }
    lean += (leanTo - lean) * Math.min(1, dt * 7); drift += dt * .05
    // Two legs fold and the ship leans on them: all four feet still stand on the ground, nothing goes below it.
    const fold = 1 - .55 * lean, slope = Math.atan2(3 * (1 - fold), 5.3); legs[0]!.scale.y = legs[3]!.scale.y = fold; bell.scale.y = 1 - .6 * lean; bell.position.y = 1.25 + .2 * lean
    ship.rotation.z = -slope; ship.position.y = height - 2.65 * Math.sin(slope)
    const flicker = .9 + Math.sin(drift * 900) * .06 + Math.sin(drift * 2300) * .05; fire.visible = burn > 0; fire.scale.set(.8 + burn * .3, burn * flicker, .8 + burn * .3); glow.intensity = burn * 900
    blow(dt); sun.target.position.set(0, height, 0); sun.position.set(-90, height + 46, 34)
    const tall = cam.aspect < 1, far = (tall ? 27 : 21) + Math.min(9, height * .012), turn = .62 + Math.sin(drift) * .16, look = Math.min(9, 2 + height * .02)
    cam.position.set(Math.sin(turn) * far, height + 6.2 + Math.min(15, height * .03), Math.cos(turn) * far); cam.lookAt(0, height + 3.2 - look * .5, 0); gl.render(scene, cam)
  }
  const loop = (now: number) => { frame = requestAnimationFrame(loop); const dt = Math.min(.1, (now - last) / 1000); last = now; if (!visible) return; if (!flight && puff < 0 && Math.abs(leanTo - lean) < .002 && !dirty && matchMedia('(prefers-reduced-motion: reduce)').matches) return; dirty = false; draw(dt) }
  const resized = new ResizeObserver(size), seen = new IntersectionObserver(e => { visible = e[e.length - 1]!.isIntersecting; dirty = true }); resized.observe(canvas); seen.observe(canvas); size(); frame = requestAnimationFrame(loop)
  return {
    fly(next, seconds, onStep, onEnd) { flight = next; clock = 0; lean = leanTo = 0; puff = -1; cloud.opacity = 0; rate = next.track.at(-1)!.t / seconds; step = onStep; end = onEnd },
    idle() { flight = null; height = 1500; lean = leanTo = 0; puff = -1; cloud.opacity = 0; dirty = true },
    dispose() { cancelAnimationFrame(frame); resized.disconnect(); seen.disconnect(); for (const x of trash) x.dispose() },
  }
}
