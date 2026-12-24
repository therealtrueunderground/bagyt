import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import './learning-panel.css';
import { Bars, tradeOf } from './bars';
import { courses } from './learning-catalog.mjs';
import { createLearningMap } from './learning-navigation.mjs';
import { CourseOutline, CourseTree, CoursePosition, StepList, CourseJumps } from './learning-navigation.jsx';
import { LessonVideo } from './learning-video.jsx';
import { LessonClips, LessonKey, hasLessonKey } from './lesson-clips.tsx';
import { SourceComparison, SampleStudy, CompoundAnswer } from './learning-course-blocks.jsx';
import { CodePractice } from './learning-code.jsx';
import { runBoundaryRule } from './learning-code-runner.mjs';
import { LessonExperiment } from './learning-experiment.jsx';
import { FormulaBlock } from './learning-formula-block.jsx';
import { LearningEvidencePicker } from './learning-evidence-picker.jsx';
import {MaterialNotes,UnitNote,UnitTip} from './learning-material-notes.jsx';
import {MaterialBlock} from './learning-material-block.jsx';
import {InquiryComparison,LearningProjectLink} from './learning-inquiry.jsx';
import {LearningReferenceHistory} from './learning-reference-history.jsx';
import {LearningLabTrack} from './learning-lab-panel.jsx';
import {labTrackForLesson,labTracks} from './learning-lab-tracks.mjs';
import {lessonProvenance} from './learning-provenance.mjs';
import {numericLessonContract,quantityUnitOmitted} from './learning-units.mjs';
import { createReviewStore } from './learning-review.mjs';
import { dayNumber } from './engineering-model.mjs';
import { createLearningStore, learnerWork, learningPosition, message as T, mistakeHint, textFor } from './learning-model.mjs';

const words = {
  connects:T('Связанные знания и практики','Байланысты білім мен тәжірибе'),
  Concept:T('Понятие','Ұғым'), Skill:T('Навык','Дағды'), Profession:T('Профессия','Мамандық'), HistoricalEvent:T('Событие','Оқиға'),
  findLesson:T('Поиск по урокам','Сабақтарды іздеу'), found:T('Найдено','Табылды'),
  nextPage:T('Ещё результаты','Келесі нәтижелер'), previousPage:T('Предыдущие результаты','Алдыңғы нәтижелер'),
  courseDetails:T('О курсе и источниках','Курс және дереккөздер туралы'), learningGoal:T('Цель','Мақсат'),
  outline:T('Содержание курса','Курс мазмұны'),
  theory:T('Разбор темы','Тақырыпты түсіндіру'), task:T('Задание','Тапсырма'), check:T('Проверить','Тексеру'),
  guide:T('Подсказка','Көмек'), correct:T('Верно.','Дұрыс.'), incorrect:T('Пока не так. Попробуй ещё.','Әзірге дұрыс емес. Қайта көр.'),
  unit:T('Проверь единицу измерения.','Өлшем бірлігін тексер.'),
  range:T('Значение вне допустимого диапазона.','Мән рұқсат етілген ауқымнан тыс.'), format:T('Проверь формат ответа.','Жауап пішімін тексер.'),
  review:T('Сверь свой ответ по памятке. Автоматической оценки текста нет.','Жауабыңды нұсқаулықпен салыстыр. Мәтін автоматты бағаланбайды.'),
  expand:T('Добавь объяснение своими словами.','Өз сөзіңмен түсіндір.'), reflected:T('Самопроверка отмечена.','Өзіндік тексеру белгіленді.'),
  incomplete:T('Сначала ответь или заверши опыт.','Алдымен жауап бер немесе тәжірибені аяқта.'),
  reflect:T('Я сверил ответ','Жауабымды тексердім'), passed:T('Выполнено','Орындалды'),
  readonly:T('Не удалось сохранить прогресс на этом устройстве.','Осы құрылғыда ілгерілеуді сақтау мүмкін болмады.'),
  next:T('Следующий урок','Келесі сабақ'), studio:T('Открыть лабораторию','Зертхананы ашу'),
  jump:T('К заданию','Тапсырмаға'), clips:T('Видео','Бейне'), lessonActions:T('В этом уроке','Осы сабақта'),
  model:T('Попробуй на модели','Модельде байқап көр'), modelLink:T('К модели','Модельге'),
  codeStep:T('Код','Код'), exampleStep:T('Пример','Мысал'), example:T('Разбери пример','Мысалды талда'),
  verify:T('Сверь вывод','Қорытындыңды тексер'),
  theoryStep:T('Объяснение','Түсіндірме'), modelStep:T('Модель','Модель'),
  project:T('Проект','Жоба'), useProject:T('Примени в лаборатории','Зертханада қолданып көр'),
  practice:T('Практика','Тәжірибе'), modules:T('Темы и уроки','Тақырыптар мен сабақтар'),
  nextStep:T('Следующий шаг','Келесі қадам'), attemptRule:T('Запустить примеры','Мысалдарды іске қосу'),
  progress:T('Задания','Тапсырмалар'),
  another:T('Другие курсы','Басқа курстар'),
  noFilm:T('Текст и практика без видео','Бейнесіз мәтін мен тәжірибе'),
  back:T('Назад','Артқа'), forward:T('Дальше','Әрі қарай'), skip:T('Пропустить','Өткізіп жіберу'), courses:T('Все курсы','Барлық курстар'),
  about:T('О курсе и материалах','Курс және материалдар туралы'), allLessons:T('Поиск и другие курсы','Іздеу және басқа курстар'),
  bookmark:T('Запомнить шаг и источники','Қадам мен дереккөздерді сақтау'),
  continueAt:T('К сохранённому шагу','Сақталған қадамға оралу'),
  removed:T('Сохранённый шаг больше не входит в урок. Ответы сохранены. Можно выбрать другой шаг.','Сақталған қадам енді бұл сабақта жоқ. Жауаптарың сақталған. Басқа қадамды таңдай аласың.'),
  missingLesson:T('Этот урок недоступен','Бұл сабақ қолжетімсіз'),
  chooseLesson:T('Открыть сохранённый урок или каталог','Сақталған сабақты не каталогты ашу'),
};
const navigation=createLearningMap(courses);
const flat=navigation.rows;
const inert = {getItem:() => null,setItem:() => { throw new Error('Storage unavailable'); }};
const getStorage = () => { try { return globalThis.localStorage ?? inert; } catch { return inert; } };
/** Keep this component mounted while changing complexity. Entry navigation is owned by the host. */
export function LearningPanel({ locale = 'ru', platform, lessonId, onLesson, onPractice, onStudio, onFormula, formulaAvailable, resumeAt, contextTrail, fromStudy, onContext, evidence, loadLearningExperiments, verifyLearningExperiment, openLabTrack, readLabReport, storage = getStorage() }) {
  const tr = key => textFor(words[key],locale);
  const [store] = useState(() => createLearningStore(storage,courses));
  const [error,setError] = useState(() => store.persistenceFailed());
  const [snapshot,setSnapshot] = useState(() => store.snapshot());
  const [query,setQuery] = useState('');
  const [offset,setOffset] = useState(0);
  const results = navigation.search(query,offset,8);
  const [point,setPoint] = useState('theory');
  const [referenceStatus,setReferenceStatus]=useState(null);
  const [hint,setHint] = useState(null);
  const [feedback,setFeedback] = useState({});
  const [localId,setLocalId] = useState(() => store.snapshot().lastLesson ?? flat[0].lesson.id);
  const [contents,setContents] = useState(() => globalThis.matchMedia?.('(min-width: 864px)').matches ?? true);
  const index = flat.findIndex(({ lesson }) => lesson.id === (lessonId ?? localId));
  const missing = !!lessonId&&index<0;
  const idx = Math.max(index,0);
  const here=flat[idx];
  const {course,lesson,direction}=here;
  // A step belongs to its lesson: with the old one kept until the effect below, a wrong screen flashed and swallowed a press.
  const [pointLesson,setPointLesson]=useState(lesson.id);
  if(pointLesson!==lesson.id){setPointLesson(lesson.id);setPoint('theory');}
  const labTrack=labTrackForLesson(lesson.id);
  const studyExample=lesson.check&&lesson.steps?.every(s=>!s.inquiry&&['table','sequence'].includes(s.kind));
  const references=store.savedReferences(missing?lessonId:lesson.id);
  const provenance=lessonProvenance(lesson);
  const acceptingRule=useRef(null),activeLesson=useRef(null);
  activeLesson.current=missing?null:lesson.id;
  const [ruleRun,setRuleRun]=useState(null);
  function cancelRule(){
    const controller=acceptingRule.current;
    acceptingRule.current=null;controller?.abort();
  }
  useEffect(()=>{setRuleRun(null);return cancelRule;},[lesson.id,missing]);
  const article=useRef(null);
  const findPoint=id=>Array.from(article.current?.querySelectorAll('[data-learning-point]')??[]).find(el=>el.dataset.learningPoint===id);
  const focusSection = target => {
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'start'});
  };
  const focusPoint=id=>focusSection(findPoint(id));
  useEffect(() => {
    if(missing)return;
    store.visit(lesson.id);
    const saved=store.snapshot(),resume=learningPosition(lesson,saved);
    const restored=resume?.available&&(!lessonId||resumeAt===resume.point)?resume.point:'theory';
    setSnapshot(saved);setPoint(restored);setError(store.persistenceFailed());
    if(restored==='theory')return;
    // A restored step is focused by the commit that puts it on screen.
    if(restored!==point){pendingFocus.current=()=>findPoint(restored);return;}
    const frame=requestAnimationFrame(()=>focusPoint(restored));
    return ()=>cancelAnimationFrame(frame);
  },[lesson,lessonId,store,missing,resumeAt]);
  const totalAttempts=lesson.tasks.reduce((count, task)=>count+(snapshot.lessons[lesson.id]?.tasks[task.id]?.attempts.length ?? 0),0);
  const heading = useRef(null),focusLesson = useRef(null);
  const outline = useRef(null);
  const summary = store.summary(lesson.id);
  const firstPractice=lesson.tasks[0],firstCode=lesson.tasks.find(task=>task.kind==='rule');
  const steps = [
    {id:'theory',point:'theory',label:tr('theoryStep')},
    ...(lesson.video?[{id:'video',point:'video',label:tr('clips')}]:[]),
    {id:'observe',point:'observe',label:tr(studyExample?'exampleStep':'modelStep')},
    ...lesson.tasks.map((task,i)=>({id:task===firstPractice?'practice':task===firstCode?'code':'task:'+task.id,point:'task:'+task.id,task,
      label:tr('task')+(lesson.tasks.length>1?' '+(i+1):'')})),
    ...((lesson.studio&&onStudio)||lesson.projectLink?[{id:'project',point:'project',label:tr('project')}]:[]),
  ];
  // One screen at a time: every point of the lesson belongs to exactly one step.
  const at=Math.max(0,steps.findIndex(step=>step.point===(point.startsWith('step:')?'observe':point)));
  const activeStep=steps[at].id;
  const solved=task=>snapshot.lessons[lesson.id]?.tasks[task.id]?.attempts.some(a=>a.status==='correct'||a.status==='reflected');
  const isLast=at===steps.length-1;
  const onScreen=id=>activeStep===id;
  const taskNow=steps[at].task,recordNow=taskNow&&snapshot.lessons[lesson.id]?.tasks[taskNow.id];
  useEffect(() => { if(!missing)onContext?.({ lesson: textFor(lesson.title,locale), taskId:lesson.id, assessed:true, attempts:totalAttempts, lessonModel:studyExample?'example':'model',
    work:taskNow?learnerWork(taskNow,recordNow,recordNow?.draft??'',locale):undefined }); }, [lesson,locale,onContext,totalAttempts,missing,taskNow,recordNow,studyExample]);
  const bookmark=learningPosition(lesson,snapshot);
  const remember=id=>{
    setPoint(id);store.rememberStep(lesson.id,id);
    setSnapshot(store.snapshot());setError(store.persistenceFailed());
  };
  const pin=at=>{
    const status=store.pinReference(lesson.id,at);
    if(status==='unavailable'){remember(at);return;}
    setReferenceStatus({lesson:lesson.id,status});
    if(status==='pinned')setPoint(at);
    setSnapshot(store.snapshot());setError(store.persistenceFailed());
  };
  // The next screen is not in the layout until React commits the new point.
  const pendingFocus=useRef(null);
  const toStep=(step,target)=>{pendingFocus.current=target??(()=>findPoint(step.point));remember(step.point);if(step.point===point)settleFocus();};
  function settleFocus(){const find=pendingFocus.current;pendingFocus.current=null;if(find)focusSection(find());}
  useLayoutEffect(settleFocus,[point]);
  // Bagyt AI sends the learner to the model of this lesson.
  const showModel=useRef(null);showModel.current=()=>toStep(steps.find(step=>step.id==='observe'));
  useEffect(()=>{
    if(missing)return;
    const show=()=>showModel.current();
    window.addEventListener('bagyt:lesson-model',show);return ()=>window.removeEventListener('bagyt:lesson-model',show);
  },[missing]);
  useLayoutEffect(()=>{
    if(!missing&&focusLesson.current===lesson.id){
      focusLesson.current=null;focusSection(heading.current);
    }
  },[lesson.id,missing]);
  const go = (id) => {
    setQuery('');setOffset(0);
    if (outline.current && getComputedStyle(outline.current).position !== 'sticky') setContents(false);
    if(id===lesson.id)focusSection(heading.current);else focusLesson.current=id;
    setLocalId(id); setHint(null); onLesson?.(id);
  };
  const attempt = (task, value) => {
    const outcome = store.attempt(lesson.id,task.id,value,evidence);
    setPoint('task:'+task.id);setSnapshot(store.snapshot()); setFeedback(old => ({...old,[`${lesson.id}/${task.id}`]:outcome}));
    setError(store.persistenceFailed());
    // The question comes back tomorrow even if the learner never opens today's page.
    if(!store.persistenceFailed())createReviewStore(storage,courses).collect(store.snapshot(),dayNumber(),1);
  };
  async function runRule(task,value,id){
    if(acceptingRule.current)return;
    const controller=new AbortController();
    acceptingRule.current=controller;
    setRuleRun({id,value,status:'running'});
    const result=await runBoundaryRule(value,controller.signal);
    if(acceptingRule.current!==controller)return;
    acceptingRule.current=null;
    if(activeLesson.current!==lesson.id||controller.signal.aborted)return;
    setRuleRun({id,value,status:result.status,result});
    if(['correct','incorrect','format','incomplete'].includes(result.status)){
      const status=store.attempt(lesson.id,task.id,value,undefined,result);
      setPoint('task:'+task.id);setSnapshot(store.snapshot());setError(store.persistenceFailed());
      setFeedback(old=>({...old,[id]:status}));
    }
  }
  const openContents = () => {
    setQuery('');setOffset(0);setContents(true);
    requestAnimationFrame(() => {
      const selected = outline.current?.querySelector('[aria-current="page"]');
      for(let d=selected?.closest('details');d&&outline.current?.contains(d);d=d.parentElement?.closest('details'))d.open=true;
      selected?.focus({ preventScroll:true });
      selected?.scrollIntoView({ block:'nearest' });
    });
  };
  const route = (event,id) => { event.preventDefault(); go(id); };
  if(missing)return <section className="bagyt-learning" data-learning-missing aria-labelledby="unknown-lesson">
    <Bars pose="oops" size={144}/><h1 id="unknown-lesson">{tr('missingLesson')}</h1><a href="#learn">{tr('chooseLesson')}</a>
    <LearningReferenceHistory lesson={null} references={references} locale={locale}/>
  </section>;
  return <div className="bagyt-learning" data-lesson={lesson.id} data-outline={contents ? "open" : "closed"} data-learning-position={point} lang={locale}>
    <aside ref={outline} className="bagyt-learning__outline" aria-label={tr('outline')}>
      <button type="button" className="bagyt-learning__skip" onClick={() => focusSection(heading.current)}>
        {locale==='kk' ? 'Сабаққа өту' : 'Перейти к уроку'}
      </button>
      <details className="bagyt-learning__contents" open={contents} onToggle={event=>setContents(event.currentTarget.open)}><summary>{tr('modules')}</summary>
      <CourseOutline here={here} locale={locale} summary={store.summary} route={route}/>
      <a className="lesson-all-courses" href="#learn">← {tr('courses')}</a>
      <details className="lesson-everything"><summary>{tr('allLessons')}</summary>
      <label className="lesson-catalog-search">{tr('findLesson')}
        <input type="search" value={query} maxLength={100} onChange={e=>{setQuery(e.target.value);setOffset(0);}}/>
      </label>
      {!query.trim()&&<nav aria-label={locale==='kk'?'Зертхана бағыттары':'Лабораторные маршруты'}>
       <ul>{Object.entries(labTracks).map(([id,spec])=>flat.some(row=>row.lesson.id===spec.first)&&<li key={id}>
        <a href={'#learn/'+spec.first} data-learning-lab-route={id} onClick={event=>route(event,spec.first)}>
         {textFor(spec.title,locale)}</a>
       </li>)}</ul>
      </nav>}
      {query.trim() ? <div className="lesson-catalog-results">
        <p role="status">{tr('found')}: {results.total}</p>
        <button type="button" data-course-clear-search onClick={openContents}>{locale==='ru'?'Вернуться к оглавлению':'Мазмұнға оралу'}</button>
        <ul>{results.items.map(({course:c,lesson:l,direction:d,module:m})=><li key={l.id}>
          <a href={`#learn/${l.id}`} aria-current={lesson.id===l.id?'page':undefined} onClick={event=>route(event,l.id)}>
            <span>{textFor(l.title,locale)} <small>{d.label[locale]} · {c.subject[locale]} · {m.name[locale]}</small></span></a>
        </li>)}</ul>
        {offset>0&&<button type="button" onClick={()=>setOffset(offset-8)}>{tr('previousPage')}</button>}
        {offset+8<results.total&&<button type="button" onClick={()=>setOffset(offset+8)}>{tr('nextPage')}</button>}
      </div> : <CourseTree sections={navigation.sections} here={here} locale={locale} summary={store.summary} route={route}/>}
    </details></details></aside>
    <article ref={article} className="bagyt-learning__lesson">
      <header className="bagyt-learning__intro">
        <nav aria-label={tr('lessonActions')}>
          <ol className="lesson-bar">
            {steps.map((step,i)=><li key={step.id}><button type="button" aria-current={i===at?'step':undefined} data-learning-step={step.id}
              data-done={(step.task?solved(step.task):i<at||summary.completed)||undefined} onClick={()=>toStep(step)}>{step.label}</button></li>)}
          </ol>
        </nav>
        {fromStudy&&<a className="lesson-route-back" data-study-back={fromStudy} href={'#knowledge/'+fromStudy}><span aria-hidden="true">←</span> {locale==='kk'?'Бағытқа оралу':'К маршруту'}</a>}
        <p className="lesson-crumb" data-course-breadcrumb={direction.id}>{course.subject[locale]} · {course.title[locale]}</p>
        <div className="lesson-title"><h1 ref={heading} tabIndex={-1}>{textFor(lesson.title,locale)}</h1>{at===0&&<Bars pose={tradeOf(here.course.id)} size={112}/>}</div>
        {at===0&&<><p className="lesson-opening">{textFor(lesson.why,locale)}</p>
          {lesson.question&&<p className="lesson-course-question">{textFor(lesson.question,locale)}</p>}
          {lesson.goal&&<p><strong>{tr('learningGoal')}: </strong>{textFor(lesson.goal,locale)}</p>}</>}
        {bookmark&&!bookmark.available&&<p role="status" data-learning-step-unavailable>{tr('removed')}</p>}
        {bookmark?.available&&bookmark.point!==point&&<button type="button" className="lesson-next-step" data-learning-resume-step
          onClick={()=>toStep({point:bookmark.point})}>{tr('continueAt')}</button>}
        {labTrack&&at===0&&<button type="button" className="lesson-next-step" data-learning-jump-lab
          onClick={()=>toStep(steps.at(-1),()=>article.current?.querySelector('#lab-track-title'))}>
          {locale==='kk'?'Зертхана бағыты':'Лабораторный маршрут'}
        </button>}
      </header>
      {error && <p role="status">{tr('readonly')}</p>}
      <LearningReferenceHistory lesson={lesson} references={references} locale={locale}/>
      {referenceStatus?.lesson===lesson.id&&referenceStatus.status==='full'&&<p role="status" data-learning-reference-full>
       {locale==='kk'?'Сақталған нұсқалар шегіне жетті. Бұрынғы сілтемелер өзгерген жоқ.':'Достигнут предел сохранённых версий. Прежние ссылки не изменены.'}</p>}
      <section aria-labelledby="learning-theory" hidden={!onScreen('theory')}><h2 id="learning-theory" data-learning-point="theory" tabIndex={-1}>{tr('theory')}</h2><LessonClips place={lesson.id} locale={locale} platform={platform}/>
        {hasLessonKey(lesson.id)?<><LessonKey place={lesson.id} locale={locale}/>
          <details className="lesson-theory-more"><summary>{locale==='kk'?'Толығырақ':'Подробнее'}</summary>{lesson.theory.map((p,i) => <p key={i}>{textFor(p,locale)}</p>)}</details></>
        :lesson.theory.map((p,i) => <p key={i}>{textFor(p,locale)}</p>)}</section>
      {lesson.video&&<div className="lesson-screen" hidden={!onScreen('video')}>{provenance.media?<LessonVideo key={'film:'+lesson.id} video={lesson.video} locale={locale} platform={platform} onContinue={task=>toStep({point:'task:'+task})}/>:
       <section aria-labelledby="learning-video"><h2 data-learning-point="video" id="learning-video" tabIndex={-1}>{tr('clips')}</h2>
        <p role="status" data-learning-media-unavailable>{locale==='kk'?'Бейненің дереккөзі расталмады. Мәтін мен тапсырма қолжетімді.':
          'Источник видео не подтверждён. Текст и задания доступны без ролика.'}</p>
       </section>}</div>}
      <section aria-labelledby="learning-model" className="lesson-experiment" key={lesson.id} hidden={!onScreen('observe')}>
        <h2 data-learning-point="observe" id="learning-model" tabIndex={-1}>{tr(studyExample?'example':'model')}</h2>
        <LessonExperiment id={lesson.id} locale={locale}/>
        {lesson.steps?.map(s=>{
          const id='step:'+s.id;
          return <section key={s.id} aria-label={textFor(s.title,locale)} data-learning-point={id} tabIndex={-1}>
            {s.kind==='formula'?<FormulaBlock step={s} locale={locale} canOpen={Boolean(onFormula&&formulaAvailable&&lesson.studio)}
              open={async()=>{
                if(!lesson.studio||!onFormula||!(await onFormula({lesson:lesson.id,point:id,example:s.example})))return false;
                store.rememberStep(lesson.id,id);return true;
              }}/>:s.kind==='sample-study'?<SampleStudy step={s} locale={locale}/>:
               s.kind==='compare-sources'?<SourceComparison step={s} locale={locale}/>:<MaterialBlock step={s} locale={locale}/>}
            {s.inquiry&&<InquiryComparison lesson={lesson} step={s} locale={locale} store={store} onUpdate={saved=>{
              if(saved)setPoint(id);setSnapshot(store.snapshot());setError(store.persistenceFailed());
            }}/>}
            <button type="button" className="lesson-next-step" data-learning-mark-step={id} aria-pressed={bookmark?.point===id}
              onClick={()=>pin(id)}>{tr('bookmark')}</button>
          </section>;
        })}
        {lesson.practice && onPractice && <button className="bagyt-learning__model" type="button"
          onClick={() => {remember('observe');onPractice(lesson.practice.route,lesson.id);}}>{textFor(lesson.practice.label,locale)}</button>}
      </section>
      {lesson.tasks.map((task,i) => {
        const id=`${lesson.id}/${task.id}`;
        const data = snapshot.lessons[lesson.id]?.tasks[task.id];
        const value = data?.draft ?? '';
        const last = data?.attempts.at(-1);
        const savedExperiment=task.target==='saved-photometry';
        const numeric=task.kind==='numeric'?numericLessonContract(task):null;
        const numericBlocked=task.kind==='numeric'&&(!numeric||provenance.missingDataSource);
        const currentRule=task.kind==='rule'&&ruleRun?.id===id&&ruleRun.value===value?ruleRun:null;
        const runtimeStatus=currentRule?.status;
        const status = numericBlocked||['running','timeout','limit','unavailable'].includes(runtimeStatus)?null:
          feedback[id] ?? (last?.value === value ? last.status : null);
        const change = val => {
          if(task.kind==='rule'){cancelRule();setRuleRun(null);}
          store.draft(lesson.id,task.id,val);setPoint('task:'+task.id);
          setFeedback(old=>({...old,[id]:null}));
          setSnapshot(store.snapshot()); setError(store.persistenceFailed());
        };
        return <form key={id} data-learning-point={'task:'+task.id} tabIndex={-1} hidden={steps[at].task!==task}
          aria-labelledby={'lesson-question-' + i} onSubmit={event => {
            event.preventDefault();if(savedExperiment||numericBlocked)return;
            if(task.kind==='rule')void runRule(task,value,id);else attempt(task,value);
          }}>
          <fieldset><legend id={'lesson-question-' + i}>{textFor(task.prompt,locale)}</legend>
            {task.kind==='choice' && task.options.map(o => <label key={o.id}><input type="radio" name={id} value={o.id} checked={value===o.id} onChange={e=>change(e.target.value)}/>{textFor(o.label,locale)}</label>)}
            {task.kind==='numeric'&&<>
              <input type="text" inputMode="text" aria-label={textFor(task.prompt,locale)} aria-describedby={numeric?'learning-unit-'+task.id:undefined}
               value={value} maxLength={100} onChange={e=>change(e.target.value)}/>
              {numeric&&<UnitNote contract={numeric} locale={locale} id={'learning-unit-'+task.id}/>}
              {numericBlocked&&<p role="status" data-learning-quantity-unavailable>{locale==='kk'?
               'Бірліктер не бастапқы дереккөз расталмады. Бұл жауап әзірге тексерілмейді.':
               'Единицы или исходные данные не подтверждены. Ответ пока не проверяется.'}</p>}
            </>}
            {task.kind==='open' && <textarea aria-label={textFor(task.prompt,locale)} value={value} maxLength={4000} onChange={e=>change(e.target.value)}/>}
            {(task.kind==='multiple'||task.kind==='match') && <CompoundAnswer task={task} id={id} value={value} onChange={change} locale={locale}/>}
            {task.kind==='rule'&&<CodePractice locale={locale} prompt={textFor(task.prompt,locale)} value={value} onChange={change}
              running={runtimeStatus==='running'} outcome={currentRule?.result} last={last}/>}
            {savedExperiment?<LearningEvidencePicker locale={locale} attempts={data?.attempts??[]}
              load={loadLearningExperiments?()=>loadLearningExperiments(lesson.id):undefined}
              submit={verifyLearningExperiment?async picked=>{
                const proof=await verifyLearningExperiment(lesson.id,picked);
                if(!proof)return false;
                const submitted=store.submitSavedExperiment(lesson.id,task.id,proof);
                setSnapshot(store.snapshot());setError(store.persistenceFailed());
                if(submitted)setPoint('task:'+task.id);
                return Boolean(submitted);
              }:undefined}/>:<>
            <div><button type="submit" disabled={runtimeStatus==='running'||numericBlocked}>{tr(task.kind==='rule'?'attemptRule':'check')}</button>{' '}<button type="button" aria-expanded={hint===id||status==='incorrect'} disabled={status==='incorrect'} onClick={()=>setHint(hint===id?null:id)}>{tr('guide')}</button></div>
            {hint===id && status!=='incorrect' && <p className="bagyt-learning__hint">{textFor(task.hint,locale)}</p>}
            {status && <p role="status" data-status={status}>
              {['correct','reflected','incorrect'].includes(status)&&<Bars pose={status==='incorrect'?'think':'joy'} size={72}/>}
              {tr(status)} {status==='incorrect'?textFor(mistakeHint(task,value),locale):
                ['correct','review','reflected'].includes(status)?textFor(task.explanation,locale):''}
            </p>}
            {numeric&&['correct','incorrect'].includes(status)&&quantityUnitOmitted(task,value)&&
              <UnitTip contract={numeric} locale={locale} value={value} correct={status==='correct'}/>}
            {status==='review' && <button type="button" onClick={()=>{if(store.reflect(lesson.id,task.id)){setPoint('task:'+task.id);setSnapshot(store.snapshot());setFeedback(old=>({...old,[id]:'reflected'}));setError(store.persistenceFailed());}}}>{tr('reflect')}</button>}
            </>}
          </fieldset>
        </form>;
      })}
      {isLast&&lesson.check&&<p className="bagyt-learning__hint"><strong>{tr('verify')}: </strong>{textFor(lesson.check,locale)}</p>}
      {onScreen('project')&&lesson.projectLink&&<LearningProjectLink link={lesson.projectLink} locale={locale}/>}
      {lesson.studio && onStudio && <section className="lesson-project" aria-labelledby="lesson-project" hidden={!onScreen('project')}>
        <h2 data-learning-point="project" id="lesson-project" tabIndex={-1}>{tr('useProject')}</h2>
        <p>{locale==='kk'?'Сабақтағы ережені өз жұмысыңда сынап көр. Жауаптарың сақталған.':'Проверь правило на своей работе. Ответы урока сохранены.'}</p>
        <button data-learning-open-studio type="button" onClick={()=>{remember('project');onStudio(lesson.studio);}}>{tr('studio')} →</button>
      </section>}
      {labTrack&&<div className="lesson-screen" hidden={!isLast}><LearningLabTrack key={"lab-track:"+lesson.id} id={labTrack} locale={locale} lesson={lesson.id} catalog={courses}
       progress={snapshot} store={store} select={go} openWork={openLabTrack} readReport={readLabReport}
       onUpdate={()=>{setSnapshot(store.snapshot());setError(store.persistenceFailed());}}/></div>}
      <footer className="lesson-foot">
        {at>0?<button type="button" data-learning-back onClick={()=>toStep(steps[at-1])}>{tr('back')}</button>:<span/>}
        {!isLast?<button type="button" className={!steps[at].task||solved(steps[at].task)?'lesson-foot__next':undefined}
            data-learning-continue={!steps[at].task||solved(steps[at].task)?'':undefined} data-learning-forward onClick={()=>toStep(steps[at+1])}>
            {tr(!steps[at].task||solved(steps[at].task)?'forward':'skip')} <span aria-hidden="true">→</span></button>
          :here.next?<a className="lesson-foot__next" href={'#learn/'+here.next.id} data-learning-next-lesson onClick={event=>route(event,here.next.id)}>{tr('next')} <span aria-hidden="true">→</span></a>
          :<a className="lesson-foot__next" href="#learn" data-learning-next-lesson>{tr('courses')} <span aria-hidden="true">→</span></a>}
      </footer>
      {/* Sources, rights, course position and step list stay available below the lesson. */}
      <details className="lesson-course-more" data-lesson-more>
        <summary>{tr('about')}</summary>
        {contextTrail}
        <p className="lesson-progress">{tr('progress')}: <strong>{summary.done}/{summary.total}</strong></p>
        <CoursePosition here={here} summary={store.summary} openContents={openContents} locale={locale}/>
        <StepList lesson={lesson} point={point} snapshot={snapshot} comparison={store.savedInquiry(lesson.id)}
          canLaunch={!!onStudio} locale={locale} toStep={toStep}/>
        {course.audience&&<div className="lesson-course-meta">
          <p>{textFor(course.audience,locale)}. {textFor(course.preparation,locale)}</p>
          {lesson.editorialVersion&&<p data-learning-editorial={provenance.missingSource||provenance.missingMedia?'resource-withheld':'reviewed'}>
           {locale==='kk'?'Нұсқа':'Редакция'} {lesson.editorialVersion}. {provenance.missingSource||provenance.missingMedia?
            (locale==='kk'?'Кейбір материалдардың дереккөзі расталмаған.':'Часть материалов недоступна без подтверждённого источника.'):
            (locale==='kk'?'Сабақ каталогқа енгізілген.':'Урок включён в каталог.')}
          </p>}
          <p>{textFor(course.rights.notice,locale)}</p>
        </div>}
        {!!lesson.related?.length&&<><h3>{tr('connects')}</h3>
          <ul>{lesson.related.map(item=><li key={item.id}>{tr(item.kind)}: {textFor(item.label,locale)}</li>)}</ul></>}
        <MaterialNotes origin={provenance} locale={locale}
         activity={studyExample?'example':lesson.steps?.every(s=>s.kind==='compare-sources')?'source-comparison':lesson.id==='reading-evidence'?'reading':'model'}/>
        <CourseJumps here={here} locale={locale} route={route} toStep={toStep} canLaunch={!!onStudio} canPractice={!!onPractice}/>
      </details>
    </article>
  </div>;
}
