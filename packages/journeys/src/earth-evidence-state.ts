import {airLayer, earthText, isEarthState, places, readEarth, type EarthState} from '@bagyt/journeys/earth-model'
import type {Language} from './model'

export type Branch = 'motion' | 'atmosphere'
export type Prediction = 'parallel' | 'diverge'
export type Run = 'first' | 'control' | 'contrast'
export type RecordState = {prediction:Prediction; step:'forecast'|Run}

export type EarthEvidenceSnapshot=Readonly<{
  version:1
  branch:Branch
  prediction:Prediction
  step:'control'|'contrast'
}>

const heights={first:[5,10], control:[2,8], contrast:[20,35]} as const
export function endpoint(state:EarthState, branch:Branch, run:Run, end:boolean): EarthState {
  if (branch==='atmosphere') {
    const alt=heights[run][end?1:0]
    return {...state,mode:branch,alt,air:airLayer(alt)}
  }
  const [latitude,longitude]=run==='contrast'?places[1]:places[0]
  return {...state,mode:branch,latitude,longitude,day:end?353.75:171.25,hour:12,tilt:run==='control'?0:23.44}
}

export function compare(state:EarthState, branch:Branch, run:Run) {
  const start=endpoint(state,branch,run,false), end=endpoint(state,branch,run,true)
  const a=readEarth(start), b=readEarth(end)
  const before=a.airReading?.temperatureC??a.observed.daylightHours
  const after=b.airReading?.temperatureC??b.observed.daylightHours
  const pressure=a.airReading && b.airReading ?
    {before:a.airReading.pressureHpa,after:b.airReading.pressureHpa} : undefined
  return {start,end,before,after,delta:after-before,pressure,place:a.place}
}
export type Pair=ReturnType<typeof compare>

// kk_review_pending. The two explanations make different predictions.
// Agreement with one low-altitude pair alone does not distinguish them.
export function wording(lang:Language, branch:Branch) {
  const t=(ru:string,kk:string)=>lang==='ru'?ru:kk
  const air=branch==='atmosphere'
  const {number,pressure:formatPressure}=earthText(lang)
  const unit=air?' °C':t(' ч',' сағ')
  const signed=(x:number)=>(x>0?'+':'')+number(x)
  const forecast=air ? {
    parallel:t('Выше всегда холоднее, и давление ниже.','Биіктеген сайын ауа үнемі салқындайды, қысым да төмендейді.'),
    diverge:t('Давление ниже, но воздух может стать теплее.','Қысым төмендейді, ал ауа жылынуы мүмкін.')
  } : {
    parallel:t('В декабре в обоих городах день короче.','Желтоқсанда екі қалада да күн қысқарады.'),
    diverge:t('В одном городе день короче, в другом длиннее.','Бір қалада күн қысқарса, екіншісінде ұзарады.')
  }
  const describe=(pair:Pair)=>{
    const {start,end,place,before,after,delta,pressure}=pair
    const label=air ? start.alt+' → '+end.alt+' км' :
      (place?.[lang==='ru'?2:3]??'')+' · '+t('июнь → декабрь','маусым → желтоқсан')+' · '+number(end.tilt)+'°'
    const change=number(before)+' → '+number(after)+unit+' ('+signed(delta)+unit+')'
    const barometer=pressure && formatPressure(pressure.before)+' → '+formatPressure(pressure.after)+' гПа'
    return {label,change,barometer,summary:label+': '+change+(barometer?', '+barometer:'')+'.'}
  }
  const limit=air ? t('Это стандартная атмосфера, не прогноз. Разные высоты не показывают, как за три часа менялась погода на одной станции.',
    'Бұл стандартты атмосфера моделі, ауа райы болжамы емес. Әртүрлі биіктіктегі мәндер бір станцияда үш сағат ішінде ауа райы қалай өзгергенін көрсетпейді.') :
    t('Модель не меняет расстояние до Солнца. По длине дня нельзя предсказать температуру, а по одному снимку нельзя измерить длину дня.',
      'Модельде Күнге дейінгі қашықтық өзгермейді. Күн ұзақтығына қарап ауа температурасын болжай алмаймыз. Бір суреттен күн ұзақтығын өлшей алмаймыз.')
  const finding=(opposite:boolean)=>air ? (opposite ?
    t('Давление уменьшилось в обеих парах, а во второй воздух стал теплее. Одного такого примера достаточно, чтобы оспорить «всегда холоднее».',
      'Екі салыстыруда да қысым төмендеді, ал екіншісінде ауа жылынды. «Үнемі салқындайды» деген пікірге бір қарсы мысал жеткілікті.') :
    t('Оба подъёма в одном слое. Они не отличают одну версию от другой. Что будет выше, на 20–35 км?',
      'Екі рет те бір қабаттың ішінде көтерілдік. Бұл екі болжамды ажыратуға жеткіліксіз. 20–35 км биіктікте не болады?')) :
    (opposite ?
      t('В Астане день стал короче, в Кейптауне длиннее. Одно общее расстояние не объяснит разные направления. В модели их даёт наклон оси.',
        'Астанада күн қысқарды, Кейптаунда ұзарды. Жер мен Күннің арақашықтығы ғана мұны түсіндіре алмайды. Модельде айырма осьтің көлбеулігінен туады.') :
      t('Без наклона в Астане оба дня одинаковы. Это проверка механизма в модели. А что получилось бы по другую сторону экватора?',
        'Ось тік болса, Астанада екі күннің ұзақтығы бірдей. Бұл модельдің қалай жұмыс істейтінін көрсетеді. Экватордың ар жағында ше?'))
  const rounding=t('Разность считаем до округления.','Айырманы дөңгелектеуден бұрын есептейміз.')
  return {t,forecast,describe,limit,finding,rounding}
}


// A valid choice is only meaningful together with the exact measured endpoint.
// Future and unrelated extensions are opaque; never repair them from tab storage.
export function isEarthEvidenceSnapshot(value:unknown,state:EarthState):value is EarthEvidenceSnapshot {
  const fields=['version','branch','prediction','step']
  if (!isEarthState(state)||!value||typeof value!=='object'||Array.isArray(value)||
      Object.keys(value).length!==fields.length||!fields.every(field=>Object.hasOwn(value,field))) return false
  const v=value as EarthEvidenceSnapshot
  if (v.version!==1||(v.branch!=='atmosphere'&&v.branch!=='motion')||v.branch!==state.mode||
      (v.prediction!=='parallel'&&v.prediction!=='diverge')||
      (v.step!=='control'&&v.step!=='contrast')) return false
  const expected=endpoint(state,v.branch,v.step,true)
  return expected.latitude===state.latitude && expected.longitude===state.longitude &&
    expected.day===state.day && expected.hour===state.hour && expected.tilt===state.tilt &&
    expected.air===state.air && expected.alt===state.alt
}

export function evidenceReport(snapshot:EarthEvidenceSnapshot,state:EarthState) {
  const {branch,prediction,step}=snapshot
  const a=compare(state,branch,'first'), b=compare(state,branch,step)
  const opposite=a.delta*b.delta<0
  const air=branch==='atmosphere'
  const report=(locale:Language)=>{
    const w=wording(locale,branch)
    return [air?w.t('Расчёт по стандарту USSA 1976.','USSA 1976 стандарты бойынша есеп.'):w.t('Модель длины дня.','Күн ұзақтығының моделі.'),
      w.finding(opposite),w.describe(a).summary,w.describe(b).summary,w.rounding,
      w.t('Первоначальное предположение: ','Алғашқы болжам: ')+w.forecast[prediction],w.limit].join(' ')
  }
  return {pair:{ru:report('ru'),kk:report('kk')},end:b.end}
}
