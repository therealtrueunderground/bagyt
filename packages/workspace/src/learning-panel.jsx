import React, { useEffect, useRef, useState } from 'react';
import './learning-panel.css';
import { courses } from './learning-catalog.mjs';
import { LessonVideo } from './learning-video.jsx';
import { LessonExperiment } from './learning-experiment.jsx';
import { createLearningStore, message as T, textFor } from './learning-model.mjs';

const words = {
  outline:T('Содержание курса','Курс мазмұны'),
  theory:T('Разбор темы','Тақырыпты түсіндіру'), task:T('Задание','Тапсырма'), check:T('Проверить','Тексеру'),
  guide:T('Подсказка','Көмек'), correct:T('Верно.','Дұрыс.'), incorrect:T('Пока не так. Попробуй ещё.','Әзірге дұрыс емес. Қайта көр.'),
  unit:T('Проверь единицу измерения.','Өлшем бірлігін тексер.'), format:T('Проверь формат ответа.','Жауап пішімін тексер.'),
  review:T('Сверь свой ответ по памятке. Автоматической оценки текста нет.','Жауабыңды нұсқаулықпен салыстыр. Мәтін автоматты бағаланбайды.'),
  expand:T('Добавь объяснение своими словами.','Өз сөзіңмен түсіндір.'), reflected:T('Самопроверка отмечена.','Өзіндік тексеру белгіленді.'),
  incomplete:T('Сначала ответь или заверши опыт.','Алдымен жауап бер немесе тәжірибені аяқта.'),
  reflect:T('Я сверил ответ','Жауабымды тексердім'), passed:T('Выполнено','Орындалды'),
  readonly:T('Не удалось сохранить прогресс на этом устройстве.','Осы құрылғыда ілгерілеуді сақтау мүмкін болмады.'),
  next:T('Следующий урок','Келесі сабақ'), studio:T('Открыть связанный проект в Studio','Studio-да байланысты жобаны ашу'),
  jump:T('К заданию','Тапсырмаға'), clips:T('Видео','Бейне'), lessonActions:T('В этом уроке','Осы сабақта'),
  model:T('Попробуй на модели','Модельде байқап көр'), modelLink:T('К модели','Модельге'),
  another:T('Другие курсы','Басқа курстар'),
  noFilm:T('Текст и практика без видео','Бейнесіз мәтін мен тәжірибе'),
  sources:T('Источники','Дереккөздер'), attempt:T('Попытки','Талпыныстар'),
};
const flat = courses.flatMap(course => course.modules.flatMap(module => module.lessons.map(lesson => ({course,module,lesson}))));
const inert = {getItem:() => null,setItem:() => { throw new Error('Storage unavailable'); }};
const getStorage = () => { try { return globalThis.localStorage ?? inert; } catch { return inert; } };
/** Keep this component mounted while changing complexity. Entry navigation is owned by the host. */
export function LearningPanel({ locale = 'ru', platform, lessonId, onLesson, onPractice, onStudio, onContext, evidence, storage = getStorage() }) {
  const tr = key => textFor(words[key],locale);
  const [store] = useState(() => createLearningStore(storage,courses));
  const [error,setError] = useState(() => store.persistenceFailed());
  const [snapshot,setSnapshot] = useState(() => store.snapshot());
  const [hint,setHint] = useState(null);
  const [feedback,setFeedback] = useState({});
  const [localId,setLocalId] = useState(() => store.snapshot().lastLesson ?? flat[0].lesson.id);
  const [contents,setContents] = useState(() => globalThis.matchMedia?.('(min-width: 760px)').matches ?? true);
  const idx = Math.max(0,flat.findIndex(({ lesson }) => lesson.id === (lessonId ?? localId)));
  const { course, module, lesson } = flat[idx];
  useEffect(() => { store.visit(lesson.id); setError(store.persistenceFailed()); }, [lesson.id,store]);
  const totalAttempts=lesson.tasks.reduce((count, task)=>count+(snapshot.lessons[lesson.id]?.tasks[task.id]?.attempts.length ?? 0),0);
  useEffect(() => { onContext?.({ lesson: textFor(lesson.title,locale), taskId:lesson.id, assessed:true, attempts:totalAttempts }); }, [lesson,locale,onContext,totalAttempts]);
  const heading = useRef(null);
  const videoHeading = useRef(null);
  const modelHeading = useRef(null);
  const firstTask = useRef(null);
  const outline = useRef(null);
  const focusSection = ref => {
    ref.current?.focus({preventScroll:true});
    ref.current?.scrollIntoView({block:'start'});
  };
  const go = (id) => {
    if (outline.current && getComputedStyle(outline.current).position !== 'sticky') setContents(false);
    setLocalId(id); setHint(null); onLesson?.(id);
    requestAnimationFrame(() => focusSection(heading));
  };
  const attempt = (task, value) => {
    const outcome = store.attempt(lesson.id,task.id,value,evidence);
    setSnapshot(store.snapshot()); setFeedback(old => ({...old,[`${lesson.id}/${task.id}`]:outcome}));
    setError(store.persistenceFailed());
  };
  const openContents = () => {
    setContents(true);
    requestAnimationFrame(() => {
      const selected = outline.current?.querySelector('[aria-current="page"]');
      selected?.focus({ preventScroll:true });
      selected?.scrollIntoView({ block:'nearest' });
    });
  };
  const route = (event,id) => { event.preventDefault(); go(id); };
  return <div className="bagyt-learning" data-lesson={lesson.id} data-outline={contents ? "open" : "closed"} lang={locale}>
    <aside ref={outline} className="bagyt-learning__outline" aria-label={tr('outline')}>
      <button type="button" className="bagyt-learning__skip" onClick={() => focusSection(heading)}>
        {locale==='kk' ? 'Сабаққа өту' : 'Перейти к уроку'}
      </button>
      <details className="bagyt-learning__contents" open={contents} onToggle={event=>setContents(event.currentTarget.open)}><summary>{tr('outline')}</summary>
      {courses.map(c => <section key={c.id}><h3>{textFor(c.subject,locale)}: {textFor(c.title,locale)}</h3>
        {c.modules.map(m => <div key={m.id}><p>{textFor(m.name,locale)}</p><ul>{m.lessons.map(l => <li key={l.id}>
          <a href={`#learn/${l.id}`} aria-current={lesson.id===l.id?'page':undefined} onClick={event=>route(event,l.id)}><span>{textFor(l.title,locale)}</span>
            {store.summary(l.id).completed && <span className="bagyt-learning__done" role="img" aria-label={tr('passed')} title={tr('passed')}>✓</span>}</a>
        </li>)}</ul></div>)}
      </section>)}
    </details></aside>
    <article className="bagyt-learning__lesson">
      <header className="bagyt-learning__intro">
        <p>{textFor(course.subject,locale)} · {textFor(module.name,locale)}{!lesson.video && <> · {tr('noFilm')}</>}</p>
        <h1 ref={heading} tabIndex={-1}>{textFor(lesson.title,locale)}</h1>
        <p>{textFor(lesson.why,locale)}</p>
        <div className="bagyt-learning__steps" role="group" aria-label={tr('lessonActions')}>
          {lesson.video && <button type="button" onClick={() => focusSection(videoHeading)}>{tr('clips')}</button>}
          <button type="button" onClick={() => focusSection(modelHeading)}>{tr('modelLink')}</button>
          {lesson.tasks.length > 0 && <button type="button" onClick={() => focusSection(firstTask)}>{tr('jump')}</button>}
        </div>
      </header>
      {error && <p role="status">{tr('readonly')}</p>}
      <section aria-labelledby="learning-theory"><h2 id="learning-theory">{tr('theory')}</h2>{lesson.theory.map((p,i) => <p key={i}>{textFor(p,locale)}</p>)}</section>
      {lesson.video && <LessonVideo key={'film:'+lesson.id} video={lesson.video} locale={locale} platform={platform} headingRef={videoHeading}/>}
      <section aria-labelledby="learning-model" className="lesson-experiment" key={lesson.id}>
        <h2 ref={modelHeading} id="learning-model" tabIndex={-1}>{tr('model')}</h2>
        <LessonExperiment id={lesson.id} locale={locale}/>
        {lesson.practice && onPractice && <button className="bagyt-learning__model" type="button"
          onClick={() => onPractice(lesson.practice.route,lesson.id)}>{textFor(lesson.practice.label,locale)}</button>}
      </section>
      {lesson.tasks.map((task,i) => {
        const id=`${lesson.id}/${task.id}`;
        const data = snapshot.lessons[lesson.id]?.tasks[task.id];
        const value = data?.draft ?? '';
        const last = data?.attempts.at(-1);
        const status = feedback[id] ?? (last?.value === value ? last.status : null);
        const change = val => {
          store.draft(lesson.id,task.id,val);
          setFeedback(old=>({...old,[id]:null}));
          setSnapshot(store.snapshot()); setError(store.persistenceFailed());
        };
        return <form key={id} ref={i === 0 ? firstTask : undefined} tabIndex={-1}
          aria-labelledby={'lesson-question-' + i} onSubmit={event => {event.preventDefault();attempt(task,value);}}>
          <fieldset><legend id={'lesson-question-' + i}><span>{tr('task')} {i+1}</span>{textFor(task.prompt,locale)}</legend>
            {task.kind==='choice' && task.options.map(o => <label key={o.id}><input type="radio" name={id} value={o.id} checked={value===o.id} onChange={e=>change(e.target.value)}/>{textFor(o.label,locale)}</label>)}
            {task.kind==='numeric' && <input type="text" inputMode="text" aria-label={textFor(task.prompt,locale)} value={value} maxLength={100} onChange={e=>change(e.target.value)}/>}
            {task.kind==='open' && <textarea aria-label={textFor(task.prompt,locale)} value={value} maxLength={4000} onChange={e=>change(e.target.value)}/>}
            <div><button type="submit">{tr('check')}</button>{' '}<button type="button" aria-expanded={hint===id} onClick={()=>setHint(hint===id?null:id)}>{tr('guide')}</button></div>
            {(data?.attempts?.length ?? 0)>0 && <p>{tr('attempt')}: {data.attempts.filter(a=>a.status!=='reflected').length}</p>}
            {hint===id && <p className="bagyt-learning__hint">{textFor(task.hint,locale)}</p>}
            {status && <p role="status" data-status={status}>{tr(status)} {['correct','review','reflected'].includes(status)?textFor(task.explanation,locale):''}</p>}
            {status==='review' && <button type="button" onClick={()=>{if(store.reflect(lesson.id,task.id)){setSnapshot(store.snapshot());setFeedback(old=>({...old,[id]:'reflected'}));setError(store.persistenceFailed());}}}>{tr('reflect')}</button>}
          </fieldset>
        </form>;
      })}
      {lesson.sources.length>0 && <details><summary>{tr('sources')}</summary><ul>{lesson.sources.map(s=><li key={s.href}><a href={s.href}>{s.title}</a></li>)}</ul></details>}
      <footer className="lesson-followup">
        {flat[idx+1]?.course===course
          ? <a href={`#learn/${flat[idx+1].lesson.id}`} onClick={event=>route(event,flat[idx+1].lesson.id)}>{tr('next')}: {textFor(flat[idx+1].lesson.title,locale)} →</a>
          : <button type="button" onClick={openContents}>{tr('another')} →</button>}
        {lesson.studio && onStudio && <button type="button" onClick={()=>onStudio(lesson.studio)}>{tr('studio')}</button>}
      </footer>
    </article>
  </div>;
}
