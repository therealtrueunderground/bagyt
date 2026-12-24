// The sorting line in 3D: the home page, the big screen of a room and the technician's shift.
// Boxes play a recording of a real fall (sorting-line-falls.ts), so they never pass through anything.
import * as T from 'three'
import { disposeFeature, visual, type Feature } from './spatial-visuals'
import type { SpatialNode } from './spatial-envelope'
import { BIG, QUEUE, verdict, type Verdict } from './home-puzzles'
import { LANDED, STILL, impacts, poseAt, sensedAt } from './sorting-line-motion'
import { PLATE, SENSOR, SORT, START, TOP, TRAY, chute, sideOf, tray, waysFor, type Slab, type Triple } from './sorting-line-shape'

export const linePlaces = ['battery', 'switch', 'motor', 'belt', 'sensor', 'rule', 'sorter'] as const
export type LinePlace = typeof linePlaces[number]
export type LineSound = { belt(on: boolean): void; sense(): void; land(force: number): void; relay(): void; done(ok: boolean): void }
export type PlacePoint = { place: LinePlace; x: number; y: number }
type Hooks = {
  onSense?: (cm: number, tray: 'A' | 'B') => void
  onDone?: (result: Verdict) => void
  /** Where the parts are on the canvas, in CSS pixels. Called when the view has moved. */
  onPlaces?: (points: PlacePoint[]) => void
  sound?: () => LineSound | null
}
type Options = {
  /** The big screen: the camera leans in and time slows down where the first box goes wrong. */
  cinema?: boolean
  /** What already lies in the trays or on the floor before the first run. */
  before?: string
  /** The word on the display next to the limit. */
  limitWord?: string
}
type Lamp = 'red' | 'amber' | 'green' | null
export type SortingLine = {
  run: (threshold: number) => void
  /** The display follows the slider while the line stands. */
  tell: (threshold: number) => void
  /** Any picture of the recording; `null` is a line without power: nothing moves. `limit` is what the display compares with,
   *  `seen` is what a faulty sensor makes of the real size. */
  play: (ways: string | null, limit?: number, seen?: (cm: number) => number) => void
  /** The finished picture at once, for people who asked for less motion. */
  rest: (ways: string, limit?: number) => void
  look: (place: LinePlace | null) => void
  lamp: (colour: Lamp) => void
  dispose: () => void
}

const wood = '#c08a52', paleWood = '#dcb27c', night = '#0c1a30'
const places: Record<LinePlace, Triple> = {
  battery: [-3.16, .62, 1.5], switch: [-2.62, .78, 1.5], motor: [1.2, .82, 1.1], belt: [-1.75, TOP, 0],
  sensor: [SENSOR, 1.72, .7], rule: [SENSOR, 2.86, 0], sorter: [SORT, TOP, 0],
}

/** Throws when WebGL is unavailable; the caller then settles the puzzle without a scene. */
export function sortingLine(canvas: HTMLCanvasElement, hooks: Hooks, options: Options = {}): SortingLine {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  const small = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false
  gl.shadowMap.enabled = true; gl.shadowMap.type = small ? T.PCFShadowMap : T.VSMShadowMap
  gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.18
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, .1, 80)
  scene.add(new T.HemisphereLight('#ffffff', '#b3c2cc', 1.75))
  const sun = new T.DirectionalLight('#fff1da', 2.9); sun.position.set(-4.5, 10, 5.5); sun.castShadow = true
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.radius = small ? 3 : 7; sun.shadow.normalBias = .03; sun.shadow.bias = -.0004
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 7, bottom: -7, near: 1, far: 26 }); scene.add(sun)
  const back = new T.DirectionalLight('#cfe2ff', .9); back.position.set(6, 4, -7); scene.add(back)

  const materials: T.Material[] = [], geometries: T.BufferGeometry[] = [], textures: T.Texture[] = []
  const paint = (color: string, roughness = .55, metalness = .1) => { const m = new T.MeshStandardMaterial({ color, roughness, metalness }); materials.push(m); return m }
  const shape = <G extends T.BufferGeometry>(g: G) => { geometries.push(g); return g }
  const cube = shape(new T.BoxGeometry(1, 1, 1)), pipe = shape(new T.CylinderGeometry(.5, .5, 1, 20))
  const put = (parent: T.Object3D, geometry: T.BufferGeometry, material: T.Material, at: Triple, size: Triple, turn: Triple = [0, 0, 0]) => {
    const mesh = new T.Mesh(geometry, material); mesh.position.set(...at); mesh.scale.set(...size); mesh.rotation.set(...turn)
    mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh
  }
  const steel = paint('#8c9ba6', .38, .5), dark = paint('#26343f', .72, .15), frame = paint('#2f4d61', .5, .2), blue = paint('#0b57d0', .45, .1), deep = paint('#0a3f97', .5, .12)
  const green = paint('#12805d', .5, .06), orange = paint('#d0720f', .5, .06), white = paint('#eef3f5', .6, .05)
  const shade = new T.ShadowMaterial({ opacity: .21 }); materials.push(shade)
  const floor = new T.Mesh(shape(new T.PlaneGeometry(60, 60)), shade); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor)
  // Painted yellow lines: where a person must not stand while the line works.
  const tape = paint('#e5b022', .8, 0)
  const line = (x: number, z: number, w: number, d: number) => { put(scene, cube, tape, [x, .004, z], [w, .006, d]).castShadow = false }
  for (const z of [-4.35, 4.35]) line(-.55, z, 9.9, .07)
  for (const x of [-5.5, 4.4]) line(x, 0, .07, 8.77)

  const features: Feature[] = []
  const add = (id: string, kind: SpatialNode['kind'], size: Triple, at: Triple, color: string) => {
    const f = visual({ id, kind, size, color, roughness: .55, metalness: .12 } as SpatialNode)
    f.root.position.set(...at); scene.add(f.root); features.push(f); return f
  }
  // The feeder is a hood: boxes come out of its open side.
  const hood = new T.Group(); hood.position.set(START - .1, 0, 0); scene.add(hood)
  put(hood, cube, deep, [0, TOP - .23, 0], [1.24, .42, 1.34]); put(hood, cube, blue, [0, 2.36, 0], [1.3, .09, 1.42])
  for (const z of [-.67, .67]) put(hood, cube, blue, [0, 1.75, z], [1.24, 1.22, .08])
  put(hood, cube, dark, [-.6, 1.75, 0], [.05, 1.22, 1.26])
  for (const x of [-.5, .5]) for (const z of [-.5, .5]) put(hood, cube, steel, [x, .42, z], [.12, .84, .12])
  const end = SORT - PLATE.width / 2, from = START + .52, half = (end - from) / 2
  const belts = [from + half / 2, from + half * 1.5].map(x => add('conveyor', 'conveyor', [half, .34, 1.16], [x, TOP - .17, 0], '#2f4d61'))
  for (const x of [-3.5, -1.15, -.3, 1.55]) for (const z of [-.44, .44]) add('support', 'support', [.16, .98, .16], [x, .49, z], '#6d7f8c')
  const sensor = add('sensor', 'sensor', [.6, 1.25, 1.36], [SENSOR, TOP + .53, 0], '#0b57d0')

  // The sorting plate: wheels that carry a box on and then turn it aside.
  put(scene, cube, frame, [SORT, TOP - .19, 0], [PLATE.width, .28, PLATE.depth]); put(scene, cube, dark, [SORT, TOP - .045, 0], [PLATE.width - .1, .02, PLATE.depth - .1])
  const wheels: T.Group[] = []
  for (const x of [-.36, 0, .36]) for (const z of [-.36, 0, .36]) {
    const wheel = new T.Group(); wheel.position.set(SORT + x, TOP - .075, z); put(wheel, pipe, steel, [0, 0, 0], [.14, .08, .14], [Math.PI / 2, 0, 0]); scene.add(wheel); wheels.push(wheel)
  }
  for (const x of [-.46, .46]) for (const z of [-.44, .44]) put(scene, cube, steel, [SORT + x, .5, z], [.1, 1, .1])
  const slab = (part: Slab, material: T.Material) => put(scene, cube, material, part.at, part.size, [part.tilt, 0, 0])
  for (const side of [-1, 1] as const) {
    const colour = side < 0 ? green : orange, [slide, ...guards] = chute(side) as [Slab, Slab, Slab]
    slab(slide, frame); for (const guard of guards) slab(guard, colour)
    const length = slide.size[2], n = 9
    for (let i = 0; i < n; i++) {
      const along = (i / (n - 1) - .5) * (length - .12)
      put(scene, pipe, steel, [SORT, slide.at[1] - Math.sin(slide.tilt) * along - .002, slide.at[2] + Math.cos(slide.tilt) * along], [.056, PLATE.width - .02, .056], [0, 0, Math.PI / 2])
    }
    tray(side).forEach((part, i) => slab(part, i ? colour : dark))
    for (const z of [-1, 1]) put(scene, cube, steel, [TRAY.x, TRAY.height + .008, side * TRAY.z + z * (TRAY.depth - TRAY.wall) / 2], [TRAY.width, .016, TRAY.wall + .012])
    for (const x of [-1, 1]) put(scene, cube, steel, [TRAY.x + x * (TRAY.width - TRAY.wall) / 2, TRAY.height + .008, side * TRAY.z], [TRAY.wall + .012, .016, TRAY.depth])
    put(scene, cube, steel, [SORT, .3, side * 1.42], [.08, .6, .08])
  }

  // Power cabinet with a battery and a knife switch, two cables, the motor.
  const cabinet = new T.Group(); cabinet.position.set(-2.9, 0, 1.3); scene.add(cabinet)
  put(cabinet, cube, white, [0, .5, 0], [1.16, .74, .34]); put(cabinet, cube, dark, [0, .1, 0], [1.02, .1, .28])
  put(cabinet, cube, dark, [-.26, .56, .175], [.46, .46, .02]); put(cabinet, cube, orange, [-.26, .52, .2], [.32, .26, .06])
  for (const x of [-.35, -.17]) put(cabinet, cube, steel, [x, .67, .2], [.06, .05, .05])
  put(cabinet, cube, dark, [.28, .56, .175], [.34, .46, .02])
  const lever = new T.Group(); lever.position.set(.28, .46, .2); lever.rotation.x = .25; cabinet.add(lever); put(lever, cube, blue, [0, .14, 0], [.07, .3, .05]); put(lever, cube, orange, [0, .3, 0], [.16, .07, .08])
  const wire = (points: Triple[], color: string) => {
    const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)), false, 'catmullrom', .12)
    const mesh = new T.Mesh(shape(new T.TubeGeometry(curve, 60, .022, 7)), paint(color, .6, 0)); mesh.castShadow = true; scene.add(mesh)
  }
  wire([[-2.4, .3, 1.24], [-2.1, .06, 1.2], [-.6, .04, 1.16], [.7, .05, 1.14], [1.05, .3, 1.02], [1.12, .62, .92]], '#a3271c')
  wire([[-2.4, .42, 1.2], [-2, .1, 1.06], [-1.2, .05, .98], [-.82, .2, .86], [-.76, 1.1, .79]], '#0a3f97')
  put(scene, cube, steel, [1.2, .98, .6], [.3, .3, .06]); put(scene, cube, steel, [1.2, .6, .74], [.34, .05, .3])
  const motor = new T.Group(); motor.position.set(1.2, .82, .82); scene.add(motor)
  put(motor, pipe, blue, [0, 0, .08], [.42, .5, .42], [Math.PI / 2, 0, 0]); put(motor, pipe, dark, [0, 0, .36], [.36, .07, .36], [Math.PI / 2, 0, 0])
  put(motor, cube, deep, [0, .25, .06], [.2, .1, .26]); put(motor, cube, steel, [0, -.26, .04], [.4, .06, .34])
  for (let i = 0; i < 5; i++) put(motor, pipe, deep, [0, 0, -.1 + i * .09], [.455, .022, .455], [Math.PI / 2, 0, 0])
  const fan = put(motor, cube, steel, [0, 0, .4], [.27, .045, .02])

  // The signal tower: anyone in the hall sees from afar whether the line is well.
  const tower = new T.Group(); tower.position.set(START - .55, 2.4, -.5); scene.add(tower)
  put(tower, pipe, steel, [0, .14, 0], [.05, .3, .05])
  const colours = { green: ['#1f8f68', '#25e6a0'], amber: ['#d58a17', '#ffae2b'], red: ['#b23326', '#ff4a35'] } as const
  const lamps = (['green', 'amber', 'red'] as const).map((name, i) => {
    const m = paint(colours[name][0], .35, 0); m.emissive.set(colours[name][1]); m.emissiveIntensity = 0
    put(tower, pipe, m, [0, .36 + i * .17, 0], [.17, .15, .17]); return { name, m }
  })
  // The controller above the gate shows what the sensor measured and what the rule decided.
  const board = document.createElement('canvas'); board.width = 640; board.height = 320
  const face = new T.CanvasTexture(board); face.colorSpace = T.SRGBColorSpace; face.anisotropy = 4; textures.push(face)
  const panel = new T.Group(); panel.position.set(SENSOR, 2.86, 0); scene.add(panel)
  put(panel, cube, dark, [0, 0, 0], [1.34, .72, .16]); put(panel, cube, steel, [0, -.42, 0], [.1, .16, .1])
  const glass = new T.MeshBasicMaterial({ map: face, toneMapped: false }); materials.push(glass)
  const plane = shape(new T.PlaneGeometry(1.26, .63))
  // The brand on both sides of the feeder, painted like a mark on real equipment.
  const mark = document.createElement('canvas'); mark.width = 512; mark.height = 160
  const stencil = new T.CanvasTexture(mark); stencil.colorSpace = T.SRGBColorSpace; stencil.anisotropy = 4; textures.push(stencil)
  const decal = new T.MeshStandardMaterial({ map: stencil, transparent: true, roughness: .7 }); materials.push(decal)
  const label = shape(new T.PlaneGeometry(.98, .306))
  for (const [z, turn] of [[.712, 0], [-.712, Math.PI]] as const) { const m = new T.Mesh(label, decal); m.position.set(0, 1.84, z); m.rotation.y = turn; m.receiveShadow = true; hood.add(m) }
  function sign() { const c = mark.getContext('2d')!; c.clearRect(0, 0, 512, 160); c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.font = '800 118px "BAGYT Head", sans-serif'; c.fillText('BAĞYT', 256, 126); stencil.needsUpdate = true }
  for (const [z, turn] of [[.085, 0], [-.085, Math.PI]] as const) { const m = new T.Mesh(plane, glass); m.position.z = z; m.rotation.y = turn; panel.add(m) }

  let limit = 80, ways: string | null = options.before ?? null, time = ways ? STILL : 0, running = false, powered = false, told = true, phase = 0, speed = 0
  let yaw = 0, goal = 0, near: LinePlace | null = null, visible = true, dirty = true, frameId = 0, lit: Lamp = ways ? 'red' : null, heard = 0, slow = -1, written = ''
  let hits: ReturnType<typeof impacts> = [], seenAs = (cm: number) => cm
  function write(big: string, rule: string, tone: string) {
    const next = big + rule + tone
    if (next === written) return
    written = next; dirty = true
    const c = board.getContext('2d')!; c.fillStyle = night; c.fillRect(0, 0, 640, 320)
    c.fillStyle = tone; c.fillRect(0, 0, 18, 320)
    c.fillStyle = '#ffffff'; c.font = '800 168px "BAGYT Head", sans-serif'; c.fillText(big, 52, 168)
    c.fillStyle = tone; c.font = '700 74px "BAGYT Text", sans-serif'; c.fillText(rule, 54, 272); face.needsUpdate = true
  }
  const blank = () => write(limit + ' см', options.limitWord ?? '', '#a9b8c4')
  const boxes = QUEUE.map((cm, i) => {
    const s = sideOf(cm), f = visual({ id: 'b' + i, kind: 'box', size: [s, s, s], color: cm >= BIG ? wood : paleWood, roughness: .82, metalness: 0 } as SpatialNode)
    f.root.visible = false; scene.add(f.root); return f.root
  })
  function show() {
    boxes.forEach((root, i) => {
      const p = ways ? poseAt(ways, i, time) : null
      root.visible = !!p
      if (p) { root.position.set(p.x, p.y, p.z); root.quaternion.set(p.qx, p.qy, p.qz, p.qw) }
    })
  }
  function start(next: string | null) {
    ways = next; time = 0; heard = 0; running = powered = !!next; told = !next; lit = next ? 'green' : 'amber'; blank()
    hits = next ? impacts(next) : []; slow = options.cinema && next ? QUEUE.findIndex((cm, i) => (cm >= BIG) !== (next[i] === 'A')) : -1
    const sound = hooks.sound?.(); sound?.relay(); sound?.belt(!!next); dirty = true
  }
  function step(dt: number) {
    speed = powered ? Math.min(1, speed + dt * 5) : Math.max(0, speed - dt * 2.4); phase += dt * speed * 2.3
    if (speed > 0) { for (const b of belts) b.animate?.(phase, true); fan.rotation.z = phase * 5 }
    if (!running || !ways) return
    const before = time, now = ways
    time += dt
    sensor.animate?.(phase, QUEUE.some((_, i) => time > sensedAt(i) - .16 && time < sensedAt(i) + .22))
    QUEUE.forEach((cm, i) => {
      if (before >= sensedAt(i) || time < sensedAt(i)) return
      const way = now[i], read = seenAs(cm), over = read > limit
      write(read + ' см', `${over ? '>' : '≤'} ${limit}`, way === 'C' ? '#f0b9b3' : over ? '#5fd3a8' : '#f0a04b')
      if (way === 'A' || way === 'B') hooks.onSense?.(cm, way)
      hooks.sound?.()?.sense()
    })
    const turning = QUEUE.filter((_, i) => time > sensedAt(i) + .85).length - 1, way = now[turning], aside = way === 'A' ? 1 : way === 'B' ? -1 : 0
    for (const w of wheels) w.rotation.y += (aside * Math.PI / 2 - w.rotation.y) * Math.min(1, dt * 9)
    for (; hits[heard] && hits[heard]!.time <= time; heard++) hooks.sound?.()?.land(hits[heard]!.force)
    if (!told && time >= LANDED) {
      told = true; powered = false
      const result = verdict(limit), ok = verdict(limit).hint === null && now === waysFor(limit)
      lit = ok ? 'green' : 'red'; const sound = hooks.sound?.(); sound?.belt(false); sound?.done(ok); hooks.onDone?.(result)
    }
    if (time >= STILL) running = false
  }

  const eye = new T.Vector3(), aim = new T.Vector3(), eyeGoal = new T.Vector3(), aimGoal = new T.Vector3(), spot = new T.Vector3(), lean = new T.Vector3(-3.6, 3.6, 6.2)
  let placed = false
  function camera(dt: number) {
    const tall = cam.aspect < 1.4
    yaw += (goal - yaw) * Math.min(1, dt * 8)
    // A phone held upright looks along the line: the trays are close, the feeder is far away.
    const turn = (tall ? .98 : -.4) + yaw, d = tall ? 14.2 * Math.max(1, .8 / cam.aspect) : 15.4 * Math.max(1, 1.5 / cam.aspect)
    aimGoal.set(tall ? .55 : -.45, tall ? .75 : .85, 0)
    eyeGoal.set(aimGoal.x + Math.sin(turn) * d * .81, d * (tall ? .6 : .56), Math.cos(turn) * d * .81)
    if (near) { spot.set(...places[near]); eyeGoal.sub(aimGoal).multiplyScalar(.48).add(spot); aimGoal.copy(spot) } else if (slow >= 0 && running) {
      const t0 = sensedAt(slow) + .5, k = T.MathUtils.smoothstep(time, t0, t0 + .8) * (1 - T.MathUtils.smoothstep(time, t0 + 2.3, t0 + 3.3))
      if (k > 0) { spot.set(SORT, .7, ways![slow] === 'A' ? -1.6 : 1.6); aimGoal.lerp(spot, k); eyeGoal.lerp(spot.add(lean), k) }
    }
    const follow = placed ? Math.min(1, dt * 4.5) : 1; placed = true
    eye.lerp(eyeGoal, follow); aim.lerp(aimGoal, follow); cam.position.copy(eye); cam.lookAt(aim); cam.updateMatrixWorld()
    return eye.distanceTo(eyeGoal) + aim.distanceTo(aimGoal) > .004 || Math.abs(goal - yaw) > .002
  }
  const pin = new T.Vector3()
  function report() {
    if (!hooks.onPlaces) return
    const { clientWidth: w, clientHeight: h } = canvas
    hooks.onPlaces(linePlaces.map(place => { pin.set(...places[place]).project(cam); return { place, x: (pin.x + 1) / 2 * w, y: (1 - pin.y) / 2 * h } }))
  }
  function size() {
    const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return
    gl.setPixelRatio(Math.min(small ? 1.75 : 2, devicePixelRatio || 1)); gl.setSize(r.width, r.height, false)
    cam.aspect = r.width / r.height; cam.updateProjectionMatrix(); placed = false; dirty = true
  }
  let last = 0
  const loop = (now: number) => {
    frameId = requestAnimationFrame(loop); const passed = Math.min(.5, (now - last) / 1000); last = now
    if (!visible) return
    const blink = Math.floor(now / 520) % 2 === 0
    for (const { name, m } of lamps) {
      const want = lit !== name ? 0 : name === 'green' ? 1.5 : blink ? 1.7 : .12
      if (m.emissiveIntensity !== want) { m.emissiveIntensity = want; dirty = true }
    }
    if (!running && speed <= 0 && !dirty) return
    // Slower only around the first mistake, and only on the big screen.
    const wrongAt = slow >= 0 ? sensedAt(slow) + 1.25 : Infinity, pace = running && time > wrongAt && time < wrongAt + .75 ? .4 : 1
    // A slow computer draws fewer frames, but the belt keeps its real speed; short steps never skip the sensor.
    for (let left = passed * pace; left > 0; left -= .05) step(Math.min(.05, left))
    show(); dirty = camera(Math.max(passed, 1 / 120)); gl.render(scene, cam); report()
  }
  const resized = new ResizeObserver(size), seen = new IntersectionObserver(e => { visible = e[e.length - 1]!.isIntersecting; dirty = true })
  resized.observe(canvas); seen.observe(canvas)
  let grab: number | null = null
  const down = (e: PointerEvent) => { grab = e.clientX; canvas.setPointerCapture(e.pointerId) }
  const move = (e: PointerEvent) => { if (grab === null) return; goal = Math.max(-.85, Math.min(.85, goal - (e.clientX - grab) * .006)); grab = e.clientX; dirty = true }
  const up = () => { grab = null }
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
  sign(); blank(); size(); frameId = requestAnimationFrame(loop)
  // The display is drawn once more when the brand font has arrived.
  void document.fonts?.ready.then(() => { sign(); dirty = true; if (!running) { written = ''; blank() } })
  return {
    run(next) { if (running && !told) return; limit = next; seenAs = cm => cm; start(waysFor(next)) },
    tell(next) { if ((running && !told) || limit === next) return; limit = next; blank() },
    play(next, rule, seen) { limit = rule ?? limit; seenAs = seen ?? (cm => cm); start(next) },
    rest(next, rule) { limit = rule ?? limit; ways = next; time = STILL; running = powered = false; told = true; lit = next === waysFor(limit) && verdict(limit).hint === null ? 'green' : 'red'; blank(); dirty = true },
    look(place) { near = place; dirty = true },
    lamp(colour) { lit = colour; dirty = true },
    dispose() {
      cancelAnimationFrame(frameId); resized.disconnect(); seen.disconnect(); hooks.sound?.()?.belt(false)
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up)
      for (const root of boxes) disposeFeature(root); for (const f of features) disposeFeature(f.root)
      for (const x of [...materials, ...geometries, ...textures]) x.dispose()
      gl.dispose()
    },
  }
}
