import { lazy, Suspense, useState } from 'react'
import { books, cube, edges, libraryWalk, walks, type Body, type Edge, type Walk } from './lunar-education-model'
import './lunar-education.css'

const Media = lazy(()=>import('@bagyt/journeys/flagship-media').then(m=>({default:m.FlagshipMedia})))
const topics = ['volume','vector','gravity','media'] as const
type Lang = 'ru'|'kk'
type Props = {lang:Lang; platform?:'web'|'mobile'|'desktop'; active?:boolean}
const translate = (lang:Lang)=>(ru:string,kk:string)=>lang==='ru' ? ru : kk

function Volume({lang}:{lang:Lang}) {
  const t = translate(lang)
  const [edge,resize] = useState<Edge>(2)
  const [split,separate] = useState(false)
  const {layer,volume} = cube(edge)
  const cells = Array.from({length:layer},(_,i)=><i key={i}/>)
  return <div className="ble-study">
    <h3>{t('Сколько маленьких кубиков в большом кубе?','Үлкен текшеде неше кішкентай текше бар?')}</h3>
    <figure>
      <div className="ble-stage" aria-hidden="true">
        {split ? <div className="ble-layers">
          {Array.from({length:edge},(_,i)=><div key={i} className="ble-grid"
            style={{gridTemplateColumns:'repeat('+edge+',1fr)'}}>{cells}</div>)}
        </div> : <div className="ble-box" style={{height:edge*23+'%'}}>
          {['left','right','top'].map(face=><div key={face} data-face={face} className="ble-grid"
            style={{gridTemplateColumns:'repeat('+edge+',1fr)'}}>{cells}</div>)}
        </div>}
      </div>
      <figcaption>{split ? t('Вид сверху на каждый слой. Одна клетка обозначает один кубик.',
        'Әр қабаттың үстінен қарағандағы көрінісі. Бір торкөз бір текшені білдіреді.') :
        t('Куб заполнен без зазоров. Каждый маленький кубик занимает 1 см³.',
          'Текше бос орын қалмайтындай толтырылған. Әр кішкентай текшенің көлемі 1 см³.')}</figcaption>
    </figure>
    <div className="ble-controls">
      <strong>{t('Ребро большого куба','Үлкен текшенің қыры')}</strong>
      <div className="ble-choices" role="group" aria-label={t('Длина ребра','Қырдың ұзындығы')}>
        {edges.map(n=><button key={n} type="button" data-lunar-edge={n} aria-pressed={n===edge}
          onClick={()=>resize(n)}>{n} см</button>)}
      </div>
      <button type="button" data-lunar-layers onClick={()=>separate(!split)}>
        {split ? t('Собрать куб','Текшені жинау') : t('Разложить по слоям','Қабаттарға бөлу')}
      </button>
      <div data-lunar-result="volume" role="status" aria-atomic="true">
        <strong>{edge} × {edge} × {edge} = {volume} см³</strong>
        {t('Кубиков в слое','Бір қабаттағы текше саны')}: {layer}. {t('Слоёв','Қабат саны')}: {edge}.<br/>
        {t('Площадь одной грани','Бір жағының ауданы')}: {edge} × {edge} = {layer} см².
      </div>
      <details>
        <summary>{t('Что будет, если удвоить ребро?','Қырын екі есе ұзартсақ, не болады?')}</summary>
        <p>{t('Сравни рёбра 2 и 4 см. В каждом ряду вдвое больше кубиков, рядов вдвое больше и слоёв тоже. Объём вырос в 8 раз! А во сколько раз выросла площадь одной грани?',
          'Қырлары 2 және 4 см текшелерді салыстыр. Қатардағы текше саны, қатар саны және қабат саны екі есе артты. Көлем 8 есе өсті! Ал бір жақтың ауданы неше есе өсті?')}</p>
      </details>
    </div>
  </div>
}

function Vector({lang}:{lang:Lang}) {
  const t = translate(lang)
  const [walk,choose] = useState<Walk>('corner')
  const [seconds,time] = useState<6|12>(6)
  const {dx,dy,distance,magnitude,speed} = libraryWalk(walk,seconds)
  const labels = {shelf:t('К полке','Сөреге'),corner:t('К окну через полку','Сөре арқылы терезеге'),return:t('К полке и назад','Сөреге барып қайту')}
  return <div className="ble-study">
    <h3>{t('Можно пройти 6 метров и не сместиться?','6 метр жүріп, орын ауыстырмауға бола ма?')}</h3>
    <figure>
      <div className="ble-stage" aria-hidden="true">
        <div className="ble-map" data-walk={walk}>
          <i className="ble-leg"/>
          {walk==='corner' && <i className="ble-turn"/>}
          {walk==='return' && <i className="ble-back"/>}
          {magnitude>0 && <i className="ble-arrow" style={{width:20*magnitude+'%',transform:'rotate('+Math.atan2(-dy,dx)+'rad)'}}/>}
          <b>A</b><b>B</b><b>C</b>
        </div>
      </div>
      <figcaption>{t('Библиотека: A — стол, B — полка, C — окно. Пунктиром показан путь, стрелкой — перемещение. Клетка: 1 м.',
        'Кітапхана: A — үстел, B — сөре, C — терезе. Үзік сызық жолды, жебе орын ауыстыруды көрсетеді. Бір торкөз 1 м.')}</figcaption>
    </figure>
    <div className="ble-controls">
      <div className="ble-choices" role="group" aria-label={t('От стола','Үстелден')}>
        {walks.map(id=><button key={id} type="button" data-lunar-walk={id} aria-pressed={id===walk}
          onClick={()=>choose(id)}>{labels[id]}</button>)}
      </div>
      <p>{t('От стола 3 м вправо до полки.','Үстелден сөреге дейін оңға қарай 3 м жүр.')}
        {walk==='corner' && t(' Затем 4 м вверх по плану до окна.',' Сосын сызба бойынша жоғары қарай терезеге дейін 4 м жүр.')}
        {walk==='return' && t(' Затем 3 м обратно к столу.',' Сосын үстелге қарай 3 м кері жүр.')}</p>
      <div data-lunar-result="vector" role="status" aria-atomic="true">
        <strong>{t('Путь','Жол')}: {distance} м · {t('Сдвиг','Ығысу')}: {magnitude} м</strong>
        {t('Вектор перемещения','Орын ауыстыру векторы')}: ({dx}; {dy}) м.
      </div>
      <details>
        <summary>{t('Как прочитать вектор?','Векторды қалай оқимыз?')}</summary>
        <p>{t('Первое число показывает сдвиг вправо, второе — вверх на плане. Длина вектора зависит только от начала и конца пути.',
          'Бірінші сан жоспардағы оңға қарай, екіншісі жоғары қарай ығысуды көрсетеді. Вектордың ұзындығы тек бастапқы және соңғы орынға тәуелді.')}</p>
        <p>{walk==='corner' ? '√(3² + 4²) = 5 м' : walk==='return' ?
          t('Старт и финиш совпали. У нулевого вектора нет направления, поэтому стрелки нет.',
            'Бастапқы және соңғы орын бірдей. Нөлдік вектордың бағыты жоқ, сондықтан жебе де жоқ.') :
          t('Путь прямой, без поворотов. Его длина равна длине вектора.','Жол түзу, бұрылыс жоқ. Жолдың ұзындығы вектордың ұзындығына тең.')}</p>
      </details>
      <details>
        <summary data-lunar-pace>{t('А если идти медленнее?','Баяу жүрсек ше?')}</summary>
        <div className="ble-choices" role="group" aria-label={t('Время в пути','Жолға кеткен уақыт')}>
          {([6,12] as const).map(n=><button key={n} type="button" data-lunar-seconds={n} aria-pressed={seconds===n}
            onClick={()=>time(n)}>{n} с</button>)}
        </div>
        <p role="status" data-lunar-speed>{t('Средняя путевая скорость','Жолдағы орташа жылдамдық')}: {distance} м / {seconds} с
          {distance*100%seconds===0 ? ' = ' : ' ≈ '}{String(Number(speed.toFixed(2))).replace('.',',')} м/с.</p>
        <p>{t('Время изменилось, а начало и конец пути те же. Изменится ли вектор?',
          'Уақыт өзгерді, ал жолдың басы мен соңы сол күйінде қалды. Вектор өзгере ме?')}</p>
      </details>
    </div>
  </div>
}

const force = (n:number)=>n.toFixed(2).replace('.',',')+' Н'
function Gravity({lang}:{lang:Lang}) {
  const t = translate(lang)
  const [body,select] = useState<Body>('earth')
  const [mass,load] = useState<1|2>(1)
  const {g,gravity,acceleration} = books(body,mass)
  const names = {earth:t('Земля','Жер'),moon:t('Луна','Ай')}
  return <div className="ble-study">
    <h3>{t('На Луне книгу легче поднять. А сдвинуть по столу?','Айда кітапты көтеру оңайырақ. Ал үстел үстімен жылжыту ше?')}</h3>
    <figure>
      <div className="ble-stage">
        <div className="ble-bars">
          {(['earth','moon'] as const).map(id=>{
            const value = books(id,mass).gravity
            return <div key={id} data-current={id===body}>
              <span>{names[id]} <strong>{force(value)}</strong></span>
              <div><i style={{width:value/20*100+'%'}}/></div>
            </div>
          })}
          <small>{t('Сила тяжести','Ауырлық күші')} · 0–20 Н</small>
        </div>
      </div>
      <figcaption>{t('Сравни одну и две книги. Масса каждой 1 кг. Длина полоски показывает силу тяжести.',
        'Бір және екі кітапты салыстыр. Әр кітаптың массасы 1 кг. Жолақ ұзындығы ауырлық күшін көрсетеді.')}</figcaption>
    </figure>
    <div className="ble-controls">
      <div className="ble-choices" role="group" aria-label={t('Где сравнить?','Қай жерде салыстырамыз?')}>
        {(['earth','moon'] as const).map(id=><button type="button" key={id} data-lunar-body={id}
          aria-pressed={body===id} onClick={()=>select(id)}>{names[id]}</button>)}
      </div>
      <div className="ble-choices" role="group" aria-label={t('Масса книг','Кітаптардың массасы')}>
        {([1,2] as const).map(n=><button key={n} type="button" data-lunar-books={n} aria-pressed={mass===n}
          onClick={()=>load(n)}>{n===1 ? t('Одна книга','Бір кітап') : t('Две книги','Екі кітап')}</button>)}
      </div>
      <p>{t('Теперь толкни книги по ровному столу с силой 2 Н. В этой модели трения нет.',
        'Енді кітаптарды тегіс үстел үстімен 2 Н күшпен итер. Бұл үлгіде үйкеліс жоқ.')}</p>
      <div data-lunar-result="gravity" role="status" aria-atomic="true">
        <strong>{names[body]} · {mass} кг · {force(gravity)}</strong>
        {t('Ускорение вдоль стола','Үстел бойымен үдеу')}: {acceleration} м/с²
      </div>
      <details>
        <summary>{t('Что меняется, а что нет?','Не өзгереді, не өзгермейді?')}</summary>
        <p>{t('На Луне слабее притяжение. Но масса, мера инертности, та же. Одинаковая сила вдоль стола даёт такое же ускорение. Добавь вторую книгу: теперь ускорение вдвое меньше.',
          'Айда тартылыс әлсіздеу. Бірақ инерттіліктің өлшемі болған масса өзгермейді. Үстел бойымен бірдей күш бірдей үдеу береді. Екінші кітапты қоссаң, үдеу екі есе азаяды.')}</p>
        <p>F = m × g ≈ {force(gravity)} · g = {String(g).replace('.',',')} м/с²<br/>a = 2 Н / {mass} кг = {acceleration} м/с²</p>
        <small>{t('Модель у поверхности. Значения g по таблице NASA','Беткі қабаттағы үлгі. g мәндері NASA кестесінен')}: <cite lang="en">Compare Earth and the Moon</cite>.</small>
      </details>
    </div>
  </div>
}

export function LunarEducation({lang,platform,active=true}:Props) {
  const t = translate(lang)
  const [topic,choose] = useState<typeof topics[number]>('volume')
  const labels = {volume:t('Объём','Көлем'),vector:t('Вектор','Вектор'),gravity:t('Тяжесть и инерция','Ауырлық пен инерция'),media:t('Видео NASA','NASA бейнелері')}
  const title = t('Опыты за столом','Үстел басындағы тәжірибелер')
  return <section className="ble" lang={lang} data-lunar-education="" data-kk-review="kk_review_pending" aria-label={title}>
    <h2>{title}</h2>
    <div className="ble-choices ble-topics" role="group" aria-label={t('Выбери тему','Тақырыпты таңда')}>
      {topics.map(id=><button type="button" key={id} data-lunar-topic={id} aria-pressed={topic===id}
        onClick={()=>choose(id)}>{labels[id]}</button>)}
    </div>
    {topic==='volume' && <Volume lang={lang}/>}
    {topic==='vector' && <Vector lang={lang}/>}
    {topic==='gravity' && <Gravity lang={lang}/>}
    {topic==='media' && active && <>
      <p>{t('Кадры и задания доступны без сети. YouTube не встроен.',
        'Кадрлар мен тапсырмаларды интернетсіз көруге болады. YouTube кірістірілмеген.')}
        {platform==='web' ? t(' Ссылки ведут на внешний сайт.',' Сілтемелер бөлек сайтқа апарады.') :
          t(' Для просмотра со взрослым можно скопировать адрес.',' Ересек адаммен бірге көру үшін сілтемені көшіріп алуға болады.')}</p>
      <Suspense fallback={<p role="status">{t('Открываем материалы…','Материалдар ашылып жатыр…')}</p>}>
        <Media language={lang} videoPlayback={platform==='web'||platform==='mobile'} mobile={platform==='mobile'}/>
      </Suspense>
    </>}
  </section>
}
