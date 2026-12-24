// A two-joint robot over a table with nuts. It goes exactly where the numbers send it, right or wrong.
import * as T from 'three'

export type Spot = readonly [number, number]
export type RobotScene = {
  /** Directions of the two arrows on the table. */
  aim: (x: Spot, y: Spot) => void
  /** Visits `goals` one after another; a nut is taken only when it really lies there. */
  run: (goals: readonly Spot[], onEach: (index: number, taken: boolean) => void, onEnd: () => void) => void
  reset: (nuts: readonly Spot[]) => void
  dispose: () => void
}
const BASE = new T.Vector2(0, -4.15), UPPER = 3.45, FORE = 3.4, HIGH = 1.5, LOW = .16

export function robotScene(canvas: HTMLCanvasElement): RobotScene {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }), small = matchMedia('(pointer: coarse)').matches
  gl.shadowMap.enabled = true; gl.shadowMap.type = small ? T.PCFShadowMap : T.VSMShadowMap; gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.16
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 60), trash: { dispose(): void }[] = [gl], keep = <X extends { dispose(): void }>(x: X) => { trash.push(x); return x }
  scene.add(new T.HemisphereLight('#ffffff', '#b3c2cc', 1.8)); const sun = new T.DirectionalLight('#fff1da', 2.8); sun.position.set(-4, 10, 5); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.radius = small ? 3 : 6; sun.shadow.normalBias = .03; sun.shadow.bias = -.0004
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 24 }); scene.add(sun)
  const paint = (color: string, roughness = .5, metalness = .12) => keep(new T.MeshStandardMaterial({ color, roughness, metalness }))
  const blue = paint('#0b57d0', .42), deep = paint('#0a3f97'), steel = paint('#8c9ba6', .35, .55), dark = paint('#26343f', .7), light = paint('#e8eef2', .75, .02), line = paint('#b9c6cf', .8, 0), orange = paint('#d0720f', .5), brass = paint('#c39a3a', .34, .7), green = paint('#12805d')
  const put = (parent: T.Object3D, geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number) => { const m = new T.Mesh(keep(geometry), material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m }
  put(scene, new T.BoxGeometry(6, .18, 6), light, 0, -.09, 0); put(scene, new T.BoxGeometry(6.16, .1, 6.16), dark, 0, -.24, 0)
  for (const x of [-2.7, 2.7]) for (const z of [-2.7, 2.7]) put(scene, new T.BoxGeometry(.2, 1.6, .2), steel, x, -1.09, z)
  for (let i = -2; i <= 2; i++) { put(scene, new T.BoxGeometry(5, .006, i ? .02 : .05), line, 0, .003, i).castShadow = false; put(scene, new T.BoxGeometry(i ? .02 : .05, .006, 5), line, i, .0031, 0).castShadow = false }
  // A tray with three nests on the right side of the table.
  put(scene, new T.BoxGeometry(1.1, .1, 3.3), green, 4, -.05, 0); for (const z of [-1.62, 1.62]) put(scene, new T.BoxGeometry(1.1, .26, .06), green, 4, .03, z); for (const x of [3.42, 4.58]) put(scene, new T.BoxGeometry(.06, .26, 3.3), green, x, .03, 0); put(scene, new T.BoxGeometry(.16, 1.5, .16), steel, 4, -.85, 0)

  const base = new T.Group(); base.position.set(BASE.x, 0, BASE.y); scene.add(base)
  put(base, new T.BoxGeometry(1.5, .16, 1.3), dark, 0, -.1, 0); put(base, new T.CylinderGeometry(.44, .56, 2.35, 28), blue, 0, 1.1, 0); put(base, new T.CylinderGeometry(.5, .5, .12, 28), steel, 0, 2.33, 0)
  const upper = new T.Group(); upper.position.y = 2.6; base.add(upper)
  put(upper, new T.CylinderGeometry(.5, .5, .42, 28), blue, 0, 0, 0); put(upper, new T.BoxGeometry(UPPER, .3, .56), blue, UPPER / 2, 0, 0); put(upper, new T.BoxGeometry(UPPER * .56, .02, .3), light, UPPER / 2, .161, 0); put(upper, new T.CylinderGeometry(.4, .4, .42, 28), blue, UPPER, 0, 0)
  const fore = new T.Group(); fore.position.set(UPPER, .38, 0); upper.add(fore)
  put(fore, new T.CylinderGeometry(.36, .36, .3, 28), steel, 0, 0, 0); put(fore, new T.BoxGeometry(FORE, .26, .44), deep, FORE / 2, .06, 0); put(fore, new T.CylinderGeometry(.27, .27, .56, 24), deep, FORE, .02, 0)
  const quill = new T.Group(); quill.position.set(FORE, 0, 0); fore.add(quill)
  put(quill, new T.CylinderGeometry(.07, .07, 2.6, 14), steel, 0, .25, 0); put(quill, new T.BoxGeometry(.9, .13, .26), dark, 0, -1.02, 0)
  const fingers = [-1, 1].map(side => ({ side, mesh: put(quill, new T.BoxGeometry(.07, .42, .22), orange, side * .46, -1.28, 0) }))
  /** From the centre of the fore arm down to the finger tips. */
  const TIP = 1.49, ARM = 2.98

  const hex = new T.Shape(); for (let i = 0; i <= 6; i++) { const a = i * Math.PI / 3; hex[i ? 'lineTo' : 'moveTo'](Math.cos(a) * .34, Math.sin(a) * .34) }
  const hole = new T.Path(); hole.absarc(0, 0, .17, 0, Math.PI * 2, true); hex.holes.push(hole)
  const body = keep(new T.ExtrudeGeometry(hex, { depth: .2, bevelEnabled: true, bevelSize: .018, bevelThickness: .02, bevelSegments: 2, curveSegments: 18 })); body.rotateX(-Math.PI / 2); body.translate(0, .02, 0)
  const nuts = Array.from({ length: 3 }, () => { const m = new T.Mesh(body, brass); m.castShadow = m.receiveShadow = true; scene.add(m); return m })
  const arrow = (color: string) => { const g = new T.Group(), m = paint(color, .55, 0); const shaft = put(g, new T.BoxGeometry(1.05, .03, .14), m, .62, .024, 0), tip = put(g, new T.ConeGeometry(.2, .36, 3), m, 1.3, .024, 0); tip.rotation.set(0, 0, -Math.PI / 2); tip.scale.z = .16; tip.rotation.order = 'ZXY'; shaft.castShadow = tip.castShadow = false; scene.add(g); return g }
  const arrows = [arrow('#0b57d0'), arrow('#d97b16')] as const, ring = put(scene, new T.TorusGeometry(.5, .035, 10, 40), paint('#a3271c', .5, 0), 0, .04, 0); ring.rotation.x = Math.PI / 2; ring.visible = false

  let places: Spot[] = [], held = -1, joints = { a: .9, b: 1.3, h: HIGH, grip: .46 }, dirty = true, frame = 0, last = 0, visible = true
  type Move = { to: Partial<typeof joints>; time: number; from?: typeof joints; done?: () => void }
  let queue: Move[] = [], spent = 0
  /** Joint angles that bring the hand over a point of the table. */
  function reach(x: number, y: number) {
    const dx = x - BASE.x, dz = -y - BASE.y, d = Math.min(UPPER + FORE - .001, Math.hypot(dx, dz)), b = Math.acos((d * d - UPPER * UPPER - FORE * FORE) / (2 * UPPER * FORE))
    return { a: Math.atan2(dz, dx) - Math.atan2(FORE * Math.sin(b), UPPER + FORE * Math.cos(b)), b }
  }
  function pose() {
    upper.rotation.y = -joints.a; fore.rotation.y = -joints.b; quill.position.y = joints.h - ARM + TIP; for (const { side, mesh } of fingers) mesh.position.x = side * joints.grip
    if (held >= 0) { const p = new T.Vector3(); quill.getWorldPosition(p); nuts[held]!.position.set(p.x, joints.h - LOW, p.z); nuts[held]!.rotation.y = -joints.a - joints.b }
  }
  const size = () => { const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return; gl.setPixelRatio(Math.min(small ? 1.75 : 2, devicePixelRatio || 1)); gl.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; const far = 17.2 * Math.max(1, 1.16 / cam.aspect); cam.position.set(1.1, far * .66, far * .75 - .6); cam.lookAt(.55, .75, -.95); cam.updateProjectionMatrix(); dirty = true }
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop); const dt = Math.min(.1, (now - last) / 1000); last = now; if (!visible) return
    const move = queue[0]
    if (move) {
      move.from ??= { ...joints }; spent += dt; const k = Math.min(1, spent / move.time), e = k * k * (3 - 2 * k)
      for (const key of Object.keys(move.to) as (keyof typeof joints)[]) joints[key] = move.from[key] + (move.to[key]! - move.from[key]) * e
      pose(); dirty = true; if (k >= 1) { queue.shift(); spent = 0; move.done?.() }
    }
    if (dirty) { dirty = false; pose(); gl.render(scene, cam) }
  }
  const resized = new ResizeObserver(size), seen = new IntersectionObserver(e => { visible = e[e.length - 1]!.isIntersecting; dirty = true }); resized.observe(canvas); seen.observe(canvas); Object.assign(joints, reach(3.2, 2.2)); size(); frame = requestAnimationFrame(loop)
  return {
    aim(x, y) { [x, y].forEach(([u, v], i) => { arrows[i as 0 | 1].rotation.y = Math.atan2(v, u) }); dirty = true },
    reset(next) { places = [...next]; held = -1; queue = []; spent = 0; ring.visible = false; next.forEach(([x, y], i) => { nuts[i]!.position.set(x, 0, -y); nuts[i]!.rotation.y = i * .7 + .3 }); joints = { ...reach(3.2, 2.2), h: HIGH, grip: .46 }; dirty = true },
    run(goals, onEach, onEnd) {
      let stored = 0
      goals.forEach(([x, y], i) => {
        const found = places.findIndex(([u, v]) => u === x && v === y)
        queue.push({ to: { ...reach(x, y) }, time: .8, done: () => { ring.position.set(x, .04, -y); ring.visible = true } }, { to: { h: LOW }, time: .38 }, { to: { grip: found < 0 ? .16 : .385 }, time: .16, done: () => { if (found >= 0) { held = found; ring.visible = false } onEach(i, found >= 0) } }, { to: { h: HIGH }, time: .38 })
        if (found < 0) { queue.push({ to: { grip: .46 }, time: .16, done: () => { ring.visible = false } }); return }
        const nest = stored++ - 1
        queue.push({ to: { ...reach(4, -nest * 1.02) }, time: .85 }, { to: { h: LOW + .01 }, time: .34, done: () => { nuts[held]!.position.y = 0; held = -1 } }, { to: { grip: .46 }, time: .14 }, { to: { h: HIGH }, time: .32 })
      })
      queue.push({ to: { ...reach(3.2, 2.2) }, time: .7, done: onEnd })
    },
    dispose() { cancelAnimationFrame(frame); resized.disconnect(); seen.disconnect(); for (const x of trash) x.dispose() },
  }
}
