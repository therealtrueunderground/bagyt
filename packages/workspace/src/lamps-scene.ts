// A stage in a park at dusk: sixteen lamps on one wire, a lift with an electrician, and people who wait for the light.
import * as T from 'three'
import { DECK, HOOK, LIFT, POST, ROWS, SHOULDER, behind, lampAt, lampNumbers, liftAt, wireAt } from './lamps-shape'

export type LampsScene = {
  choose: (lamp: number | null) => void
  /** The lift goes to a lamp; `then` comes when the hand has done its work there. For a calm viewer it is there at once. */
  visit: (lamp: number, work: 'measure' | 'swap', then: () => void) => void
  /** The switch, together with the sign that hangs on it while people work. */
  power: (on: boolean) => void
  mark: (lamp: number, live: boolean) => void
  /** Every lamp in its turn, from the socket to the end of the wire. */
  shine: (then: () => void) => void
  dispose: () => void
}
const WARM = '#ffc46b', UP = new T.Vector3(0, 1, 0)

export function lampsScene(canvas: HTMLCanvasElement, onChoose: (lamp: number) => void, sign: readonly [string, string], calm = false): LampsScene {
  const small = matchMedia('(pointer: coarse)').matches, gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.12
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .5, 90), trash: { dispose(): void }[] = [gl], keep = <X extends { dispose(): void }>(x: X) => { trash.push(x); return x }
  const paint = (color: string, roughness = .7, metalness = 0) => keep(new T.MeshStandardMaterial({ color, roughness, metalness }))
  const put = (parent: T.Object3D, geometry: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0, shadow = true) => { const m = new T.Mesh(keep(geometry), material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = shadow; parent.add(m); return m }
  const drawn = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const map = keep(new T.CanvasTexture(c)); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; return map }
  const head = getComputedStyle(canvas).getPropertyValue('--bagyt-head').trim() || 'sans-serif'

  /* The evening: the last light over the hills, then the park, then the stage. */
  scene.background = drawn(1024, 1024, c => { const g = c.createLinearGradient(0, 0, 0, 1024); for (const [at, color] of [[0, '#14294f'], [.14, '#2f4d7d'], [.25, '#7d7298'], [.33, '#cf8f76'], [.42, '#efb981'], [1, '#33445c']] as const) g.addColorStop(at, color); c.fillStyle = g; c.fillRect(0, 0, 1024, 1024); c.fillStyle = '#fff'; for (let i = 0; i < 46; i++) { c.globalAlpha = .25 + i % 4 * .15; c.fillRect(i * 397 % 1024, i * 173 % 170, 2, 2) } })
  scene.fog = new T.Fog('#4d5a78', 26, 70)
  const sky = new T.HemisphereLight('#8fa9d8', '#3a3a44', 1.5), dusk = new T.DirectionalLight('#ffd0a6', 1.7), work = new T.SpotLight('#dfeaff', 260, 30, .62, .7, 1.8)
  dusk.position.set(-9, 11, 9); dusk.castShadow = true; dusk.shadow.mapSize.setScalar(small ? 1024 : 2048); dusk.shadow.radius = 4; dusk.shadow.normalBias = .03; Object.assign(dusk.shadow.camera, { left: -9, right: 9, top: 9, bottom: -5, near: 1, far: 32 })
  work.position.set(-6, 4.5, 12); work.target.position.set(0, 3.4, 0); scene.add(sky, dusk, work, work.target)
  const hill = (color: string, z: number, base: number, high: number, seed: number) => { const s = new T.Shape(); s.moveTo(-46, -4); for (let x = -46; x <= 46; x += 2) s.lineTo(x, base + high * (.5 + .3 * Math.sin(x * .13 + seed) + .2 * Math.sin(x * .31 + seed * 2))); s.lineTo(46, -4); const m = keep(new T.MeshBasicMaterial({ color, fog: false })); const mesh = new T.Mesh(keep(new T.ShapeGeometry(s)), m); mesh.position.z = z; scene.add(mesh) }
  hill('#66698f', -40, 3.4, 6, 1.2); hill('#3d4f75', -34, 1.6, 4.4, 3.7)
  put(scene, new T.CircleGeometry(60, 40), paint('#3c4a45', 1), 0, -.01, 0).rotation.x = -Math.PI / 2
  const bark = paint('#3b3230', 1), leaves = [paint('#24443f', 1), paint('#1d3a39', 1), paint('#2c4f43', 1)]
  for (const [i, x] of [-15, -12.2, -9.6, -7.4, 7.6, 9.9, 12.6, 15.4].entries()) { const z = -6 - (i * 37 % 5), h = 5.2 + (i * 53 % 7) * .42; put(scene, new T.CylinderGeometry(.12, .2, 2, 8), bark, x, 1, z); for (let k = 0; k < 4; k++) put(scene, new T.ConeGeometry(1.55 - k * .32, h * .36, 9), leaves[i % 3]!, x, 1.5 + k * h * .2 + h * .1, z) }

  /* The stage. */
  const plank = paint('#8d6a4a', .85), edge = paint('#33404f', .8), metal = paint('#8b97a3', .4, .6), dark = paint('#1e2833', .75), cloth = paint('#27457a', .95)
  put(scene, new T.BoxGeometry(11.4, DECK - .06, 4.6), edge, 0, (DECK - .06) / 2, 0); for (let i = 0; i < 12; i++) put(scene, new T.BoxGeometry(11.4, .06, .365), plank, 0, DECK - .03, -2.1 + i * .3818)
  put(scene, new T.BoxGeometry(2.6, .5, .5), edge, 0, .25, 2.75); put(scene, new T.BoxGeometry(2.6, .25, .5), edge, 0, .125, 3.25)
  const fold = keep(new T.PlaneGeometry(9.4, 5.5, 150, 1)), at = fold.attributes.position as T.BufferAttribute; for (let i = 0; i < at.count; i++) at.setZ(i, .11 * Math.sin(at.getX(i) * 7.5) + .03 * Math.sin(at.getX(i) * 19)); fold.computeVertexNormals(); put(scene, fold, cloth, 0, DECK + 2.75, -1.6)
  const bar = (parent: T.Object3D, material: T.Material, a: T.Vector3, b: T.Vector3, r: number, sides = 6) => { const m = put(parent, new T.CylinderGeometry(r, r, a.distanceTo(b), sides), material); m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); return m }
  const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
  for (const side of [-1, 1]) {
    for (const dx of [-.15, .15]) for (const dz of [-.15, .15]) put(scene, new T.CylinderGeometry(.026, .026, 5.9, 8), metal, side * POST + dx, DECK + 2.95, dz)
    for (let i = 0; i < 13; i++) { const y = DECK + .12 + i * .44, s = i % 2 ? 1 : -1; bar(scene, metal, v(side * POST - s * .15, y, .15), v(side * POST + s * .15, y + .44, .15), .014, 5); bar(scene, metal, v(side * POST - s * .15, y, -.15), v(side * POST + s * .15, y + .44, -.15), .014, 5) }
    put(scene, new T.BoxGeometry(.72, 1.5, .7), dark, side * 4.35, DECK + .75, 1.35); for (const [y, r] of [[.48, .25], [1.08, .17]] as const) { const cone = put(scene, new T.CylinderGeometry(r, r * .82, .04, 24), metal, side * 4.35, DECK + y, 1.715); cone.rotation.x = Math.PI / 2 }
  }
  put(scene, new T.CylinderGeometry(.17, .17, .03, 20), dark, 0, DECK + .015, 2); put(scene, new T.CylinderGeometry(.014, .014, 1.42, 8), metal, 0, DECK + .72, 2); put(scene, new T.SphereGeometry(.05, 14, 10), dark, 0, DECK + 1.48, 2)

  for (const y of [6.75, 6.99]) for (const z of [-.12, .12]) bar(scene, metal, v(-5.2, y, z), v(5.2, y, z), .026, 8).castShadow = false
  for (let i = 0; i < 26; i++) { const x = -5.2 + i * .4, up = i % 2; bar(scene, metal, v(x, up ? 6.99 : 6.75, .12), v(x + .4, up ? 6.75 : 6.99, .12), .013, 5).castShadow = false }
  for (const x of [-2, 0, 2]) { const can = put(scene, new T.CylinderGeometry(.085, .11, .26, 18), dark, x, 6.55, 0); can.rotation.x = -.18; put(scene, new T.BoxGeometry(.03, .1, .03), metal, x, 6.69, 0) }

  /* The switchboard at the right tower: its lamp and lever always tell the truth. */
  put(scene, new T.BoxGeometry(.42, .62, .24), paint('#d9dfe4', .5, .1), 5.42, DECK + 1.35, .1); put(scene, new T.BoxGeometry(.06, .06, .1), metal, 5.24, DECK + 1.35, .1).castShadow = false
  const signal = keep(new T.MeshStandardMaterial({ color: '#7a1712', emissive: '#ff3b25', emissiveIntensity: 2.4 })), lever = put(scene, new T.BoxGeometry(.07, .2, .07), dark, 5.42, DECK + 1.28, .25); put(scene, new T.SphereGeometry(.035, 12, 10), signal, 5.42, DECK + 1.55, .23, false)
  const notice = put(scene, new T.PlaneGeometry(1.9, .95), keep(new T.MeshBasicMaterial({ map: drawn(512, 256, c => { c.fillStyle = '#fff'; c.fillRect(0, 0, 512, 256); c.lineWidth = 22; c.strokeStyle = '#c4271a'; c.strokeRect(11, 11, 490, 234); c.fillStyle = '#c4271a'; c.textAlign = 'center'; c.font = `800 62px ${head}`; c.fillText(sign[0], 256, 112, 440); c.font = `700 46px ${head}`; c.fillText(sign[1], 256, 184, 440) }) })), 4.72, DECK + 2.35, .42, false); notice.visible = false

  /* The wire and its lamps. */
  const wire = paint('#10161d', .8), cap = paint('#2a323b', .6), off = '#5d6673', bulbs: { glass: T.MeshStandardMaterial; halo: T.SpriteMaterial }[] = []
  const line = (points: T.Vector3[]) => put(scene, new T.TubeGeometry(new T.CatmullRomCurve3(points), Math.max(8, points.length * 3), .022, 6), wire, 0, 0, 0, false)
  for (const row of ROWS.keys()) { line(Array.from({ length: 13 }, (_, i) => { const x = -HOOK + i * HOOK / 6; return v(x, wireAt(row, x), 0) })); if (row < 3) { const x = row % 2 ? -HOOK : HOOK; line([v(x, ROWS[row]!, 0), v(x, (ROWS[row]! + ROWS[row + 1]!) / 2, .04), v(x, ROWS[row + 1]!, 0)]) } }
  for (const y of ROWS) for (const side of [-1, 1]) bar(scene, metal, v(side * HOOK, y, 0), v(side * (POST - .15), y, 0), .012, 5)
  line([v(-HOOK, ROWS[0], 0), v(-4.6, 6.62, -.3), v(0, 6.72, -.62), v(4.6, 6.62, -.3), v(5.42, 6.2, -.05), v(5.42, DECK + 1.68, .02)])
  const glow = drawn(128, 128, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#ffe3a6ff'); g.addColorStop(.18, '#ffc566b0'); g.addColorStop(.45, '#ff9f3038'); g.addColorStop(1, '#ff9a2000'); c.fillStyle = g; c.fillRect(0, 0, 128, 128) })
  /** The number under a lamp; once measured, the voltage behind this lamp stands next to it. */
  const tag = (n: number, live?: boolean) => drawn(live === undefined ? 112 : 304, 96, c => {
    const wide = c.canvas.width; c.fillStyle = live === undefined ? '#0c1a30e6' : live ? '#0f6b4d' : '#a3271c'; c.beginPath(); c.moveTo(24, 4); c.arcTo(wide - 4, 4, wide - 4, 92, 22); c.arcTo(wide - 4, 92, 4, 92, 22); c.arcTo(4, 92, 4, 4, 22); c.arcTo(4, 4, wide - 4, 4, 22); c.fill()
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 62px ${head}`; c.fillText(String(n), live === undefined ? wide / 2 : 54, 51); if (live !== undefined) { c.fillRect(104, 20, 3, 56); c.font = `700 54px ${head}`; c.fillText(live ? '220 В' : '0 В', 204, 51) }
  })
  const pear = keep(new T.LatheGeometry([[0, -.2], [.07, -.19], [.13, -.14], [.165, -.05], [.15, .04], [.095, .12], [.07, .17]].map(([x, y]) => new T.Vector2(x, y)), 22)), socket = keep(new T.CylinderGeometry(.075, .085, .16, 14)), labels: T.Sprite[] = []
  for (const n of lampNumbers) {
    const { x, y } = lampAt(n), glass = keep(new T.MeshStandardMaterial({ color: off, roughness: .18, metalness: .05, emissive: WARM, emissiveIntensity: 0 })), halo = keep(new T.SpriteMaterial({ map: glow, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }))
    put(scene, pear, glass, x, y, 0, false); put(scene, socket, cap, x, y + .24, 0, false); const s = new T.Sprite(halo); s.position.set(x, y - .03, .2); s.scale.setScalar(1.55); scene.add(s); bulbs.push({ glass, halo })
    const label = keep(new T.SpriteMaterial({ map: tag(n), transparent: true, depthTest: false })), text = new T.Sprite(label); text.position.set(x, y - .41, .1); text.scale.set(.4, .34, 1); text.renderOrder = 4; scene.add(text); labels.push(text)
  }
  const ring = new T.Mesh(keep(new T.TorusGeometry(.29, .028, 10, 40)), keep(new T.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true }))); ring.visible = false; ring.renderOrder = 5; scene.add(ring)
  const warm = ROWS.map((y, i) => { const l = new T.PointLight(WARM, 0, 15, 1.7); l.position.set(i % 2 ? 1.6 : -1.6, y - .5, .9); scene.add(l); return l })

  /* The lift: a pair of scissors that opens as high as the lamp needs. */
  const lift = new T.Group(), top = new T.Group(), yellow = paint('#e2a21d', .5, .1), tyre = paint('#15191e', .9), STAGES = 4, ARM = 1.22; scene.add(lift); lift.position.z = LIFT.z; lift.add(top)
  put(lift, new T.BoxGeometry(LIFT.wide, .16, LIFT.deep), yellow, 0, DECK + .2, 0); for (const x of [-.52, .52]) for (const z of [-.33, .33]) { const w = put(lift, new T.CylinderGeometry(.12, .12, .12, 18), tyre, x, DECK + .12, z); w.rotation.x = Math.PI / 2 }
  const arms = Array.from({ length: STAGES * 4 }, (_, i) => { const m = put(lift, new T.BoxGeometry(ARM, .055, .035), i % 2 ? metal : yellow); m.position.z = (i % 4 < 2 ? -1 : 1) * (i % 2 ? .27 : .32); return m })
  put(top, new T.BoxGeometry(LIFT.wide, .07, LIFT.deep), yellow, 0, -.035, 0)
  for (const x of [-.72, 0, .72]) for (const z of [-.39, .39]) if (x || z < 0) put(top, new T.CylinderGeometry(.018, .018, LIFT.rail, 8), yellow, x, LIFT.rail / 2, z)
  for (const y of [.48, LIFT.rail]) { for (const z of [-.39, .39]) bar(top, yellow, v(-.72, y, z), v(.72, y, z), .018); for (const x of [-.72, .72]) bar(top, yellow, v(x, y, -.39), v(x, y, .39), .018) }
  /* The electrician, seen from the back: a helmet, a vest with reflecting stripes and a tester. */
  const cloths = paint('#2b3a55', .9), vest = paint('#e8641b', .75), stripe = keep(new T.MeshStandardMaterial({ color: '#eef3d8', roughness: .35, emissive: '#ccd6a8', emissiveIntensity: .3 })), skin = paint('#c98f69', .8), helmet = paint('#f4f6f8', .35)
  for (const x of [-.1, .1]) { put(top, new T.CapsuleGeometry(.085, .56, 4, 12), cloths, x, .42, 0); put(top, new T.BoxGeometry(.15, .08, .27), tyre, x, .04, -.03) }
  const chest = put(top, new T.CapsuleGeometry(.19, .34, 6, 18), vest, 0, 1.08, 0); chest.scale.z = .78; for (const y of [.98, 1.14]) { const band = put(top, new T.CylinderGeometry(.194, .194, .045, 22, 1, true), stripe, 0, y, 0, false); band.scale.z = .79 }
  put(top, new T.CylinderGeometry(.06, .07, .1, 12), skin, 0, 1.41, 0); put(top, new T.SphereGeometry(.125, 20, 16), skin, 0, 1.53, 0); const dome = put(top, new T.SphereGeometry(.15, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), helmet, 0, 1.56, 0); put(top, new T.CylinderGeometry(.185, .185, .018, 24), helmet, 0, 1.56, -.02); dome.scale.y = 1.08
  const rest = new T.Group(); top.add(rest); for (const s of [-1, 1]) { const a = put(rest, new T.CapsuleGeometry(.055, .42, 4, 10), cloths, s * .27, 1.05, 0); a.rotation.z = s * .12; put(rest, new T.SphereGeometry(.058, 12, 10), skin, s * .305, .79, 0) }
  const busy = new T.Group(); top.add(busy); const sleeve = put(busy, new T.CylinderGeometry(.052, .062, 1, 10), cloths), hand = put(busy, new T.SphereGeometry(.06, 12, 10), skin), probe = put(busy, new T.CylinderGeometry(.013, .02, 1, 8), paint('#d8341f', .5)), idle = put(busy, new T.CapsuleGeometry(.055, .42, 4, 10), cloths, 0, 1.05, 0), palm = put(busy, new T.SphereGeometry(.058, 12, 10), skin, 0, .79, 0); busy.visible = false

  /* People in front of the stage, seen from behind. The rows stand closer to the eye than the stage does, so the frame cuts them at the chest. */
  const coats = ['#3b4f78', '#7a3f4a', '#3f6a68', '#6b5a86', '#8a6a45', '#46566b'].map(c => paint(c, .95)), hairs = ['#17181d', '#2a1e19', '#3b2a20', '#1d1a22'].map(c => paint(c, .9)), knits = ['#b5423c', '#d9a441', '#dfe5ea', '#3f7f8c'].map(c => paint(c, 1)), face = paint('#b98263', .85)
  const coat = keep(new T.LatheGeometry([[.3, 0], [.285, .3], [.265, .62], [.27, .86], [.255, .98], [.19, 1.07], [.085, 1.12], [.07, 1.15]].map(([x, y]) => new T.Vector2(x, y)), 24)), sleeveShape = keep(new T.CapsuleGeometry(.072, .46, 4, 10)), skull = keep(new T.SphereGeometry(.118, 20, 16)), neck = keep(new T.CylinderGeometry(.052, .06, .12, 12)), mop = keep(new T.SphereGeometry(.136, 22, 16, 0, Math.PI * 2, 0, Math.PI * .62)), long = keep(new T.CapsuleGeometry(.105, .2, 5, 16)), knit = keep(new T.SphereGeometry(.142, 22, 12, 0, Math.PI * 2, 0, Math.PI * .5)), cuff = keep(new T.TorusGeometry(.132, .026, 8, 24)), ball = keep(new T.SphereGeometry(.048, 12, 10)), scarf = keep(new T.TorusGeometry(.098, .045, 10, 22)), tail = keep(new T.CapsuleGeometry(.042, .2, 4, 10))
  const crowd = [0, 1].map(row => {
    const line = new T.Group(); scene.add(line)
    for (let i = 0; i < 11; i++) {
      const seed = i * 7 + row * 5, one = new T.Group(), hair = hairs[seed % 4]!, own = coats[(i * 5 + row * 2) % 6]!, look = (i * 3 + row * 2) % 5; line.add(one)
      one.position.set((i - 5) * .96 + (row ? .46 : 0) + (seed % 5 - 2) * .045, 0, (seed % 3 - 1) * .1); one.scale.setScalar([1.04, 1.16, .92, 1.1, .98, 1.2, .88][seed % 7]!); one.rotation.y = (seed % 7 - 3) * .07
      put(one, coat, own).scale.z = .72; for (const s of [-1, 1]) { const a = put(one, sleeveShape, own, s * .285, .72, .01); a.rotation.z = s * .13 }
      put(one, neck, face, 0, 1.17, 0); const top = new T.Group(); top.position.set(0, 1.33, 0); top.rotation.z = (seed % 5 - 2) * .035; one.add(top); put(top, skull, face)
      const h = put(top, mop, hair, 0, .012, .012); h.rotation.x = .5
      if (look === 1 || look === 3) put(top, long, hair, 0, -.09, .045).scale.z = .62
      if (look === 2) { const m = knits[seed % 4]!; put(top, knit, m, 0, .03, 0); const c = put(top, cuff, m, 0, .035, 0); c.rotation.x = Math.PI / 2; put(top, ball, m, 0, .2, 0) }
      if (look === 4) { const t = put(top, tail, hair, 0, -.05, .15); t.rotation.x = -.25 }
      if (look !== 3 && seed % 2) { const c = put(one, scarf, knits[(seed + 1) % 4]!, 0, 1.15, 0); c.rotation.x = Math.PI / 2 }
    }
    return line
  })

  const now = { x: 0, y: LIFT.low }; let frame = 0, last = 0, dirty = true, visible = true, sent = 0
  type Move = { time: number; step?: (e: number) => void; start?: () => void; done?: () => void }
  let queue: Move[] = [], spent = 0
  function pose() {
    lift.position.x = now.x; top.position.y = now.y
    const low = DECK + .3, high = (now.y - .08 - low) / STAGES, tilt = Math.asin(Math.min(.98, high / ARM))
    arms.forEach((m, i) => { m.position.y = low + high * (Math.floor(i / 4) + .5); m.rotation.z = i % 2 ? tilt : -tilt })
    dirty = true
  }
  const between = (mesh: T.Mesh, a: T.Vector3, b: T.Vector3) => { mesh.position.copy(a).add(b).multiplyScalar(.5); mesh.scale.y = a.distanceTo(b); mesh.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()) }
  function size() { const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return; gl.setPixelRatio(Math.min(small ? 1.75 : 2, devicePixelRatio || 1)); gl.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; const half = Math.tan(cam.fov * Math.PI / 360), far = Math.max(3.95 / half, 6.05 / (half * cam.aspect)); cam.position.set(0, 4.1, far + 1.2); cam.lookAt(0, 3.36, 0); cam.updateProjectionMatrix(); const near = Math.max(5.7, cam.position.z - 11.2); crowd[0]!.position.z = near - 1.7; crowd[1]!.position.z = near; dirty = true }
  function loop(time: number) {
    frame = requestAnimationFrame(loop); const dt = Math.min(.1, (time - last) / 1000); last = time; if (!visible) return
    const move = queue[0]
    if (move) { if (!spent) move.start?.(); spent += calm ? move.time : dt; const k = Math.min(1, spent / move.time); move.step?.(k * k * (3 - 2 * k)); dirty = true; if (k >= 1) { queue.shift(); spent = 0; move.done?.() } }
    if (dirty) { dirty = false; gl.render(scene, cam) }
  }
  const press = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect(), p = new T.Vector3(); let best = 0, near = 38
    for (const n of lampNumbers) { const { x, y } = lampAt(n); p.set(x, y - .1, 0).project(cam); const d = Math.hypot(r.left + (p.x + 1) / 2 * r.width - e.clientX, r.top + (1 - p.y) / 2 * r.height - e.clientY); if (d < near) { near = d; best = n } }
    if (best) onChoose(best)
  }
  canvas.addEventListener('click', press as EventListener)
  const resized = new ResizeObserver(size), seen = new IntersectionObserver(e => { visible = e[e.length - 1]!.isIntersecting; dirty = true }); resized.observe(canvas); seen.observe(canvas); pose(); size(); frame = requestAnimationFrame(loop)
  return {
    choose(n) { ring.visible = !!n; if (n) { const { x, y } = lampAt(n); ring.position.set(x, y - .02, .22) } dirty = true },
    visit(n, work, then) {
      const to = liftAt(n), from = { x: 0, y: 0 }, lamp = lampAt(n), spot = work === 'measure' ? behind(n) : { x: lamp.x, y: lamp.y + .1 }, turn = ++sent
      queue = [{ time: .55 + Math.hypot(to.x - now.x, to.y - now.y) * .2, start: () => { from.x = now.x; from.y = now.y }, step: e => { now.x = from.x + (to.x - from.x) * e; now.y = from.y + (to.y - from.y) * e; pose() } },
        { time: .3, start: () => {
          const side = Math.sign(spot.x - to.x) || 1, a = v(side * .2, SHOULDER.up, SHOULDER.z - LIFT.z), goal = v(spot.x - to.x, spot.y - to.y, work === 'measure' ? .03 - LIFT.z : .2 - LIFT.z), reach = goal.clone().sub(a), palmAt = a.clone().add(reach.clone().multiplyScalar(work === 'measure' ? .56 : 1))
          between(sleeve, a, palmAt); hand.position.copy(palmAt); probe.visible = work === 'measure'; if (probe.visible) between(probe, palmAt, goal); idle.position.x = -side * .27; idle.rotation.z = -side * .12; palm.position.x = -side * .305; rest.visible = false; busy.visible = true
        } },
        { time: work === 'measure' ? .35 : .9, step: e => { if (work === 'swap') bulbs[n - 1]!.glass.color.set(e < .5 ? '#2b3038' : '#d9d2c0') } },
        { time: .2, start: () => { busy.visible = false; rest.visible = true }, done: () => { if (turn === sent) then() } }]
      spent = 0
    },
    power(on) { lever.position.y = DECK + (on ? 1.4 : 1.2); signal.emissiveIntensity = on ? 2.4 : 0; notice.visible = !on; dirty = true },
    mark(n, live) { const text = labels[n - 1]!; text.material.map = tag(n, live); text.scale.x = 1.08; dirty = true },
    shine(then) {
      ring.visible = false
      queue = [{ time: 1.5, step: e => { bulbs.forEach(({ glass, halo }, i) => { const k = Math.max(0, Math.min(1, e * 18 - i)); glass.emissiveIntensity = 1.25 * k; glass.color.set(k ? '#ffcf80' : off); halo.opacity = .8 * k; labels[i]!.material.opacity = 1 - k }); warm.forEach((l, i) => { l.intensity = 21 * Math.max(0, Math.min(1, e * 4.4 - i)) }) } }, { time: 1.3, done: then }]; spent = 0
    },
    dispose() { sent++; cancelAnimationFrame(frame); canvas.removeEventListener('click', press as EventListener); resized.disconnect(); seen.disconnect(); for (const x of trash) x.dispose() },
  }
}
