import type {StudioStudyContext} from './studio-context-study'
import {measureStation} from './astronomy-station-domain'
import {archives,civicOutcome,colorContrast,sourceOutcome,type PracticeDraft} from './knowledge-activity'
import {engineeringProperties} from './studio-properties'

type Lang='ru'|'kk'
type Caption=Readonly<Record<Lang,string>>
const w=(ru:string,kk=ru):Caption=>({ru,kk})
type Metric={value:number|null;reason?:Caption}
type Condition={label:Caption;initial:number;min:number;max:number;step:number;choices?:readonly Caption[]}
type Probe={
 role:Caption;action:Caption;unit:Caption;lesson:string;control:Condition;measure:(n:number)=>Metric
}
const metric=(value:number|null,reason?:Caption):Metric=>({value,reason})
const tested=w('Инженер-испытатель','Сынақ инженері')
const code=w('Разработчик систем управления','Басқару жүйелерін әзірлеуші')
const notMeasurable=w('Станция не измеряет свет при этих условиях. Проверь причину отказа, прежде чем делать вывод о выдержке.',
 'Станция бұл шарттарда жарықты өлшемейді. Экспозиция туралы қорытындыдан бұрын бас тарту себебін тексер.')

function notebookProbe(draft:PracticeDraft):Probe{
 // Only numeric conditions and evidence choices influence the trial;
 // author notes remain in the notebook and are never sent to the lesson.
 const retained=structuredClone(draft)
 if(retained.kind==='fair-route')return {
  role:w('Планировщик городской мобильности','Қала қозғалысын жоспарлаушы'),
  action:w('Пересчитай самый быстрый из допустимых маршрутов при новом ожидании у библиотеки. Лимит и требования доступности оставь прежними.',
   'Кітапхана жанындағы күту уақыты өзгергенде жарамды бағыттардың ең жылдамын қайта есепте. Уақыт шегі мен қолжетімділік шартын өзгертпе.'),
  unit:w('мин','мин'),lesson:'conveyor-motion',
  control:{label:w('Ожидание у библиотеки, мин','Кітапхана жанында күту, мин'),initial:retained.delay,min:0,max:20,step:1},
  measure:n=>{
   const rows=civicOutcome({...retained,delay:n}).rows.filter(row=>!row.blocked)
   return rows.length?metric(Math.min(...rows.map(row=>row.total))):
    metric(null,w('При этих ограничениях допустимого маршрута нет. Это не поездка за ноль минут.',
     'Бұл шектеулерде жарамды бағыт жоқ. Бұл сапар нөл минутқа созылады деген сөз емес.'))
  },
 }
 if(retained.kind==='source-trace'){
  const records=archives[retained.archive].documents
  return {
   role:w('Редактор музейной экспозиции','Мұражай экспозициясының редакторы'),
   action:w('Поменяй только свидетельство. Проверь, подтверждает ли оно выбранную дату события, а не просто упоминает её.',
    'Тек айғақты ауыстыр. Ол оқиға күнін растай ма, әлде күнді жай ғана атай ма, тексер.'),
   unit:w('подтверждение (0 или 1)','растау (0 не 1)'),lesson:'history-label',
   control:{label:w('Выбранное свидетельство','Таңдалған айғақ'),initial:records.findIndex(row=>row.id===retained.source)+1,min:0,max:records.length,step:1,
    choices:[w('Нет источника','Дереккөз жоқ'),...records.map(row=>row.title)]},
   measure:n=>{
    if(!n||!retained.date)return metric(null,w('Сначала нужны дата и конкретный источник. Отсутствие сведений не делает утверждение ложным.',
     'Алдымен күн және нақты дереккөз керек. Мәліметтің болмауы тұжырымның жалған екенін білдірмейді.'))
    return metric(Number(sourceOutcome({...retained,source:records[n-1]?.id??''})==='supported'))
   },
  }
 }
 const color=retained.foreground
 return {
  role:w('Графический дизайнер','Графикалық дизайнер'),
  action:w('Затемни только текст и проверь, лучше ли он отделяется от текущего фона. Контраст не оценивает композицию целиком.',
   'Тек мәтінді қоюлатып, фоннан анығырақ бөлінетінін тексер. Контраст бүкіл композицияны бағаламайды.'),
  unit:w(':1'),lesson:'cover-contrast',
  control:{label:w('Затемнение текста, %','Мәтінді қоюлату, %'),initial:0,min:0,max:100,step:5},
  measure:n=>{
   const rgba=color.slice(1).match(/../g)??[]
   const sample='#'+rgba.map(channel=>Math.round(parseInt(channel,16)*(1-n/100)).toString(16).padStart(2,'0')).join('')
   return metric(colorContrast(sample,retained.background)??null)
  },
 }
}
export function careerProbe(context:StudioStudyContext):Probe{
 if(context.kind==='notebook')return notebookProbe(context.draft)
 if(context.kind==='belt')return {
  role:tested,action:w('Измени только скорость ленты. Сравни путь за одинаковые три секунды без проскальзывания.',
   'Тек таспа жылдамдығын өзгерт. Сырғанаусыз бірдей үш секундтағы жолды салыстыр.'),
  unit:w('м','м'),lesson:'conveyor-motion',
  control:{label:w('Пробная скорость, м/с','Сынақ жылдамдығы, м/с'),initial:context.speed,...engineeringProperties.speed},
  measure:n=>metric(Math.abs(n)*3,w('Путь не имеет знака: изменение направления при той же скорости по модулю не удлиняет путь.',
   'Жолдың таңбасы жоқ: жылдамдық шамасы бірдей болса, бағытты ауыстыру жолды ұзартпайды.')),
 }
 if(context.kind==='coordinates'){
  const origin=context.position[0]
  return {
  role:tested,action:w('Проверь, как из исходного локального X получить новую точку. Родителя, остальные координаты и ракурс не меняй.',
   'Бастапқы жергілікті X арқылы жаңа нүктені тап. Ата-ананы, қалған координаталарды және ракурсты өзгертпе.'),
  unit:w('м','м'),lesson:'station-scale',
  control:{label:w('Смещение вдоль локальной X, м','Жергілікті X бойындағы ығысу, м'),initial:0,min:-2,max:2,step:.5},
  measure:n=>metric(origin+n),
  }
 }
 if(context.kind==='station'){
  const source=structuredClone(context.snapshot)
  return {role:w('Астроном-наблюдатель','Бақылаушы астроном'),
   action:w('Подбери выдержку для сравнимых наблюдений. Не меняй фильтр, свет и расположение элементов станции.',
    'Салыстырмалы бақылауға экспозиция таңда. Сүзгіні, жарықты және станция бөлшектерінің орнын өзгертпе.'),
   unit:w('условных делений из 100','100-ден шартты бөлік'),lesson:'stellar-distance',
   control:{label:w('Пробная выдержка','Сынақ экспозициясы'),initial:source.setup.exposure,min:1,max:8,step:1},
   measure:n=>{
    const row=measureStation({...source,setup:{...source.setup,exposure:n}})
    return row.status==='clear'||row.status==='weak'?metric(row.signal):metric(null,notMeasurable)
   },
  }
 }
 if(context.kind==='data-model'){
  const regression=context.task==='regression'
  return {role:w('Аналитик данных','Деректер талдаушысы'),
   action:w('Измени только одно значение в условной контрольной паре. Результат — сравнение на вымышленных данных, не обучение твоей модели.',
    'Шартты бақылау жұбындағы бір мәнді ғана өзгерт. Нәтиже ойдан алынған деректерді салыстырады, өз үлгің жаңадан үйретілмейді.'),
   unit:regression?w('MSE','MSE'):w('Log loss','Log loss'),lesson:'sample-variation',
   control:regression?{label:w('Первое отклонение','Бірінші ауытқу'),initial:-2,min:-8,max:8,step:1}:
    {label:w('Вероятность правильного класса','Дұрыс класс ықтималдығы'),initial:.25,min:.01,max:.99,step:.01},
   measure:n=>metric(regression?(n*n+1)/2:-(Math.log(n)+Math.log(.25))/2),
  }
 }
 const expected=context.kind==='cue'?context.when:1
 return {role:code,action:w('Проверь два значения виртуального входа. Рассмотри ошибку условия отдельно от поведения редактора.',
  'Виртуалды кірістің екі мәнін тексер. Шарт қатесін редактордың жұмысынан бөлек қара.'),
  unit:w('виртуальный отклик (0 или 1)','виртуалды жауап (0 не 1)'),lesson:'logic-condition',
  control:{label:w('Пробный вход','Сынақ кірісі'),initial:0,min:0,max:1,step:1},
  measure:n=>metric(Number(n===expected)),
 }
}
type Outcome='less'|'same'|'more'|'blocked'
export function compareCareerMeasurement(base:Metric,trial:Metric):Outcome{
 if(base.value===null||trial.value===null)return 'blocked'
 const distance=trial.value-base.value
 if(Math.abs(distance)<=1e-8*Math.max(1,Math.abs(base.value),Math.abs(trial.value)))return 'same'
 return distance>0?'more':'less'
}

export async function readCareerStudy(id:string,lang:Lang){
 const {careerLesson}=await import('./learning-catalog.mjs')
 const lesson=careerLesson(id,lang)
 if(!lesson)return null
 const href=location.pathname+'?'+new URLSearchParams({lang})+'#learn/'+encodeURIComponent(id)
 return {...lesson,href}
}
