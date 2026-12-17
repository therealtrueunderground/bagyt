import {useState} from 'react'
import type {StudyLang} from './knowledge-core'
import {workshopArchive,originDecision,trim,validMillimetres,preflight,deskDays,times,deskDecision,type CareerId} from './knowledge-careers-data'

type Trans=(ru:string,kk:string)=>string
function Slip({t,status,feedback,record}:{t:Trans;status:string;feedback:string;record?:string}){
 return <div className="kc-receipt">
  <p role="status" data-career-feedback={status}>{feedback}</p>
  {record&&<label>{t('Строка для тетради: выдели и скопируй','Дәптерге арналған жол: белгілеп, көшір')}
   <textarea data-career-record readOnly rows={2} value={record} onFocus={e=>e.currentTarget.select()}/>
  </label>}
 </div>
}

function Archive({t,lang}:{t:Trans;lang:StudyLang}){
 const [source,S]=useState(''),[relation,R]=useState('')
 const state=originDecision(source,relation)
 const response={
  missing:t('Выбери источник и укажи, как связан с ним поздний текст.','Дереккөзді таңдап, кейінгі мәтіннің онымен байланысын көрсет.'),
  plan:t('Письмо описывает намерение. Ищи документ о том, что показ состоялся.','Хатта тек ниет айтылған. Көрсетілім өткенін растайтын құжатты тап.'),
  reprint:t('Перепечатка ссылается на более ранний документ. Укажи его шифр.','Қайта басылған жазба ертеректегі құжатқа сүйенеді. Сол құжаттың шифрын көрсет.'),
  dependent:t('Отчёт выбран верно, но заметка повторяет его. Это не два независимых подтверждения.','Есеп дұрыс таңдалды, бірақ жазба соны қайталайды. Екі тәуелсіз растау емес.'),
  ready:t('Два документа, одно свидетельство о показе. В описи укажи происхождение заметки.','Екі құжат, көрсетілім туралы бір айғақ. Тізімдемеде жазбаның қайдан алынғанын көрсет.'),
 }
 const a=workshopArchive.documents
 const record=a[1].id+' · '+a[1].date+t(' · отчёт → ',' · есеп → ')+a[2].id+' · '+a[2].date+t(' · перепечатка',' · қайта басылған жазба')
 return <>
  <div>
   <h2>{t('Составь опись мастерской «Сәуле»','«Сәуле» шеберханасының тізімдемесін жаса')}</h2>
   <p>{t('Документы вымышлены. Отдели дату показа от даты перепечатки.','Құжаттар ойдан құрастырылған. Көрсетілім күнін қайта басылған күннен ажырат.')}</p>
   <ol>{a.map(d=><li key={d.id}><b>{d.id} · {d.date} · {d.title[lang]}</b><p>{d.body[lang]}</p></li>)}</ol>
  </div>
  <div>
   <label>{t('Где впервые зафиксирован состоявшийся показ?','Көрсетілімнің өткені алғаш қайда тіркелді?')}
    <select data-career-source value={source} onChange={e=>S(e.currentTarget.value)}>
     <option value="">{t('Выбери документ','Құжатты таңда')}</option>
     {a.map(d=><option key={d.id}>{d.id}</option>)}
    </select>
   </label>
   <label>{t('Связь S3 с отчётом','S3 пен есептің байланысы')}
    <select data-career-relation value={relation} onChange={e=>R(e.currentTarget.value)}>
     <option value="">{t('Укажи связь','Байланысты көрсет')}</option>
     <option value="independent">{t('Независимый источник','Тәуелсіз дереккөз')}</option>
     <option value="copy">{t('Пересказ отчёта','Есептің мазмұндамасы')}</option>
    </select>
   </label>
   <Slip t={t} status={state} feedback={response[state]} record={state==='ready'?record:undefined}/>
  </div>
 </>
}

function PrintCheck({t}:{t:Trans}){
 const [bleed,B]=useState(3),[width,W]=useState('148'),[height,H]=useState('210')
 const r=preflight(width,height,bleed)
 const status=!r?'invalid':r.dx||r.dy?'mismatch':'ready'
 const mm=' мм'
 const expected=trim.width+' × '+trim.height+mm
 const feedback=!r?t('Введи целые размеры от 1 до 500 мм.','Өлшемдерді 1 мен 500 мм аралығындағы бүтін сандармен енгіз.'):
  status==='ready'?t('Размеры совпали. Цвет, содержание и файл не проверялись.','Өлшемдер сәйкес. Түс, мазмұн және файл тексерілген жоқ.'):
  t('Разность «макет минус заказ»: по ширине ','«Макет пен тапсырыс» айырмасы: ені ')+r.dx+mm+t(', по высоте ', ', биіктігі ')+r.dy+mm+'.'
 const record=r&&status==='ready'?r.width+' × '+r.height+mm+t(' · вылет ',' · қосымша жиек ')+bleed+mm:undefined
 return <>
  <div>
   <h2>{t('Проверь размер макета','Макет өлшемін тексер')}</h2>
   <p>{t('Вертикальная открытка после обрезки: ','Тік ашықхаттың кесілгеннен кейінгі өлшемі: ')}<b>{expected}</b>.</p>
   <p>{t('К каждой стороне добавь одинаковый вылет. Допуск задания: точное совпадение ширины и высоты.','Әр жағына бірдей жиек қос. Ені мен биіктігі тапсырысқа дәл келуі керек.')}</p>
   <figure>
    <svg viewBox="0 0 220 146" aria-hidden="true" focusable="false">
     <rect x={110-(trim.width+2*bleed)/4} y={73-(trim.height+2*bleed)/4} width={(trim.width+2*bleed)/2} height={(trim.height+2*bleed)/2} fill="#ffbf5b" stroke="#72501d"/>
     <rect x="73" y="20.5" width="74" height="105" fill="#e2f4ed" stroke="#174e47" strokeDasharray="4 2"/>
     <path d="M73 18V12H147V18 M151 20.5H158V125.5H151" fill="none" stroke="currentColor"/>
     <text x="110" y="9" textAnchor="middle">148 мм</text><text x="163" y="76">210 мм</text>
    </svg>
    <figcaption>{t('Пунктир — обрезка. Отступ до сплошной линии: ','Үзік сызық — кесу орны. Тұтас сызыққа дейінгі аралық: ')}{bleed}{mm}.</figcaption>
   </figure>
  </div>
  <div>
   <label>{t('Вылет с каждой стороны, мм','Әр жаққа қосылатын жиек, мм')}
    <select data-career-bleed value={bleed} onChange={e=>B(Number(e.currentTarget.value))}>
     {[0,1,2,3,4,5].map(v=><option key={v}>{v}</option>)}
    </select>
   </label>
   <div className="kc-size">
    <label>{t('Ширина, мм','Ені, мм')}<input data-career-width inputMode="numeric" value={width} onChange={e=>W(e.currentTarget.value)} aria-invalid={!validMillimetres(width)}/></label>
    <label>{t('Высота, мм','Биіктігі, мм')}<input data-career-height inputMode="numeric" value={height} onChange={e=>H(e.currentTarget.value)} aria-invalid={!validMillimetres(height)}/></label>
   </div>
   <Slip t={t} status={status} feedback={feedback} record={record}/>
  </div>
 </>
}

function DeskHours({t}:{t:Trans}){
 const [day,D]=useState('12'),[from,F]=useState(''),[to,T]=useState('')
 const state=deskDecision(day,from,to)
 const date=(v:string)=>v+t(' мая',' мамыр')
 const feedback={
  missing:t('Выбери время начала и окончания.','Басталу және аяқталу уақытын таңда.'),
  order:t('Время закрытия должно быть позже открытия в тот же день.','Сол күні жабылу уақыты ашылу уақытынан кейін болуы керек.'),
  mismatch:day==='12'?t('В этот день действует исключение. Проверь обе границы.','Бұл күні уақыт өзгерген. Екі уақытты да тексер.'):
   t('Исключение закончилось. Сверь обычные часы.','Өзгеріс аяқталды. Қалыпты уақытты тексер.'),
  ready:t('Дата и обе границы совпали с учебным графиком.','Күн мен екі уақыт та оқу кестесіне сәйкес.'),
 }
 const hours=(value:string,update:(value:string)=>void,id:string)=>(
  <select data-career-hours={id} value={value} onChange={e=>update(e.currentTarget.value)}>
   <option value="">--:--</option>{times.map(v=><option key={v}>{v}</option>)}
  </select>)
 return <>
  <div>
   <h2>{t('Сверь часы справочного окна','Анықтама терезесінің уақытын тексер')}</h2>
   <p>{t('Вымышленный график. Изменение касается только 12 мая. Данные людей здесь не нужны.','Ойдан құрастырылған кесте. Тек 12 мамырдағы уақыт өзгерген. Жеке дерек қажет емес.')}</p>
   <dl>{deskDays.map(row=><div key={row.day}><dt>{date(row.day)} · {row.day==='12'?t('изменение','өзгеріс'):t('обычные часы','қалыпты уақыт')}</dt><dd>{row.from}–{row.to}</dd></div>)}</dl>
  </div>
  <div>
   <label>{t('Дата на табличке','Хабарламадағы күн')}
    <select data-career-day value={day} onChange={e=>D(e.currentTarget.value)}>{deskDays.map(row=><option key={row.day} value={row.day}>{date(row.day)}</option>)}</select>
   </label>
   <div className="kc-size">
    <label>{t('Открытие','Ашылуы')}{hours(from,F,'from')}</label>
    <label>{t('Закрытие','Жабылуы')}{hours(to,T,'to')}</label>
   </div>
   <Slip t={t} status={state} feedback={feedback[state]} record={state==='ready'?date(day)+' · '+from+'–'+to:undefined}/>
  </div>
 </>
}

export function CareerPractice({id,lang}:{id:CareerId;lang:StudyLang}){
 const t:Trans=(ru,kk)=>lang==='ru'?ru:kk
 return <div className="kc-practice" data-career-practice={id}>
  {id==='archive-role'?<Archive t={t} lang={lang}/>:id==='prepress-role'?<PrintCheck t={t}/>:<DeskHours t={t}/>}
 </div>
}
