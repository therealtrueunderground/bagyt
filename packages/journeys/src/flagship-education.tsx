import { useState } from 'react'
import type { Language } from './model'
import { compareFrames, milestones, observations, roles } from './flagship-observations'
import type { Point, Role } from './flagship-observations'
import './flagship-education.css'

type Props = { language:Language }
const position = ([x,y]:Point) => ({left:100*x/12+'%', bottom:100*y/6+'%'})
const pair = ([x,y]:Point) => '('+x+'; '+y+')'
const signed = (n:number) => n>0 ? '+'+n : String(n).replace('-','−')

function ImageGrid({role,a,b,delta}: {role:Role} & ReturnType<typeof compareFrames>) {
  // Both scales are one cell per unit. This is an image difference, not
  // a trajectory. The numerical reading below does not depend on layout.
  return <div className="bfe-image" aria-hidden="true" data-scene={role}>
    <div className="bfe-field">
      {role==='astronomer' ? <i className="bfe-jupiter"/> :
        <div className="bfe-land">
          {role==='cosmonaut' && b ? <>
            <i className="bfe-water" style={{left:'56%'}}/>
            <i className="bfe-dust" style={position(b)}/>
          </> : b ? <i className="bfe-water" style={{left:position(b).left}}/> :
            <i className="bfe-cloud"/>}
        </div>}
      <div className="bfe-grid"/>
      {[0,3,6,9,12].map(x=><span key={x} style={position([x,0])}>{x}</span>)}
      {[3,6].map(y=><span key={y} className="bfe-y" style={position([0,y])}>{y}</span>)}
      {delta && (delta[0]!==0 || delta[1]!==0) && <i className="bfe-vector" style={{
        ...position(a), width:100*Math.hypot(...delta)/12+'%',
        transform:'rotate('+Math.atan2(-delta[1],delta[0])+'rad)'
      }}/>}
      <i className="bfe-ref" style={position(a)}/>
      {b && <i className="bfe-point" style={position(b)}/>}
    </div>
  </div>
}

function History({language:lang,role}:Props & {role:Role}) {
  const t = (ru:string,kk:string) => lang==='ru' ? ru : kk
  const [year,setYear] = useState(observations[role].year)
  const selected = milestones.find(m=>m.year===year)!
  return <details data-edu-history="" className="bfe-history">
    <summary>{t('История наблюдений: от Галилея до Байконура и Арала',
      'Бақылау тарихы: Галилейден Байқоңыр мен Аралға дейін')}</summary>
    <div className="bfe-dates" role="group" aria-label={t('Выбери год','Жылды таңда')}>
      {milestones.map(m=><button key={m.year} type="button" data-edu-year={m.year}
        aria-pressed={m.year===year} onClick={()=>setYear(m.year)}>{m.year}</button>)}
    </div>
    <div data-edu-event={year} role="status" aria-atomic="true">
      <h4>{year} · {selected.title[lang]}</h4>
      <p>{selected.fact[lang]}</p>
      <a href={selected.url[lang]} hrefLang={'english' in selected ? 'en' : lang}
        target="_blank" rel="noopener noreferrer">{t('Источник','Дереккөз')}: {selected.credit[lang]} ↗</a>
    </div>
    <small>{t('Годы расположены по порядку, без масштаба. Факты пересказаны по источникам. Схемы и учебные данные созданы в BAĞYT.',
      'Жылдар ретімен берілген, аралықтары масштабқа сай емес. Деректердің мазмұны қысқаша берілді. Сызбалар мен оқу деректерін BAĞYT әзірледі.')}</small>
  </details>
}

function Observation({language:lang,role}:Props & {role:Role}) {
  const t = (ru:string,kk:string) => lang==='ru' ? ru : kk
  const [frame,setFrame] = useState(1)
  const [origin,setOrigin] = useState(0)
  const [axis,setAxis] = useState<0|1>(0)
  const record = observations[role]
  const report = compareFrames(role,origin,frame)
  const {a,b,delta} = report
  const missing = t('Облако закрыло берег. Это пропуск, а не ноль. Нужен другой снимок.',
    'Жағаны бұлт жапты. Мұнда дерек жоқ, бұл нөл емес. Басқа сурет қажет.')
  return <>
    <h4>{record.question[lang]}</h4>
    <p>{record.task[lang]}</p>
    <div className="bfe-work">
      <figure>
        <ImageGrid role={role} {...report}/>
        <figcaption>{t('Учебная схема. Отсчёт от нижнего левого угла: x вправо, y вверх. Кольцо отмечает начало, точка показывает выбранный кадр.',
          'Оқу сызбасы. Төменгі сол жақ бұрыштан сана: x оңға, y жоғары. Шеңбер бастапқы орынды, нүкте таңдалған кадрдағы орынды көрсетеді.')}</figcaption>
      </figure>
      <div className="bfe-inspector">
        <div className="bfe-axis" role="group" aria-label={t('Координата на графике','Графиктегі координата')}>
          <strong>{t('График по кадрам','Кадрлар графигі')}</strong>
          {([0,1] as const).map(index=><button key={index} type="button" aria-pressed={axis===index}
            data-edu-axis={index===0?'x':'y'} onClick={()=>setAxis(index)}>{index===0?'x':'y'}</button>)}
        </div>
        <div className="bfe-graph" role="group" aria-label={t('Выбери кадр на графике','Графиктен кадрды таңда')}>
          {record.frames.map((point,index)=><button key={index} type="button" data-edu-frame={index+1}
            aria-label={'Кадр '+(index+1)+': '+(point ? 'x = '+point[0]+', y = '+point[1] : missing)}
            aria-pressed={frame===index} onClick={()=>setFrame(index)}>
            <span>{point ? point[axis] : '?'}</span>
            <span className="bfe-bar">{point && <i style={{height:100*point[axis]/(axis===0?12:6)+'%'}}/>}</span>
            <b>№{index+1}</b>
          </button>)}
        </div>
        <label>{t('Сравнить с кадром','Бастапқы кадр')}
          <select data-edu-origin="" value={origin+1} onChange={e=>setOrigin(Number(e.target.value)-1)}>
            {record.frames.map((point,index)=>point && <option key={index} value={index+1}>№{index+1}</option>)}
          </select>
        </label>
        <div className="bfe-result" data-edu-result={frame+1} role="status" aria-atomic="true">
          {b && delta ? <>
            <span>№{origin+1} {pair(a)} → №{frame+1} {pair(b)}</span>
            <strong>{t('Вектор сдвига в клетках','Ығысу векторы (торкөз)')}: ({signed(delta[0])}; {signed(delta[1])})</strong>
            {frame===origin ? t('Выбран тот же кадр. Попробуй другой.','Дәл осы кадр таңдалды. Басқасын таңда.') :
              delta[0]===0 ? t('По горизонтали место то же, но высота другая.','Көлденең орны бірдей, биіктігі басқа.') :
              delta[1]===0 ? t('По вертикали точка осталась на месте.','Нүктенің биіктігі өзгермеді.') :
              t('Изменились обе координаты.','Екі координата да өзгерді.')}
          </> : missing}
        </div>
      </div>
    </div>
    <details>
      <summary>{t('Как прочитать вектор и что он не показывает?','Векторды қалай оқимыз? Ол нені көрсетпейді?')}</summary>
      {b && delta && <p>x: {b[0]} − {a[0]} = {signed(delta[0])} · y: {b[1]} − {a[1]} = {signed(delta[1])}</p>}
      <p>{t('Вычти из координат точки координаты кольца. Если первое число отрицательное, точка сместилась влево. Если второе отрицательное, то вниз. Стрелка соединяет две отметки, а не рисует весь путь.',
        'Нүктенің координаталарынан шеңбердің координаталарын азайт. Бірінші сан теріс болса, белгі солға, екіншісі теріс болса, төмен қарай ығысқан. Жебе толық жолды емес, екі белгінің арасындағы ығысуды көрсетеді.')}</p>
      <p>{record.limit[lang]}</p>
      <p><strong>{t('На бумаге','Қағазда')}. </strong>{record.paper[lang]}</p>
      {role==='analyst' && <a href="https://www.usgs.gov/landsat-missions/landsat-collection-2-quality-assessment-bands"
        target="_blank" rel="noopener noreferrer" hrefLang="en">
        USGS · {t('Как отмечают облака на снимках Landsat (англ.)','Landsat суреттерінде бұлттарды белгілеу (ағылшынша)')} ↗</a>}
    </details>
  </>
}

export function FlagshipEducation({language}:Props) {
  const [role,setRole] = useState<Role>('astronomer')
  const heading = language==='ru' ? 'Математика в кадре: как заметить сдвиг?' : 'Кадрдағы математика: ығысуды қалай байқаймыз?'
  return <section lang={language} className="bfe" data-flagship-education="" data-kk-review="kk_review_pending" aria-label={heading}>
    <h3>{heading}</h3>
    <div className="bfe-roles" role="group" aria-label={language==='ru'?'Выбери профессию':'Мамандықты таңда'}>
      {roles.map(id=><button key={id} type="button" data-edu-role={id} aria-pressed={id===role}
        onClick={()=>setRole(id)}>{observations[id].name[language]}</button>)}
    </div>
    <Observation key={role} role={role} language={language}/>
    <History key={'history-'+role} role={role} language={language}/>
  </section>
}
