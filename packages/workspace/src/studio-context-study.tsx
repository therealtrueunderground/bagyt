import {useId,useLayoutEffect,useRef,useState} from 'react'
import {StudioNumberField} from './studio-inspector'
import {engineeringProperties} from './studio-properties'
import {ResearchStudyDetail,studyResearchCopy,type ResearchStudyContext} from './studio-research-study'
import {notebookStudyCopy,type NotebookStudyContext} from './studio-notebook-study'
import {StudioCareerPractice} from './studio-career-practice'
import './studio-context-study.css'

type Lang='ru'|'kk'
type Axis=[number,number,number]
export type StudioStudyContext = ResearchStudyContext | NotebookStudyContext |
 Readonly<{kind:'belt';name:string;speed:number}> |
 Readonly<{kind:'coordinates';name:string;position:Readonly<Axis>;parent?:string}> |
 Readonly<{kind:'logic';name:string;message:string;line?:number;column?:number;block?:string}> |
 Readonly<{kind:'cue';name:string;signal:string;when:0|1;source:'input'|'output';question:string}>
const levels=['plain','cause','math','research'] as const
type Level=(typeof levels)[number]

export function useResearchStudy(language:Lang){
 const [visit,setVisit]=useState<{study:ResearchStudyContext;trigger:HTMLButtonElement}>()
 const open=(study:ResearchStudyContext,trigger:HTMLButtonElement)=>setVisit({study,trigger})
 const overlay=visit&&<StudioContextStudy language={language} context={visit.study} paused={false} onClose={()=>{
  setVisit(undefined);requestAnimationFrame(()=>{if(visit.trigger.isConnected)visit.trigger.focus({preventScroll:true})})
 }}/>
 return {open,overlay}
}

/** Deliberately has no project, save or router authority. The active Studio,
 * selection, history and simulation frame stay mounted under the dialogue. */
export function StudioContextStudy({language,context,paused,onClose}:{
 language:Lang;context:StudioStudyContext;paused:boolean;onClose:()=>void
}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk
 const id=useId()
 const dialog=useRef<HTMLDialogElement>(null),heading=useRef<HTMLHeadingElement>(null)
 const careerTrigger=useRef<HTMLButtonElement>(null),returnScroll=useRef<number|undefined>(undefined)
 const [career,setCareer]=useState(false)
 const [level,setLevel]=useState<Level>('plain')
 const [speed,setSpeed]=useState(context.kind==='belt'?context.speed:0)
 const [bit,setBit]=useState<0|1>(0)
 const [prediction,setPrediction]=useState<boolean>()
 const fmt=(value:number)=>new Intl.NumberFormat(language,{maximumFractionDigits:8,useGrouping:false}).format(value)
 const captions={
  plain:t('Коротко','Қысқаша'),cause:t('Почему','Неліктен'),
  math:t('С числами','Сандармен'),research:t('Как проверить','Қалай тексеруге болады'),
 }
 const isResearch=context.kind==='station'||context.kind==='data-model'
 const research=isResearch?studyResearchCopy(language,context):undefined
 const notebook=context.kind==='notebook'?notebookStudyCopy(language,context):undefined
 const titles={
  belt:t('Что задаёт скорость ленты?','Таспа жылдамдығы нені анықтайды?'),
  coordinates:t('Откуда считаются X, Y, Z?','X, Y, Z қай нүктеден есептеледі?'),
  logic:t('Как прочитать ошибку программы?','Бағдарлама қатесін қалай түсінуге болады?'),
  cue:t('Как проверить условный отклик?','Шартты жауапты қалай тексереміз?'),
  station:research?.title??'', 'data-model':research?.title??'',notebook:notebook?.title??'',
 }
 const text=research?.text??notebook?.text??(context.kind==='belt'?{
  plain:t('Скорость говорит, сколько метров лента проходит за секунду. Знак указывает направление вдоль оси X самой ленты.',
   'Жылдамдық таспаның бір секундта неше метр жүретінін көрсетеді. Таңба таспаның өз X осі бойындағы бағытты білдіреді.'),
  cause:t('В сцене лента разгоняется, а груз перемещается при контакте с ней. Если груз проскальзывает, падает или встречает другую ленту, его путь может отличаться от движения поверхности. Сигнал реверса отделён от числовой настройки.',
   'Көріністе таспа үдейді, ал жүк таспамен жанасқанда қозғалады. Жүк сырғанаса, құласа не басқа таспаға өтсе, оның жолы таспа бетінің қозғалысынан өзгеше болуы мүмкін. Кері жүріс сигналы сандық баптаудан бөлек.'),
  math:t('Ниже расчёт за 3 секунды только для постоянной скорости без отдельного сигнала реверса. Это не показание физической сцены.',
   'Төмендегі есеп бөлек кері жүріс сигналы болмаған кездегі 3 секундтық тұрақты жылдамдыққа арналған. Бұл физикалық көріністің өлшемі емес.'),
  research:t('Когда лента выйдет на постоянную скорость, запиши положение груза в начале и через одинаковый интервал. Повтори с другой скоростью: груз, трение и условия контакта оставь прежними. Если путь отличается от расчёта, проверь проскальзывание и границы ленты.',
   'Таспа тұрақты жылдамдыққа жеткенде, жүктің бастапқы орнын және бірдей уақыттан кейінгі орнын жаз. Басқа жылдамдықпен қайтала: жүк, үйкеліс пен жанасу шарттары өзгермесін. Жол есептен өзгеше болса, сырғу мен таспа шегін тексер.'),
 }:context.kind==='coordinates'?{
  plain:t('Три числа указывают, где находится опорная точка объекта. В инспекторе они отсчитываются от родителя; если родителя нет, от начала сцены.',
   'Үш сан нысанның тірек нүктесінің орнын көрсетеді. Инспекторда олар ата-ана нысанынан, ал ол болмаса көріністің басынан есептеледі.'),
  cause:t('Если переместить или повернуть родителя, мировое положение дочернего объекта может измениться, хотя его локальные числа останутся прежними.',
   'Ата-ана нысанын жылжытсаң немесе бұрсаң, еншілес нысанның жергілікті сандары өзгермесе де, әлемдік орны өзгеруі мүмкін.'),
  math:t('Для чистого перемещения родителя без поворота, масштаба и смещения его опоры мировая координата равна координате родителя плюс локальная координата. При повороте сначала меняется ориентация локальных осей.',
   'Ата-ана нысаны бұрылмай, масштабы мен тірегі өзгермей тек жылжыса, әлемдік координата оның координатасына жергілікті координатаны қосқанға тең. Бұрылса, алдымен жергілікті осьтердің бағыты өзгереді.'),
  research:t('Запиши местные X, Y, Z. В сцене измени только X на один метр и сравни вид сверху и спереди. Проверь, почему направление на экране меняется с ракурсом, а X в той же системе координат нет.',
   'Жергілікті X, Y, Z мәндерін жаз. Көріністе тек X мәнін бір метрге өзгерт те, үстіңгі және алдыңғы көріністі салыстыр. Экрандағы бағыт ракурсқа қарай неге өзгеретінін, ал сол жүйедегі X неге өзгермейтінін тексер.'),
 }:context.kind==='cue'?{
  plain:t('Отклик показывает, совпадает ли прочитанный двоичный сигнал с твоим условием. Цвет показывает результат, но не передвигает объект.',
   'Жауап оқылған екілік сигналдың өз шартыңа сәйкес келетінін көрсетеді. Түс нәтижені көрсетеді, бірақ нысанды қозғалтпайды.'),
  cause:t('Сначала модель или программа публикует сигнал, затем деталь сравнивает его с условием. Неназначенный сигнал не равен нулю: при отсутствии данных цвет не меняется.',
   'Алдымен модель не бағдарлама сигнал береді, содан кейін бөлшек оны шартпен салыстырады. Тағайындалмаған сигнал нөл емес: дерек болмаса, түс өзгермейді.'),
  math:t('Выбери пробный бит, предскажи отклик и сравни. Это расчёт условия, не запуск твоей сцены.',
   'Сынақ битін таңда, жауапты болжа да салыстыр. Бұл көріністі іске қосу емес, шартты есептеу.'),
  research:t('В своей сцене запиши прогноз для 0 и 1. На паузе сделай шаг для каждого значения, сравни журнал сигналов и цвет. Убери выход из программы или переименуй сигнал и сравни отсутствие данных с нулём.',
   'Көріністе 0 мен 1 үшін болжам жаса. Кідірісте әр мәнге бір қадам орындап, сигнал журналын және түсті салыстыр. Бағдарламадан шығысты алып таста не сигнал атауын өзгерт те, деректің жоқтығын нөлмен салыстыр.'),
 }:{
  plain:t('Проверка нашла место, которое не может обработать. Одна ошибка может вызвать другие, поэтому начни с указанной строки или блока.',
   'Тексеру өңдей алмайтын орынды тапты. Бір қате басқаларына себеп болуы мүмкін, сондықтан көрсетілген жолдан не блоктан баста.'),
  cause:t('Синтаксис или связи определяют, что можно выполнить. Пока эта проверка не пройдена, результат на выходе нельзя считать проверенным.',
   'Синтаксис не байланыстар нені орындауға болатынын анықтайды. Бұл тексеруден өтпейінше, шығыс нәтижесін тексерілген деп санауға болмайды.'),
  math:t('В этом учебном редакторе двоичный сигнал равен 0 или 1. Для AND выход равен 1 только в случае 1 и 1; для остальных трёх сочетаний выход 0. Это проверка смысла, а не замена проверки синтаксиса или связей.',
   'Бұл оқу редакторында екілік сигнал 0 не 1 болады. AND шығысы тек 1 және 1 кезінде 1; қалған үш жұпта 0. Бұл мағынаны тексеру, синтаксис пен байланысты тексерудің орнына жүрмейді.'),
  research:t('Вернись к диагностике, открой указанное место и исправь одно условие. Повтори проверку, затем проверь два входных набора с разными ожидаемыми выходами. Изменение должно объяснять результат, а не просто убирать сообщение.',
   'Диагностикаға оралып, көрсетілген орынды аш та, бір шартты түзет. Қайта тексер, содан кейін күтілетін шығыстары әртүрлі екі кіріс жиынтығын сына. Өзгеріс хабарламаны жасырып қана қоймай, нәтижені түсіндіруі керек.'),
 })
 useLayoutEffect(()=>{
  const node=dialog.current
  if(node&&!node.open){node.showModal();heading.current?.focus()}
 },[])
 useLayoutEffect(()=>{
  if(career||returnScroll.current===undefined)return
  if(dialog.current)dialog.current.scrollTop=returnScroll.current
  returnScroll.current=undefined
  careerTrigger.current?.focus({preventScroll:true})
 },[career])
 const spatial=context.kind!=='logic'
 return <dialog className="studio-context-study" data-sp-study={context.kind} ref={dialog} aria-labelledby={id+'title'} onClose={onClose}>
  <header>
   <p className="studio-study-eyebrow">{t('Пояснение в Studio','Studio түсіндірмесі')}</p>
   <h2 ref={heading} id={id+'title'} tabIndex={-1}>{titles[context.kind]}</h2>
   <p data-sp-study-subject>{context.kind==='data-model'||context.kind==='notebook'?t('Текущий проект: ','Ағымдағы жоба: '):spatial?t('Текущий объект: ','Ағымдағы нысан: '):t('Язык: ','Тіл: ')}<strong>{context.name}</strong></p>
   {paused&&<p role="status">{t('Симуляция поставлена на паузу. Кадр сохраняется.','Симуляция кідіртілді. Кадр сақталады.')}</p>}
  </header>
  <div hidden={career}>
  <div className="studio-study-levels" role="group" aria-label={t('Способы объяснения','Түсіндіру тәсілдері')}>
   {levels.map(item=><button key={item} type="button" data-sp-study-level={item} aria-pressed={level===item}
    aria-controls={id+'topic'} onClick={()=>setLevel(item)}>{captions[item]}</button>)}
  </div>
  <section id={id+'topic'} aria-label={captions[level]} className="studio-study-topic" data-sp-study-topic={level}>
   <p>{text[level]}</p>
   {notebook&&<p data-sp-study-binding="notebook">{notebook.binding}</p>}
   {isResearch&&<ResearchStudyDetail study={context} language={language} level={level}/>}
   {context.kind==='coordinates'&&<p data-sp-study-position>{context.parent??t('Начало сцены','Көрініс басы')}: {context.position.map((n,i)=>'XYZ'[i]+' '+fmt(n)).join(' · ')} {t('м','м')}</p>}
   {context.kind==='logic'&&<p data-sp-study-diagnostic>{[
    context.line&&t('Строка ','Жол ')+context.line,context.column&&t('Столбец ','Баған ')+context.column,
    context.block&&t('Блок ','Блок ')+context.block,context.message,
   ].filter(Boolean).join(' · ')}</p>}
   {context.kind==='cue'&&<div data-sp-study-cue>
    <p>{context.question}</p><code>{context.signal} = {context.when}</code>
    {level==='math'&&<div className="studio-study-model">
     <label>{t('Пробный бит','Сынақ биті')} <select data-sp-study-bit value={bit} onChange={e=>{setBit(e.currentTarget.value==='1'?1:0);setPrediction(undefined)}}><option value="0">0</option><option value="1">1</option></select></label>
     <div className="sp-port-actions">
      <button type="button" data-sp-study-cue-predict="yes" onClick={()=>setPrediction(true)}>{t('Цвет изменится','Түс өзгереді')}</button>
      <button type="button" data-sp-study-cue-predict="no" onClick={()=>setPrediction(false)}>{t('Цвет не изменится','Түс өзгермейді')}</button>
     </div>
     {prediction!==undefined&&<output data-sp-study-cue-match={String(prediction===(context.when===bit))}>
      {context.when===bit?t('Условие выполнено, цвет отклика.','Шарт орындалды, жауап түсі.'):
        t('Условие не выполнено, исходный цвет.','Шарт орындалмады, бастапқы түс.')}
     </output>}
    </div>}
   </div>}
   {context.kind==='belt'&&level==='math'&&<div className="studio-study-model">
    <p>{t('В сцене','Көріністе')}: <strong data-sp-study-original-speed>{fmt(context.speed)} м/с</strong></p>
    <StudioNumberField language={language} label={t('Пробная скорость','Сынақ жылдамдығы')} code="speed" attribute="data-sp-study-value"
     min={engineeringProperties.speed.min} max={engineeringProperties.speed.max} step={engineeringProperties.speed.step}
     unit="speed" showUnit value={speed} onCommit={setSpeed}/>
    <output data-sp-study-displacement={speed*3}>
     {t('Перемещение','Орын ауыстыру')}: {fmt(speed)} м/с × 3 {t('с','с')} = {fmt(speed*3)} м. {t('Путь','Жол')}: {fmt(Math.abs(speed)*3)} м.
    </output>
   </div>}
  </section>
  <button type="button" data-sp-study-career ref={careerTrigger} onClick={()=>{returnScroll.current=dialog.current?.scrollTop??0;setCareer(true)}}>
   {t('Примерить профессию','Мамандықты байқап көру')}
  </button>
  </div>
  {career&&<StudioCareerPractice language={language} context={context} onBack={()=>setCareer(false)}/>}
  <footer>
   <p>{t('Проба в пояснении не меняет и не сохраняет проект.','Түсіндірмедегі сынақ жобаны өзгертпейді және сақтамайды.')}</p>
   <button type="button" className="sp-primary" data-sp-study-return onClick={()=>dialog.current?.close()}>
    {isResearch||notebook?t('Вернуться в работу','Жұмысқа оралу'):spatial?t('Вернуться к этому объекту','Осы нысанға оралу'):t('Вернуться к ошибке','Қатеге оралу')}
   </button>
  </footer>
 </dialog>
}
