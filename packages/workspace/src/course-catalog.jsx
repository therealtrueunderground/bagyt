import React, { useState } from 'react';
import { courses } from './learning-catalog.mjs';
import { createLearningMap } from './learning-navigation.mjs';
import { createLearningStore } from './learning-model.mjs';
import space from './media/home/launch-cover.webp';
import engineering from './media/home/line.webp';
import programming from './media/home/code.webp';
import russian from './media/home/book-cover.webp';
import design from './media/home/design.webp';
import history from './media/home/history.webp';
import statistics from './media/home/stats.webp';
import stars from './media/home/stars.webp';
import water from './media/home/water.webp';
import spring from './media/home/spring.webp';
import language from './media/home/lang.webp';
import city from './media/home/geo.webp';
import time from './media/home/time.webp';
import { TodayLink } from './today.jsx';
import { SnowCap } from './winter';
import './course-catalog.css';

const covers = {
  space, engineering, programming, russian, design, 'history-evidence': history, 'sampling-data': statistics,
  'stellar-photometry': stars, 'water-changes': water, 'season-signals': spring, 'clear-writing': language,
  'city-geography': city, 'time-economics': time,
};
const map = createLearningMap(courses);
const lessonsOf = course => course.modules.flatMap(module => module.lessons);

// Reading progress never records a visit; opening a lesson does.
function readProgress() {
  let storage;
  try { storage = window.localStorage; } catch { /* Restricted WebView. */ }
  const store = createLearningStore(storage, courses);
  const { lastLesson, lessons: saved } = store.snapshot();
  const last = map.rows.find(row => row.lesson.id === lastLesson);
  const cards = new Map(courses.map(course => {
    const lessons = lessonsOf(course), done = lessons.filter(lesson => store.summary(lesson.id).completed).length;
    return [course.id, { done, total: lessons.length, next: lessons.find(lesson => !store.summary(lesson.id).completed) ?? lessons[0] }];
  }));
  return { cards, last, point: saved[lastLesson]?.position };
}
const count = (n, ru) => {
  if (!ru) return n + ' сабақ';
  const tens = n % 100, ones = n % 10;
  return n + (ones === 1 && tens !== 11 ? ' урок' : ones > 1 && ones < 5 && (tens < 12 || tens > 14) ? ' урока' : ' уроков');
};

export function CourseCatalog({ lang, page = false, onContinue }) {
  const ru = lang === 'ru';
  const [{ cards, last, point }] = useState(readProgress);
  const [filter, setFilter] = useState('all');
  const shown = map.sections.filter(section => filter === 'all' || section.id === filter).flatMap(section => section.courses);
  const Title = page ? 'h1' : 'h2', CardTitle = page ? 'h2' : 'h3';
  return <section className="cc" data-page={page || undefined} aria-labelledby="cc-title">
    <header className="cc-head">
      <Title id="cc-title">{page ? (ru ? 'Курсы' : 'Курстар') : (ru ? 'Все курсы' : 'Барлық курстар')}</Title>
      {last && <a className="cc-continue" href={'#learn/' + last.lesson.id} data-course-continue={last.lesson.id}
        onClick={() => onContinue?.(last.lesson.id, point)}>
        <span>{ru ? 'Продолжить урок' : 'Сабақты жалғастыру'}</span><strong>{last.lesson.title[lang]}</strong><i aria-hidden="true">→</i></a>}
    </header>
    {page && <TodayLink locale={lang}/>}
    <div className="cc-filters" role="group" aria-label={ru ? 'Направление' : 'Бағыт'}>
      {[{ id: 'all', label: { ru: 'Все', kk: 'Барлығы' } }, ...map.sections].map(section =>
        <button key={section.id} type="button" aria-pressed={filter === section.id} data-course-filter={section.id}
          onClick={() => setFilter(section.id)}>{section.label[lang]}</button>)}
    </div>
    <ul className="cc-grid">{shown.map((course, i) => {
      const { done, total, next } = cards.get(course.id);
      return <li key={course.id}><a href={'#learn/' + next.id} data-course-card={course.id} onClick={() => onContinue?.(next.id)}>
        <span className="cc-cover">{covers[course.id] && <img src={covers[course.id]} alt="" loading="lazy" width={600} height={400}/>}</span><SnowCap seed={i * 7 + 21} size={.8}/>
        <CardTitle>{course.title[lang]}</CardTitle>
        <span className="cc-meta">{course.subject[lang]} · {done ? (ru ? `пройдено ${done} из ${total}` : `${total} сабақтан ${done} өтілді`) : count(total, ru)}</span>
        {done > 0 && <span className="cc-bar" aria-hidden="true"><i style={{ inlineSize: done / total * 100 + '%' }}/></span>}
      </a></li>;
    })}</ul>
  </section>;
}
