/** What every 3D working place needs: a renderer that rests when nothing moves, a box of paints and a queue of movements. */
import * as T from 'three'

export type Move = { time: number; start?: () => void; step?: (e: number) => void; done?: () => void; /** Even speed instead of a soft start and end. */ even?: true }
export type Stage = ReturnType<typeof makeStage>
const UP = new T.Vector3(0, 1, 0)
export const smooth = (k: number) => k * k * (3 - 2 * k)
export const v3 = (x: number, y: number, z: number) => new T.Vector3(x, y, z)

export function makeStage(canvas: HTMLCanvasElement, options: { calm: boolean; /** Metal needs something to reflect: a bright ceiling and warm walls. */ shine?: number; fov?: number; exposure?: number; fit: (cam: T.PerspectiveCamera, aspect: number) => void }) {
  const small = matchMedia('(pointer: coarse)').matches, gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = options.exposure ?? 1.1
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(options.fov ?? 32, 1, .1, 120), trash: { dispose(): void }[] = [gl]
  const keep = <X extends { dispose(): void }>(x: X) => { trash.push(x); return x }
  if (options.shine) {
    const room = new T.Scene(), g = new T.BoxGeometry(1, 1, 1), box = (color: string, power: number, w: number, h: number, d: number, x: number, y: number, z: number) => { const m = new T.MeshBasicMaterial({ color, side: T.DoubleSide }); m.color.multiplyScalar(power * options.shine!); const b = new T.Mesh(g, m); b.scale.set(w, h, d); b.position.set(x, y, z); room.add(b); return m }
    const used = [box('#5b6673', .6, 20, 12, 20, 0, 4, 0), box('#ffffff', 7, 3, .1, 9, -3, 9, 0), box('#ffffff', 7, 3, .1, 9, 4, 9, 0), box('#ffe2b8', 3, .1, 4, 8, 9, 4, 0), box('#bfe0ff', 3, 9, 4, .1, 0, 4, -9)], maker = new T.PMREMGenerator(gl), made = maker.fromScene(room, .03)
    scene.environment = made.texture; trash.push(made); maker.dispose(); g.dispose(); for (const m of used) m.dispose()
  }
  const paint = (color: string, roughness = .7, metalness = 0, more: T.MeshStandardMaterialParameters = {}) => keep(new T.MeshStandardMaterial({ color, roughness, metalness, ...more }))
  const put = (parent: T.Object3D, geometry: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0, shadow = true) => { const m = new T.Mesh(keep(geometry), material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = shadow; parent.add(m); return m }
  const bar = (parent: T.Object3D, material: T.Material, a: T.Vector3, b: T.Vector3, r: number, sides = 8) => { const m = put(parent, new T.CylinderGeometry(r, r, a.distanceTo(b), sides), material); m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); return m }
  const drawn = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const map = keep(new T.CanvasTexture(c)); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; return map }
  const head = getComputedStyle(canvas).getPropertyValue('--bagyt-head').trim() || 'sans-serif'
  /** One lamp that throws shadows, sized for the place. */
  const sun = (color: string, power: number, from: readonly [number, number, number], half: number, far = 40) => { const l = new T.DirectionalLight(color, power); l.position.set(...from); l.castShadow = true; l.shadow.mapSize.setScalar(small ? 1024 : 2048); l.shadow.radius = 4; l.shadow.normalBias = .02; Object.assign(l.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: .5, far }); scene.add(l, l.target); return l }

  /** Bright bits that fly and fade: sparks, dust, shavings. */
  function sparks(most: number, color: string, size: number, fall: number, glow = true, /** Seconds of flight drawn as a line behind every spark. */ trail = 0) {
    const g = keep(new T.BufferGeometry()), place = new Float32Array(most * 3), tint = new Float32Array(most * 3), speed = new Float32Array(most * 3), life = new Float32Array(most), base = new T.Color(color); let next = 0, alive = false
    g.setAttribute('position', new T.BufferAttribute(place, 3)); g.setAttribute('color', new T.BufferAttribute(tint, 3)); place.fill(-999)
    const dot = drawn(32, 32, c => { const r = c.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(.4, '#ffffffb0'); r.addColorStop(1, '#fff0'); c.fillStyle = r; c.fillRect(0, 0, 32, 32) })
    const cloud = new T.Points(g, keep(new T.PointsMaterial({ size, map: dot, vertexColors: true, transparent: true, depthWrite: false, ...(glow && { blending: T.AdditiveBlending }) }))); cloud.frustumCulled = false; scene.add(cloud)
    const tails = new T.BufferGeometry(), ends = new Float32Array(trail ? most * 6 : 0), fade = new Float32Array(trail ? most * 6 : 0)
    if (trail) { keep(tails); tails.setAttribute('position', new T.BufferAttribute(ends, 3)); tails.setAttribute('color', new T.BufferAttribute(fade, 3)); ends.fill(-999); const lines = new T.LineSegments(tails, keep(new T.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending }))); lines.frustumCulled = false; scene.add(lines) }
    return {
      throw(count: number, at: T.Vector3, way: T.Vector3, wide: number, lasts = .6) { for (let k = 0; k < count; k++) { const i = next++ % most, j = i * 3, a = Math.random() * 6.283, w = Math.random() * wide; place[j] = at.x; place[j + 1] = at.y; place[j + 2] = at.z; const q = .5 + Math.random(); speed[j] = way.x * q + Math.cos(a) * w; speed[j + 1] = way.y * q + Math.random() * wide; speed[j + 2] = way.z * q + Math.sin(a) * w; life[i] = lasts * (.5 + Math.random() * .5) } alive = true },
      step(dt: number) { if (!alive) return false; alive = false; for (let i = 0; i < most; i++) { if (life[i]! <= 0) continue; const j = i * 3; life[i]! -= dt; if (life[i]! <= 0) { place[j + 1] = -999; if (trail) ends.fill(-999, i * 6, i * 6 + 6); continue } alive = true; speed[j + 1]! -= fall * dt; for (const k of [0, 1, 2]) place[j + k]! += speed[j + k]! * dt; const e = Math.min(1, life[i]! * 3); tint[j] = base.r * e; tint[j + 1] = base.g * e; tint[j + 2] = base.b * e; if (trail) for (const k of [0, 1, 2]) { ends[i * 6 + k] = place[j + k]!; ends[i * 6 + 3 + k] = place[j + k]! - speed[j + k]! * trail; fade[i * 6 + k] = tint[j + k]! } }
        if (trail) tails.attributes.position!.needsUpdate = tails.attributes.color!.needsUpdate = true; g.attributes.position!.needsUpdate = g.attributes.color!.needsUpdate = true; return true },
    }
  }

  let frame = 0, last = 0, dirty = true, visible = true, queue: Move[] = [], spent = 0, shake = 0
  const eye = new T.Vector3(), ticks: ((dt: number) => boolean | void)[] = []
  function size() { const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return; gl.setPixelRatio(Math.min(small ? 1.75 : 2, devicePixelRatio || 1)); gl.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; options.fit(cam, cam.aspect); cam.updateProjectionMatrix(); dirty = true }
  function loop(time: number) {
    frame = requestAnimationFrame(loop); const dt = Math.min(.1, (time - last) / 1000); last = time; if (!visible) return
    let rest = options.calm ? Infinity : dt
    // A calm viewer sees the result of every movement at once.
    while (queue.length && rest > 0) {
      const move = queue[0]!; if (!spent) move.start?.()
      const need = move.time - spent, used = Math.min(need, rest); spent += used || 1e-9; rest -= used; const k = move.time ? Math.min(1, spent / move.time) : 1; move.step?.(move.even ? k : smooth(k)); dirty = true
      if (k >= 1 && queue[0] === move) { queue.shift(); spent = 0; move.done?.() } else if (queue[0] !== move) spent = 0
      if (options.calm && !queue.length) break
    }
    for (const tick of ticks) if (tick(dt)) dirty = true
    if (!dirty) return
    dirty = false
    if (shake > .001 && !options.calm) { eye.copy(cam.position); cam.position.x += Math.sin(time * .09) * shake; cam.position.y += Math.cos(time * .11) * shake; gl.render(scene, cam); cam.position.copy(eye); shake *= Math.exp(-dt * 9); dirty = true } else gl.render(scene, cam)
  }
  // Away and back again can arrive together: only the latest word counts, or the scene would sleep for ever.
  const resized = new ResizeObserver(size), seen = new IntersectionObserver(e => { visible = e[e.length - 1]!.isIntersecting; dirty = true }); resized.observe(canvas); seen.observe(canvas)
  return {
    gl, scene, cam, small, calm: options.calm, head, keep, paint, put, bar, drawn, sun, sparks, size,
    begin() { size(); frame = requestAnimationFrame(loop) },
    redraw() { dirty = true },
    each(tick: (dt: number) => boolean | void) { ticks.push(tick) },
    jolt(force: number) { shake = Math.max(shake, force); dirty = true },
    play(moves: Move[]) { queue = [...moves]; spent = 0; dirty = true },
    add(...moves: Move[]) { queue.push(...moves); dirty = true },
    get busy() { return queue.length > 0 },
    dispose() { queue = []; cancelAnimationFrame(frame); resized.disconnect(); seen.disconnect(); for (const x of trash) x.dispose() },
  }
}

/** A person made of simple shapes, 1.7 units high, looking along +z. */
export function person(s: Stage, parent: T.Object3D, look: { coat: string; hair: string; skin?: string; glasses?: boolean; long?: boolean; knit?: string }) {
  const g = new T.Group(); parent.add(g)
  const coat = s.paint(look.coat, .9), skin = s.paint(look.skin ?? '#c98f69', .8), hair = s.paint(look.hair, .85)
  const body = s.put(g, new T.LatheGeometry([[.2, .72], [.215, .85], [.2, 1.02], [.215, 1.2], [.195, 1.3], [.12, 1.38], [.055, 1.42]].map(([x, y]) => new T.Vector2(x, y)), 22), coat); body.scale.z = .72
  s.put(g, new T.CylinderGeometry(.05, .058, .12, 12), skin, 0, 1.44, 0)
  const head = new T.Group(); head.position.set(0, 1.58, 0); g.add(head); s.put(head, new T.SphereGeometry(.118, 22, 18), skin).scale.set(.94, 1.08, 1)
  const mop = s.put(head, new T.SphereGeometry(.13, 22, 16, 0, Math.PI * 2, 0, Math.PI * .56), hair, 0, .022, -.014); mop.rotation.x = -.42
  if (look.long) s.put(head, new T.CapsuleGeometry(.1, .2, 5, 16), hair, 0, -.08, -.055).scale.z = .6
  if (look.knit) { const k = s.paint(look.knit, 1); s.put(head, new T.SphereGeometry(.138, 20, 12, 0, Math.PI * 2, 0, Math.PI * .5), k, 0, .035, 0); const c = s.put(head, new T.TorusGeometry(.128, .024, 8, 22), k, 0, .04, 0); c.rotation.x = Math.PI / 2 }
  const eye = s.paint('#1b1d22', .4); for (const x of [-.042, .042]) s.put(head, new T.SphereGeometry(.0125, 10, 8), eye, x, .008, .112, false)
  const smile = s.put(head, new T.TorusGeometry(.026, .0055, 6, 12, Math.PI), s.paint('#8f4a3b', .7), 0, -.044, .108, false); smile.rotation.z = Math.PI
  if (look.glasses) { const rim = s.paint('#e9f3fb', .1, 0, { transparent: true, opacity: .55 }); const band = s.put(head, new T.CylinderGeometry(.126, .126, .05, 24, 1, true, -1.05, 2.1), rim, 0, .012, .004, false); band.scale.x = .97; s.put(head, new T.TorusGeometry(.123, .005, 6, 28), s.paint('#4b5a6b', .6), 0, .014, 0, false).rotation.x = Math.PI / 2 }
  const arms = [-1, 1].map(side => { const a = new T.Group(); a.position.set(side * .225, 1.28, 0); g.add(a); s.put(a, new T.CapsuleGeometry(.05, .3, 4, 10), coat, 0, -.17, 0); s.put(a, new T.CapsuleGeometry(.042, .2, 4, 10), coat, 0, -.4, .02); s.put(a, new T.SphereGeometry(.05, 12, 10), skin, 0, -.53, .03); a.rotation.z = side * .1; return a }) as [T.Group, T.Group]
  const cloth = s.paint('#2c3648', .9), shoe = s.paint('#1a1f27', .8)
  const legs = [-1, 1].map(side => { const l = new T.Group(); l.position.set(side * .085, .76, 0); g.add(l); s.put(l, new T.CapsuleGeometry(.072, .56, 4, 12), cloth, 0, -.35, 0); s.put(l, new T.BoxGeometry(.11, .07, .23), shoe, 0, -.72, .04); return l }) as [T.Group, T.Group]
  return { group: g, head, arms, legs, coat }
}
