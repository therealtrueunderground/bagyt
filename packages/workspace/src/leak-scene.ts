// The server as an archive: a clerk who does literally what is written, a wall of drawers, a notice board, a crate and a safe.
import * as T from 'three'
import { makeStage, v3, type Move } from './shift-stage'
import type { ShiftSound } from './shift-sound'
import type { Spot } from './leak-model'

export type LeakScene = { focus: (spot: Spot | null) => void; attempt: (spot: Spot, holds: boolean, then: () => void) => void; mend: (spot: Spot) => void; open: (leaks: readonly Spot[], then: () => void) => void; dispose: () => void }
const COLS = 12, ROWS = 5, W = .82, H = .62, LEFT = -(COLS - 1) / 2 * W, WALL = -2.2
/** Where the eye goes: position and target. */
const views: Record<Spot | 'all', readonly [readonly [number, number, number], readonly [number, number, number]]> = {
  all: [[0, 3.3, 10.8], [0, 2.05, -1]], marks: [[.5, 2.9, 7.2], [-.5, 1.75, -1.4]], search: [[0, 3.3, 9.6], [0, 1.9, -1.6]], note: [[4.3, 2.7, 6.2], [5.4, 2.1, -1.5]], pack: [[3.1, 2.7, 6.6], [3.1, .7, .6]], pass: [[-4.4, 2.6, 6], [-5.5, 1.5, -1.3]],
}

export function leakScene(canvas: HTMLCanvasElement, calm: boolean, sound: () => ShiftSound | null): LeakScene {
  let wide = 1
  const at = { p: v3(...views.all[0]), l: v3(...views.all[1]) }
  const place = () => { const back = Math.max(1, 1.45 / wide); s.cam.position.set(at.l.x + (at.p.x - at.l.x) * back, at.l.y + (at.p.y - at.l.y) * back, at.l.z + (at.p.z - at.l.z) * back); s.cam.lookAt(at.l) }
  const s = makeStage(canvas, { calm, shine: .3, fov: 34, exposure: 1.1, fit: (_, aspect) => { wide = aspect; if (ready) place() } })
  let ready = false
  const { scene, paint, put, keep, drawn } = s
  scene.background = new T.Color('#1d2b3d'); scene.fog = new T.Fog('#1d2b3d', 14, 30)
  scene.add(new T.HemisphereLight('#cfe0f5', '#54483c', 1.15)); s.sun('#ffe9c9', 2.1, [-4, 9, 7], 9); const desk = new T.PointLight('#ffcf8a', 22, 9, 1.8); desk.position.set(-1.6, 3.4, 1.6); scene.add(desk); const alarm = new T.PointLight('#ff2d1c', 0, 18, 1.4); alarm.position.set(0, 4.6, 1.4); scene.add(alarm)

  const wood = paint('#9a6b3f', .65), dark = paint('#5d3f26', .7), wall = paint('#35506b', .95), steel = paint('#aeb9c4', .35, .8), brass = paint('#cf9f45', .35, .75), ink = paint('#1b2430', .6), cream = paint('#f3ead6', .85)
  put(scene, new T.PlaneGeometry(34, 20), paint('#7c6a57', .8), 0, 0, 2).rotation.x = -Math.PI / 2; put(scene, new T.PlaneGeometry(34, 12), wall, 0, 5, WALL - .9); put(scene, new T.BoxGeometry(34, .18, .1), dark, 0, .09, WALL - .84)
  const tiles = put(scene, new T.PlaneGeometry(13, 7), keep(new T.MeshStandardMaterial({ roughness: .9, map: drawn(1024, 512, c => { c.fillStyle = '#7a3e35'; c.fillRect(0, 0, 1024, 512); c.strokeStyle = '#d9b777'; c.lineWidth = 10; c.strokeRect(26, 26, 972, 460); c.lineWidth = 4; for (let i = 0; i < 9; i++) { const x = 102 + i * 102; c.beginPath(); c.moveTo(x, 200); c.quadraticCurveTo(x + 62, 206, x + 30, 256); c.quadraticCurveTo(x + 62, 306, x, 312); c.quadraticCurveTo(x - 62, 306, x - 30, 256); c.quadraticCurveTo(x - 62, 206, x, 200); c.stroke() } }) })), 0, .01, 2.2, false); tiles.rotation.x = -Math.PI / 2; tiles.receiveShadow = true

  /* The wall of drawers: three draw calls for sixty of them. */
  put(scene, new T.BoxGeometry(COLS * W + .3, ROWS * H + .34, .1), dark, 0, .5 + ROWS * H / 2, WALL - .82); for (const x of [-1, 1]) put(scene, new T.BoxGeometry(.14, ROWS * H + .5, .9), wood, x * (COLS * W / 2 + .1), .5 + ROWS * H / 2, WALL - .42)
  for (const y of [.3, .5 + ROWS * H + .13]) put(scene, new T.BoxGeometry(COLS * W + .5, .2, .98), wood, 0, y, WALL - .42)
  const count = COLS * ROWS, out = new Float32Array(count), goal = new Float32Array(count), dummy = new T.Object3D()
  const many = (g: T.BufferGeometry, m: T.Material) => { const x = new T.InstancedMesh(keep(g), m, count); x.castShadow = x.receiveShadow = true; scene.add(x); return x }
  const fronts = many(new T.BoxGeometry(W - .05, H - .05, .06), paint('#b98552', .6)), boxes = many(new T.BoxGeometry(W - .14, H - .2, .74), paint('#d9bd92', .8)), knobs = many(new T.SphereGeometry(.045, 12, 10), brass), tags = many(new T.PlaneGeometry(.36, .15), cream)
  const spotOf = (i: number) => [LEFT + i % COLS * W, .5 + H / 2 + (ROWS - 1 - Math.floor(i / COLS)) * H] as const
  function drawers() { for (let i = 0; i < count; i++) { const [x, y] = spotOf(i), z = WALL + out[i]!; for (const [m, dy, dz] of [[fronts, 0, 0], [boxes, -.04, -.39], [knobs, -.1, .06], [tags, .1, .032]] as const) { dummy.position.set(x, y + dy, z + dz); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix) } } for (const m of [fronts, boxes, knobs, tags]) { m.instanceMatrix.needsUpdate = true; m.boundingSphere = null } }
  drawers()

  /* Cards that fly out: a name, a photograph and lines, too small to read. */
  const PAPERS = s.small ? 70 : 150, sheet = drawn(128, 88, c => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 128, 88); c.fillStyle = '#c9d6e4'; c.fillRect(8, 10, 34, 42); c.fillStyle = '#7f95ad'; c.beginPath(); c.arc(25, 27, 9, 0, 7); c.fill(); c.fillRect(13, 38, 24, 14); c.fillStyle = '#2a3a4d'; c.fillRect(50, 12, 62, 8); c.fillStyle = '#96a5b5'; for (let i = 0; i < 5; i++) c.fillRect(50, 28 + i * 10, 66 - i * 7, 4); c.fillStyle = '#c0392b'; c.fillRect(8, 68, 30, 10) })
  const papers = new T.InstancedMesh(keep(new T.PlaneGeometry(.46, .32)), keep(new T.MeshStandardMaterial({ map: sheet, side: T.DoubleSide, roughness: .9 })), PAPERS); papers.castShadow = true; papers.frustumCulled = false; scene.add(papers)
  const fly = Array.from({ length: PAPERS }, () => ({ p: v3(0, -9, 0), v: v3(0, 0, 0), r: v3(0, 0, 0), q: v3(0, 0, 0), live: false })); let nextPaper = 0
  const lay = () => { fly.forEach((f, i) => { dummy.position.copy(f.p); dummy.rotation.set(f.r.x, f.r.y, f.r.z); dummy.updateMatrix(); papers.setMatrixAt(i, dummy.matrix) }); dummy.rotation.set(0, 0, 0); papers.instanceMatrix.needsUpdate = true }
  function toss(x: number, y: number, z: number, n: number, power = 1) { for (let k = 0; k < n; k++) { const f = fly[nextPaper++ % PAPERS]!, a = Math.random() * 6.28; f.p.set(x, y, z); f.v.set(Math.cos(a) * 1.6 * power, 1.5 + Math.random() * 2.6 * power, (1.4 + Math.random() * 3) * power); f.r.set(a, a * 2, a * 3); f.q.set(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 6 - 3); f.live = true } }
  function tidy() { for (const f of fly) { f.p.y = -9; f.live = false } goal.fill(0); lay(); s.redraw() }
  lay()

  /* The counter and the clerk. */
  put(scene, new T.BoxGeometry(4.3, .14, 1), wood, -.4, 1.24, 1.7); put(scene, new T.BoxGeometry(4.1, 1.17, .8), dark, -.4, .585, 1.65); for (let i = 0; i < 5; i++) put(scene, new T.BoxGeometry(.66, .78, .04), wood, -2 + i * .8, .6, 2.07)
  const bell = put(scene, new T.SphereGeometry(.12, 20, 12, 0, 6.29, 0, Math.PI / 2), brass, 1.2, 1.33, 1.9); put(scene, new T.CylinderGeometry(.14, .15, .03, 20), ink, 1.2, 1.32, 1.9); bell.position.y = 1.34
  const clerk = new T.Group(); clerk.position.set(-1, 0, .5); clerk.scale.setScalar(1.3); scene.add(clerk)
  const shell = paint('#e9eef3', .4), teal = paint('#1c8a86', .5), rubber = paint('#20262e', .9); put(clerk, new T.CylinderGeometry(.34, .4, .22, 26), rubber, 0, .14, 0); put(clerk, new T.CylinderGeometry(.1, .1, .5, 14), steel, 0, .5, 0); const trunk = put(clerk, new T.CapsuleGeometry(.33, .5, 8, 24), shell, 0, 1.1, 0); trunk.scale.z = .8; put(clerk, new T.BoxGeometry(.4, .34, .05), teal, 0, 1.13, .27); for (let i = 0; i < 3; i++) put(clerk, new T.BoxGeometry(.26 - i * .05, .025, .01), cream, 0, 1.21 - i * .07, .3)
  const head = new T.Group(); head.position.set(0, 1.78, 0); clerk.add(head); put(head, new T.CylinderGeometry(.07, .08, .14, 12), steel, 0, -.2, 0); const skull = put(head, new T.CapsuleGeometry(.22, .3, 8, 20), shell); skull.rotation.z = Math.PI / 2; const visor = put(head, new T.CapsuleGeometry(.16, .28, 6, 18), ink, 0, 0, .1); visor.rotation.z = Math.PI / 2; visor.scale.z = .9
  const glow = keep(new T.MeshStandardMaterial({ color: '#0a1a20', emissive: '#5ff0e2', emissiveIntensity: 1.6 })), eyes = [-.11, .11].map(x => { const e = put(head, new T.CapsuleGeometry(.032, .05, 4, 10), glow, x, .01, .245, false); return e }); put(head, new T.CylinderGeometry(.012, .012, .2, 8), steel, .12, .3, 0); put(head, new T.SphereGeometry(.04, 12, 10), teal, .12, .42, 0)
  const cap = put(head, new T.CylinderGeometry(.3, .3, .02, 24, 1, false, -1.1, 2.2), keep(new T.MeshStandardMaterial({ color: '#2f9b6b', transparent: true, opacity: .75 })), 0, .12, .1); cap.rotation.x = .2
  const arms = [-1, 1].map(k => { const a = new T.Group(); a.position.set(k * .4, 1.38, 0); clerk.add(a); put(a, new T.SphereGeometry(.09, 14, 10), teal); put(a, new T.CapsuleGeometry(.05, .5, 4, 10), steel, 0, -.32, 0); put(a, new T.SphereGeometry(.085, 14, 10), shell, 0, -.66, 0); return a })
  const letter = put(scene, new T.BoxGeometry(.5, .32, .015), keep(new T.MeshStandardMaterial({ roughness: .9, map: drawn(128, 80, c => { c.fillStyle = '#fff6dc'; c.fillRect(0, 0, 128, 80); c.strokeStyle = '#c69a56'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(64, 46); c.lineTo(128, 0); c.stroke(); c.fillStyle = '#c0392b'; c.beginPath(); c.arc(64, 46, 9, 0, 7); c.fill() }) })), 0, -5, 0)

  /* The notice board, the crate and the safe. */
  const board = new T.Group(); board.position.set(6.4, 2.3, WALL - .72); scene.add(board); put(board, new T.BoxGeometry(2.3, 1.9, .1), wood); put(board, new T.BoxGeometry(2.06, 1.66, .04), paint('#b9824f', 1), 0, 0, .05)
  for (const [x, y, c, a] of [[-.68, .45, '#f7e9a8', .06], [.62, .5, '#cfe7f5', -.05], [-.7, -.4, '#f5d3cb', -.04]] as const) { const p = put(board, new T.PlaneGeometry(.52, .5), paint(c, .95), x, y, .08); p.rotation.z = a; put(board, new T.SphereGeometry(.03, 10, 8), paint('#c0392b', .4), x, y + .2, .1) }
  const poster = (button: boolean) => drawn(256, 192, c => { c.fillStyle = '#fffdf6'; c.fillRect(0, 0, 256, 192); if (button) { c.fillStyle = '#d7e4f3'; c.fillRect(0, 0, 256, 40); c.fillStyle = '#c0392b'; c.beginPath(); c.roundRect(28, 92, 200, 62, 14); c.fill(); c.fillStyle = '#fff'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(56 + i * 18, 123, 6, 0, 7); c.fill() } } else { c.fillStyle = '#51606f'; for (let i = 0; i < 5; i++) c.fillRect(24, 30 + i * 28, 200 - i % 2 * 46, 10) } })
  const plainMap = poster(false), trapMap = poster(true), notice = keep(new T.MeshStandardMaterial({ map: plainMap, roughness: .9, emissive: '#ff3a24', emissiveIntensity: 0 })), page = put(board, new T.PlaneGeometry(1.15, .86), notice, .4, -.28, .11)
  const glass = put(board, new T.BoxGeometry(1.3, 1, .03), keep(new T.MeshStandardMaterial({ color: '#bfe6ff', transparent: true, opacity: .28, roughness: .05 })), .4, -.28, .2, false); glass.visible = false
  const crate = new T.Group(); crate.position.set(3.35, 0, 1.6); crate.rotation.y = -.32; scene.add(crate); put(crate, new T.BoxGeometry(1.15, .84, .95), paint('#c39a63', .85), 0, .42, 0); for (const x of [-.5, .5]) put(crate, new T.BoxGeometry(.1, .9, 1), wood, x, .45, 0); const lid = new T.Group(); lid.position.set(0, .87, -.48); crate.add(lid); put(lid, new T.BoxGeometry(1.2, .07, 1), wood, 0, .035, .48)
  const seal = put(crate, new T.CylinderGeometry(.15, .15, .03, 24), paint('#2f9b6b', .5), 0, .52, .49); seal.rotation.x = Math.PI / 2; seal.visible = false
  const worm = [0, 1, 2].map(k => { const curve = new T.CatmullRomCurve3([v3(3.3 + k * .12, .8, 1.5), v3(3.1 + k * .25, 1.8 + k * .15, 1.2), v3(2.4 - k * .4, 1.35 + k * .4, -.3), v3(1.8 - k * 1.5, .9 + k * .8, WALL + .1)]), m = put(scene, new T.TubeGeometry(curve, 48, .05, 10), paint('#1a1f27', .5)); m.geometry.setDrawRange(0, 0); return { m, all: m.geometry.index!.count, tip: put(scene, new T.SphereGeometry(.075, 14, 10), keep(new T.MeshStandardMaterial({ color: '#240806', emissive: '#ff3b26', emissiveIntensity: 2 })), 0, -5, 0), curve } })
  const reach = (e: number) => { for (const x of worm) { x.m.geometry.setDrawRange(0, Math.floor(x.all * e / 60) * 60); if (e > .01) x.tip.position.copy(x.curve.getPoint(e)); else x.tip.position.y = -5 } }
  const safe = new T.Group(); safe.position.set(-6.3, .15, WALL + .1); safe.rotation.y = .28; scene.add(safe); const body = paint('#3b4b5e', .45, .5); put(safe, new T.BoxGeometry(1.7, 2.1, .1), body, 0, 1.05, -.6); for (const [w, h, x, y] of [[.1, 2.1, -.8, 1.05], [.1, 2.1, .8, 1.05], [1.7, .1, 0, .05], [1.7, .1, 0, 2.05], [1.5, .05, 0, 1.05]] as const) put(safe, new T.BoxGeometry(w, h, 1.2), body, x, y, 0)
  const door = new T.Group(); door.position.set(-.85, 1.05, .62); safe.add(door); put(door, new T.BoxGeometry(1.7, 2.1, .12), body, .85, 0, 0); const wheel = put(door, new T.TorusGeometry(.2, .028, 10, 30), steel, .95, 0, .13); for (const a of [0, 1.05, 2.1]) { const h = put(door, new T.CylinderGeometry(.018, .018, .4, 8), steel, .95, 0, .13); h.rotation.z = a }
  const keys = new T.Group(), prints = new T.Group(); safe.add(keys, prints)
  for (let i = 0; i < 8; i++) { const x = -.54 + i % 4 * .36, y = 1.72 - Math.floor(i / 4) * .95; const k = put(keys, new T.TorusGeometry(.07, .02, 8, 18), brass, x, y, .1); k.castShadow = false; put(keys, new T.BoxGeometry(.03, .26, .03), brass, x, y - .19, .1); put(keys, new T.BoxGeometry(.09, .03, .03), brass, x + .04, y - .29, .1); put(prints, new T.BoxGeometry(.26, .34, .04), cream, x, y - .12, .1); for (const q of [.035, .065, .095]) put(prints, new T.TorusGeometry(q, .007, 6, 20, 5), ink, x, y - .12, .125, false).rotation.z = i }
  keys.visible = false

  /* The barrier in front of the drawers: it comes down when the server asks who is there. */
  const gate = new T.Group(); gate.position.set(-2.4, 1.32, 1.2); scene.add(gate); put(scene, new T.CylinderGeometry(.06, .08, .3, 14), steel, -2.4, 1.45, 1.2); const arm = new T.Group(); arm.position.y = .28; gate.add(arm); const band = drawn(256, 16, c => { for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#fff' : '#d0402e'; c.fillRect(i * 16, 0, 16, 16) } }); put(arm, new T.BoxGeometry(3, .09, .07), keep(new T.MeshStandardMaterial({ map: band, roughness: .5 })), 1.5, 0, 0); arm.rotation.z = Math.PI / 2

  for (const x of [-3.4, 0, 3.4]) { put(scene, new T.CylinderGeometry(.015, .015, 3, 6), ink, x, 6.3, .2); put(scene, new T.CylinderGeometry(.1, .52, .34, 28, 1, true), keep(new T.MeshStandardMaterial({ color: '#1f6b57', roughness: .4, side: T.DoubleSide })), x, 4.75, .2); put(scene, new T.SphereGeometry(.13, 16, 12), keep(new T.MeshStandardMaterial({ color: '#fff2cf', emissive: '#ffd58a', emissiveIntensity: 2.2 })), x, 4.62, .2, false) }
  const sparks = s.sparks(120, '#7dfcd8', .16, 1.5); let red = 0, phase = 0, wait = 0
  s.each(dt => {
    phase += dt; let live = false
    for (let i = 0; i < count; i++) { const d = goal[i]! - out[i]!; if (Math.abs(d) > .002) { out[i]! += d * Math.min(1, dt * 11); live = true } } if (live) drawers()
    let papersLive = false; for (const f of fly) { if (!f.live) continue; papersLive = true; f.v.y -= 5.2 * dt; f.v.multiplyScalar(1 - dt * .9); f.p.addScaledVector(f.v, dt); f.r.addScaledVector(f.q, dt); if (f.p.y < .03) { f.p.y = .03 + Math.random() * .02; f.r.set(-Math.PI / 2, 0, f.r.z); f.live = false } } if (papersLive) lay()
    alarm.intensity = red ? red * (32 + 26 * Math.sin(phase * 9)) : 0; const shine = sparks.step(dt)
    if (!calm && !s.busy && (wait += dt) > .05) { wait = 0; head.rotation.z = Math.sin(phase * .8) * .035; clerk.position.y = Math.sin(phase * 1.6) * .012; const blink = phase % 3.4 < .12 ? .15 : 1; for (const e of eyes) e.scale.y = blink; live = true }
    return live || papersLive || shine || red > 0
  })
  function look(to: Spot | 'all', time = .8): Move { let a = at.p.clone(), l = at.l.clone(); const [p, q] = views[to].map(x => v3(...x)) as [T.Vector3, T.Vector3]; return { time, start: () => { a = at.p.clone(); l = at.l.clone() }, step: e => { at.p.lerpVectors(a, p, e); at.l.lerpVectors(l, q, e); place() } } }
  const calmDown = () => { red = 0; glow.emissive.set('#5ff0e2'); tidy(); reach(0); arm.rotation.z = Math.PI / 2; notice.map = plainMap; notice.emissiveIntensity = 0; page.scale.setScalar(1); letter.position.y = -5; lid.rotation.x = 0; door.rotation.y = 0; keys.visible = false; prints.visible = true; clerk.position.set(-1, 0, .5); clerk.rotation.y = 0; arms.forEach(a => a.rotation.set(0, 0, 0)) }
  const fail = () => { red = 1; glow.emissive.set('#ff6a4d'); sound()?.alarm(); s.jolt(.05) }, pass = (x: number, y: number, z: number) => { sound()?.good(); sparks.throw(40, v3(x, y, z), v3(0, 1.4, .6), 1.8, .8) }
  const send = (): Move => ({ time: .75, start: () => sound()?.tap(), step: e => { letter.position.set(-.2 - .8 * e, 3.4 - 1.9 * e + Math.sin(e * Math.PI) * .4, 6 - 4.6 * e); letter.rotation.set(-.7 * e, e * 6.28, 0) }, done: () => sound()?.tick() })
  const DRAWER = 29, [dx, dy] = spotOf(DRAWER)
  ready = true; s.begin(); place()

  const scenes: Record<Spot, (ok: boolean) => Move[]> = {
    marks: ok => [send(), ok ? { time: .45, start: () => { arm.rotation.z = Math.PI / 2 }, step: e => { arm.rotation.z = Math.PI / 2 * (1 - e); head.rotation.y = Math.sin(e * 9) * .25 }, done: () => { sound()?.clang(.3); pass(-.4, 1.8, 1.3) } } : { time: .9, step: e => { clerk.position.set(-1 + (dx + .5 + 1) * e, 0, .5 - 1.5 * e); clerk.rotation.y = Math.PI * Math.min(1, e * 1.6); letter.position.set(clerk.position.x, 1.5, clerk.position.z + .3); arms[1]!.rotation.x = -1.4 * e } },
      ...(ok ? [{ time: .7, step: (e: number) => { letter.position.set(-1 + e, 1.5 + e * 1.4, 1.4 + e * 5); letter.rotation.z = e * 5 } }] : [{ time: .35, start: () => { goal[DRAWER] = .62; sound()?.thud(.4) } }, { time: .9, start: () => { fail(); toss(dx, dy + .3, WALL + .7, 5, .8) }, step: (e: number) => { letter.position.y = -5; clerk.rotation.y = Math.PI * (1 - e) } }])],
    search: ok => [send(), ok ? { time: .8, step: e => { goal.fill(0); const i = Math.floor(e * (COLS - .01)); for (let r = 0; r < ROWS; r++) goal[r * COLS + i] = .12; head.rotation.y = -.5 + e }, done: () => { goal.fill(0); letter.position.y = -5; pass(-1, 2.2, .8) } } : { time: 1.1, start: () => fail(), step: e => { letter.position.y = -5; for (let i = 0; i < count; i++) if (!goal[i] && (i % COLS + Math.floor(i / COLS)) / (COLS + ROWS - 2) <= e) { goal[i] = .45 + (i * 7 % 5) * .06; const [x, y] = spotOf(i); toss(x, y + .25, WALL + .6, s.small ? 1 : 2, 1.1); if (i % 5 === 0) sound()?.thud(.25) } arms.forEach((a, k) => { a.rotation.x = -2.6 * e; a.rotation.z = (k ? 1 : -1) * .3 * e }) } }, { time: ok ? .2 : 1.3 }],
    note: ok => [{ time: .5, start: () => sound()?.tap(), step: e => page.scale.setScalar(1.7 - .7 * e), done: () => sound()?.tick() }, { time: .7, start: () => { if (ok) pass(6.8, 2.1, WALL + .2); else { notice.map = trapMap; fail() } }, step: e => { if (!ok) { notice.emissiveIntensity = .25 * e; page.scale.setScalar(1 + .22 * Math.sin(e * Math.PI)) } } }, { time: ok ? .2 : .8 }],
    pack: ok => [{ time: .6, start: () => sound()?.thud(.3), step: e => { lid.rotation.x = -1.9 * e } }, ok ? { time: .5, start: () => pass(3.35, 1.1, 1.7) } : { time: 1.3, start: () => fail(), step: e => { reach(e); if (e > .9) for (const i of [19, 32, 47]) goal[i] = .4 }, done: () => toss(1, 2, WALL + .7, 6, .8) }, { time: .3 }],
    pass: ok => [{ time: .5, start: () => sound()?.tick(), step: e => { wheel.rotation.z = -e * 5 } }, { time: .8, start: () => { keys.visible = !ok; prints.visible = ok; sound()?.clang(.25) }, step: e => { door.rotation.y = -1.95 * e } }, { time: .6, start: () => ok ? pass(-6, 1.6, WALL + 1) : fail() }, { time: .3 }],
  }
  return {
    focus(spot) { calmDown(); s.play([look(spot ?? 'all')]) },
    attempt(spot, ok, then) { calmDown(); s.play([look(spot, .5), ...scenes[spot](ok), { time: .05, done: then }]) },
    mend(spot) { calmDown(); if (spot === 'note') glass.visible = true; if (spot === 'pack') seal.visible = true; sound()?.clang(.4); const [x, y, z] = views[spot][1]; sparks.throw(26, v3(x, y, z + 1), v3(0, 1, .5), 1.6, .6); s.redraw() },
    open(leaks, then) {
      calmDown()
      s.play([look('all', .6), ...(leaks.length ? leaks.slice(0, 2).flatMap(l => [look(l, .5), ...scenes[l](false)]).concat([{ time: .6, start: () => sound()?.bad() }]) : [0, 1, 2, 3].map((k): Move => ({ time: .45, start: () => { goal.fill(0); goal[k * 13 + 3] = .5; sound()?.tick(); sparks.throw(14, v3(...spotOf(k * 13 + 3), WALL + .6), v3(0, .8, .8), 1, .6) } })).concat([{ time: .7, start: () => { goal.fill(0); sound()?.win() }, step: e => { arms.forEach(a => { a.rotation.x = -2.7 * Math.sin(e * Math.PI) }) } }])), { time: .1, done: then }])
    },
    dispose() { s.dispose() },
  }
}
