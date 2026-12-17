import {useState} from 'react'
import {measureStation,type Station} from './astronomy-station-domain'
import {StudioNumberField} from './studio-inspector'

type Lang='ru'|'kk'
type ExplainLevel='plain'|'cause'|'math'|'research'
export type ResearchStudyContext=Readonly<{
 kind:'station';name:string;entry:'inspector'|'diagnostic';contextLabel:string;
 snapshot:Pick<Station,'objects'|'setup'>;note?:string;
}> | Readonly<{
 kind:'data-model';name:string;entry:'inspector'|'diagnostic';contextLabel:string;task:'regression'|'classification';
 count:number;seed:number;splits:readonly number[];note?:string;issue?:string;
}>
export function studyResearchCopy(language:Lang,study:ResearchStudyContext){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk
 if(study.kind==='station')return {
  title:t('Что ограничивает сигнал станции?','Станция сигналын не шектейді?'),
  text:{plain:t('Макет измеряет свет от условного образца. Если не хватает питания или света, увеличить выдержку недостаточно.',
    'Макет шартты үлгіден келген жарықты өлшейді. Қорек не жарық жетіспесе, экспозицияны ұзарту жеткіліксіз.'),
   cause:t('Сначала проверяются выбранные детали, ориентация панели, расстояние и тень. Затем фильтр, выдержка и ориентация определяют условный сигнал.',
    'Алдымен таңдалған бөлшектер, панель бағыты, қашықтық және көлеңке тексеріледі. Содан кейін сүзгі, экспозиция және бағыт шартты сигналды анықтайды.'),
   math:t('В этом макете при исправных условиях сигнал пропорционален выдержке, пока не достигнет 100. Ниже вычисление для копии условий, не новое измерение сцены.',
    'Бұл макетте шарттар дұрыс болса, сигнал 100-ге жеткенше экспозицияға пропорционал. Төмендегі есеп шарттардың көшірмесіне арналған, көріністің жаңа өлшемі емес.'),
   research:t('Предскажи результат двух измерений с разной выдержкой. Если они оба дают ноль, исправь только причину отказа, затем повтори с прежними выдержками и сравни.',
    'Экспозициясы әртүрлі екі өлшемнің нәтижесін болжа. Екеуі де нөл болса, алдымен ақау себебін ғана түзет. Содан кейін бұрынғы экспозициялармен қайталап, салыстыр.'),
  },
 }
 const issue=study.issue
 const repair=issue?.startsWith('ROW:')||issue==='FORMAT'||issue==='LIMIT'?
  t('В черновике CSV нужны ровно два числа в каждой строке данных; десятичный разделитель — точка. Заголовок x,y необязателен. Ошибочный ввод не заменяет рабочую таблицу.',
    'CSV нобайының әр дерек жолында дәл екі сан керек; ондық бөлгіш — нүкте. x,y тақырыбы міндетті емес. Қате енгізілім жұмыс кестесін алмастырмайды.'):
   issue==='CONSTANT'?t('Когда все x в обучении одинаковы, данных недостаточно для оценки зависимости от x. Нужны разные x в обучающей выборке.',
    'Үйрету бөлігіндегі x мәндерінің бәрі бірдей болса, x-ке тәуелділікті бағалау мүмкін емес. Үйрету іріктемесінде әртүрлі x керек.'):
    issue==='LABELS'||issue==='TRAIN_LABELS'?t('Для классификации метки — 0 и 1; обучающая часть должна содержать оба класса.',
     'Жіктеу таңбалары — 0 және 1; үйрету бөлігінде екі класс та болуы керек.'):
     issue==='MIN_ROWS'?t('Три части набора требуют не менее восьми строк в этом инструменте.',
      'Бұл құралда жинақты үш бөлікке бөлу үшін кемінде сегіз жол керек.'):
      t('Обучение подбирает параметры, валидация помогает сравнить варианты, а отложенный тест нужен для финальной оценки.',
       'Үйрету параметрлерді таңдайды, валидация нұсқаларды салыстырады, ал бөлек тест қорытынды бағалауға керек.')
 return {
  title:t('Что показывает ошибка модели?','Үлгі қатесі нені көрсетеді?'),
  text:{plain:t('Сначала проверь входные числа, потом сравни ошибки на одинаковом разбиении. Меньшая ошибка обучения не гарантирует успех на новых данных.',
   'Алдымен кіріс сандарын тексер, содан кейін бірдей бөлудегі қателерді салыстыр. Үйрету қатесінің аз болуы жаңа деректерде жақсы нәтиже беруге кепіл емес.'),
   cause:repair,
   math:study.task==='regression'?t('MSE — среднее квадратов ошибок. Знак отклонения пропадает при возведении в квадрат. Пример ниже не переобучает рабочую модель.',
    'MSE — қателер квадраттарының орташа мәні. Квадратқа шығарғанда таңба жоғалады. Төмендегі мысал жұмыс үлгісін қайта үйретпейді.'):
    t('Log loss учитывает вероятность правильного класса, а не только ответ 0/1. Ниже два вымышленных случая, не метрика твоего набора.',
     'Log loss тек 0/1 жауабын емес, дұрыс класс ықтималдығын ескереді. Төменде екі ойдан шығарылған жағдай бар; бұл жинағыңның метрикасы емес.'),
   research:t('Проверь одну причину и не меняй сразу и данные, и ключ. Для сравнения конфигураций оставь те же строки и ключ, запиши прогноз, затем сравни обучение и валидацию.',
    'Бір себепті тексер: деректер мен кілтті бірден өзгертпе. Нұсқаларды салыстыру үшін жолдар мен кілтті сақтап, болжамды жаз да, үйрету мен валидацияны салыстыр.'),
  },
 }
}
export function ResearchStudyDetail({language,study,level}:{language:Lang;study:ResearchStudyContext;level:ExplainLevel}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk,format=new Intl.NumberFormat(language,{maximumFractionDigits:6})
 const [exposure,setExposure]=useState(study.kind==='station'?study.snapshot.setup.exposure:4)
 const [prediction,setPrediction]=useState(study.kind==='data-model'&&study.task==='regression'?-2:.25)
 if(study.kind==='station'){
  const base=measureStation(study.snapshot),trial=measureStation({...study.snapshot,setup:{...study.snapshot.setup,exposure}})
  return <>
   <p data-sp-study-binding={study.entry}>{study.contextLabel} · {t('исходный сигнал','бастапқы сигнал')}: <span data-sp-study-origin={base.signal}>{format.format(base.signal)}</span>/100.</p>
   {study.note&&<p data-sp-study-original-error>{study.note}</p>}
   {level==='math'&&<div className="studio-study-model">
    <StudioNumberField language={language} label={t('Пробная выдержка','Сынақ экспозициясы')} value={exposure} attribute="data-sp-study-input" code="exposure"
     min={1} max={8} step={1} onCommit={value=>{if(Number.isInteger(value))setExposure(value)}}/>
    <output data-sp-study-trial-value={trial.signal}>{t('На копии условий','Шарттар көшірмесінде')}: {format.format(trial.signal)}/100.</output>
   </div>}
  </>
 }
 const regression=study.task==='regression'
 const loss=regression?(prediction*prediction+1)/2:-(Math.log(prediction)+Math.log(.25))/2
 return <>
  <p data-sp-study-binding={study.entry}>{study.contextLabel} · {study.count} {t('строк','жол')} · seed {study.seed}
   {study.splits.length===3&&` · ${study.splits.join(' / ')}`}</p>
  {study.note&&<p data-sp-study-original-error>{study.note}</p>}
  {level==='math'&&<div className="studio-study-model">
   <StudioNumberField language={language} label={regression?t('Первая ошибка','Бірінші қате'):t('Вероятность правильного класса в первом примере','Бірінші мысалдағы дұрыс класс ықтималдығы')}
    code="loss" attribute="data-sp-study-input" value={prediction} min={regression?-8:.01} max={regression?8:.99} step={regression?1:.01} onCommit={setPrediction}/>
   <p>{regression?t('Во втором примере ошибка 1.','Екінші мысалда қате 1.'):
    t('Во втором примере вероятность правильного класса 0,25.','Екінші мысалда дұрыс класс ықтималдығы 0,25.')}</p>
   <output data-sp-study-trial-value={loss}>{regression?'MSE':'Log loss'}: {format.format(loss)}.</output>
  </div>}
 </>
}
