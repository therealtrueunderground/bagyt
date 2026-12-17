import type {KnowledgeNode} from './knowledge-network'
import {archives,civicOutcome} from './knowledge-activity.ts'

const w=(ru:string,kk:string)=>({ru,kk})
type Inquiry=KnowledgeNode & {
 kind:'question';topic:KnowledgeNode['title'];related:readonly string[]
 activity:NonNullable<KnowledgeNode['activity']>;source:NonNullable<KnowledgeNode['source']>
 action:{kind:'lesson';id:string}
}

// The examples are original. The references describe the methods, not these fictional events.
export const inquiries=[
 {
  id:'reader-date',revision:1,kind:'question',area:'society',topic:w('Человек и язык','Адам және тіл'),
  title:w('Когда наступит «завтра»?','«Ертең» қай күн?'),
  summary:w('Два человека читают одну записку в разные дни. Удастся ли им встретиться без даты отправки?',
   'Екі адам бір жазбаны екі күнде оқиды. Қашан жазылғанын білмесе, олар кездесе ала ма?'),
  mechanism:w('Слово «завтра» требует точки отсчёта. Адресат может принять за неё день чтения, хотя автор имел в виду день написания. Редактор проверяет, понятна ли фраза без переписки.',
   '«Ертең» дегенде қай күннен бастап санайтынымыз маңызды. Автор жазған күнді меңзесе, оқырман өзі оқыған күннен санауы мүмкін. Редактор сөйлемнің хат алмасусыз түсінікті болуын тексереді.'),
  check:w('В тетради сделай два варианта записки с одним заголовком. Замени «завтра» датой, не меняя цвета. Укажи, какой день назвал бы каждый читатель. Контраст текста не проверяет его смысл.',
   'Дәптерде бір тақырыппен екі жазба жаса. Түстерін өзгертпей, «ертең» сөзінің орнына күнін жаз. Әр оқырман қай күнді атайтынын түсіндір. Контраст мәтіннің мағынасын тексермейді.'),
  activity:'poster-lab',action:{kind:'lesson',id:'notice-facts'},
  related:['source-concept','source-lesson','museum-role','book-reader','poster-focus'],
  source:{href:'https://www.w3.org/WAI/tips/writing/',label:w('W3C WAI · ясный текст (EN)','W3C WAI · түсінікті мәтін (EN)')},
 },
 {
  id:'time-return',revision:1,kind:'question',area:'society',topic:w('Экономика времени','Уақыт экономикасы'),
  title:w('Сколько минут останется на эскиз?','Нобайға қанша минут қалады?'),
  summary:w('До начала выставки 24 минуты. Сравни две дороги без ступеней: из-за задержки можно потерять часть времени на рисунок.',
   'Көрмеге дейін 24 минут қалды. Баспалдақсыз екі жолды салыстыр. Кідіріс сурет салуға қалатын уақытты қысқартуы мүмкін.'),
  mechanism:w('Ценность упущенной возможности зависит от лучшего варианта, от которого отказались. Здесь единственная цель — больше времени на эскиз. Потерю считаем в минутах, а не в деньгах. Поездки вымышлены.',
   'Баламалы шығын бас тартқан ең жақсы нұсқаның құнына байланысты. Мұндағы жалғыз мақсат — нобайға көбірек уақыт қалдыру. Айырманы ақшамен емес, минутпен есептейміз. Сапарлар ойдан құрастырылған.'),
  check:w('В тетради оставь 24 минуты и условие «без ступеней». Сохрани выбор при равенстве времени, затем увеличь задержку на минуту и сравни записи. Что потеряешь, если не сменишь путь через библиотеку?',
   'Дәптерде 24 минут пен «баспалдақсыз» шартын сақта. Уақыт тең болғандағы таңдауыңды жаз. Кідірісті бір минутқа ұзартып, жазбаларды салыстыр. Кітапхана арқылы жүре берсең, неден ұтыласың?'),
  activity:'fair-route',action:{kind:'lesson',id:'opportunity-cost'},
  related:['access-concept','path-formula','tradeoff-skill','transport-role','route-phenomenon'],
  source:{href:'https://www.stlouisfed.org/open-vault/2020/january/real-life-examples-opportunity-cost',
   label:w('ФРБ Сент-Луиса · альтернативная стоимость (EN)','Сент-Луис федералдық резерв банкі · баламалы шығын (EN)')},
 },
 {
  id:'poster-focus',revision:1,kind:'question',area:'culture',topic:w('Искусство плаката','Плакат өнері'),
  title:w('Что на афише главное?','Афишада не маңызды?'),
  summary:w('Название выставки или время начала? Перестрой композицию, оставив те же слова и цвета.',
   'Көрменің атауы ма, әлде басталу уақыты ма? Сөздер мен түстерді сақтап, композицияны өзгерт.'),
  mechanism:w('Размер и положение строки задают зрительный акцент. Для первой афиши важным может быть название, а для напоминания — время. Нет одного лучшего варианта для всех задач.',
   'Жолдың өлшемі мен орны оған назар аудартады. Алғашқы афишада көрменің атауы маңызды болса, еске салатын хабарда уақыт маңызды болуы мүмкін. Барлық мақсатқа сай жалғыз нұсқа жоқ.'),
  check:w('В тетради используй один и тот же фон и цвет текста. Поменяй местами заголовок и строку со временем. Сохрани два варианта. Какой ты выберешь для напоминания и почему?',
   'Дәптерде фон мен мәтін түсін өзгертпе. Тақырып пен уақыт жазылған жолдың орындарын ауыстыр. Екі нұсқаны да сақта. Еске салу үшін қайсысын таңдар едің? Неліктен?'),
  activity:'poster-lab',action:{kind:'lesson',id:'cover-contrast'},
  related:['contrast-concept','cover-lesson','design-role','contrast-skill','book-reader'],
  source:{href:'https://www.w3.org/WAI/tips/designing/',label:w('W3C WAI · группировка и контраст (EN)','W3C WAI · топтау мен контраст (EN)')},
 },
 {
  id:'public-evidence',revision:1,kind:'question',area:'society',topic:w('Общество и история','Қоғам және тарих'),
  title:w('Когда жители впервые вошли в зал?','Тұрғындар залға алғаш қашан кірді?'),
  summary:w('В вымышленном архиве «Дала» есть смета, журнал и юбилейная афиша. Как отличить планы совета от состоявшегося открытия?',
   'Ойдан құрастырылған «Дала» мұрағатында смета, журнал және мерейтой афишасы бар. Кеңес жоспары мен залдың ашылғанын қалай ажыратамыз?'),
  mechanism:w('Решение о расходах ещё не означает, что жители получили доступ. Важно, кто и когда записал факт посещения. Позднее объявление помогает сверить дату, но не заменяет журнал.',
   'Қаржы бөлу туралы шешім тұрғындардың залға кіргенін білдірмейді. Келушілерді кім және қашан тіркегені маңызды. Кейінгі хабарландыру күнді салыстыруға көмектеседі, бірақ журналды алмастырмайды.'),
  check:w('Сверь год и документ в тетради. Напиши подпись для выставки и сохрани её. Затем проверь другой архив: когда посетители впервые увидели плакаты? Не делай выводов о популярности по одному показу.',
   'Дәптерде жыл мен құжатты салыстыр. Көрме жазбасын құрастырып, сақта. Сосын басқа мұрағатты тексер: келушілер плакаттарды алғаш қашан көрді? Бір көрсетілімге қарап танымалдық туралы қорытынды жасама.'),
  activity:'source-trace',action:{kind:'lesson',id:'history-label'},
  related:['source-concept','date-phenomenon','museum-role','source-skill','book-reader'],
  source:{href:'https://www.archives.gov/education/lessons/worksheets/analyze-a-written-document-intermediate',
   label:w('Национальный архив США · анализ документа (EN)','АҚШ ұлттық мұрағаты · құжатты талдау (EN)')},
 },
] as const satisfies readonly Inquiry[]
export type InquiryId=typeof inquiries[number]['id']
export const inquiryFor=(id:string)=>inquiries.find(item=>item.id===id)
export const inquiryEdges=inquiries.flatMap(item=>[item.activity,...item.related].map(to=>[item.id,to] as const))

// Values come from the same classroom fixtures and rules as the notebook.
export const roomArchive=archives[0]
export function sketchTime(delay:number){
 if(!Number.isInteger(delay)||delay<0||delay>8)throw new RangeError('Delay must be 0–8 whole minutes')
 const budget=24
 const {rows}=civicOutcome({kind:'fair-route',stepFree:true,delay,budget,choice:'',note:''})
 return rows.filter(row=>row.stepFree).map(row=>({...row,remaining:budget-row.total}))
}
