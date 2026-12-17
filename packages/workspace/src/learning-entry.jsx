import React, { useLayoutEffect, useRef, useState } from 'react';
import { courses } from './learning-catalog.mjs';
import { createLearningStore } from './learning-model.mjs';
import { drawCover, width, height } from './print-canvas';
import { firstCover } from './print-model';

// The course reader owns progression. Merely seeing the landing page never
// records a visit, edits a draft, or advances a completed lesson.
const subjects = courses.map(course => ({
  subject: course.subject,
  lessons: course.modules.flatMap(module => module.lessons),
}));
function readEntry() {
  let storage;
  try { storage = window.localStorage; } catch { /* Restricted WebView. */ }
  const store = createLearningStore(storage, courses);
  const { lastLesson } = store.snapshot();
  const course = subjects.find(c => c.lessons.some(l => l.id === lastLesson)) ?? subjects[0];
  const current = course.lessons.find(l => l.id === lastLesson) ?? course.lessons[0];
  return { course, current, returning: Boolean(lastLesson), progress: store.summary(current.id) };
}

function MoonSequence({ ru }) {
  const phases = ru ? ['Новолуние','Первая четверть','Полнолуние'] : ['Жаңа ай','Бірінші ширек','Толған ай'];
  return <figure className="entry-moon">
    <figcaption>{ru ? 'Фазы Луны: вид с Земли' : 'Ай фазалары: Жерден көрінісі'}</figcaption>
    <svg viewBox="0 0 340 66" role="img" aria-label={ru ? 'От новолуния до полнолуния видимая светлая часть диска растёт от нуля до половины и затем до полного круга.' : 'Жаңа айдан толған айға дейін Ай дискісінің жарық бөлігі нөлден жартысына, содан кейін толық дөңгелекке дейін ұлғаяды.'}>
      {[32,101,170,239,308].map((x,i) => <g key={x} transform={`translate(${x},33)`}>
        <circle r="26" fill="#213b56"/>
        {i > 0 && i < 4 && <path fill="#fff" d={'M 0 -26 A 26 26 0 0 1 0 26 ' +
          (i === 2 ? 'Z' : `A 16 26 0 0 ${i === 1 ? 0 : 1} 0 -26 Z`)}/>}
        <circle r="26" fill={i === 4 ? '#fff' : 'none'} stroke="#213b56" strokeWidth="1.5"/>
      </g>)}
    </svg>
    <div>{phases.map(name => <span key={name}>{name}</span>)}</div>
  </figure>;
}

function TrialChoices({ru, onBrowse}) {
  const [swapped, setSwapped] = useState(false);
  const image = useRef(null);
  useLayoutEffect(() => {
    const ctx = image.current?.getContext('2d');
    if (ctx) drawCover(ctx, firstCover(ru?'ru':'kk',swapped));
  }, [swapped, ru]);
  return <section className="entry-trials" aria-labelledby="entry-trials-title">
    <div className="entry-exhibit" data-editorial-exhibit="a9" data-visual-anchor="APP-HOME-001">
      <div className="entry-exhibit-copy">
        <p className="bagyt-index-label entry-exhibit-label">{ru ? 'Открытый опыт · Цвет и внимание' : 'Ашық тәжірибе · Түс пен назар'}</p>
        <h1 id="entry-trials-title">{ru ? 'Что первым бросается в глаза?' : 'Көзің алдымен неге түседі?'}</h1>
        <p>{ru ? 'Поменяй цвета местами. Фигуры остаются на месте. Какая из них теперь заметнее?' :
          'Түстердің орнын ауыстыр. Пішіндер орнында қалады. Енді қайсысы көбірек көзге түседі?'}</p>
      </div>
      <div className="entry-exhibit-actions">
        <button type="button" className="v1-btn entry-exhibit-swap" data-entry-swap aria-pressed={swapped}
          aria-controls="entry-specimen" onClick={() => setSwapped(value => !value)}>
          {ru ? 'Поменять цвета' : 'Түстерді ауыстыру'}
        </button>
        <a href={swapped ? '#create/cover/swapped' : '#create/cover'} className="entry-exhibit-link" data-create-entry="cover">
          {ru ? 'Сделать обложку' : 'Мұқаба жасау'}
        </a>
      </div>
      <figure className="entry-exhibit-art" id="entry-specimen">
        <canvas ref={image} width={width} height={height} role="img" data-entry-art
          aria-label={ru ? 'Обложка «Моя история» с узором из двух цветов' : 'Екі түсті өрнегі бар «Менің оқиғам» мұқабасы'} />
        <figcaption aria-live="polite">
          <bdi aria-hidden="true">{swapped ? 'B' : 'A'}</bdi>
          <span>{ru ? (swapped ? 'Первый цвет: терракотовый' : 'Первый цвет: тёмно-синий') :
            (swapped ? 'Бірінші түс: терракота' : 'Бірінші түс: қою көк')}</span>
        </figcaption>
      </figure>
    </div>
    <section className="entry-discover" aria-labelledby="entry-discover-title">
      <header>
        <h2 id="entry-discover-title">{ru ? 'Что ещё проверить?' : 'Тағы нені тексереміз?'}</h2>
      </header>
      <div className="entry-trials-list" data-visual-anchor="ONBOARDING-001">
      <a href="#atlas/charyn" data-entry-trial="charyn"><span>
        <small>{ru ? 'Музей · Сверить источники' : 'Музей · Дереккөздерді салыстыру'}</small>
        <strong>{ru ? 'Какую дату написать на табличке Чарына?' : 'Шарын тақтайшасына қай жылды жазамыз?'}</strong>
        <span>{ru ? 'Сравни документ и фотографию. Реши, что они подтверждают.' :
          'Құжат пен фотосуретті салыстыр. Олардың нені дәлелдейтінін анықта.'}</span>
      </span><span aria-hidden="true">→</span></a>
      <a href="#atlas/moon" data-entry-trial="moon"><span>
        <small>{ru ? 'Небо · Проверить модель' : 'Аспан · Модельді тексеру'}</small>
        <strong>{ru ? 'Почему Луна меняет форму?' : 'Айдың пішіні неге өзгереді?'}</strong>
        <span>{ru ? 'Выбери фазы и сравни, какую часть диска видно освещённой.' :
          'Ай фазаларын таңдап, дискісінің жарық көрінетін бөліктерін салыстыр.'}</span>
      </span><span aria-hidden="true">→</span></a>
      </div>
    </section>
    <details className="entry-other" data-entry-other="">
      <summary>{ru?'Выбрать своё направление':'Өз бағытымды таңдау'}</summary>
      <p>{ru?'Можно выбрать самому, вернуться к сохранённому или на сегодня закончить.':'Өзің таңдай аласың, сақталған жұмысыңа орала аласың немесе бүгінге тоқтай аласың.'}</p>
      <div>
        <button type="button" className="v1-btn" onClick={()=>onBrowse('catalog:interest')}>{ru?'Выбрать тему в Атласе':'Атластан тақырып таңдау'}</button>
        <button type="button" className="v1-btn" onClick={()=>onBrowse('catalog:profession')}>{ru?'Посмотреть профессии':'Мамандықтарды қарау'}</button>
        <a className="v1-btn" href="#workshop">{ru?'Открыть Мастерскую':'Шеберхананы ашу'}</a>
        <a className="v1-btn" href="#path">{ru?'Мой путь':'Менің жолым'}</a>
      </div>
    </details>
  </section>;
}

export function LearningEntry({ lang, onLearn, onExplore, resume, pathResume }) {
  const ru = lang === 'ru';
  const [{ course, current, returning, progress }] = useState(readEntry);
  const action = !returning ? (ru ? 'Начать обучение' : 'Оқуды бастау')
    : progress.completed ? (ru ? 'Повторить урок' : 'Сабақты қайталау')
    : (ru ? 'Продолжить урок' : 'Сабақты жалғастыру');
  const r = <span aria-hidden="true">→</span>;
  return <section className="bagyt-home v1-local entry" aria-labelledby="entry-trials-title">
    {resume && <button type="button" className="entry-resume" onClick={resume.open}>
      {ru ? 'Продолжить проект' : 'Жобаны жалғастыру'}: <bdi>{resume.title}</bdi> {r}
    </button>}
    {(pathResume?.question||pathResume?.interest)&&<nav className="entry-path-resume" aria-label={ru?'Мои записи':'Менің жазбаларым'}>
      {pathResume.question&&<a href="#path/question" data-home-path-resume="question">{ru?'К последнему вопросу':'Соңғы сұрағыма оралу'} {r}</a>}
      {pathResume.interest&&<a href="#path/interest" data-home-path-resume="interest">{ru?'К последнему интересу':'Соңғы қызыққан тақырыбыма оралу'} {r}</a>}
    </nav>}
    <TrialChoices ru={ru} onBrowse={onExplore}/>
    <details className="entry-library">
      <summary>{returning ? (ru ? 'Вернуться к уроку' : 'Сабаққа оралу') : (ru ? 'Уроки, книги и профессии' : 'Сабақтар, кітаптар және мамандықтар')}</summary>
    <div className="entry-feature">
      <div className="entry-copy">
        <div className="entry-meta">{course.subject[lang]} · {returning
          ? (ru ? 'Последний урок' : 'Соңғы сабақ')
          : (ru ? 'Первый урок' : 'Алғашқы сабақ')}</div>
        <h2 id="entry-title">{current.title[lang]}</h2>
        <p>{current.why[lang]}</p>
        <div className="entry-start">
          <button className="v1-btn v1-primary bagyt-primary" type="button" onClick={onLearn}>{action} {r}</button>
          <span>{!returning && current.video && progress.total === 1 ? (ru ? 'Видео и 1 задание' : 'Бейне және 1 тапсырма') :
            <>{current.video && (ru ? 'Видео · ' : 'Бейне · ')}{ru ? 'Задания' : 'Тапсырмалар'}: {returning && `${progress.done}/`}{progress.total}</>}</span>
        </div>
      </div>
      {current.id === 'moon-phases' ? <MoonSequence ru={ru}/> :
        <div className="entry-question"><h2>{ru ? 'Задание из урока' : 'Сабақтағы тапсырма'}</h2>
          <p>{current.tasks[0].prompt[lang]}</p></div>}
    </div>
    <div className="entry-index">
      <div><h2>{ru ? 'Другие уроки' : 'Басқа сабақтар'}</h2>
        <ul>{subjects.filter(s => s !== course).map(s => {
          const lesson = s.lessons[0];
          return <li key={lesson.id}><a href={'#learn/' + lesson.id}>
            <span><small>{s.subject[lang]}</small>{lesson.title[lang]}</span>{r}
          </a></li>;
        })}</ul>
      </div>
      <div><h2>{ru ? 'Исследовать' : 'Зерттеу'}</h2>
        <ul>
          <li><button type="button" onClick={() => onExplore('interest:space')}>
            {ru ? 'Космос в Атласе' : 'Атластағы ғарыш'}{r}</button></li>
          <li><a href="#learn/reading">{ru ? 'Книги' : 'Кітаптар'}{r}</a></li>
          <li><button type="button" onClick={() => onExplore('catalog:profession')}>
            {ru ? 'Профессии' : 'Мамандықтар'}{r}</button></li>
        </ul>
      </div>
    </div>
    </details>
  </section>;
}
