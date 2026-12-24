// The landing in 3D. Heights and speeds come from the model; this file only shows them.
import * as T from 'three'
import dayMap from '../../journeys/src/earth-daymap.webp'
import { moonGround } from './moon-ground'
import type { Descent } from './shift-model'

export type MoonScene = { fly: (flight: Descent, seconds: number, onStep: (index: number) => void, onEnd: () => void) => void; idle: () => void; dispose: () => void }

export function moonScene(canvas: HTMLCanvasElement): MoonScene {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }), small = matchMedia('(pointer: coarse)').matches
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.02
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(46, 1, .5, 60000); scene.background = new T.Color('#020306')
  const trash: { dispose(): void }[] = [gl], keep = <X extends { dispose(): void }>(x: X) => { trash.push(x); return x }
  const paint = (color: string, roughness: number, metalness: number) => keep(new T.MeshStandardMaterial({ color, roughness, metalness }))

  scene.add(moonGround(gl, small, keep, () => { dirty = true }))
  const sun = new T.DirectionalLight('#fff6e8', 4.4); sun.position.set(-90, 46, 34); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .05; sun.shadow.radius = 1.4
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 260 }); scene.add(sun, sun.target); // There is no air to scatter light, so a shadow is almost black. The ship alone gets a little light back from the bright ground.
  scene.add(new T.HemisphereLight('#8fa6c8', '#6b655c', .3))
  const stars = keep(new T.BufferGeometry()), dots: number[] = []
  for (let i = 0, s = 7; i < 700; i++) { const n = () => { s = Math.imul(s, 16807) % 0x7fffffff; return Math.abs(s) / 0x7fffffff }; const a = n() * Math.PI * 2, b = Math.asin(n()); dots.push(Math.cos(a) * Math.cos(b) * 40000, Math.sin(b) * 40000, Math.sin(a) * Math.cos(b) * 40000) }
  stars.setAttribute('position', new T.Float32BufferAttribute(dots, 3)); const night = new T.Points(stars, keep(new T.PointsMaterial({ color: '#8c96aa', size: small ? 1.9 : 1.4, sizeAttenuation: false }))); scene.add(night)
  // The Earth map is by Solar System Scope, see CREDITS.md. It is twice as large as it really looks from there: the page says so.
  const day = keep(new T.TextureLoader().load(dayMap, () => { dirty = true })); day.colorSpace = T.SRGBColorSpace; day.anisotropy = 4
  const earth = new T.Mesh(keep(new T.SphereGeometry(1220, 48, 32)), keep(new T.MeshStandardMaterial({ map: day, roughness: .75, metalness: 0 }))); earth.position.set(-9800, 9700, -33000); earth.rotation.set(.35, 2.4, .2)
  const air = new T.Mesh(keep(new T.SphereGeometry(1290, 48, 32)), keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { sun: { value: new T.Vector3(-90, 46, 34).normalize() } },
    vertexShader: 'varying vec3 n, v; varying vec3 w; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); w = normalize(mat3(modelMatrix) * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying vec3 n, v; varying vec3 w; uniform vec3 sun; void main() { float edge = 1. - abs(dot(n, v)); float ring = smoothstep(0., .34, 1. - edge) * pow(edge, 2.2); gl_FragColor = vec4(vec3(.32, .58, 1.) * ring * max(0., dot(w, sun) + .25) * 1.5, 1.); }' })))
  air.position.copy(earth.position); scene.add(earth, air)

  // The ship, built in metres: its feet stand on y = 0.
  const ship = new T.Group(); scene.add(ship)
  // What the metal of the ship mirrors: a bright ground below, a black sky above and the sun on the left.
  const mirror = new T.Scene(), shine = (geometry: T.BufferGeometry, color: string, force: number, x: number, y: number, z: number) => { const m = new T.Mesh(keep(geometry), keep(new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(force), side: T.DoubleSide }))); m.position.set(x, y, z); mirror.add(m) }
  shine(new T.SphereGeometry(50, 24, 12, 0, Math.PI * 2, Math.PI * .5, Math.PI * .5), '#a39c90', .62, 0, 0, 0); shine(new T.SphereGeometry(7, 16, 8), '#fff4e2', 16, -34, 18, 13); shine(new T.SphereGeometry(5, 16, 8), '#6d9be0', 1.6, -12, 14, -38)
  const maker = new T.PMREMGenerator(gl), around = keep(maker.fromScene(mirror, .02)); maker.dispose()
  const foilMap = (() => {
    // Crumpled foil: flat scraps, each with a tilt of its own.
    const n = 128, out = new Uint8Array(n * n * 4), dots = Array.from({ length: 420 }, (_, i) => { const r = (k: number) => { const q = Math.sin((i + 1) * k) * 43758.5453; return q - Math.floor(q) }; return [r(12.9) * n, r(78.2) * n, r(37.7) - .5, r(93.9) - .5] as const })
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let best = 1e9, who = dots[0]!; for (const d of dots) { const u = Math.abs(d[0] - x), v = Math.abs(d[1] - y), k = Math.min(u, n - u) ** 2 + Math.min(v, n - v) ** 2; if (k < best) { best = k; who = d } } out.set([128 + who[2] * 40, 128 + who[3] * 40, 250, 255], (y * n + x) * 4) }
    const map = keep(new T.DataTexture(out, n, n)); map.wrapS = map.wrapT = T.RepeatWrapping; map.repeat.set(3, 1); map.magFilter = T.LinearFilter; map.minFilter = T.LinearMipmapLinearFilter; map.generateMipmaps = true; map.needsUpdate = true; return map
  })()
  const gold = paint('#e6a63f', .4, .8), grey = paint('#d5dadf', .46, .4), dark = paint('#39424c', .55, .55), glass = paint('#16324f', .08, .85), bright = paint('#0b57d0', .45, .1), white = paint('#f1f3f5', .6, .05)
  gold.normalMap = foilMap; for (const m of [gold, grey, dark, glass, bright, white]) { m.envMap = around.texture; m.envMapIntensity = 1.15 }
  const add = (geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number) => { const m = new T.Mesh(keep(geometry), material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; ship.add(m); return m }
  // The lower stage: a foil box with cut corners, tanks between the legs, a white deck.
  add(new T.CylinderGeometry(2.15, 2.15, 1.5, 8).rotateY(Math.PI / 8), gold, 0, 2.55, 0); add(new T.CylinderGeometry(2.2, 2.2, .1, 8).rotateY(Math.PI / 8), dark, 0, 3.34, 0); add(new T.CylinderGeometry(2.2, 2.05, .12, 8).rotateY(Math.PI / 8), dark, 0, 1.76, 0)
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, tank = add(new T.CapsuleGeometry(.42, .5, 6, 18), i % 2 ? grey : white, Math.cos(a) * 2.02, 2.55, Math.sin(a) * 2.02); tank.scale.set(.85, 1, .85) }
  // The cabin: a cone with two slanted windows, a hatch, a porch and a ladder.
  add(new T.CylinderGeometry(1.18, 1.62, 1.2, 12), grey, 0, 4, 0); add(new T.CylinderGeometry(1.24, 1.24, .1, 24), dark, 0, 4.62, 0); add(new T.SphereGeometry(1.16, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), white, 0, 4.64, 0)
  for (const side of [-1, 1]) { const pane = add(new T.CylinderGeometry(.3, .3, .1, 3), glass, side * .52, 4.26, 1.26); pane.rotation.set(Math.PI / 2 - .34, 0, side * .38); add(new T.TorusGeometry(.3, .045, 6, 3), dark, side * .52, 4.26, 1.3).rotation.set(-.34, side * .38, Math.PI / 2) }
  add(new T.BoxGeometry(.78, .74, .08), dark, 0, 3.74, 1.58).rotation.x = -.34; add(new T.BoxGeometry(1.1, .07, .7), grey, 0, 3.42, 1.95)
  add(new T.BoxGeometry(1.1, .4, .05), bright, -1.28, 2.62, 1.62).rotation.y = -Math.PI / 4
  for (const side of [-.3, .3]) add(new T.CylinderGeometry(.035, .035, 3, 6), grey, side, 1.98, 2.62).rotation.x = -.24
  for (let i = 0; i < 8; i++) add(new T.CylinderGeometry(.026, .026, .6, 6), grey, 0, .72 + i * .35, 2.93 - i * .086).rotation.z = Math.PI / 2
  // Four blocks of small engines that turn the ship.
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, x = Math.cos(a) * 1.68, z = Math.sin(a) * 1.68; add(new T.BoxGeometry(.26, .3, .26), dark, x, 4.05, z); for (const up of [-1, 1]) { const cone = add(new T.ConeGeometry(.1, .24, 12, 1, true), grey, x, 4.05 + up * .24, z); if (up > 0) cone.rotation.x = Math.PI } }
  add(new T.CylinderGeometry(.04, .04, 1.3, 8), grey, .5, 6.1, 0); const dish = add(new T.SphereGeometry(.5, 22, 9, 0, Math.PI * 2, 0, 1.05), white, .5, 7.02, 0); dish.rotation.set(Math.PI - .7, 0, .3); add(new T.CylinderGeometry(.016, .016, 1.6, 6), grey, -.7, 6, -.3)
  const bell = add(new T.CylinderGeometry(.34, .8, .95, 28, 1, true), dark, 0, 1.25, 0); bell.material = keep(new T.MeshStandardMaterial({ color: '#4b545d', roughness: .42, metalness: .75, side: T.DoubleSide, envMap: around.texture }))
  const legs: T.Group[] = []
  const bar = (leg: T.Group, a: T.Vector3, b: T.Vector3, r: number) => { const m = add(new T.CylinderGeometry(r, r, a.distanceTo(b), 8), grey, 0, 0, 0); m.position.copy(a).lerp(b, .5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()); m.position.y -= 3.1; leg.add(m) }
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, out = (r: number, y: number, turn = 0) => new T.Vector3(Math.cos(a + turn) * r, y, Math.sin(a + turn) * r), foot = out(3.75, .2)
    // A leg hangs on its upper joint, so a hard landing can fold it.
    const leg = new T.Group(); leg.position.y = 3.1; ship.add(leg); legs.push(leg)
    bar(leg, out(2.02, 3.1), foot, .1); bar(leg, out(1.98, 1.85, .3), foot, .065); bar(leg, out(1.98, 1.85, -.3), foot, .065); leg.add(add(new T.CylinderGeometry(.5, .56, .18, 16), gold, foot.x, .09 - 3.1, foot.z))
  }
  const fire = new T.Group(); ship.add(fire); fire.position.y = .8
  // With no air around it the jet spreads out like a bell and fades, bright only at the nozzle.
  const jet = (top: number, bottom: number, l: number, color: string, force: number) => {
    const m = new T.Mesh(keep(new T.CylinderGeometry(top, bottom, l, 36, 1, true)), keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { ink: { value: new T.Color(color).multiplyScalar(force) } },
      vertexShader: 'varying vec3 n, v; varying float k; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -p.xyz; k = uv.y; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec3 n, v; varying float k; uniform vec3 ink; void main() { float face = abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(ink * pow(face, 2.4) * pow(k, 2.6), 1.); }' })))
    m.position.y = -l / 2; fire.add(m)
  }
  jet(.74, 2.5, 11, '#3f78ff', .5); jet(.62, 1.15, 6.5, '#8fb6ff', .75); jet(.42, .5, 3.2, '#fff3e0', 1.3)
  const glow = new T.PointLight('#a9ccff', 0, 90, 1.6); glow.position.y = -1; ship.add(glow)
  // Dust in a vacuum does not hang in clouds: the jet drives it along the ground in flat rays, and it stops with the engine.
  // A hard landing throws it up, and every grain falls back along its own arc.
  const grains = small ? 1500 : 3600, dust = keep(new T.BufferGeometry()), seeds = Float32Array.from({ length: grains * 4 }, (_, i) => { const k = Math.sin((i + 1) * 78.233) * 43758.5453; return k - Math.floor(k) })
  dust.setAttribute('position', new T.BufferAttribute(new Float32Array(grains * 3), 3)); dust.setAttribute('seed', new T.BufferAttribute(seeds, 4))
  const cloud = keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, jet: { value: 0 }, hit: { value: -1 }, span: { value: 1 } },
    vertexShader: `attribute vec4 seed; uniform float time, jet, hit, span; varying float ink;
      void main() {
        float turn = seed.x * 6.2832, ray = .55 + .45 * sin(turn * 9. + sin(turn * 4.) * 2.); vec3 p;
        if (hit >= 0.) { float out_ = 2. + seed.y * 11., up = 1.5 + seed.z * 7.5, high = up * hit - .81 * hit * hit; p = vec3(cos(turn) * (2.4 + out_ * hit), max(.05, high), sin(turn) * (2.4 + out_ * hit)); ink = high > 0. ? .85 : .85 * max(0., 1. - (hit - up / .81) * 2.); }
        else { float k = fract(seed.y + time * (.55 + seed.z * .5)), r = 1.6 + k * k * 46.; p = vec3(cos(turn) * r, .12 + r * .075 * seed.w * seed.w, sin(turn) * r); ink = jet * ray * smoothstep(0., .06, k) * pow(1. - k, 1.1) * .95; }
        vec4 view = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * view; gl_PointSize = min(90., span * (hit >= 0. ? .07 + seed.w * .13 : 1. + seed.w * 2.4) / -view.z);
      }`,
    fragmentShader: 'varying float ink; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.74, .72, .68), ink * smoothstep(1., .1, d)); if (gl_FragColor.a < .004) discard; }' }))
  const smoke = new T.Points(dust, cloud); smoke.frustumCulled = false; scene.add(smoke)
  const still = () => { cloud.uniforms.jet!.value = 0; cloud.uniforms.hit!.value = -1 }
  function blow(dt: number, burn: number) {
    const u = cloud.uniforms; u.time!.value += dt; if (u.hit!.value >= 0) { u.hit!.value += dt; if (u.hit!.value > 12) u.hit!.value = -1 }
    const want = burn > 0 && height < 42 ? (1 - height / 42) ** .7 : 0; u.jet!.value += (want - u.jet!.value) * Math.min(1, dt * (want ? 5 : 3.4)); if (u.jet!.value < .003) u.jet!.value = 0
    smoke.visible = u.jet!.value > 0 || u.hit!.value >= 0
  }

  let flight: Descent | null = null, clock = 0, rate = 1, step = (_: number) => {}, end = () => {}, frame = 0, last = 0, visible = true, dirty = true, height = 1500, lean = 0, leanTo = 0, drift = 0, settled = 0, sharpness = 1, slow = 0, count = 0
  const size = () => { const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return; gl.setPixelRatio(Math.min(small ? 1.6 : 2, devicePixelRatio || 1) * sharpness); gl.setSize(r.width, r.height, false); cloud.uniforms.span!.value = r.height * gl.getPixelRatio() * 1.18; cam.aspect = r.width / r.height; cam.updateProjectionMatrix(); dirty = true }
  function draw(dt: number) {
    let burn = 0
    if (flight) {
      clock += dt * rate; const { track } = flight, total = track.at(-1)!.t; let i = track.findIndex(m => m.t >= clock); if (i < 0) i = track.length - 1
      const b = track[i]!, a = track[Math.max(0, i - 1)]!, k = b.t > a.t ? Math.min(1, Math.max(0, (clock - a.t) / (b.t - a.t))) : 1; height = Math.max(0, a.h + (b.h - a.h) * k); burn = b.burn; step(i)
      if (clock >= total) { height = 0; if (flight.end !== 'soft') { leanTo = 1; still(); cloud.uniforms.hit!.value = 0 } flight = null; burn = 0; end() }
    }
    lean += (leanTo - lean) * Math.min(1, dt * 7); drift += dt * .05
    // Two legs fold and the ship leans on them: all four feet still stand on the ground, nothing goes below it.
    const fold = 1 - .55 * lean, slope = Math.atan2(3 * (1 - fold), 5.3); legs[0]!.scale.y = legs[3]!.scale.y = fold; bell.scale.y = 1 - .6 * lean; bell.position.y = 1.25 + .2 * lean
    ship.rotation.z = -slope; ship.position.y = height - 2.65 * Math.sin(slope)
    const flicker = .9 + Math.sin(drift * 900) * .06 + Math.sin(drift * 2300) * .05; fire.visible = burn > 0; fire.scale.set(.8 + burn * .3, burn * flicker, .8 + burn * .3); glow.intensity = burn * 900
    blow(dt, burn); sun.target.position.set(0, height, 0); sun.position.set(-90, height + 46, 34)
    // High above the valley the camera looks down at it. Near the ground it sinks beside the ship and lifts its eyes to the mountains and the Earth.
    const tall = cam.aspect < 1, low = 1 - Math.min(1, height / 260); settled += (low * low * (3 - 2 * low) - settled) * Math.min(1, dt * 2.2)
    const mix = (high: number, near: number) => high + (near - high) * settled, away = mix(tall ? 40 : 31, tall ? 27 : 19.5), turn = mix(.85, .5) + Math.sin(drift) * .14
    cam.position.set(Math.sin(turn) * away, height + mix(19, 2.9), Math.cos(turn) * away); cam.lookAt(0, height + mix(-3, tall ? 3.9 : 3.5), 0); gl.render(scene, cam)
  }
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop); const dt = Math.min(.1, (now - last) / 1000); last = now; if (!visible) return; if (!flight && !smoke.visible && Math.abs(leanTo - lean) < .002 && !dirty && matchMedia('(prefers-reduced-motion: reduce)').matches) return; dirty = false; draw(dt)
    // A slow phone gets a softer picture instead of a jerky one.
    slow += dt; if (++count === 45) { if (slow / count > .03 && sharpness > .55) { sharpness *= .8; size() } slow = count = 0 }
  }
  const resized = new ResizeObserver(size), seen = new IntersectionObserver(e => { visible = e[e.length - 1]!.isIntersecting; dirty = true }); resized.observe(canvas); seen.observe(canvas); size(); frame = requestAnimationFrame(loop)
  return {
    fly(next, seconds, onStep, onEnd) { flight = next; clock = 0; lean = leanTo = 0; still(); rate = next.track.at(-1)!.t / seconds; step = onStep; end = onEnd },
    idle() { flight = null; height = 1500; lean = leanTo = 0; still(); dirty = true },
    dispose() { cancelAnimationFrame(frame); resized.disconnect(); seen.disconnect(); for (const x of trash) x.dispose() },
  }
}
