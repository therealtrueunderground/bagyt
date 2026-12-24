import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { Language } from './model'
import { earthBasis, earthNormal, earthSection, earthSectionRadius, earthRadii,
  airBandAt, airBandPick, earthLayers, atmosphereLayers, nightBand, type EarthMode } from './earth-model'
import {clamp, earthZoom, pinchCamera, wrapLongitude as longitude, type EarthCamera} from './earth-view'
import fragment from './earth-globe.frag?raw'
import dayMap from './earth-daymap.webp'
import './earth-globe.css'

// Original, unchanged JPEG: https://www.solarsystemscope.com/textures/download/2k_earth_daymap.jpg
// SHA-256 767ee1dc6eb3802699bfccf6f264880f8acd0b80de3191cd24984fe279b07b7c
// Solar System Scope / INOVE, CC BY 4.0. Credit and rendering changes below.
type Props = {
  camera: EarthCamera
  onCamera:(camera:EarthCamera)=>void
  sunlight:boolean
  reading?: string
  actualCrust?: boolean
  sampleKm?: number
  onBand?: (sample:{alt:number;air:number}) => void
  lang: Language
  mode: EarthMode
  latitude: number
  longitude: number
  sunLatitude: number
  sunLongitude: number
  onPick: (latitude: number, longitude: number) => void
  layer?: number
  onLayer?: (index: number) => void
}

const text = {
  ru: {
    surface: 'Поверни Землю и выбери точку', motion: 'Посмотри, где сейчас ночь в модели',
    interior: 'Коснись слоя на разрезе', atmosphere: 'Выбери высоту над поверхностью',
    enlarge: 'Приблизить', shrink: 'Отдалить', restore: 'Вернуться к выбранной точке и исходному масштабу',
    cut: 'Кора увеличена до 4 % радиуса, цвета условны.',
    actual: 'Толщина слоёв в масштабе. Цвета условны.',
    air: 'Высоты не в масштабе. Фиолетовый пояс: много озона, примерно 15–35 км.',
    spin: 'Вращай одним пальцем или мышью. Для увеличения разведи два пальца. Клавиши: стрелки для поворота, + и − для масштаба, Home для возврата.',
    enter: 'Enter выбирает точку в центре.', next: 'Enter выбирает следующий слой.',
    loading: 'Открываем карту…', map: 'Карта Земли', flat: '3D недоступно. Выбери точку на плоской карте или стрелками.',
    centre: 'Выбрать центр карты: 0° широты, 0° долготы. Другую точку выбери стрелками.',
    still: '3D недоступно. Исследуй слои с помощью переключателей.',
    missing: 'Карта недоступна. Остальные инструменты работают.',
    source: 'Снимки NASA Blue Marble и другие данные объединены в карту с усиленными цветами. В BAĞYT добавлены проекция и освещение. Это не вид в реальном времени.'
  },
  kk: {
    surface: 'Жерді айналдырып, нүкте таңда', motion: 'Модельде қазір қай жерде түн екенін қара',
    interior: 'Қимадағы қабатты таңда', atmosphere: 'Жер бетінен биіктікті таңда',
    enlarge: 'Жақындату', shrink: 'Алыстату', restore: 'Таңдалған нүкте мен бастапқы масштабқа оралу',
    cut: 'Жер қыртысы радиустың 4 %-ына дейін үлкейтілген, түстері шартты.',
    actual: 'Қабаттардың қалыңдығы масштабқа сай. Түстер шартты.',
    air: 'Биіктіктер масштабқа сай емес. Күлгін белдеуде озон көп, шамамен 15–35 км.',
    spin: 'Бір саусақпен немесе тінтуірмен айналдыр. Үлкейту үшін екі саусағыңды алшақтат. Көрсеткі пернелер бұрады, + және − масштабты өзгертеді, Home бастапқы көрініске қайтарады.',
    enter: 'Enter ортадағы нүктені таңдайды.', next: 'Enter келесі қабатты таңдайды.',
    loading: 'Карта ашылып жатыр…', map: 'Жер картасы', flat: '3D қолжетімсіз. Жазық картадан нүкте таңда немесе көрсеткі пернелерін бас.',
    centre: 'Картаның ортасын таңдау: ендік 0°, бойлық 0°. Басқа нүктені көрсеткі пернелерімен таңда.',
    still: '3D қолжетімсіз. Қабаттарды ауыстырып, зерттеп көр.',
    missing: 'Карта қолжетімсіз. Басқа құралдар жұмыс істейді.',
    source: 'NASA Blue Marble суреттері мен басқа деректер біріктіріліп, карта түстері қанық етіп берілген. BAĞYT проекция мен жарық қосты. Бұл нақты уақыттағы көрініс емес.'
  },
}

const radians = Math.PI / 180
const modes = { surface: 0, interior: 1, atmosphere: 2, motion: 3 }
const sizeFactor = (mode: Props['mode']) => mode === 'atmosphere' ? .303 : .446

// One analytic sphere and two clipping planes. One full-screen triangle,
// no scene graph, per-frame mesh allocation, or continuous animation loop.
const vertex = `#version 300 es
void main() {
  vec2 p = gl_VertexID == 0 ? vec2(-1., -1.) : gl_VertexID == 1 ? vec2(3., -1.) : vec2(-1., 3.);
  gl_Position = vec4(p, 0., 1.);
}`

function renderer(gl: WebGL2RenderingContext, image: HTMLImageElement) {
  const program = gl.createProgram(), texture = gl.createTexture()
  function dispose() {
    gl.deleteTexture(texture)
    gl.deleteProgram(program)
  }
  try {
    if (!program || !texture) throw new Error('WebGL unavailable')
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)
      if (!shader) throw new Error('WebGL unavailable')
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'WebGL')
    gl.useProgram(program)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.generateMipmap(gl.TEXTURE_2D)
    if (gl.getError() !== gl.NO_ERROR) throw new Error('WebGL texture unavailable')
    const u = (key: string) => gl.getUniformLocation(program, key)
    const size = u('uSize'), radius = u('uRadius'), scale = u('uScale'), camera = u('uBasis')
    const mode = u('uMode'), layer = u('uLayer'), sun = u('uSun'), pin = u('uPin'), sunlight = u('uSunlight')
    const cuts = u('uCuts'), faceA = u('uFaceA'), faceB = u('uFaceB'), sample = u('uSample')
    gl.uniform2f(u('uOzone'),airBandAt(15),airBandAt(35))
    return {
      dispose,
      draw(props: Props, lat: number, lon: number, zoom: number, dpr: number) {
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight
        gl.viewport(0, 0, w, h)
        gl.uniform2f(size, w, h)
        gl.uniform1f(radius, sizeFactor(props.mode) * Math.min(w, h) * zoom)
        gl.uniform1f(scale, dpr)
        const frame = earthBasis(lat, lon)
        gl.uniformMatrix3fv(camera, false, frame)
        if (props.mode === 'interior') {
          const [a,b] = earthSection(frame, earthBasis(props.latitude, props.longitude))
          gl.uniform3f(faceA,...a)
          gl.uniform3f(faceB,...b)
          gl.uniform3f(cuts,...earthRadii(!!props.actualCrust))
        }
        if (props.mode === 'atmosphere') gl.uniform1f(sample,props.sampleKm === undefined ? -1 : airBandAt(props.sampleKm))
        gl.uniform1i(mode, modes[props.mode])
        gl.uniform1i(sunlight,props.sunlight?1:0)
        gl.uniform1i(layer, props.layer ?? 0)
        gl.uniform3f(sun, ...earthNormal(props.sunLatitude, props.sunLongitude))
        gl.uniform3f(pin, ...earthNormal(props.latitude, props.longitude))
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
    }
  } catch (error) {
    dispose()
    throw error
  }
}

type Status = 'loading' | 'webgl2' | 'flat' | 'missing'
type Zoom = 'in' | 'out' | 'reset'

function attach(canvas: HTMLCanvasElement, initial: Props, setStatus: (s: Status) => void) {
  let props = initial
  let {lat,lon,zoom} = props.camera
  let gpu: ReturnType<typeof renderer> | undefined
  let frame = 0, stopped = false
  let w = canvas.clientWidth, h = canvas.clientHeight
  function paint() {
    if (frame || !gpu || stopped || !w || !h) return
    frame = requestAnimationFrame(() => {
      frame = 0
      const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(640000 / (w * h)))
      const width = Math.max(1, Math.round(w * dpr)), height = Math.max(1, Math.round(h * dpr))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      gpu?.draw(props, lat, lon, zoom, dpr)
    })
  }
  function move(a: number, b: number, z: number) {
    lat = clamp(a, -90, 90)
    lon = longitude(b)
    zoom = earthZoom(props.mode,z)
    paint()
  }
  function commit() {
    const camera=props.camera
    if (lat!==camera.lat || lon!==camera.lon || zoom!==camera.zoom) props.onCamera({lat,lon,zoom})
  }
  function magnify(command: Zoom) {
    if (pointers.size) return
    if (command === 'reset') move(props.latitude, props.longitude, 1)
    else move(lat, lon, zoom * (command === 'in' ? 1.25 : .8))
    commit()
  }
  const pointers = new Map<number, {x:number, y:number}>()
  let dragged = false
  function span() {
    const [a,b]=pointers.values()
    if (!a || !b) return
    const box=canvas.getBoundingClientRect()
    return {
      x:(a.x+b.x-box.width)/2-box.left, y:box.top+(box.height-a.y-b.y)/2,
      distance:Math.hypot(a.x-b.x,a.y-b.y),
    }
  }
  let pinch:{camera:EarthCamera;from:NonNullable<ReturnType<typeof span>>}|undefined
  function down(event: PointerEvent) {
    if (event.button !== 0 || pointers.size >= 2) return
    canvas.focus({ preventScroll: true })
    canvas.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId, {x:event.clientX,y:event.clientY})
    dragged=pointers.size>1
    const from=span()
    if (from && from.distance>=5) pinch={camera:{lat,lon,zoom},from}
  }
  function drag(event: PointerEvent) {
    const prev = pointers.get(event.pointerId)
    if (!prev) return
    const x = event.clientX, y = event.clientY
    if (!dragged && Math.hypot(x-prev.x,y-prev.y)<=4) return
    dragged = true
    pointers.set(event.pointerId, {x,y})
    const radius=sizeFactor(props.mode)*Math.min(w,h)
    const to=span()
    if (to) {
      if (!pinch && to.distance>=5) pinch={camera:{lat,lon,zoom},from:to}
      if (pinch) {
        const next=pinchCamera(props.mode,pinch.camera,radius,pinch.from,to)
        move(next.lat,next.lon,next.zoom)
      }
    } else {
      const unit = radians * radius * zoom
      if (unit) move(lat + (y - prev.y) / unit, lon - (x - prev.x) / unit, zoom)
    }
  }
  function resetGesture() {
    if (!pointers.size) return
    const captured=[...pointers.keys()]
    pointers.clear()
    pinch=undefined
    for (const id of captured) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    ;({lat,lon,zoom}=props.camera)
    paint()
  }
  function cancel(event: PointerEvent) {
    if (pointers.has(event.pointerId)) resetGesture()
  }
  function pick(event: PointerEvent) {
    if (!pointers.has(event.pointerId)) return
    drag(event) // The final position can arrive without a pointermove.
    pointers.delete(event.pointerId)
    pinch=undefined
    if (pointers.size) return
    if (dragged) { commit(); return }
    const rect = canvas.getBoundingClientRect()
    const radius = Math.min(rect.width, rect.height) * sizeFactor(props.mode) * zoom
    if (!radius) return
    const x = (event.clientX - rect.left - rect.width / 2) / radius
    const y = (rect.height / 2 - event.clientY + rect.top) / radius
    const r = Math.hypot(x, y)
    if (props.mode === 'atmosphere') {
      const sample = airBandPick((r - 1) * 10)
      if (sample) props.onBand?.(sample)
      return
    }
    if (r > 1) return
    const z = Math.sqrt(1 - r * r)
    if (props.mode === 'interior') {
      const planes = earthSection(earthBasis(lat,lon),earthBasis(props.latitude,props.longitude))
      const length = earthSectionRadius(planes,x,y)
      if (length !== undefined) props.onLayer?.(earthRadii(!!props.actualCrust).filter(boundary=>length < boundary).length)
      return
    }
    const [ex,ey,ez,nx,ny,nz,fx,fy,fz] = earthBasis(lat, lon)
    const a = Math.asin(clamp(ey*x + ny*y + fy*z, -1, 1))
    const b = Math.atan2(ex*x + nx*y + fx*z, ez*x + nz*y + fz*z)
    props.onPick(a / radians, longitude(b / radians))
  }
  function wheel(event: WheelEvent) {
    // Never steal browser accessibility zoom or scrolling before focus.
    if (document.activeElement !== canvas || event.ctrlKey || event.metaKey || pointers.size || !event.deltaY) return
    event.preventDefault()
    magnify(event.deltaY > 0 ? 'out' : 'in')
  }
  function key(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (pointers.size) {
      if (event.key==='Escape') {
        event.preventDefault()
        event.stopPropagation()
        resetGesture()
      }
      return
    }
    const amount = (event.shiftKey ? 2 : 12) / zoom
    switch (event.key) {
      case 'ArrowUp': move(lat + amount, lon, zoom); break
      case 'ArrowDown': move(lat - amount, lon, zoom); break
      case 'ArrowRight': move(lat, lon + amount, zoom); break
      case 'ArrowLeft': move(lat, lon - amount, zoom); break
      case 'Home': magnify('reset'); break
      case '=': case '+': magnify('in'); break
      case '-': magnify('out'); break
      case 'Enter':
        if (props.mode === 'interior' || props.mode === 'atmosphere') {
          const count = props.mode === 'interior' ? earthLayers.length : atmosphereLayers.length
          props.onLayer?.(((props.layer ?? 0) + 1) % count)
        } else props.onPick(lat, lon)
        break
      default: return
    }
    if (event.key.startsWith('Arrow')) commit()
    event.preventDefault()
    event.stopPropagation()
  }

  const image = new Image()
  function start() {
    if (stopped || !image.naturalWidth) return
    try {
      const gl = canvas.getContext('webgl2', { antialias: false, depth: false, premultipliedAlpha: true })
      if (!gl) { setStatus('flat'); return }
      gpu = renderer(gl, image)
      setStatus('webgl2')
      paint()
    } catch {
      setStatus('flat')
    }
  }
  function lost(event: Event) {
    event.preventDefault()
    resetGesture()
    gpu = undefined
    setStatus('flat')
  }
  image.onload = start
  image.onerror = () => setStatus('missing')
  image.src = dayMap
  const resize = new ResizeObserver(([size]) => {
    if (size) {
      w = size.contentRect.width
      h = size.contentRect.height
      paint()
    }
  })
  resize.observe(canvas)
  window.addEventListener('blur',resetGesture)
  document.addEventListener('visibilitychange',resetGesture)
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', start)
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', drag)
  canvas.addEventListener('pointerup', pick)
  canvas.addEventListener('pointercancel', cancel)
  canvas.addEventListener('lostpointercapture', cancel)
  canvas.addEventListener('keydown', key)
  canvas.addEventListener('wheel', wheel, {passive: false})
  return {
    magnify,
    update(next: Props) {
      const nextCamera=next.camera, old=props.camera
      if (next.mode!==props.mode || next.latitude!==props.latitude || next.longitude!==props.longitude ||
          old.lat!==nextCamera.lat || old.lon!==nextCamera.lon || old.zoom!==nextCamera.zoom) {
        resetGesture()
        ;({lat,lon,zoom}=nextCamera)
      }
      props=next
      paint()
    },
    dispose() {
      resetGesture()
      stopped = true
      image.onload = image.onerror = null
      resize.disconnect()
      window.removeEventListener('blur',resetGesture)
      document.removeEventListener('visibilitychange',resetGesture)
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', start)
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', drag)
      canvas.removeEventListener('pointerup', pick)
      canvas.removeEventListener('pointercancel', cancel)
      canvas.removeEventListener('lostpointercapture', cancel)
      canvas.removeEventListener('keydown', key)
      canvas.removeEventListener('wheel', wheel)
      cancelAnimationFrame(frame)
      gpu?.dispose()
    }
  }
}

function NightMask({sunLatitude, sunLongitude}: Pick<Props,'sunLatitude'|'sunLongitude'>) {
  const mask = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    const canvas = mask.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const {width, height} = canvas
    ctx.clearRect(0,0,width,height)
    ctx.fillStyle = 'rgba(3,12,38,.76)'
    for (let y=0; y<height; y++) {
      const band = nightBand(90 - (y+.5)*180/height, sunLatitude, sunLongitude)
      const x = band.left*width, span = band.width*width
      ctx.fillRect(x,y,span,1)
      if (x < 0) ctx.fillRect(x+width,y,span,1)
      if (x+span > width) ctx.fillRect(x-width,y,span,1)
    }
  },[sunLatitude,sunLongitude])
  return <canvas aria-hidden="true" data-earth-night="" ref={mask} width={720} height={360}/>
}

function FlatProfile({mode, layer, lang, onLayer}: Props) {
  const air = mode === 'atmosphere'
  const layers = air ? atmosphereLayers : earthLayers
  const active = layers[layer ?? 0]
  const t = lang === 'ru'
  return <div data-earth-profile={mode} className="eg-profile">
    <strong>{air ? (t ? '↑ Высота' : '↑ Биіктік') : (t ? '↓ Глубина' : '↓ Тереңдік')}</strong>
    <ol>
      {(air ? [...layers].reverse() : layers).map(item=><li key={item.id} aria-current={item===active?'true':undefined}>
        <button type="button" aria-pressed={item===active} onClick={()=>onLayer?.(layers.findIndex(candidate=>candidate.id===item.id))}>
          <span>{item.name[lang]}</span>
          <span>{Math.min(item.topKm,item.bottomKm)}–{Math.max(item.topKm,item.bottomKm)} км</span>
        </button>
      </li>)}
    </ol>
    <span>{t ? 'Схема слоёв, не в масштабе' : 'Қабаттар сұлбасы масштабқа сай емес'}</span>
  </div>
}

function FlatMap({ lang, latitude, longitude: lon, onPick, sunlight, sunLatitude, sunLongitude }: Props) {
  return <button type="button" className="eg-flat" aria-label={text[lang].centre}
    aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Enter Space"
    onClick={event => {
      if (!event.detail) { onPick(0,0); return }
      const box = event.currentTarget.getBoundingClientRect()
      onPick(clamp(90 - 180 * (event.clientY - box.top) / box.height, -90, 90),
        clamp(360 * (event.clientX - box.left) / box.width - 180, -180, 180))
    }} onKeyDown={event => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const delta = event.shiftKey ? 1 : 5
      if (event.key === 'ArrowUp') onPick(Math.min(latitude + delta, 90), lon)
      else if (event.key === 'ArrowDown') onPick(Math.max(latitude - delta, -90), lon)
      else if (event.key === 'ArrowRight') onPick(latitude, longitude(lon + delta))
      else if (event.key === 'ArrowLeft') onPick(latitude, longitude(lon - delta))
      else return
      event.preventDefault()
      event.stopPropagation()
    }}>
    <img width={2048} height={1024} src={dayMap} alt={text[lang].map} />
    {sunlight && <NightMask sunLatitude={sunLatitude} sunLongitude={sunLongitude}/>}
    <i style={{left: (lon + 180) / 3.6 + '%', top: (90 - latitude) / 1.8 + '%'}}/>
  </button>
}

export function EarthGlobe(props: Props) {
  const { lang, mode } = props, t = text[lang]
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<ReturnType<typeof attach> | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const id = useId()
  const sections = mode === 'interior' || mode === 'atmosphere'
  const live = status === 'webgl2'
  useEffect(() => {
    if (!canvas.current) return
    const api = attach(canvas.current, props, setStatus)
    scene.current = api
    return () => {
      api.dispose()
      scene.current = null
    }
  }, [])
  useLayoutEffect(() => scene.current?.update(props))
  return <figure className="eg" data-earth-globe={status} data-earth-lit={props.sunlight}>
    <div className="eg-view">
      <canvas ref={canvas} data-earth-canvas="" tabIndex={live ? 0 : -1} aria-hidden={!live}
        aria-label={t[mode]} aria-describedby={live?id:undefined} role="group" />
      {live && <div id={id} className="eg-keys">{t.spin} {sections ? t.next : t.enter}</div>}
      {status === 'flat' && !sections && <FlatMap {...props}/>}
      {(status === 'flat' || status === 'missing') && sections && <FlatProfile {...props}/>}
      <div className="eg-bar">
        <span>{live && <strong className="eg-reading"><span data-earth-zoom-level={props.camera.zoom}>{Number(props.camera.zoom.toFixed(2)).toString().replace('.',',')}×</span>{props.reading && ' · '+props.reading}</strong>}{status === 'flat' ? (sections ? t.still : t.flat) : status === 'webgl2' ? t[mode] : t[status]}</span>
        {live && <div className="eg-controls">
          {([['out', t.shrink, '−'], ['in', t.enlarge, '+'], ['reset', mode==='interior' ? (lang==='ru' ? 'Повернуть к разрезу' : 'Қимаға бұру') : t.restore, '↺']] as const)
            .map(([action, label, glyph]) => <button type="button" key={action} data-earth-zoom={action}
              aria-label={label} title={label} onClick={() => scene.current?.magnify(action)}>{glyph}</button>)}
        </div>}
      </div>
    </div>
    <figcaption>
      {live && sections && <div className="eg-limit">{mode === 'interior' ? (props.actualCrust ? t.actual : t.cut) : t.air}</div>}
      <details className="eg-credits">
        <summary>Solar System Scope · CC BY 4.0</summary>
        <div>{t.source}</div>
        <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener noreferrer">Earth Day Map · INOVE</a>
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
      </details>
    </figcaption>
  </figure>
}
