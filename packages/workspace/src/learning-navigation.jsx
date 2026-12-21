import React from 'react';
import {lessonSteps} from './learning-navigation.mjs';

const copy={
 theory:['Теория','Теория'],video:['Видео','Бейне'],observe:['Разбор','Талдау'],step:['Материал','Материал'],
 choice:['Один ответ','Бір жауап'],multiple:['Несколько ответов','Бірнеше жауап'],
 match:['Соответствия','Сәйкестік'],numeric:['Расчёт','Есептеу'],rule:['Код','Код'],
 open:['Свой текст','Өз мәтінің'],practice:['Опыт','Тәжірибе'],project:['Проект','Жоба'],
 material:['Изучение','Оқу'],activity:['Действие','Әрекет'],pinned:['Закладка','Бетбелгі'],
 compared:['Сравнение сохранено','Салыстыру сақталды'],empty:['Без ответа','Жауап жоқ'],
 draft:['Черновик','Қара нұсқа'],revise:['Исправь','Түзет'],review:['Сверь ответ','Жауабыңды тексер'],
 correct:['Верно','Дұрыс'],reflected:['Самопроверка','Өзіндік тексеру'],
};
const checked=(lessons,summary)=>lessons.filter(l=>summary(l.id).completed).length;

/** The current course only: progress, modules and lessons. The full tree is one step further. */
export function CourseOutline({here,locale,summary,route}){
 const {course,lesson,lessons}=here,done=checked(lessons,summary),ru=locale==='ru';
 return <section className="lesson-outline" data-course-outline={course.id}>
  <h2>{course.title[locale]}</h2>
  <div className="lesson-outline__bar" aria-hidden="true"><i style={{inlineSize:done/lessons.length*100+'%'}}/></div>
  <p>{ru?`Пройдено уроков: ${done} из ${lessons.length}`:`Өтілген сабақ: ${lessons.length} ішінен ${done}`}</p>
  {course.modules.map(module=><div key={module.id}>
   {course.modules.length>1&&<h3>{module.name[locale]}</h3>}
   <ul>{module.lessons.map(l=><li key={l.id}>
    <a href={'#learn/'+l.id} aria-current={l===lesson?'page':undefined} data-done={summary(l.id).completed||undefined} onClick={event=>route(event,l.id)}>
     <i aria-hidden="true"/><span>{l.title[locale]}{summary(l.id).completed&&<span className="lesson-outline__done">{ru?', пройден':', өтілген'}</span>}</span>
    </a></li>)}</ul>
  </div>)}
 </section>;
}

export function CourseTree({sections,here,locale,summary,route}){
 const t=(ru,kk)=>locale==='kk'?kk:ru;
 return <nav className="learning-tree" aria-label={t('Направления и курсы','Бағыттар мен курстар')}>
  {sections.map(d=><details key={d.id+'/'+here.direction.id} data-course-direction={d.id} open={d===here.direction||undefined}>
   <summary>{d.label[locale]}</summary>
   {d.courses.map(c=>{
    const lessons=c.modules.flatMap(m=>m.lessons);
    const count=checked(lessons,summary);
    return <section key={c.id} data-course-id={c.id} className={c===here.course?'lesson-course is-active':'lesson-course'}>
     <details key={c.id+'/'+here.course.id} open={c===here.course||undefined}>
      <summary><strong>{c.subject[locale]}</strong>
       <small>{c.title[locale]}</small>
       <span>{t('Выполнено уроков','Орындалған сабақтар')}: {count}/{lessons.length}</span>
      </summary>
      {c.modules.map((m,i)=><div key={m.id} data-course-module={m.id}>
       <p>{t('Модуль','Модуль')} {i+1} · {m.name[locale]}</p>
       <ul>{m.lessons.map(l=>{
        const done=summary(l.id).completed;
        return <li key={l.id}>
         <a href={'#learn/'+l.id} aria-current={l===here.lesson?'page':undefined} onClick={event=>route(event,l.id)}>
          <span>{l.title[locale]}</span>
          {done&&<span className="bagyt-learning__done" role="img" aria-label={t('Выполнено','Орындалды')} title={t('Выполнено','Орындалды')}>✓</span>}
         </a>
        </li>;
       })}</ul>
      </div>)}
     </details>
    </section>;
   })}
  </details>)}
 </nav>;
}

export function CoursePosition({here,summary,openContents,locale}){
 const {moduleNumber,module,course,lessons,number}=here;
 const complete=checked(lessons,summary);
 const ru=locale==='ru';
 return <div className="course-location" data-course-position={course.id}>
  <div>
   <span>{ru?'Модуль '+moduleNumber+' из '+course.modules.length:moduleNumber+'/'+course.modules.length+' модуль'} · {module.name[locale]}</span>
   <strong>{ru?'Урок '+number+' из '+lessons.length:lessons.length+' сабақтың '+number+'-сабағы'}</strong>
   <span>{ru?'Выполнено уроков':'Орындалған сабақтар'}: {complete}/{lessons.length}</span>
  </div>
  <button type="button" data-course-show-current onClick={openContents}>{ru?'Показать в оглавлении':'Мазмұннан көрсету'}</button>
 </div>;
}

export function StepList({lesson,point,snapshot,comparison,canLaunch,locale,toStep}){
 const ru=locale==='ru',t=id=>copy[id][ru?0:1];
 const items=lessonSteps(lesson,snapshot,{canLaunch,comparison});
 return <details className="learning-step-list" data-course-steps key={lesson.id}>
  <summary>{ru?'Все шаги и ответы':'Барлық қадамдар мен жауаптар'} · {items.length}</summary>
  <ol>{items.map((item,i)=>
   <li key={item.point}>
    <button type="button" data-course-point={item.point} data-step-state={item.state}
     aria-current={point===item.point?'step':undefined}
     onClick={e=>{e.currentTarget.closest('details').open=false;toStep(item);}}>
     <span>{i+1}. {t(item.kind)}{item.optional&&(ru?' · по желанию':' · қалауыңша')}</span>
     <small>{t(item.state)}</small>
     {item.title&&<span>{item.title[locale]}</span>}
    </button>
   </li>)}</ol>
 </details>;
}

export function CourseJumps({here,route,locale,toStep,canLaunch,canPractice}){
 const {previous,lesson,project}=here,ru=locale==='ru';
 const available=project&&(project.projectLink||(project.studio?canLaunch:canPractice));
 if(!previous&&!available)return null;
 return <nav className="course-jumps" aria-label={ru?'Связи внутри курса':'Курс ішіндегі байланыстар'}>
  {previous&&<a href={'#learn/'+previous.id} data-course-previous onClick={e=>route(e,previous.id)}>
   ← {ru?'Предыдущий урок':'Алдыңғы сабақ'}: {previous.title[locale]}
  </a>}
  {available&&(project===lesson?
   <button type="button" data-course-project={project.id} onClick={()=>toStep({point:project.practice?.route==='cover:design'?'observe':'project'})}>
    {ru?'К работе над проектом':'Жобаға өту'}
   </button>:
   <a href={'#learn/'+project.id} data-course-project={project.id} onClick={e=>route(e,project.id)}>
    {ru?'Урок с проектом':'Жобаға арналған сабақ'}: {project.title[locale]} →
   </a>)}
 </nav>;
}
