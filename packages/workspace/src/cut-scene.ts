// The workshop: a bar comes along the rollers, the disc goes down, sparks fly and the parts pile up on the rack. One unit is two metres of the bar.
import * as T from 'three'
import { makeStage, person, v3, type Move } from './shift-stage'
import type { ShiftSound } from './shift-sound'
import { CUT, type Made } from './cut-model'

export type CutScene = {
  /** One cut through a piece of scrap: the only way to learn how wide the disc is. */
  test: (then: () => void) => void
  run: (bars: readonly { parts: readonly Made[]; rest: number }[], paint: (mm: number) => string, hooks: { part: (made: Made) => void; then: () => void }) => void
  dispose: () => void
}
const M = .5 / 1000, LONG = CUT.bar * M, Y = 1.12, R = .058

export function cutScene(canvas: HTMLCanvasElement, calm: boolean, sound: () => ShiftSound | null): CutScene {
  const aim = v3(.28, 1.16, -.6), from = v3(3.55, 2.35, 4.4)
  const s = makeStage(canvas, { calm, shine: .8, fov: 34, exposure: 1.02, fit: (cam, aspect) => { const back = Math.max(1, 1.12 / aspect); cam.position.copy(from).sub(aim).multiplyScalar(back).add(aim); cam.lookAt(aim) } })
  const { scene, paint, put, keep, drawn, bar } = s
  scene.background = new T.Color('#1f2c3c'); scene.fog = new T.Fog('#1f2c3c', 9, 24)
  scene.add(new T.HemisphereLight('#a9c3dd', '#3d342d', .7)); s.sun('#fff0d6', 2.4, [4, 9, 5], 5.5, 24); const flash = new T.PointLight('#ffb04a', 0, 7, 1.5); flash.position.set(-.35, 1.2, .85); scene.add(flash)

  const steel = paint('#9aa5b0', .32, .9), dark = paint('#3b4652', .55, .25), blue = paint('#3f7cb5', .5, .1), yellow = paint('#e9ae21', .5, .1), rubber = paint('#1a1e24', .9), concrete = paint('#5d5c5b', .8)
  put(scene, new T.PlaneGeometry(40, 40), concrete).rotation.x = -Math.PI / 2
  const lines = put(scene, new T.PlaneGeometry(.09, 14), yellow, 2.6, .006, -2, false); lines.rotation.x = -Math.PI / 2; const line2 = put(scene, new T.PlaneGeometry(.09, 14), yellow, -2.1, .006, -2, false); line2.rotation.x = -Math.PI / 2
  /* The hall behind: columns, windows, a crane with a hook and bars on shelves. */
  put(scene, new T.PlaneGeometry(40, 12), paint('#34455a', .95), 0, 5, -11); put(scene, new T.PlaneGeometry(26, 12), paint('#304055', .95), -7, 5, 0).rotation.y = Math.PI / 2
  const pane = keep(new T.MeshStandardMaterial({ color: '#bcd8ea', emissive: '#a9cde4', emissiveIntensity: .75 })); for (let i = 0; i < 7; i++) { put(scene, new T.BoxGeometry(.03, 1.3, 1.5), pane, -6.97, 3.3, -11.6 + i * 1.9, false); put(scene, new T.BoxGeometry(.06, 1.3, .06), dark, -6.94, 3.3, -11.6 + i * 1.9, false); put(scene, new T.BoxGeometry(.06, .06, 1.5), dark, -6.94, 3.3, -11.6 + i * 1.9, false) }
  /* The open gate and the truck that is waiting for the parts. */
  put(scene, new T.PlaneGeometry(4.2, 3.7), keep(new T.MeshBasicMaterial({ color: '#cfe4f2' })), -3.5, 1.85, -10.96, false); for (const x of [-5.7, -1.3]) put(scene, new T.BoxGeometry(.2, 3.9, .3), yellow, x, 1.95, -10.8); put(scene, new T.BoxGeometry(4.6, .25, .3), yellow, -3.5, 3.85, -10.8)
  const truck = new T.Group(); truck.position.set(-3.5, 0, -9.7); scene.add(truck); const side = paint('#e8edf2', .6), hollow = paint('#26303b', .9), tail = keep(new T.MeshBasicMaterial({ color: '#ff4a33' })); put(truck, new T.BoxGeometry(2.5, .16, 1.8), dark, 0, .8, 0); put(truck, new T.BoxGeometry(2.5, 2, .06), hollow, 0, 1.85, -.8); for (const x of [-1.22, 1.22]) { put(truck, new T.BoxGeometry(.07, 2, 1.8), side, x, 1.85, 0); put(truck, new T.BoxGeometry(.22, .13, .05), tail, x * .84, .68, .92, false); const w = put(truck, new T.CylinderGeometry(.36, .36, .34, 24), rubber, x * .8, .36, .25); w.rotation.z = Math.PI / 2 } put(truck, new T.BoxGeometry(2.5, .08, 1.8), side, 0, 2.88, 0); put(truck, new T.BoxGeometry(.7, .2, .04), keep(new T.MeshBasicMaterial({ map: drawn(280, 80, c => { c.fillStyle = '#fff'; c.fillRect(0, 0, 280, 80); c.fillStyle = '#16202c'; c.font = '700 54px sans-serif'; c.textAlign = 'center'; c.fillText('10:30', 140, 59) }) })), 0, .68, .93, false)
  for (let i = 0; i < 4; i++) for (const x of [-5.8, 5.4]) { put(scene, new T.BoxGeometry(.3, 7, .3), blue, x, 3.5, -9 + i * 3.6); put(scene, new T.BoxGeometry(.34, .5, .34), yellow, x, .45, -9 + i * 3.6) }
  put(scene, new T.BoxGeometry(12, .4, .3), yellow, 0, 5.3, -6); put(scene, new T.BoxGeometry(.7, .4, .7), dark, 1.6, 5, -6); bar(scene, dark, v3(1.6, 5, -6), v3(1.6, 3.5, -6), .02); const hook = put(scene, new T.TorusGeometry(.16, .045, 10, 22, 4.4), yellow, 1.6, 3.3, -6); hook.rotation.z = 2.2
  for (const y of [.5, 1.2, 1.9]) { for (const z of [-7.6, -3.4]) put(scene, new T.BoxGeometry(1, .08, .1), blue, -4.6, y, z); for (let k = 0; k < 6; k++) { const m = put(scene, new T.CylinderGeometry(.055, .055, 5.6, 10), steel, -4.95 + k * .14, y + .1 + k % 2 * .1, -5.5); m.rotation.x = Math.PI / 2 } } for (const z of [-7.6, -3.4]) for (const x of [-5.1, -4.1]) put(scene, new T.BoxGeometry(.08, 2.5, .08), blue, x, 1.25, z)

  /* The roller table and the rack for finished parts. */
  for (const x of [-.32, .32]) { put(scene, new T.BoxGeometry(.07, .16, 7.6), blue, x, .95, -4); put(scene, new T.BoxGeometry(.07, .16, 2.9), blue, x, .95, 1.75) } const rolls: T.Object3D[] = []
  for (let i = 0; i < 17; i++) { const z = -7.5 + i * .43; if (z > -.35) break; const r = put(scene, new T.CylinderGeometry(.055, .055, .58, 14), steel, 0, Y - R - .055, z); r.rotation.z = Math.PI / 2; rolls.push(r) } for (let i = 0; i < 6; i++) { const r = put(scene, new T.CylinderGeometry(.055, .055, .58, 14), steel, 0, Y - R - .055, .62 + i * .46); r.rotation.z = Math.PI / 2; rolls.push(r) }
  for (const z of [-7, -4, -1.2, .6, 3]) for (const x of [-.32, .32]) put(scene, new T.BoxGeometry(.08, .9, .08), dark, x, .45, z)
  for (const z of [.45, 1.5]) { put(scene, new T.BoxGeometry(1.25, .07, .08), blue, 1.25, .5, z); put(scene, new T.BoxGeometry(.08, .95, .08), blue, 1.88, .47, z); const slope = put(scene, new T.BoxGeometry(.5, .05, .08), blue, .5, .76, z); slope.rotation.z = -.75; for (const x of [.75, 1.85]) put(scene, new T.BoxGeometry(.07, .5, .07), dark, x, .25, z) }
  const bin = new T.Group(); bin.position.set(-1.15, 0, 1.6); scene.add(bin); const red = paint('#a8372c', .6); for (const [w, h, d, x, y, z] of [[.9, .04, .9, 0, .03, 0], [.9, .5, .04, 0, .27, .45], [.9, .5, .04, 0, .27, -.45], [.04, .5, .9, .45, .27, 0], [.04, .5, .9, -.45, .27, 0]] as const) put(bin, new T.BoxGeometry(w, h, d), red, x, y, z)

  /* The saw: a bed with a clamp, an arm with a motor and the disc under its hood. */
  put(scene, new T.BoxGeometry(1.15, .92, .62), dark, -.12, .46, 0); put(scene, new T.BoxGeometry(1.25, .08, .7), steel, -.12, .95, 0); for (const z of [-.24, .24]) { put(scene, new T.BoxGeometry(.12, .24, .12), yellow, .2, 1.1, z); put(scene, new T.BoxGeometry(.12, .24, .12), yellow, -.2, 1.1, z) }
  const arm = new T.Group(); arm.position.set(-.98, 1.35, 0); scene.add(arm); put(scene, new T.BoxGeometry(.3, 1.5, .4), blue, -1.08, .75, 0); put(arm, new T.BoxGeometry(1.05, .15, .16), blue, .5, .32, -.18); put(arm, new T.CylinderGeometry(.13, .13, .5, 20), dark).rotation.x = Math.PI / 2
  const discMap = drawn(256, 256, c => { c.fillStyle = '#6d6660'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 1400; i++) { c.fillStyle = i % 2 ? '#8b827a' : '#4f4a46'; c.fillRect(i * 97 % 256, i * 61 % 256, 2, 2) } c.fillStyle = '#c4362a'; c.beginPath(); c.arc(128, 128, 48, 0, 7); c.fill(); c.fillStyle = '#fff'; c.fillRect(124, 84, 8, 88) })
  const disc = put(arm, new T.CylinderGeometry(.52, .52, .024, 56), keep(new T.MeshStandardMaterial({ map: discMap, roughness: .8 })), .98, .36, 0); disc.rotation.x = Math.PI / 2; const hood = put(arm, new T.CylinderGeometry(.59, .59, .15, 40, 1, false, 1.15, 3.3), yellow, .98, .36, 0); hood.rotation.x = Math.PI / 2; hood.rotation.y = 0
  const motor = put(arm, new T.CylinderGeometry(.18, .18, .44, 24), dark, .62, .5, -.38); motor.rotation.x = Math.PI / 2; for (let i = 0; i < 6; i++) put(arm, new T.TorusGeometry(.185, .012, 6, 24), steel, .62, .5, -.56 + i * .07)
  bar(arm, rubber, v3(1.3, .72, 0), v3(1.62, .92, 0), .035); arm.rotation.z = .34

  /* The sawyer stands behind the guard at his own desk: nobody comes near a turning disc. */
  const man = person(s, scene, { coat: '#e2701f', hair: '#2a211c', glasses: true }); man.group.position.set(1.2, 0, -1.95); man.group.rotation.y = -.35; const hat = put(man.head, new T.SphereGeometry(.142, 22, 12, 0, Math.PI * 2, 0, Math.PI * .5), yellow, 0, .035, -.004); hat.scale.y = 1.05; put(man.head, new T.CylinderGeometry(.165, .165, .014, 24), yellow, 0, .04, .02); for (const x of [-.12, .12]) { const ear = put(man.head, new T.CylinderGeometry(.045, .045, .045, 16), dark, x, 0, 0); ear.rotation.z = Math.PI / 2 }
  for (const y of [.98, 1.18]) put(man.group, new T.CylinderGeometry(.216, .216, .035, 22, 1, true), keep(new T.MeshStandardMaterial({ color: '#f4f7d0', emissive: '#c9d07a', emissiveIntensity: .35, side: T.DoubleSide })), 0, y, 0).scale.z = .74
  const desk = new T.Group(); desk.position.set(.98, 0, -1.45); desk.rotation.y = -.35; scene.add(desk); put(desk, new T.BoxGeometry(.52, .84, .26), blue, 0, .42, 0); const board = put(desk, new T.BoxGeometry(.52, .05, .32), dark, 0, .87, 0); board.rotation.x = -.3; const stop = put(desk, new T.CylinderGeometry(.045, .05, .05, 18), paint('#d5382a', .4), .15, .92, 0); stop.rotation.x = -.3
  const hands = (up: number) => man.arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (.1 + up * 2.5); a.rotation.x = -(1 - up) * .75 }); hands(0)
  const guard = keep(new T.MeshStandardMaterial({ color: '#ffd35a', transparent: true, opacity: .16, roughness: .2, depthWrite: false })); put(scene, new T.PlaneGeometry(1.6, 1.1), guard, 1.25, 1.35, -.72, false); for (const x of [.45, 2.05]) put(scene, new T.BoxGeometry(.05, 1.95, .05), yellow, x, .97, -.72)

  /* What moves. */
  const sparks = s.sparks(s.small ? 260 : 900, '#ff9a2e', .05, 6.5, true, .035), glitter = s.sparks(s.small ? 60 : 220, '#fff0c0', .11, 5, true, .02), chips = new T.Group(); scene.add(chips)
  const metal = keep(new T.MeshStandardMaterial({ color: '#b3bcc6', roughness: .3, metalness: .85 })), hot = keep(new T.MeshStandardMaterial({ color: '#ff8a3a', emissive: '#ff5a14', emissiveIntensity: 1.6 })), capG = keep(new T.CylinderGeometry(R + .001, R + .001, .012, 14)), tones = new Map<string, T.MeshStandardMaterial>()
  const tone = (c: string) => tones.get(c) ?? (tones.set(c, paint(c, .6)), tones.get(c)!)
  function rod(length: number, color?: string) { const g = new T.Group(), m = new T.Mesh(keep(new T.CylinderGeometry(R, R, length, 14)), metal); m.rotation.x = Math.PI / 2; m.castShadow = m.receiveShadow = true; g.add(m); if (color) for (const e of [-1, 1]) { const c = new T.Mesh(capG, tone(color)); c.rotation.x = Math.PI / 2; c.position.z = e * (length / 2 - .004); const band = new T.Mesh(keep(new T.CylinderGeometry(R + .003, R + .003, .1, 14)), tone(color)); band.rotation.x = Math.PI / 2; band.position.z = e * (length / 2 - .1); g.add(c, band) } chips.add(g); return g }
  let live = rod(LONG), rest = LONG, spin = 0; const park = (length: number, front: number) => { live.position.set(0, Y, front - length / 2) }; park(LONG, -.55)
  const ember = put(scene, new T.CylinderGeometry(R + .002, R + .002, .02, 14), hot, 0, -3, 0, false); ember.rotation.x = Math.PI / 2
  s.each(dt => { if (spin) { disc.rotation.y += dt * 40 * spin; flash.intensity = spin > 1 ? 2.5 + Math.random() * 4 : 0 } else flash.intensity = 0; const a = sparks.step(dt), z = glitter.step(dt); return a || z || spin > 0 })
  s.begin()

  /** Down through the steel and up again. The sparks go where the disc turns. */
  const cut = (time: number, done: () => void): Move[] => [
    { time: time * .5, start: () => { spin = 1; sound()?.saw(true) }, step: e => { arm.rotation.z = .34 - .3 * e; if (e > .45) { if (spin === 1) { sound()?.saw(true, 1); s.jolt(.018) } spin = 2; if (!calm) { sparks.throw(s.small ? 8 : 22, v3(-.03, Y, .04), v3(-1.5, 1.5, 3.1), 1.25, .85); glitter.throw(s.small ? 2 : 5, v3(.02, Y, .05), v3(-.5, 1.2, 1.8), 1.3, .4) } } }, done: () => { sound()?.saw(true); ember.position.set(0, Y, .015); done() } },
    { time: time * .28, step: e => { spin = 1; arm.rotation.z = .04 + .3 * e }, done: () => { ember.position.y = -3 } }]
  const feed = (length: number, time: number, start: () => number): Move => { let a = 0; return { time, start: () => { a = start(); sound()?.motor(.35) }, step: e => { park(rest, a + (length - a) * e); for (const r of rolls) r.rotation.x += .16 }, done: () => sound()?.motor(0) } }
  function split(length: number, color?: string) { const part = rod(length, color); part.position.set(0, Y, length / 2 + .01); rest = Math.max(.001, rest - length - CUT.kerf * M); chips.remove(live); live = rod(rest); park(rest, -.012); return part }

  return {
    test(then) {
      const scrap = rod(.9); let half: T.Group; live.visible = false; scrap.position.set(0, Y, .05)
      s.play([{ time: .3 }, ...cut(1.1, () => { chips.remove(scrap); half = rod(.5); half.position.set(0, Y, .26); const other = rod(.38); other.position.set(0, Y, -.2); other.name = 'scrap' }), { time: .5, start: () => { sound()?.saw(false); sound()?.clang(.4); spin = 0 }, step: e => { half.position.z = .26 + e * .35 } }, { time: .5, done: () => { chips.remove(half); const other = chips.getObjectByName('scrap'); if (other) chips.remove(other); live.visible = true; then() } }])
    },
    run(bars, colour, { part, then }) {
      const moves: Move[] = []; let pile = 0
      bars.forEach((row, b) => {
        const quick = b ? .56 : 1; moves.push({ time: .55 * quick, start: () => { chips.remove(live); rest = LONG; live = rod(LONG) }, step: e => park(LONG, -3.2 + 2.65 * e), done: () => sound()?.clang(.2) })
        row.parts.forEach((made, i) => {
          const full = made.piece.mm * M, length = full - made.short * M, last = i === row.parts.length - 1, whole = last && row.rest <= 0; let piece: T.Group
          moves.push(feed(length, .32 * quick, () => i ? -.012 : -.55))
          if (whole) moves.push({ time: .1, start: () => { chips.remove(live); piece = rod(length, made.short ? undefined : colour(made.piece.mm)); piece.position.set(0, Y, length / 2 + .01) } }); else moves.push(...cut(.85 * quick, () => { piece = split(length, colour(made.piece.mm)) }))
          moves.push({ time: .3 * quick, start: () => { part(made); if (made.short) { sound()?.bad(); s.jolt(.05); (piece.children[0] as T.Mesh).material = hot } else sound()?.clang(.55) }, step: e => {
            const n = made.short ? 0 : pile, x = made.short ? -1.15 : 1.75 - n % 7 * .13, y = made.short ? .62 : .58 + Math.floor(n / 7) * .115; piece.position.set(x * e, Y + (y - Y) * e * e + Math.sin(e * Math.PI) * .12, length / 2 + .01 + (made.short ? .4 : .02) * e); piece.rotation.z = -(x > 0 ? 1 : -1) * e * 5 }, done: () => { if (!made.short) pile++; sound()?.thud(.25) } })
        })
        if (row.rest > 0) { const wait: Move = { time: .22 * quick, step: e => { live.position.set(-1.15 * e, Y - .55 * e * e, -rest / 2 + (1.6 + rest / 2) * e) }, done: () => { sound()?.thud(.3); if (rest > .8) chips.remove(live) } }; moves.push(wait) }
      })
      const whole = bars.every(row => row.parts.every(m => !m.short)); s.play([...moves, { time: .3, start: () => { spin = 0; sound()?.saw(false) } }, { time: .5, step: e => { if (whole) hands(e); else man.head.rotation.x = e * .5 } }, { time: .7, done: then }])
    },
    dispose() { s.dispose() },
  }
}
