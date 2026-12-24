// The Moon as a turning globe, from the NASA colour and height maps. Sources are in CREDITS.md.
import * as T from 'three'
import colour from './media/moon/globe-colour.webp'
import slopes from './media/moon/globe-slopes.webp'

export type MoonGlobe = { hold: (still: boolean) => void; dispose: () => void }

export function moonGlobe(canvas: HTMLCanvasElement, onReady: () => void): MoonGlobe {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }), scene = new T.Scene(), cam = new T.OrthographicCamera(-1.01, 1.01, 1.01, -1.01, .1, 10), calm = matchMedia('(prefers-reduced-motion: reduce)')
  gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.25; cam.position.z = 4
  let left = 2, live = true, frame = 0, last = 0, speed = 1, target = 1, seen = true, dirty = true
  const loaded = () => { if (--left === 0 && live) { gl.render(scene, cam); onReady() } }, loader = new T.TextureLoader(), map = loader.load(colour, loaded), normalMap = loader.load(slopes, loaded)
  map.colorSpace = T.SRGBColorSpace; map.anisotropy = normalMap.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
  const shape = new T.SphereGeometry(1, 96, 64), skin = new T.MeshStandardMaterial({ map, normalMap, roughness: 1, metalness: 0 }), ball = new T.Mesh(shape, skin)
  ball.rotation.set(.12, -Math.PI / 2, 0); scene.add(ball)
  const sun = new T.DirectionalLight('#fff7ea', 4.6); sun.position.set(-3, 1.5, 2.6); scene.add(sun, new T.AmbientLight('#6f8fc4', .12))
  const size = () => { const r = canvas.clientWidth; if (!r) return; gl.setPixelRatio(Math.min(2, devicePixelRatio || 1)); gl.setSize(r, r, false); dirty = true }
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop); if (now - last < 30) return
    const dt = Math.min(.1, (now - last) / 1000); last = now; if (!seen || left > 0) return
    speed += (target - speed) * Math.min(1, dt * 4); if (calm.matches && !dirty) return
    if (!calm.matches) ball.rotation.y += dt * .09 * speed
    dirty = false; gl.render(scene, cam)
  }
  const resized = new ResizeObserver(size), watched = new IntersectionObserver(e => { seen = e[e.length - 1]!.isIntersecting; dirty = true }); resized.observe(canvas); watched.observe(canvas); size(); frame = requestAnimationFrame(loop)
  return {
    hold(still) { target = still ? 0 : 1 },
    dispose() { live = false; cancelAnimationFrame(frame); resized.disconnect(); watched.disconnect(); for (const x of [shape, skin, map, normalMap, gl]) x.dispose() },
  }
}
