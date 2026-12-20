import type {V1NodeId} from '@bagyt/journeys'

export type StudyLang='ru'|'kk'
type Text=Readonly<Record<StudyLang,string>>
const words=(ru:string,kk:string):Text=>({ru,kk})
export type StudyTool='spatial'|'astro-research'|'int-research'|'motion-lab'
export type StudyTarget=
 | {kind:'atlas';id:V1NodeId;href?:'#atlas/moon'}
 | {kind:'lesson';id:string}
 | {kind:'tool';id:StudyTool}
 | {kind:'reading'}
 | {kind:'cover'}
type Stage='observe'|'theory'|'work'|'review'
export type StudyStep={stage:Stage;title:Text;instruction:Text;check:Text;open:StudyTarget}
type StudyPath={
 id:string;revision:number;group:'nature'|'technology'|'culture';label:Text;title:Text;summary:Text
 theory:string;phenomenon:V1NodeId;concept:V1NodeId;profession:V1NodeId
 steps:readonly StudyStep[];next:string
}
const atlas=(id:V1NodeId,href?:'#atlas/moon'):StudyTarget=>({kind:'atlas',id,href})
const lesson=(id:string):StudyTarget=>({kind:'lesson',id})
const tool=(id:StudyTool):StudyTarget=>({kind:'tool',id})
const step=(stage:Stage,title:Text,instruction:Text,check:Text,open:StudyTarget):StudyStep=>({stage,title,instruction,check,open})

/** Curated links to actual public lessons, existing Atlas nodes and tools. No project
 * payloads or guessed route data. Authoring a path here never adds a new screen. */
export const studyPaths: readonly StudyPath[]=[
 {id:'lunar-light',revision:1,group:'nature',label:words('Астрономия','Астрономия'),
  title:words('Почему меняется вид Луны?','Айдың көрінісі неге өзгереді?'),
  summary:words('Сопоставь видимую часть диска с геометрией света. Затем измени условия и проверь собственный прогноз, как это делает астроном-наблюдатель.',
  'Дисктің көрінетін бөлігін жарық геометриясымен салыстыр. Содан кейін бақылаушы астроном сияқты шарттарды өзгертіп, өз болжамыңды тексер.'),
  theory:'moon-phases',phenomenon:'interest:space',concept:'concept:space-sky',profession:'profession:space-sky',next:'data-samples',
  steps:[
   step('observe',words('Сравнить виды Луны','Ай көріністерін салыстыру'),
    words('Выбери два вида и заметишь, что освещённая часть не всегда расположена с одной стороны.','Екі көріністі таңда. Жарық бөлік үнемі бір жағында болмайтынына назар аудар.'),
    words('Может ли площадь видимой светлой части совпасть, а её сторона измениться?','Көрінетін жарық бөліктің ауданы бірдей болып, жағы өзгеруі мүмкін бе?'),atlas('interest:space','#atlas/moon')),
   step('theory',words('Разобрать геометрию света','Жарық геометриясын талдау'),
    words('Пройди урок о фазах: рисунки, проверяемый вопрос и материал NASA с текстовой поддержкой.','Фазалар туралы сабақтан өт: сызбалар, тексерілетін сұрақ және мәтіні бар NASA материалы.'),
    words('Отдели фазу Луны от затмения: это не один и тот же эффект.','Ай фазасы мен тұтылуын шатастырма: бұл екі бөлек құбылыс.'),lesson('moon-phases')),
   step('work',words('Записать свой опыт в Studio','Studio-да өз тәжірибеңді жазу'),
    words('Поставь два угла, запиши прогноз и сравни доли. Измени одно условие и сохрани новое наблюдение, не стирая прежнее.',
    'Екі бұрышты орнат, болжамды жаз, үлестерін салыстыр. Бір шартты өзгертіп, алдыңғысын өшірмей жаңа бақылауды сақта.'),
    words('Укажи долю и сторону освещённого диска. Один показатель не заменяет другой.','Дисктің жарық үлесі мен жағын көрсет. Бір көрсеткіш екіншісін алмастырмайды.'),tool('astro-research')),
   step('review',words('Как работает астроном-наблюдатель','Бақылаушы астроном қалай жұмыс істейді'),
    words('Наблюдатель заранее описывает условия, повторяет измерения и отличает итог модели от данных настоящего наблюдения.','Бақылаушы шарттарды алдын ала сипаттайды, өлшемдерді қайталайды және үлгінің нәтижесін нақты деректен ажыратады.'),
    words('Что ты записал бы в журнал, чтобы другой человек повторил твоё наблюдение?','Өлшеміңді басқа адам қайталай алуы үшін журналға не жазар едің?'),atlas('profession:space-sky'))
  ]},
 {id:'motion-workshop',revision:1,group:'technology',label:words('Механика','Механика'),
  title:words('Сколько пути даст та же секунда?','Дәл сол секундта қанша жол жүріледі?'),
  summary:words('От прогноза по формуле к своему механизму: измени скорость, наблюдай движение груза и объясни различие на двух записях.',
  'Формулаға сүйенген болжамнан өз механизміңе дейін: жылдамдықты өзгерт, жүктің қозғалысын бақыла және айырмасын екі жазбамен түсіндір.'),
  theory:'conveyor-motion',phenomenon:'phenomenon:transit',concept:'concept:transit',profession:'profession:robot',next:'data-samples',
  steps:[
   step('observe',words('Сравнить движение и общее время','Қозғалыс пен жалпы уақытты салыстыру'),
    words('В Атласе сравни две поездки. Движение и ожидание складываются, но это разные части общего времени.','Атласта екі сапарды салыстыр. Қозғалыс пен күту қосылады, бірақ екеуі жалпы уақыттың бөлек бөліктері.'),
    words('Может ли более быстрый объект прийти позже? Перечисли условия.','Жылдам нысан кеш келуі мүмкін бе? Шарттарын ата.'),atlas('phenomenon:transit')),
   step('theory',words('Рассчитать путь и сверить единицы','Жолды есептеу және бірліктерді тексеру'),
    words('В уроке измени скорость ленты, сравни пройденный путь и проверь свой числовой ответ.','Сабақта таспа жылдамдығын өзгерт, жүрілген жолды салыстыр және сандық жауабыңды тексер.'),
    words('Для s = v × t условие одно: скорость постоянна на этом интервале.','s = v × t үшін шарт: осы аралықта жылдамдық тұрақты.'),lesson('conveyor-motion')),
   step('work',words('Собрать свой механизм','Өз механизміңді жинау'),
    words('Создай пустую сцену или открой свою. Добавь поверхность, коробку и привод, затем сравни два опыта при разных скоростях.',
    'Бос көрініс жаса немесе өз жобаңа орал. Бет, қорап және жетек қосып, екі жылдамдықтағы тәжірибені салыстыр.'),
    words('Для честного сравнения сохрани одинаковые исходную позицию, интервал и параметры контакта.','Әділ салыстыру үшін бастапқы орынды, уақыт аралығын және түйісу шарттарын бірдей қалдыр.'),tool('spatial')),
   step('review',words('Зачем инженеру предварительный тест','Инженерге алдын ала сынақ не үшін қажет'),
    words('Инженер заранее определяет, что измерять, и меняет по одному фактору. В практической работе условия фиксирует другой человек.',
    'Инженер нені өлшейтінін алдын ала анықтап, факторларды бір-бірден өзгертеді. Нақты жұмыста шарттарды басқа адам тексере алуы керек.'),
    words('Опиши один результат, который мог бы опровергнуть твой первоначальный прогноз.','Бастапқы болжамыңды теріске шығаратын бір нәтижені сипатта.'),atlas('profession:robot'))
  ]},
 {id:'reading-cover',revision:1,group:'culture',label:words('Литература и дизайн','Әдебиет және дизайн'),
  title:words('Как рисунок передаёт смысл текста?','Сурет мәтіннің мағынасын қалай жеткізеді?'),
  summary:words('Прочитай оригинал, проверь, что не потерялось в пересказе, и сделай две версии обложки с разным визуальным акцентом.',
  'Түпнұсқаны оқы, мазмұндағанда не жоғалмағанын тексер және акценті әртүрлі екі мұқаба жаса.'),
  theory:'reading-evidence',phenomenon:'phenomenon:guide',concept:'concept:guide-reading',profession:'profession:print-art',next:'motion-workshop',
  steps:[
   step('observe',words('Читать оригинал','Түпнұсқаны оқу'),
    words('Выбери в читалке оригинальное произведение и отметь деталь, без которой эпизод меняет смысл.',
    'Оқырманда түпнұсқа шығарманы таңдап, онсыз оқиғаның мағынасы өзгеретін детальді белгіле.'),
    words('Сохрани заметку и проверь, что указано место в тексте, а не только твоё впечатление.','Ескертпені сақта: әсеріңмен қатар мәтіндегі нақты тұсты көрсет.'),{kind:'reading'}),
   step('theory',words('Проверить пересказ по источнику','Мазмұнды дереккөзбен тексеру'),
    words('В уроке сравни описание и исходный фрагмент. Отдели проверяемую деталь от интерпретации.','Сабақта сипаттама мен бастапқы үзіндіні салыстыр. Тексерілетін детальді түсіндіруден ажырат.'),
    words('Подумай, какой образ меняет ожидания читателя и что в тексте это подтверждает.','Қай бейне оқырманның күтуін өзгертеді және оны мәтіннің қай тұсы растайды?'),lesson('reading-evidence')),
   step('work',words('Сделать обложку к эпизоду','Үзіндіге мұқаба жасау'),
    words('Собери собственный узор и заголовок. Сохрани один вариант, поменяй контраст и сравни, какая деталь заметнее в миниатюре.',
    'Өз өрнегің мен тақырыбыңды жаса. Бір нұсқаны сақта, айқындықты өзгертіп, кішкентай көріністе қай деталь көзге түсетінін салыстыр.'),
    words('Проверь, поддерживает ли композиция твоё прочтение текста, а не только украшает заголовок.','Композиция тақырыпты безендіріп қана қоймай, мәтінді түсіндіруіңді қолдай ма?'),{kind:'cover'}),
   step('review',words('Как дизайнер проверяет решение','Дизайнер шешімді қалай тексереді'),
    words('Графический дизайнер проверяет обложку в масштабе, называет ключевое решение и объясняет, что меняется для читателя.',
    'Графикалық дизайнер мұқабаны кішірейтіп тексеріп, негізгі шешімді атайды және оқырманға не өзгеретінін түсіндіреді.'),
    words('Выбери один критерий: читаемость, порядок внимания или связь с эпизодом.','Бір өлшемді таңда: оқылымдылық, назар кезегі немесе үзіндімен байланыс.'),atlas('profession:print-art'))
  ]},
 {id:'data-samples',revision:1,group:'technology',label:words('Статистика','Статистика'),
  title:words('Почему два измерения не совпали?','Неліктен екі өлшем сәйкес келмеді?'),
  summary:words('Посмотри, как условия сбора данных меняют итог; проверь, можно ли доверять гипотезе на другой выборке.',
  'Дерек жинау шарты нәтижені қалай өзгертетінін көр. Болжам басқа іріктемеде де жарамды ма, тексер.'),
  theory:'sample-variation',phenomenon:'phenomenon:robot',concept:'concept:robot',profession:'profession:robot',next:'lunar-light',
  steps:[
   step('observe',words('Разобрать неоднозначное измерение','Екіұшты өлшемді талдау'),
    words('Посмотри, почему порог виртуального датчика даёт разный ответ на линию и тень.','Виртуалды датчик шегі сызық пен көлеңкеге неге әртүрлі жауап беретінін қара.'),
    words('Что изменилось: исследуемое явление или условие измерения?','Не өзгерді: зерттелетін құбылыс па, өлшеу шарты ма?'),atlas('phenomenon:robot')),
   step('theory',words('Сравнить две выборки','Екі іріктемені салыстыру'),
    words('Измени ключ выборки в уроке, сравни средние или доли и проверь объяснение.', 'Сабақта іріктеме кілтін ауыстыр, орташа мәнді не үлесті салыстыр және түсіндірмеңді тексер.'),
    words('Повторяемость результата и его надёжность — не одно и то же.','Нәтиженің қайталануы мен сенімділігі бірдей емес.'),lesson('sample-variation')),
   step('work',words('Проверить гипотезу на своих данных','Болжамды өз дерегіңмен тексеру'),
    words('Задай учебные данные, сохрани условие и ожидаемый результат. Повтори опыт и объясни, что стало лучше или хуже.','Оқу деректерін бер, шарт пен күтілетін нәтижені сақта. Тәжірибені қайталап, ненің жақсарғанын не нашарлағанын түсіндір.'),
    words('Чтобы изучить влияние настройки, оставь данные неизменными.','Баптаудың әсерін білу үшін деректі сол күйінде қалдыр.'),tool('int-research')),
   step('review',words('Связать вывод с задачей инженера','Қорытындыны инженер міндетімен байланыстыру'),
    words('Условия принятия результата формулируют до измерений. Две оценки на малой выборке не гарантируют качество в производстве.',
    'Нәтижені қабылдау шарттары өлшеуге дейін тұжырымдалады. Шағын іріктемедегі екі баға өндірістегі сапаға кепіл емес.'),
    words('Какой ещё результат ты запросил бы перед выбором рабочего порога?','Жұмыс шегін таңдамас бұрын тағы қандай нәтижені сұрар едің?'),atlas('profession:robot'))
  ]}
]

const byId=new Map(studyPaths.map(path=>[path.id,path]))
export function getStudyPath(id:string){return byId.get(id)}
export function studyFromHash(hash:string){
 const m=/^#knowledge(?:\/([a-z-]{1,50}))?$/.exec(hash)
 if(!m)return
 return m[1]?getStudyPath(m[1]):undefined
}
export function studyFor(dependent:StudyTarget){
 if(dependent.kind==='tool'&&dependent.id==='motion-lab')return getStudyPath('motion-workshop')
 return studyPaths.find(p=>p.steps.some(({open})=>sameTarget(open,dependent)))
}
export function sameTarget(a:StudyTarget,b:StudyTarget){
 return a.kind===b.kind&&(!('id' in a)||('id' in b&&a.id===b.id))
}
export function validateStudyPaths(inventory:{
 atlas:(id:string)=>boolean;lesson:(id:string)=>boolean;tool:(id:string)=>boolean
}){
 const seen=new Set<string>()
 for(const path of studyPaths){
  if(seen.has(path.id)||!Number.isSafeInteger(path.revision)||path.revision<1||!inventory.atlas(path.phenomenon)||!inventory.atlas(path.concept)||!inventory.atlas(path.profession)||
     !getStudyPath(path.next)||!path.steps.some(s=>s.open.kind==='lesson'&&s.open.id===path.theory))throw new Error('Invalid study path: '+path.id)
  seen.add(path.id)
  const stages=path.steps.map(s=>s.stage)
  if(stages.join()!=='observe,theory,work,review')throw new Error('Incomplete study path: '+path.id)
  for(const {open,title,instruction,check} of path.steps){
   if(![title,instruction,check].every(x=>x.ru&&x.kk)||('id' in open&&!inventory[open.kind](open.id)))
    throw new Error('Unbound study target: '+path.id)
  }
 }
 return true
}

