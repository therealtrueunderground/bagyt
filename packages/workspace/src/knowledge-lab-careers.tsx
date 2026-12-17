import {v1Node} from '@bagyt/journeys'
import type {StudyLang,StudyTarget} from './knowledge-core'
import {labPlaces,type LabCareer} from './knowledge-lab-careers-data'
import {careerLesson,courses} from './learning-catalog.mjs'

const say=(lang:StudyLang,ru:string,kk:string)=>lang==='ru'?ru:kk
type Open=(target:StudyTarget,origin?:string)=>void
export function LabCareerMap({items,lang}:{items:readonly LabCareer[];lang:StudyLang}){
 return <section className="klc-map" data-lab-career-map aria-labelledby="klc-title">
  <h2 id="klc-title">{say(lang,'Рабочие задачи в лабораториях и мастерской','Зертхана мен шеберханадағы жұмыс тапсырмалары')}</h2>
  <p>{say(lang,'Выбери действие, а не оценку «подходит ли мне». Проверь его в инструменте и сохрани результат.',
   '«Маған сай ма?» деген бағаны емес, әрекетті таңда. Оны құралда тексеріп, нәтижесін сақта.')}</p>
  {items.length?<ul>{items.map(r=><li key={r.id}>
   <a href={'#knowledge/'+r.id} data-lab-career={r.id}><span>{r.role[lang]} · {labPlaces[r.place][lang]}</span><strong>{r.title[lang]}</strong></a>
  </li>)}</ul>:<p data-lab-career-empty>{say(lang,'По этим условиям задач нет. Измени область или поиск.','Бұл шартқа сай тапсырма жоқ. Бағытты не іздеу сөзін өзгерт.')}</p>}
 </section>
}

export function LabCareerWork({role:r,lang,onOpen}:{role:LabCareer;lang:StudyLang;onOpen:Open}){
 const lesson=careerLesson(r.action.id,lang)
 const criterion=courses.flatMap(c=>c.modules.flatMap(m=>m.lessons)).find(l=>l.id===r.action.id)?.tasks.find(task=>task.id===r.task)?.prompt[lang]
 const profile=r.profile?v1Node(r.profile,lang):undefined
 const workshop=r.workshop==='plan'?['#workshop','К плану пространства','Кеңістік жоспарына өту'] as const:
  r.workshop==='cover'?['#create/cover','К редактору обложки','Мұқаба редакторына өту'] as const:undefined
 return <section className="klc-work" data-lab-career-work={r.id} aria-labelledby="klc-work-title">
  <h2 id="klc-work-title">{say(lang,'С чего начать','Неден бастау керек')}</h2>
  <p>{labPlaces[r.place][lang]} · {say(lang,'учебная работа, не проверка квалификации','оқу жұмысы, біліктілікті тексеру емес')}</p>
  {lesson&&criterion?<div className="klc-criterion" data-lab-career-criterion={r.task}>
   <span>{say(lang,'Исходное задание урока','Сабақтың бастапқы тапсырмасы')}</span>
   <h3>{lesson.title}</h3><p>{criterion}</p>
   <button type="button" data-knowledge-open={r.id} className="knowledge-button" onClick={()=>onOpen(r.action,r.id)}>
    {say(lang,'Перейти к уроку','Сабаққа өту')}
   </button>
  </div>:<p role="status">{say(lang,'Исходное задание недоступно в этой версии.','Бастапқы тапсырма бұл нұсқада қолжетімсіз.')}</p>}
  {(workshop||profile&&r.profile)&&<div className="klc-work-links">
   {workshop&&<a href={workshop[0]} data-lab-career-tool={r.workshop}>{say(lang,workshop[1],workshop[2])}</a>}
   {profile&&r.profile&&<button type="button" data-lab-career-profile onClick={()=>onOpen({kind:'atlas',id:r.profile!},r.id)}>
    {say(lang,'О профессии в Атласе','Атластағы мамандық туралы')}: {profile.title}
   </button>}
  </div>}
 </section>
}
