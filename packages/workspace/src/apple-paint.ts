// Photographs of apples for the data engineer's shift. Each one is drawn once in 3D and kept as a picture.
import * as T from 'three'
import type { Apple } from './shift-model'

const known = new Map<string, string>()
const curve = [[0, -.77], [.14, -.83], [.33, -.86], [.6, -.72], [.84, -.38], [.97, .04], [.95, .4], [.79, .7], [.5, .85], [.24, .78], [.08, .6], [0, .54]] as const
/** Returns a picture for every apple; an empty map when the device cannot draw 3D. */
export function paintApples(rows: readonly Apple[], side = 176): Map<string, string> {
  const fresh = rows.filter(row => !known.has(row.id))
  if (!fresh.length) return known
  let gl: T.WebGLRenderer
  try { gl = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }) } catch { return known }
  gl.setSize(side, side, false); gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.12
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, .1, 20); cam.position.set(0, 1.5, 4.9); cam.lookAt(0, .02, 0)
  scene.add(new T.HemisphereLight('#ffffff', '#8b8578', 1.5)); const sun = new T.DirectionalLight('#fff3df', 3.1); sun.position.set(-2.4, 3.6, 3); scene.add(sun)
  const body = new T.LatheGeometry(new T.SplineCurve(curve.map(([x, y]) => new T.Vector2(x, y))).getPoints(46), 56), stalk = new T.CylinderGeometry(.035, .05, .5, 8), brown = new T.MeshStandardMaterial({ color: '#5b4228', roughness: .9 })
  for (const row of fresh) {
    let seed = [...row.id].reduce((n, c) => n * 31 + c.charCodeAt(0), 7)
    const next = () => { seed = Math.imul(seed, 48271) % 0x7fffffff; return Math.abs(seed) / 0x7fffffff }
    const skin = document.createElement('canvas'); skin.width = 512; skin.height = 256; const c = skin.getContext('2d')!
    const base = new T.Color('#7ea33a').lerp(new T.Color('#e9c545'), Math.min(1, Math.max(0, (row.yellow - 22) / 62))), red = new T.Color(next() > .5 ? '#b3202a' : '#c42f22')
    c.fillStyle = `#${base.getHexString()}`; c.fillRect(0, 0, 512, 256)
    // Colour comes in stripes, stronger on the side that saw the sun.
    for (let i = 0; i < 420; i++) { const x = next() * 512, sunny = .45 + .55 * Math.cos((x / 512 - .3) * Math.PI * 2); c.strokeStyle = `#${red.getHexString()}`; c.globalAlpha = Math.min(1, row.red / 100 * (.3 + sunny * .62) * (.35 + next() * .65)) * .62; c.lineWidth = 3 + next() * 9; c.beginPath(); c.moveTo(x, 22 + next() * 40); c.bezierCurveTo(x + 5, 90, x - 5, 150, x + next() * 8, 236 - next() * 46); c.stroke() }
    for (let i = 0; i < 190; i++) { c.globalAlpha = .34; c.fillStyle = '#f6efcf'; c.beginPath(); c.arc(next() * 512, next() * 256, .7 + next() * .9, 0, 7); c.fill() }
    c.globalAlpha = .5; c.fillStyle = '#6d6a2c'; c.fillRect(0, 0, 512, 9); c.fillRect(0, 247, 512, 9)
    const map = new T.CanvasTexture(skin); map.colorSpace = T.SRGBColorSpace; map.wrapS = T.RepeatWrapping
    const peel = new T.MeshStandardMaterial({ map, roughness: .34, metalness: .02 }), group = new T.Group(), apple = new T.Mesh(body, peel), stem = new T.Mesh(stalk, brown)
    stem.position.y = .82; stem.rotation.z = (next() - .5) * .7; group.add(apple, stem); group.rotation.set((next() - .5) * .3, next() * 6.28, (next() - .5) * .34); const k = .92 + next() * .12; group.scale.set(k, k * (.94 + next() * .1), k); scene.add(group)
    gl.render(scene, cam); known.set(row.id, gl.domElement.toDataURL('image/png')); scene.remove(group); map.dispose(); peel.dispose()
  }
  body.dispose(); stalk.dispose(); brown.dispose(); gl.dispose(); gl.forceContextLoss()
  return known
}
