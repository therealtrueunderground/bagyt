// The ring on a table in a sports hall: two robots, two operators in safety glasses and those who came to watch. One unit is ten centimetres.
import * as T from 'three'
import { makeStage, person, v3, type Move } from './shift-stage'
import type { ShiftSound } from './shift-sound'
import { RING, RULES, type Bout, type Pose, type Setup, type Surface } from './sumo-model'

export type SumoScene = {
  fit: (setup: Setup) => void
  /** Puts the nose of our robot over a surface and lights the sensor. */
  look: (surface: Surface, then: () => void) => void
  /** Five still seconds, the bout and its end. `at` gets the moment of the bout for the chart. */
  fight: (bout: Bout, hooks: { count: (n: number) => void; at: (t: number) => void; then: () => void }) => void
  rest: () => void
  dispose: () => void
}
const U = 10, R = RING.radius * U, LINE = RING.line * U, TOP = 0, TABLE = -RING.height * U
/** Where the plates of the load stand on the robot. */
const RACK = { nose: [.3, .3], wheels: [-.1, .66], tail: [-.4, .66] } as const

export function sumoScene(canvas: HTMLCanvasElement, calm: boolean, sound: () => ShiftSound | null): SumoScene {
  const s = makeStage(canvas, { calm, shine: .45, fov: 30, exposure: 1.12, fit: (cam, aspect) => { const half = Math.tan(cam.fov * Math.PI / 360), far = Math.max(4.55 / (half * aspect), 4.6 / half); home.set(0, .47 * far + .6, .885 * far - .4); cam.position.copy(home) } })
  const home = v3(0, 9, 14), aim = v3(0, .75, -.5), { scene, cam, paint, put, keep, drawn, bar } = s

  /* The hall: tall windows, wall bars and a warm floor far behind. */
  scene.background = drawn(1024, 768, c => {
    const g = c.createLinearGradient(0, 0, 0, 768); g.addColorStop(0, '#2d3f57'); g.addColorStop(.55, '#4d617a'); g.addColorStop(1, '#8a7259'); c.fillStyle = g; c.fillRect(0, 0, 1024, 768); c.filter = 'blur(9px)'
    for (let i = 0; i < 4; i++) { const x = 60 + i * 250, w = c.createLinearGradient(0, 20, 0, 330); w.addColorStop(0, '#cfe3f2'); w.addColorStop(1, '#8fb0cb'); c.fillStyle = w; c.fillRect(x, 10, 150, 300); c.fillStyle = '#4d617a'; c.fillRect(x + 71, 10, 8, 300); c.fillRect(x, 150, 150, 8) }
    c.strokeStyle = '#b98a55'; c.lineWidth = 7; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(225, 150 + i * 28); c.lineTo(300, 150 + i * 28); c.moveTo(725, 150 + i * 28); c.lineTo(800, 150 + i * 28); c.stroke() }
    c.fillStyle = '#a77d4f'; c.fillRect(0, 560, 1024, 208)
  })
  scene.add(new T.HemisphereLight('#dbe8f7', '#6d5a48', 1.35)); s.sun('#fff1dc', 2.6, [-5, 13, 7], 7.5); const spot = new T.SpotLight('#ffffff', 260, 40, .42, .55, 1.6); spot.position.set(3, 14, 3); scene.add(spot, spot.target)

  /* The table and the ring: matt black, a white line of 25 mm and two dull strips in the middle. */
  put(scene, new T.BoxGeometry(11.6, .3, 10), paint('#c8b08a', .7), 0, TABLE - .15, 0); put(scene, new T.BoxGeometry(11.7, .34, .16), paint('#8f6b43', .7), 0, TABLE - .17, 5.02)
  const mat = document.createElement('canvas'); mat.width = mat.height = 1024; const ink = mat.getContext('2d')!, map = keep(new T.CanvasTexture(mat)); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8
  const px = (x: number) => 512 + x / R * 512
  function sweep() {
    ink.fillStyle = '#f4f3ee'; ink.fillRect(0, 0, 1024, 1024); ink.fillStyle = '#17191c'; ink.beginPath(); ink.arc(512, 512, 512 * (R - LINE) / R, 0, 7); ink.fill()
    for (let i = 0; i < 900; i++) { const a = i * 2.39996, q = Math.sqrt(i / 900) * 470; ink.fillStyle = i % 3 ? '#1c1f22' : '#141618'; ink.fillRect(512 + Math.cos(a) * q, 512 + Math.sin(a) * q, 5, 5) }
    ink.fillStyle = '#5a3d2a'; for (const side of [-1, 1]) { const w = RING.strip.wide * U / R * 512, h = RING.strip.long * U / R * 512; ink.fillRect(px(side * RING.strip.apart * U) - w / 2, 512 - h / 2, w, h) }
    map.needsUpdate = true
  }
  sweep()
  const ring = put(scene, new T.CylinderGeometry(R, R, RING.height * U, 96), paint('#f1efe8', .8), 0, TABLE / 2, 0); ring.castShadow = false
  const face = put(scene, new T.CircleGeometry(R, 96), keep(new T.MeshStandardMaterial({ map, roughness: .92 })), 0, .004, 0, false); face.rotation.x = -Math.PI / 2; face.receiveShadow = true

  /* People. Everybody near the ring wears glasses, as the rules ask. */
  const fans = ([['#2d5f8f', '#1b1a1f', false], ['#a33d3a', '#2a1c16', true], ['#e0dccf', '#17181d', false], ['#3d7a63', '#33231a', true], ['#7a5596', '#1d1a22', false], ['#d08a2e', '#241a18', false], ['#46586f', '#18161a', true]] as const).map(([coat, hair, long], i) => {
    const p = person(s, scene, { coat, hair, long, glasses: i === 2 || i === 4, skin: ['#c98f69', '#dba981', '#b97f5a'][i % 3]! }), k = 8.1 + (i * 37 % 5) * .22; p.group.scale.setScalar(k); p.group.position.set((i - 3) * 2.5 + (i % 2 ? .2 : -.1), TABLE - 1.36 * k + (i * 53 % 4) * .16 - .35, -7.9 - (i % 2) * 1.1); p.group.rotation.y = -(i - 3) * .1; p.head.rotation.x = .32
    return { ...p, y: p.group.position.y, phase: i * 1.7 }
  })
  let joy = 0, mood = 0, clock = 0

  /* The robots. */
  const steel = paint('#b9c2ca', .3, .85), rubber = paint('#16181b', .95), board = paint('#14623f', .55), dark = paint('#22262c', .6), gold = paint('#d6a83c', .35, .7), cell = paint('#2456a8', .5)
  const wedge = () => { const p = new T.Shape(); p.moveTo(.2, .03); p.lineTo(.5, .03); p.lineTo(.495, .055); p.lineTo(.24, .31); p.lineTo(.2, .31); p.closePath(); const g = new T.ExtrudeGeometry(p, { depth: .96, bevelEnabled: false }); g.translate(0, 0, -.48); return g }
  function robot(own: boolean) {
    const g = new T.Group(), body = new T.Group(); scene.add(g); g.add(body)
    const main = paint(own ? '#eef1f4' : '#7a4a24', .5), accent = paint(own ? '#1f6fd1' : '#e2a21d', .45)
    put(body, wedge(), steel); put(body, new T.BoxGeometry(.7, .07, .66), dark, -.13, .17, 0)
    for (const z of [-1, 1]) {
      const w = new T.Group(); w.position.set(-.1, .23, z * .425); w.rotation.x = Math.PI / 2; body.add(w); put(w, new T.CylinderGeometry(.23, .23, .13, 34), rubber); put(w, new T.CylinderGeometry(.15, .15, .136, 24), accent); put(w, new T.CylinderGeometry(.045, .045, .145, 12), steel)
      for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, t = put(w, new T.BoxGeometry(.016, .131, .03), dark, Math.cos(a) * .228, 0, Math.sin(a) * .228); t.rotation.y = -a }
      w.name = 'wheel'
      put(body, new T.CylinderGeometry(.07, .07, .16, 14), gold, -.1, .23, z * .27).rotation.x = Math.PI / 2
    }
    put(body, new T.BoxGeometry(.3, .13, .5), cell, -.3, .275, 0); put(body, new T.BoxGeometry(.66, .025, .56), board, -.12, .355, 0)
    for (const [x, z, w, d] of [[.06, .12, .12, .12], [-.02, -.14, .08, .16], [-.2, .16, .14, .06]] as const) put(body, new T.BoxGeometry(w, .03, d), dark, x, .382, z)
    for (let i = 0; i < 8; i++) put(body, new T.BoxGeometry(.012, .06, .012), gold, .17, .39, -.21 + i * .03)
    const skin = own ? keep(new T.MeshStandardMaterial({ roughness: .55, map: drawn(256, 256, c => { c.fillStyle = '#eef1f4'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#59636f'; c.lineWidth = 9; for (let i = 0; i < 17; i++) { c.beginPath(); c.ellipse(24 + i * 83 % 226, 22 + i * 47 % 220, 12 + i % 3 * 3, 9 + i % 2 * 4, i, .4, 5.6); c.stroke() } }) })) : keep(new T.MeshStandardMaterial({ roughness: .6, map: drawn(256, 256, c => { c.fillStyle = '#7a4a24'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#5b3417'; for (let i = 0; i < 24; i++) { c.beginPath(); c.moveTo(i * 71 % 256, i * 37 % 256); c.lineTo(i * 71 % 256 + 26, i * 37 % 256 + 11); c.lineTo(i * 71 % 256, i * 37 % 256 + 22); c.fill() } }) }))
    const lid = new T.Shape(), q = .07, W = .3, D = .29; lid.moveTo(-W + q, -D); lid.lineTo(W - q, -D); lid.quadraticCurveTo(W, -D, W, -D + q); lid.lineTo(W, D - q); lid.quadraticCurveTo(W, D, W - q, D); lid.lineTo(-W + q, D); lid.quadraticCurveTo(-W, D, -W, D - q); lid.lineTo(-W, -D + q); lid.quadraticCurveTo(-W, -D, -W + q, -D)
    const shell = new T.ExtrudeGeometry(lid, { depth: .15, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 4 }); shell.rotateX(-Math.PI / 2); const uv = shell.attributes.uv as T.BufferAttribute, pos = shell.attributes.position as T.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) * 1.4 + .5, pos.getZ(i) * 1.4 + pos.getY(i) + .5)
    put(body, shell, skin, -.17, .44, 0)
    // The two eyes are the distance sensor.
    put(body, new T.BoxGeometry(.03, .17, .44), accent, .165, .53, 0); const eyes = [-1, 1].map(z => { const e = put(body, new T.CylinderGeometry(.072, .072, .09, 22), steel, .22, .54, z * .115); e.rotation.z = Math.PI / 2; const l = keep(new T.MeshStandardMaterial({ color: '#0d1522', emissive: own ? '#3aa0ff' : '#ff9a2e', emissiveIntensity: .5, roughness: .3 })); const lens = put(body, new T.CylinderGeometry(.056, .056, .012, 22), l, .269, .54, z * .115); lens.rotation.z = Math.PI / 2; return l })
    if (own) { for (const z of [-1, 1]) { const ear = put(body, new T.SphereGeometry(.085, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), skin, 0, .635, z * .2); ear.rotation.z = -.15; put(body, new T.SphereGeometry(.045, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), paint('#e7a9a0', .8), .03, .645, z * .2) } const tail = put(body, new T.TubeGeometry(new T.CatmullRomCurve3([v3(-.44, .5, 0), v3(-.49, .62, 0), v3(-.46, .8, .02), v3(-.38, .92, .05), v3(-.4, 1.04, .06)]), 24, .042, 10), skin); tail.name = 'tail'; put(body, new T.SphereGeometry(.05, 12, 10), paint('#59636f', .7), -.4, 1.05, .06) }
    else { for (const z of [-1, 1]) for (let i = 0; i < 3; i++) { const f = put(body, new T.BoxGeometry(.2 - i * .04, .015, .07), accent, -.32 - i * .02, .68 + i * .055, z * (.17 + i * .03)); f.rotation.x = z * -.7; f.rotation.z = -.25 } const beak = put(body, new T.ConeGeometry(.05, .13, 10), accent, .22, .66, 0); beak.rotation.z = -Math.PI / 2 - .4 }
    const load = new T.Group(); body.add(load)
    return { g, body, eyes, load, wheels: body.children.filter(c => c.name === 'wheel') }
  }
  const us = robot(true), them = robot(false), plate = keep(new T.CylinderGeometry(.1, .1, .02, 26)), sparks = s.sparks(s.small ? 110 : 260, '#ffb84a', .3, 9), dust = s.sparks(60, '#c9bda8', .5, .6, false)

  /* What the robot perceives: a red spot under the nose and the field of the eyes. */
  const beam = put(scene, new T.CircleGeometry(.1, 24), keep(new T.MeshBasicMaterial({ color: '#ff4a32', transparent: true, opacity: .9, depthWrite: false })), 0, .012, 0, false); beam.rotation.x = -Math.PI / 2
  const wave = put(scene, new T.RingGeometry(.16, .22, 36), keep(new T.MeshBasicMaterial({ color: '#ff4a32', transparent: true, opacity: 0, depthWrite: false })), 0, .014, 0, false); wave.rotation.x = -Math.PI / 2
  const cone = put(scene, new T.CircleGeometry(4.2, 28, -.5, 1), keep(new T.MeshBasicMaterial({ color: '#58b1ff', transparent: true, opacity: .13, depthWrite: false })), 0, .01, 0, false); cone.rotation.x = -Math.PI / 2
  const cones = cone.material as T.MeshBasicMaterial, waves = wave.material as T.MeshBasicMaterial, lamp = beam.material as T.MeshBasicMaterial
  let pulse = 0

  const wheelAt = [new Map<string, [number, number]>(), new Map<string, [number, number]>()]
  function stand(r: ReturnType<typeof robot>, p: Pose) { r.g.position.set(p.x * U, TOP, -p.y * U); r.g.rotation.y = p.a }
  function perceive(p: Pose) { const x = (p.x + Math.cos(p.a) * RULES.side * .47) * U, z = -(p.y + Math.sin(p.a) * RULES.side * .47) * U; beam.position.set(x, .012, z); cone.position.set(p.x * U, .01, -p.y * U); cone.rotation.z = p.a }
  const wheels = (r: ReturnType<typeof robot>, by: number) => { for (const w of r.wheels) w.rotation.y += by }
  function track(who: 0 | 1, p: Pose, hard: boolean) { ink.strokeStyle = hard ? '#4a4d52' : '#26292d'; ink.lineWidth = hard ? 11 : 8; for (const side of ['l', 'r'] as const) { const k = side === 'l' ? .0425 : -.0425, x = px((p.x - Math.cos(p.a) * .01 - Math.sin(p.a) * k) * U), y = px(-(p.y - Math.sin(p.a) * .01 + Math.cos(p.a) * k) * U), was = wheelAt[who]!.get(side); if (was) { ink.beginPath(); ink.moveTo(...was); ink.lineTo(x, y); ink.stroke() } wheelAt[who]!.set(side, [x, y]) } map.needsUpdate = true }
  const parked = () => { stand(us, { x: -.1, y: -.02, a: .5 }); stand(them, { x: .14, y: .1, a: Math.PI + .5 }); perceive({ x: -.1, y: -.02, a: .5 }); for (const r of [us, them]) { r.body.rotation.set(0, 0, 0); r.body.position.set(0, 0, 0) } }
  const watch = (x: number, z: number, near: number) => { cam.position.set(home.x + x * .3, home.y * (1 - near * .3), home.z * (1 - near * .28) + z * .2); cam.lookAt(aim.x + x * (.25 + near * .4), aim.y - near * .5, aim.z + z * (.25 + near * .4)) }

  s.each(dt => {
    clock += dt; joy += (mood - joy) * Math.min(1, dt * 4); const lively = joy > .02 || mood > 0
    if (lively && !calm) for (const f of fans) { f.group.position.y = f.y + Math.abs(Math.sin(clock * 6 + f.phase)) * .5 * joy; f.arms[0].rotation.set(-2.5 * joy, 0, -.1 - .35 * joy); f.arms[1].rotation.set(-2.5 * joy, 0, .1 + .35 * joy) }
    if (pulse > 0) { pulse = Math.max(0, pulse - dt * 2.6); waves.opacity = pulse; wave.scale.setScalar(1 + (1 - pulse) * 4) }
    const a = sparks.step(dt), b = dust.step(dt); return lively && !calm || pulse > 0 || a || b
  })
  parked(); s.begin(); cam.lookAt(aim)
  const eyeHome = () => { cam.position.copy(home); cam.lookAt(aim) }; eyeHome()

  return {
    fit(setup) {
      us.load.clear(); const [x, y] = RACK[setup.seat]
      for (let i = 0; i < setup.ballast / 10; i++) { const m = new T.Mesh(plate, steel); m.position.set(x, y + i * .023, 0); m.castShadow = true; us.load.add(m) }
      s.redraw()
    },
    look(surface, then) {
      mood = 0; const goal: Record<Surface, Pose> = { black: { x: -.17, y: -.05, a: -.5 }, strip: { x: -.1, y: -.0, a: 0 }, white: { x: -.17, y: -.27, a: -2.1 } }, to = goal[surface], from = { x: us.g.position.x / U, y: -us.g.position.z / U, a: us.g.rotation.y }
      const near = .75
      s.play([{ time: .9, step: e => { const p = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, a: from.a + (to.a - from.a) * e }; stand(us, p); perceive(p); wheels(us, .12); watch(p.x * U, -p.y * U, near * e) }, start: () => sound()?.motor(.3) },
        { time: .55, start: () => { sound()?.motor(0); sound()?.beep(true); pulse = 1; wave.position.set(beam.position.x, .014, beam.position.z) } }, { time: .5, step: e => watch(to.x * U * (1 - e), -to.y * U * (1 - e), near * (1 - e)), done: then }])
    },
    fight(bout, { count, at, then }) {
      mood = 0; sweep(); wheelAt[0]!.clear(); wheelAt[1]!.clear(); const first = bout.frames[0]!, last = bout.frames.at(-1)!, slow = Math.max(0, last.t - .22), SPEED = .42
      for (const r of [us, them]) { r.body.rotation.set(0, 0, 0); r.body.position.set(0, 0, 0) } stand(us, first.us); stand(them, first.them); perceive(first.us); cones.color.set('#58b1ff'); eyeHome(); s.redraw()
      let i = 0, was = first; const events = [...bout.events]
      const until = (t: number) => {
        while (i < bout.frames.length - 1 && bout.frames[i + 1]!.t <= t) i++
        const f = bout.frames[i]!, moved = Math.hypot(f.us.x - was.us.x, f.us.y - was.us.y) + Math.abs(f.us.a - was.us.a) * .04; stand(us, f.us); stand(them, f.them); perceive(f.us); wheels(us, f.touch ? .3 : moved * 40); wheels(them, f.touch ? .3 : .1); track(0, f.us, f.touch); track(1, f.them, f.touch)
        cones.color.set(f.see ? '#ffb03a' : '#58b1ff'); cones.opacity = f.see ? .22 : .13; lamp.color.set(f.seen ? '#ffffff' : '#ff4a32'); sound()?.motor(f.touch ? .55 : .8, f.touch ? 1 : 0)
        const mx = (f.us.x + f.them.x) / 2 * U, mz = -(f.us.y + f.them.y) / 2 * U
        if (f.touch) { const n = v3(f.them.x - f.us.x, 0, -(f.them.y - f.us.y)).normalize(); us.body.rotation.z = .035 * Math.sin(t * 90); them.body.rotation.z = .035 * Math.cos(t * 80); if (Math.random() < .8) sparks.throw(4, v3(mx, .12, mz), v3(n.z * 2, 1.6, -n.x * 2), 2.4, .5); sound()?.crowd(.55) }
        while (events[0] && events[0].t <= t) { const e = events.shift()!; if (e.what === 'line' || e.what === 'strip') { pulse = 1; wave.position.set(beam.position.x, .014, beam.position.z); sound()?.tick() } else if (e.what === 'touch') { s.jolt(.16); sound()?.clash(.9); sparks.throw(34, v3(mx, .15, mz), v3(0, 3, 0), 4, .7) } }
        const mid = Math.min(1, t / last.t); watch(mx, mz, .4 + mid * .5); at(t); was = f
      }
      const winner = bout.won ? us : them, loser = bout.won ? them : us, end = bout.won ? last.them : last.us, away = Math.atan2(end.y, end.x), alone = bout.end === 'blind' || bout.end === 'slid' || bout.end === 'they-fell', way = alone ? end.a : away, tilt = Math.cos(way - end.a), roll = Math.sin(way - end.a), base = { x: end.x * U, z: -end.y * U }
      const counts: Move[] = [5, 4, 3, 2, 1].map(n => ({ time: .42, start: () => { count(n); sound()?.beep() } }))
      s.play([{ time: .3 }, ...counts, { time: .05, start: () => { count(0); sound()?.beep(true); sound()?.crowd(.3) } },
        { time: slow / SPEED, even: true, step: e => until(e * slow) }, { time: (last.t - slow) / (SPEED * .32), even: true, step: e => until(slow + (last.t - slow) * e), done: () => { sound()?.motor(0) } },
        ...(bout.end === 'time' ? [] : [{ time: .5, start: () => { dust.throw(16, v3(base.x, .05, base.z), v3(Math.cos(way) * 1.5, .6, -Math.sin(way) * 1.5), 1.2, .9) }, step: (e: number) => { loser.g.position.set(base.x + Math.cos(way) * .95 * e, TABLE * Math.min(1, e * 1.5), base.z - Math.sin(way) * .95 * e); const lean = Math.sin(e * Math.PI) * .5; loser.body.rotation.z = -lean * tilt; loser.body.rotation.x = lean * roll * -1 }, done: () => { sound()?.thud(.9); s.jolt(.12) } } satisfies Move]),
        { time: .9, start: () => { mood = bout.won ? 1 : .15; if (bout.won) { sound()?.crowd(1); sound()?.good() } else { sound()?.crowd(.12); sound()?.bad() } }, step: e => { if (bout.end !== 'time') winner.g.rotation.y = (bout.won ? last.us : last.them).a + e * Math.PI * 2; const k = 1 - e; watch(base.x * k * .8, base.z * k * .8, .55 * k) } },
        { time: .5, done: () => { sound()?.crowd(0); then() } }])
    },
    rest() { mood = 0; sweep(); parked(); eyeHome(); s.redraw() },
    dispose() { s.dispose() },
  }
}
