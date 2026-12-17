import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {isGuide,type GuideLanguage} from './guide-model'
import {ReadingCanvas} from './v1-family-reading'
import {captureCanvas,currentGrant,openPng,revokeGrant,sharePng,stillGranted,type Grant} from './v1-family-vault'
import './v1-family.css'

const labels = {
  ru:{
    title:'Снимок для семьи', private:'Только по твоему выбору. Проект и черновики не передаются.',
    local:'Код действует до 24 часов только на этом устройстве, в том же приложении или профиле браузера. Он защищает снимок, но не закрывает доступ к Мастерской.',
    owner:'Покажи код только близким. Он виден один раз. Любой, кто знает код, сможет открыть этот снимок здесь.',
    copies:'Отзыв закроет доступ в BAĞYT, но не удалит уже сделанные копии.',
    save:'Сначала сохрани работу.', prepare:'Подготовить снимок', review:'Семья увидит только это изображение.',
    cancel:'Отмена', share:'Открыть семье доступ на 24 часа', preview:'Выбранный снимок для семьи',
    unavailable:'Не удалось проверить доступ. Нужны защищённое соединение и разрешение сохранять данные.',
    capture:'Не удалось получить снимок. Открой рабочий холст и попробуй ещё раз.',
    failed:'Не удалось подтвердить доступ. Проверь хранилище и закрой другие вкладки с этим проектом.',
    retry:'Проверить снова', until:'Доступ открыт до', revoke:'Отозвать доступ', revoked:'Доступ закрыт.',
    enter:'Перейти к просмотру', lock:'Закрыть снимок', code:'Код снимка', open:'Открыть снимок',
    hint:'Введи код там, где создали снимок: на том же устройстве, в том же приложении или профиле браузера.',
    invalid:'Не удалось открыть снимок. Проверь код и срок доступа.', accessClosed:'Доступ к снимку закрыт.', checking:'Проверяем доступ…'
  },
  kk:{
    title:'Отбасыңа арналған сурет',private:'Нені көрсететініңді өзің шешесің. Жобаң мен нобайларың берілмейді.',
    local:'Код тек осы құрылғыда, дәл осы қолданбада немесе браузер профилінде 24 сағатқа дейін жарамды. Код суретті қорғайды, бірақ Шеберханаға кіруді шектемейді.',
    owner:'Кодты тек жақындарыңа көрсет. Ол бір-ақ рет көрсетіледі. Кодты білетін кез келген адам осы жерден суретті аша алады.',
    copies:'Рұқсатты қайтарып алсаң, сурет BAĞYT-та жабылады. Бұрын жасалған көшірмелер жойылмайды.',
    save:'Алдымен жұмысыңды сақта.',prepare:'Суретті дайындау',review:'Отбасың осы суретті ғана көреді.',
    cancel:'Бас тарту',share:'Отбасыма 24 сағат көруге рұқсат беру',preview:'Отбасыңа көрсетуге таңдаған сурет',
    unavailable:'Рұқсатты тексеру мүмкін болмады. Қауіпсіз байланыс пен деректерді сақтауға рұқсат қажет.',
    capture:'Суретті алу мүмкін болмады. Жұмыс бетін ашып, қайталап көр.',
    failed:'Рұқсатты растау мүмкін болмады. Қойманы тексеріп, осы жоба ашылған басқа қойындыларды жап.',
    retry:'Қайта тексеру',until:'Рұқсаттың аяқталу уақыты:',revoke:'Рұқсатты қайтарып алу',revoked:'Рұқсат қайтарып алынды.',
    enter:'Суретті көруге өту',lock:'Суретті жабу',code:'Сурет коды',open:'Суретті ашу',
    hint:'Кодты сурет жасалған құрылғыда, сол қолданбада немесе сол браузер профилінде енгіз.',
    invalid:'Сурет ашылмады. Кодты және рұқсат мерзімін тексер.',accessClosed:'Суретті көруге берілген рұқсат тоқтады.',checking:'Рұқсат тексеріліп жатыр…'
  }
}

type Props = {lang:GuideLanguage;projectId:string;tool:'light'|'guide'|'plan';guide?:unknown;saved:boolean}
type Display = Awaited<ReturnType<typeof openPng>>
function Raster({png,alt,onReady,onError}:{png:Blob;alt:string;onReady?:()=>void;onError:()=>void}) {
  const ref = useRef<HTMLImageElement>(null)
  useLayoutEffect(()=>{
    const url = URL.createObjectURL(png)
    ref.current!.src = url
    return () => URL.revokeObjectURL(url)
  },[png])
  return <img ref={ref} alt={alt} onLoad={onReady} onError={onError}/>
}

export function V1Family(props:Props) {
  return <OwnerPanel key={props.projectId+':'+props.tool} {...props}/>
}

function OwnerPanel({lang,projectId,tool,guide,saved}:Props) {
  const t = labels[lang]
  const root = useRef<HTMLElement>(null)
  const revision = useRef(0)
  const [grant,setGrant] = useState<Grant|null>()
  const [code,setCode] = useState('')
  const [png,setPng] = useState<Blob|null>(null)
  const [decoded,setDecoded] = useState(false)
  const [working,setWorking] = useState(false)
  const [error,setError] = useState<'unavailable'|'capture'|'failed'>()
  const [nonce,retry] = useState(0)
  const [revoked,setRevoked] = useState(false)
  const reset = () => { setPng(null); setDecoded(false) }

  useEffect(()=>{
    let alive = true
    setError(undefined)
    setGrant(undefined)
    currentGrant(projectId).then(g=>{if (alive) setGrant(g)},()=>{if (alive) setError('unavailable')})
    return ()=>{alive=false}
  },[projectId,nonce])
  useLayoutEffect(()=>{ if (!saved) { revision.current++; reset() } },[saved])
  useEffect(()=>{
    if (!grant) return
    const timer = setTimeout(()=>{
      setCode(''); retry(i=>i+1)
    },Math.max(0,Math.min(86_400_000,grant.expires-Date.now())))
    return ()=>clearTimeout(timer)
  },[grant])

  const failedImage = () => { reset(); setError('capture') }
  async function prepare() {
    const previewRevision = revision.current
    setWorking(true);setError(undefined);setRevoked(false)
    try {
      const canvases = tool === 'guide'
        ? root.current?.querySelectorAll<HTMLCanvasElement>('canvas[data-guide-canvas="live"]')
        : document.querySelectorAll<HTMLCanvasElement>(tool==='plan'?'canvas[data-plan][data-plan-ready="true"]':'canvas[data-light-canvas="live"]')
      const canvas = canvases?.length === 1 ? canvases[0] : undefined
      if (!canvas) throw new Error('No live canvas')
      const chosen = await captureCanvas(canvas,tool==='plan')
      if (revision.current===previewRevision) setPng(chosen)
    } catch { if (revision.current===previewRevision) failedImage() }
    finally { setWorking(false) }
  }

  async function share() {
    if (!saved || !png || !decoded || working || grant!==null) return
    setWorking(true)
    try {
      const created = await sharePng(projectId,png)
      setGrant(created.grant);setCode(created.code);reset()
    } catch { reset();setError('failed') }
    finally { setWorking(false) }
  }
  async function revoke() {
    if (!grant || working) return
    setWorking(true);setError(undefined)
    try {
      if (await revokeGrant(grant)) {
        setCode('');setGrant(null);setRevoked(true)
      } else { setCode('');retry(i=>i+1) }
    } catch { setError('failed') }
    finally { setWorking(false) }
  }

  const reading = tool==='guide' && isGuide(guide) ? guide : null
  const canPrepare = tool!=='guide' || reading?.stops.some(s=>s.ru.trim()||s.kk.trim())
  return <section className="vf-panel" data-family-owner ref={root} aria-label={t.title}>
    <h2>{t.title}</h2>
    <p>{t.private}</p>
    {revoked && <p role="status">{t.revoked}</p>}
    {error && <div role="alert"><p>{t[error]}</p>{error!=='capture' &&
      <button type="button" className="v1-btn" onClick={()=>{setCode('');retry(i=>i+1)}}>{t.retry}</button>}</div>}
    {grant ? <>
      <p role="status">{t.until} {new Date(grant.expires).toLocaleString(lang==='kk'?'kk-KZ':'ru-KZ')}</p>
      {code && <><p>{t.owner}</p><code data-family-code>{code}</code></>}
      <p>{t.copies}</p>
      <div className="vf-actions">
        <a href="#family" className="v1-btn">{t.enter}</a>
        <button type="button" className="v1-btn v1-danger" data-family-revoke disabled={working} onClick={revoke}>{t.revoke}</button>
      </div>
    </> : grant===undefined ? (!error && <p role="status">{t.checking}</p>) :
      !saved ? <p>{t.save}</p> : png ? <>
        <Raster png={png} alt={t.preview} onReady={()=>setDecoded(true)} onError={failedImage}/>
        <p><strong>{t.review}</strong> {t.local}</p><p>{t.copies}</p>
        <div className="vf-actions">
          <button type="button" className="v1-btn v1-primary" data-family-share disabled={working||!decoded} onClick={share}>{t.share}</button>
          <button type="button" className="v1-btn" disabled={working} onClick={reset}>{t.cancel}</button>
        </div>
      </> : <>
        {reading && <ReadingCanvas guide={reading} lang={lang}/>}
        <button type="button" className="v1-btn" data-family-prepare
          disabled={!canPrepare||working||error==='failed'} onClick={prepare}>{t.prepare}</button>
      </>}
  </section>
}

// No project list, storage adapter, owner identity or plaintext in the viewer.
// Revocation is checked after decrypt and during display; backgrounding relocks.
export function V1FamilyViewer({lang}:{lang:GuideLanguage}) {
  const t = labels[lang]
  const pending = useRef(0)
  const [result,setResult] = useState<Display|null>(null)
  const [failed,setFailed] = useState<'invalid'|'accessClosed'|null>(null)
  const [busy,setBusy] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  const closeSnapshot = useRef<HTMLButtonElement>(null)
  const returnToCode = useRef(false)
  function lock(error:'invalid'|'accessClosed'|null=null,returnFocus=false) {
    pending.current++
    returnToCode.current=returnFocus&&!document.hidden
    if (field.current) field.current.value=''
    setBusy(false);setResult(null);setFailed(error)
  }
  useLayoutEffect(()=>{
    if(document.hidden)return
    if(result)closeSnapshot.current?.focus({preventScroll:true})
    else if(returnToCode.current){
      returnToCode.current=false
      field.current?.focus({preventScroll:true})
    }
  },[result])
  useEffect(()=>{
    const hide = () => { if (document.hidden) lock() }
    const leave = () => lock()
    document.addEventListener('visibilitychange',hide)
    window.addEventListener('pagehide',leave)
    return ()=>{
      pending.current++
      document.removeEventListener('visibilitychange',hide)
      window.removeEventListener('pagehide',leave)
    }
  },[])
  useEffect(()=>{
    if (!result) return
    let live=true
    let timer: ReturnType<typeof setTimeout>
    function check() {
      stillGranted(result!.grant).then(ok=>{
        if (!live) return
        if (!ok) lock('accessClosed',true)
        else timer=setTimeout(check,2000)
      },()=>{if (live) lock('invalid',true)})
    }
    check()
    return ()=>{ live=false;clearTimeout(timer) }
  },[result])

  async function unlock() {
    if (busy || !field.current) return
    const token = ++pending.current
    const code = field.current.value.trim()
    field.current.value=''
    setFailed(null);setBusy(true)
    try {
      const display=await openPng(code)
      if (token===pending.current && !document.hidden) setResult(display)
    } catch {
      if(token===pending.current){
        setFailed('invalid')
        if(!document.hidden)field.current?.focus({preventScroll:true})
      }
    }
    finally { if (token===pending.current) setBusy(false) }
  }

  return <section className="vf-panel vf-view" data-family-viewer aria-label={t.title}
    onKeyDown={e=>{
      if(result&&e.key==='Escape'){e.preventDefault();e.stopPropagation();lock(null,true)}
    }}>
    <h1>{t.title}</h1>
    {result ? <div data-family-result>
      <Raster png={result.png} alt={t.preview} onError={()=>lock('invalid',true)}/>
      <button ref={closeSnapshot} className="v1-btn" type="button" onClick={()=>lock(null,true)}>{t.lock}</button>
    </div> : <>
      <p>{t.hint}</p>
      <form onSubmit={e=>{e.preventDefault();void unlock()}} autoComplete="off">
        <label>{t.code}<input ref={field} data-family-input required maxLength={64} type="password"
          spellCheck={false} autoComplete="off" autoCapitalize="none" readOnly={busy}/></label>
        <button type="submit" className="v1-btn v1-primary" data-family-open disabled={busy}>{t.open}</button>
      </form>
      {failed && <p role="alert">{t[failed]}</p>}
      {busy && <p role="status">{t.checking}</p>}
    </>}
  </section>
}
