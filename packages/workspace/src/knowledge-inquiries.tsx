import {useState} from 'react'
import {roomArchive,sketchTime,type InquiryId} from './knowledge-inquiries-data'
import type {StudyLang} from './knowledge-core'

type Trans=(ru:string,kk:string)=>string

function ReaderDate({t}:{t:Trans}){
 const [fixed,setFixed]=useState(false)
 const label=fixed?t('9 мая','9 мамырда'):t('Завтра','Ертең')
 return <>
  <div>
   <h2>{t('У записки нет даты отправки','Хаттың жіберілген күні жоқ')}</h2>
   <p>{t('Представь, что каждый отсчитывает день от того момента, когда прочитал записку. Измени одно слово и сравни ответы.',
    'Екі оқырман да күнді жазбаны оқыған кезінен бастап санайды делік. Бір сөзді өзгертіп, жауаптарын салыстыр.')}</p>
   <fieldset>
    <legend>{t('Начало записки','Жазбаның басы')}</legend>
    <button type="button" data-inquiry-date="relative" aria-pressed={!fixed} onClick={()=>setFixed(false)}>{t('Завтра','Ертең')}</button>
    <button type="button" data-inquiry-date="fixed" aria-pressed={fixed} onClick={()=>setFixed(true)}>{t('9 мая','9 мамыр')}</button>
   </fieldset>
  </div>
  <div className="ki-paper" role="status" aria-atomic="true">
   <blockquote data-inquiry-message>{label} {t('в 11:00 встретимся у входа.','сағат 11:00-де кіреберісте кездесеміз.')}</blockquote>
   <dl>{[8,9].map(day=><div key={day}>
    <dt>{t('Прочитано '+day+' мая',day+' мамырда оқыды')}</dt>
    <dd data-inquiry-meeting={fixed?9:day+1}>{fixed?9:day+1} {t('мая','мамыр')}</dd>
   </div>)}</dl>
   <p>{fixed?t('Теперь оба назовут одну дату. Это не доказывает, что оба успеют прийти.','Енді екеуі де бір күнді атайды. Бірақ бұл екеуі де үлгереді деген сөз емес.'):
    t('Две разные догадки о дате. Когда написана записка, мы не знаем.','Күн туралы екі түрлі болжам шықты. Жазбаның қашан жазылғанын білмейміз.')}</p>
  </div>
 </>
}

function TimeReturn({lang,t}:{lang:StudyLang;t:Trans}){
 const [delay,setDelay]=useState(0)
 const [library,square]=sketchTime(delay)
 if(!library||!square)return null
 const delta=library.remaining-square.remaining
 return <>
  <div>
   <h2>{t('Дорога или рисунок?','Жол ма, сурет пе?')}</h2>
   <p>{t('Из 24 минут вычти дорогу и ожидание. Как только задержка у библиотеки изменится, сравни время на рисунок.',
    '24 минуттан жүру және күту уақытын шегер. Кітапхана маңындағы кідіріс өзгергенде, суретке қалған уақытты салыстыр.')}</p>
   <label htmlFor="ki-delay">{t('Задержка у библиотеки','Кітапхана маңындағы кідіріс')}: <b>{delay} мин</b></label>
   <div className="ki-slider">
    <button type="button" aria-label={t('На минуту меньше','Бір минутқа қысқарту')} data-inquiry-minus disabled={!delay} onClick={()=>setDelay(delay-1)}>−</button>
    <input type="range" id="ki-delay" min="0" max="8" step="1" value={delay} onChange={e=>setDelay(e.currentTarget.valueAsNumber)} aria-valuetext={delay+' мин'}/>
    <button type="button" aria-label={t('На минуту больше','Бір минутқа ұзарту')} data-inquiry-plus disabled={delay===8} onClick={()=>setDelay(delay+1)}>+</button>
   </div>
  </div>
  <div className="ki-paper" role="status" aria-atomic="true">
   <h3>{t('Сколько времени на эскиз','Нобайға қалған уақыт')}</h3>
   <dl>{[library,square].map(r=><div key={r.id}>
    <dt>{r.title[lang]}</dt>
    <dd data-inquiry-route={r.id}>24 − {r.total} = <b>{r.remaining} мин</b></dd>
    <dd className="ki-meter" aria-hidden="true"><span style={{width:(100*r.remaining/8)+'%'}}/></dd>
   </div>)}</dl>
   <p data-inquiry-advantage={delta}>{delta===0?t('Оба пути равноценны по времени. Что изменит ещё одна минута ожидания?',
    'Екі жолдың уақыты тең. Тағы бір минут күтсең, не өзгереді?'):
    t('Если выбрать путь '+(delta>0?'через площадь':'через библиотеку')+', на эскиз останется на '+Math.abs(delta)+' мин меньше.',
     (delta>0?'Алаң':'Кітапхана')+' арқылы жүрсең, нобайға '+Math.abs(delta)+' минут кем қалады.')}</p>
  </div>
 </>
}

function PosterFocus({t}:{t:Trans}){
 const [timeFirst,setTimeFirst]=useState(false),[small,setSmall]=useState(false)
 const name=t('Выставка «Сәуле»','«Сәуле» көрмесі'),time='17:00'
 return <>
  <div>
   <h2>{t('Два акцента','Екі түрлі екпін')}</h2>
   <p>{t('Что ты заметишь в миниатюре? Реши, что стоит поставить в заголовок приглашения, а что — напоминания.',
    'Шағын көріністе нені байқадың? Шақыру мен еске салу үшін қай жолды тақырыпқа шығаратыныңды таңда.')}</p>
   <fieldset>
    <legend>{t('Крупная строка','Ірі жол')}</legend>
    <button type="button" data-inquiry-emphasis="name" onClick={()=>setTimeFirst(false)} aria-pressed={!timeFirst}>{t('Название','Атауы')}</button>
    <button type="button" data-inquiry-emphasis="time" onClick={()=>setTimeFirst(true)} aria-pressed={timeFirst}>{t('Время','Уақыт')}</button>
   </fieldset>
   <label><input type="checkbox" data-inquiry-compact checked={small} onChange={e=>setSmall(e.target.checked)}/> {t('Миниатюра','Шағын көрініс')}</label>
  </div>
  <figure className="ki-paper" role="group">
   <div className="ki-poster" data-inquiry-poster={small?'small':'full'}>
    <strong>{timeFirst?time:name}</strong><span>{timeFirst?name:time}</span>
   </div>
   <figcaption role="status">{t('Крупно набрано: ','Ірі қаріппен жазылғаны: ')}{timeFirst?time:name}. {t('Слова и цвета не изменились.','Сөздер мен түстер өзгермеді.')}</figcaption>
  </figure>
 </>
}

function PublicEvidence({lang,t}:{lang:StudyLang;t:Trans}){
 const [picked,choose]=useState<typeof roomArchive.documents[number]['id']>('D1')
 const doc=roomArchive.documents.find(item=>item.id===picked)!
 const notices={
  D1:t('Это намерение. Когда пришли первые читатели, смета не сообщает.','Бұл жоспар ғана. Алғашқы оқырмандардың келген күні сметада жоқ.'),
  D2:t('Здесь записано, что посетителям уже выдали билеты. Сколько из них вернулось, мы не знаем.','Мұнда келушілерге билет берілгені жазылған. Олардың қаншасы қайта келгені белгісіз.'),
  D3:t('Дата юбилея помогает проверить расчёт, но это не запись первого дня.','Мерейтой күні есепті тексеруге көмектеседі, бірақ бұл алғашқы күнгі жазба емес.'),
 }
 return <>
  <div>
   <h2>{roomArchive.title[lang]}</h2>
   <fieldset>
    <legend>{t('Чьё свидетельство о первом дне прямое?','Алғашқы күн туралы тікелей айғақ қайсы?')}</legend>
    {roomArchive.documents.map(d=><button key={d.id} type="button" data-inquiry-record={d.id} aria-pressed={d.id===picked} onClick={()=>choose(d.id)}>
     {d.date} · {d.title[lang]}
    </button>)}
   </fieldset>
  </div>
  <div className="ki-paper" role="status" aria-atomic="true">
   <h3>{doc.id} · {doc.date}</h3>
   <blockquote data-inquiry-document={doc.id}>{doc.body[lang]}</blockquote>
   <p>{notices[doc.id]}</p>
  </div>
 </>
}

export function KnowledgeInquiry({id,lang}:{id:InquiryId;lang:StudyLang}){
 const t:Trans=(ru,kk)=>lang==='kk'?kk:ru
 return <div className="kp-inquiry" data-inquiry={id}>
  {id==='reader-date'?<ReaderDate t={t}/>:id==='time-return'?<TimeReturn t={t} lang={lang}/>:
   id==='poster-focus'?<PosterFocus t={t}/>:<PublicEvidence lang={lang} t={t}/>}
 </div>
}
