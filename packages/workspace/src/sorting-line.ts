// Interactive sorting line for the home page. Uses the engineering lab's own part visuals.
import * as T from 'three'
import {disposeFeature, visual, type Feature} from './spatial-visuals'
import type {SpatialNode} from './spatial-envelope'
import {BIG, QUEUE, trayFor, verdict, type Verdict} from './home-puzzles'

const START = -4.4, SENSOR = -.7, SORT = 2.4, TOP = .97, SPEED = 2.3, GAP = .95
type Part = 'source' | 'conveyor' | 'sensor' | 'sorter' | 'trays'
const wood = '#c08a52', paleWood = '#dcb27c'
type Hooks = {
  onSense?: (cm: number, tray: 'A' | 'B') => void
  onDone?: (result: Verdict) => void
}
export type SortingLine = {run: (threshold: number) => void; dispose: () => void}

/** Throws when WebGL is unavailable; the caller then settles the puzzle without a scene. */
export function sortingLine(canvas: HTMLCanvasElement, hooks: Hooks): SortingLine {
  const gl = new T.WebGLRenderer({canvas, antialias: true, alpha: true})
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.VSMShadowMap; gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.25
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, .1, 80)
  scene.add(new T.HemisphereLight('#ffffff', '#b9c6cf', 1.7))
  const sun = new T.DirectionalLight('#fff4e2', 2.6); sun.position.set(-4, 9, 5); sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 9; sun.shadow.normalBias = .03; sun.shadow.bias = -.0004
  Object.assign(sun.shadow.camera, {left: -8, right: 8, top: 7, bottom: -7, near: 1, far: 24}); scene.add(sun)
  const floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({opacity: .2})); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor)
  const extras: T.Mesh[] = [floor]

  const features: Feature[] = []
  const add = (part: Part, kind: SpatialNode['kind'], size: SpatialNode['size'], pos: SpatialNode['position'], color: string) => {
    const f = visual({id: part, kind, size, color, roughness: .55, metalness: .12} as SpatialNode)
    f.root.position.set(...pos); scene.add(f.root); features.push(f); return f
  }
  add('source', 'source', [1.1, .5, 1.16], [START, .74, 0], '#1f6fd1')
  const belts = [add('conveyor', 'conveyor', [2.9, .34, 1.16], [-2.35, .8, 0], '#375467'), add('conveyor', 'conveyor', [2.9, .34, 1.16], [.55, .8, 0], '#375467')]
  const sensor = add('sensor', 'sensor', [.6, 1.25, 1.36], [SENSOR, 1.5, 0], '#1f5fb8')
  const plate = add('sorter', 'sorter', [.86, .3, 1.16], [SORT, .82, 0], '#4a5d6b')
  add('trays', 'bin', [1.7, .75, 1.5], [SORT, .38, -2.35], '#147a59')
  add('trays', 'bin', [1.7, .75, 1.5], [SORT, .38, 2.35], '#c9730f')
  for (const x of [-3.5, -1.2, -.6, 1.7]) for (const z of [-.42, .42]) add('conveyor', 'support', [.16, .64, .16], [x, .32, z], '#708390')
  for (const [z, c] of [[-1, '#1b9069'], [1, '#e08a1e']] as const) {
    const ramp = new T.Mesh(new T.BoxGeometry(.86, .06, 1.15), new T.MeshStandardMaterial({color: c, roughness: .5}))
    ramp.position.set(SORT, .84, z * 1.1); ramp.rotation.x = z * .2; ramp.castShadow = ramp.receiveShadow = true; scene.add(ramp); extras.push(ramp)
  }

  let threshold = 80, running = false, phase = 0, yaw = -.42, goal = -.42, visible = true, dirty = true, frame = 0
  const lookX = -.6, dist = 15
  type Box = {cm: number; f: Feature; at: number; tray: 'A' | 'B' | null; settled: boolean; slot: number}
  let boxes: Box[] = []
  const clear = () => { for (const q of boxes) { scene.remove(q.f.root); disposeFeature(q.f.root) } boxes = [] }
  const spawn = () => {
    clear()
    boxes = QUEUE.map((cm, i) => {
      const s = cm / 100 * .95, f = visual({id: 'b' + i, kind: 'box', size: [s, s, s], color: cm >= BIG ? wood : paleWood, roughness: .8, metalness: 0} as SpatialNode)
      scene.add(f.root); return {cm, f, at: -i * GAP, tray: null, settled: false, slot: 0}
    }); place()
  }
  const place = () => {
    const travel = (SORT - START) / SPEED
    for (const q of boxes) {
      const s = q.cm / 100 * .95, u = q.at
      q.f.root.visible = u >= 0
      if (u < travel) { q.f.root.position.set(START + Math.max(0, u) * SPEED, TOP + s / 2 + .02, 0); q.f.root.rotation.set(0, 0, 0); continue }
      const k = Math.min(1, (u - travel) / .75), z = q.tray === 'A' ? -1 : 1, e = k * k * (3 - 2 * k)
      const sx = SORT + ((q.slot % 3) - 1) * .5, sz = z * (2.12 + Math.floor(q.slot / 3) * .55), y0 = TOP + s / 2, y1 = .16 + s / 2
      q.f.root.position.set(SORT + (sx - SORT) * e, k < .62 ? y0 - k * .28 : y0 - .174 - (y0 - .174 - y1) * ((k - .62) / .38) ** 2, sz * e)
      q.f.root.rotation.y = z * e * .35
    }
  }
  const step = (dt: number) => {
    if (!running) return
    phase += dt * SPEED
    const pass = (SENSOR - START) / SPEED, travel = (SORT - START) / SPEED
    let sensing = false
    for (const q of boxes) {
      q.at += dt
      if (q.at > pass - .15 && q.at < pass + .22) sensing = true
      if (!q.tray && q.at >= pass) { q.tray = trayFor(q.cm, threshold); hooks.onSense?.(q.cm, q.tray); q.slot = boxes.filter(o => o !== q && o.tray === q.tray).length }
      if (!q.settled && q.at >= travel + .75) q.settled = true
    }
    sensor.animate?.(phase, sensing); for (const belt of belts) belt.animate?.(phase, true); plate.animate?.(phase, true)
    if (boxes.every(q => q.settled)) { running = false; hooks.onDone?.(verdict(threshold)) }
  }
  const size = () => {
    const r = canvas.getBoundingClientRect(); if (!r.width) return
    gl.setPixelRatio(Math.min(2, devicePixelRatio || 1)); gl.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; dirty = true
  }
  const camera = () => {
    const d = dist * Math.max(1, 1.5 / cam.aspect)
    cam.position.set(lookX + Math.sin(yaw) * d * .8, d * .6, Math.cos(yaw) * d * .8); cam.lookAt(lookX, .3, 0)
    cam.updateProjectionMatrix()
  }
  let last = 0
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop); const passed = Math.min(.5, (now - last) / 1000); last = now
    if (!visible) return
    const moving = Math.abs(goal - yaw) > .002
    if (!running && !moving && !dirty) return
    yaw += (goal - yaw) * .12
    // A slow computer draws fewer frames, but the belt keeps its real speed; short steps never skip the sensor.
    for (let left = passed; left > 0; left -= .05) step(Math.min(.05, left))
    place(); camera(); gl.render(scene, cam); dirty = false
  }
  const resized = new ResizeObserver(size), seen = new IntersectionObserver(e => { visible = e[0]!.isIntersecting; dirty = true })
  resized.observe(canvas); seen.observe(canvas)
  let grab: number | null = null
  const down = (e: PointerEvent) => { grab = e.clientX; canvas.setPointerCapture(e.pointerId) }
  const move = (e: PointerEvent) => {
    if (grab === null) return
    goal = Math.max(-1.25, Math.min(1.05, goal - (e.clientX - grab) * .006)); grab = e.clientX
  }
  const up = () => { grab = null }
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
  spawn(); size(); frame = requestAnimationFrame(loop)
  return {
    run(next) { if (running) return; threshold = next; spawn(); running = true },
    dispose() {
      cancelAnimationFrame(frame); resized.disconnect(); seen.disconnect()
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up)
      clear(); for (const f of features) disposeFeature(f.root)
      for (const mesh of extras) { mesh.geometry.dispose(); (mesh.material as T.Material).dispose() }
      gl.dispose()
    },
  }
}
