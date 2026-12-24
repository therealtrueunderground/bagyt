import React, { useEffect, useState } from 'react';
import { courses } from './learning-catalog.mjs';
import { createLearningStore, mistakeHint, textFor } from './learning-model.mjs';
import { createReviewStore } from './learning-review.mjs';
import { dailyFault, dayNumber } from './engineering-model.mjs';
import { FaultHunt } from './engineering-models.jsx';
import { CompoundAnswer } from './learning-course-blocks.jsx';
import { Assignments } from './school.jsx';
import { localWeekday } from './local-format.mjs';
import { Bars } from './bars';
import './today.css';
import { SnowCap } from './winter';

const inert = { getItem: () => null, setItem: () => { throw new Error('Storage unavailable'); } };
const storage = () => { try { return globalThis.localStorage ?? inert; } catch { return inert; } };
function open() {
  const store = createReviewStore(storage(), courses), today = dayNumber();
  store.collect(createLearningStore(storage(), courses).snapshot(), today);
  return { store, today };
}
const plural = (n, one, few, many) => n % 10 === 1 && n % 100 !== 11 ? one : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? few : many;

function Question({ row, locale, today, store, onNext, last }) {
  const t = (ru, kk) => locale === 'kk' ? kk : ru, { task, lesson } = row;
  const [value, setValue] = useState(''), [status, setStatus] = useState(null), id = 'review-' + row.key.replace('/', '-');
  const change = next => { setValue(next); setStatus(null); };
  const say = status === 'correct' ? textFor(task.explanation, locale) : status === 'incorrect' ? textFor(mistakeHint(task, value), locale)
    : status === 'unit' ? t('Проверь единицу измерения.', 'Өлшем бірлігін тексер.') : status === 'range' ? t('Такое число здесь не подходит.', 'Бұл жерде мұндай сан жарамайды.')
    : status ? t('Сначала ответь.', 'Алдымен жауап бер.') : '';
  return <form className="td-question" data-review={row.key} onSubmit={event => { event.preventDefault(); setStatus(store.answer(row, value, today)); }}>
    <p className="td-from">{textFor(lesson.title, locale)}</p>
    <fieldset><legend id={id}>{textFor(task.prompt, locale)}</legend>
      {task.kind === 'choice' && task.options.map(o => <label key={o.id}><input type="radio" name={id} value={o.id} checked={value === o.id} onChange={() => change(o.id)}/>{textFor(o.label, locale)}</label>)}
      {task.kind === 'numeric' && <input type="text" aria-labelledby={id} value={value} maxLength={100} onChange={event => change(event.target.value)}/>}
      {(task.kind === 'multiple' || task.kind === 'match') && <CompoundAnswer task={task} id={id} value={value} onChange={change} locale={locale}/>}
    </fieldset>
    <p className="td-say" role="status" data-tone={status === 'correct' ? 'ok' : status ? 'no' : undefined}>{status === 'correct' && <b>{t('Верно.', 'Дұрыс.')} </b>}{status === 'incorrect' && <b>{t('Пока не так.', 'Әзірге олай емес.')} </b>}{say}</p>
    <div className="td-actions">{status === 'correct'
      ? <button type="button" className="td-main" data-review-next onClick={onNext}>{last ? t('Готово', 'Дайын') : t('Следующий вопрос', 'Келесі сұрақ')}</button>
      : <button type="submit" className="td-main">{t('Проверить', 'Тексеру')}</button>}
      <a href={'#learn/' + lesson.id}>{t('Открыть урок', 'Сабақты ашу')}</a></div>
  </form>;
}

export function TodayPage({ locale }) {
  const t = (ru, kk) => locale === 'kk' ? kk : ru;
  const [{ store, today }, setDay] = useState(open), [rows] = useState(() => store.due(today)), [at, setAt] = useState(0);
  const [fault, setFault] = useState(() => store.fault(today)), [week, setWeek] = useState(() => store.week(today));
  const next = store.nextDue(today), active = week.filter(d => d.active).length;
  // A tab left open overnight moves on to the new day when the learner returns.
  useEffect(() => { const check = () => { if (dayNumber() !== today) setDay(open()); }; window.addEventListener('focus', check); return () => window.removeEventListener('focus', check); }, [today]);
  const refresh = () => setWeek(store.week(today));
  const dayName = day => localWeekday(new Date(day * 86400000), locale);
  return <div className="td" data-today={today}>
    <header><h1>{t('Сегодня', 'Бүгін')}</h1>
      <ol className="td-week" aria-label={t(`Занимался ${active} из последних 7 дней`, `Соңғы 7 күннің ${active} күнінде айналыстың`)}>
        {week.map(({ day, active: on }) => <li key={day} data-active={on || undefined} aria-current={day === today ? 'date' : undefined}><i aria-hidden="true"/><span>{dayName(day)}</span></li>)}</ol></header>
    {store.failed() && <p role="status">{t('Результаты не сохраняются на этом устройстве.', 'Нәтижелер бұл құрылғыда сақталмайды.')}</p>}
    <Assignments locale={locale}/>
    <section aria-labelledby="td-fault"><div className="td-head"><h2 id="td-fault">{t('Поломка дня', 'Күннің ақауы')}</h2><Bars pose={fault ? 'joy' : 'engineer'} size={104}/></div>
      <FaultHunt key={today + locale} puzzle={dailyFault(today)} locale={locale} solved={fault} onSolved={result => { store.solveFault(today, result); setFault(result); refresh(); }}/>
      {fault && <p className="td-after">{t('Завтра сломается что-то другое.', 'Ертең басқа нәрсе бұзылады.')} <a href="#learn/fault-finding">{t('Как искать за три замера', 'Үш өлшеммен қалай табуға болады')}</a></p>}</section>
    <section aria-labelledby="td-review"><h2 id="td-review">{t('Вспомни', 'Есіңе түсір')}</h2>
      {at < rows.length ? <><p>{t(`Вопрос ${at + 1} из ${rows.length}. Задания из твоих уроков, числа новые.`, `${rows.length} сұрақтың ${at + 1}-і. Өз сабақтарыңның тапсырмалары, сандары жаңа.`)}</p>
        <Question key={rows[at].key} row={rows[at]} locale={locale} today={today} store={store} last={at === rows.length - 1} onNext={() => { setAt(at + 1); refresh(); }}/></>
      : rows.length > 0 ? <p className="td-done" data-review-done><Bars pose="read" size={88}/>{t('На сегодня всё. То, что далось легко, вернётся нескоро, а трудное уже завтра.', 'Бүгінге жетеді. Оңай болғаны көп уақыттан кейін, қиыны ертең-ақ қайтады.')}</p>
      : next ? <p>{t(`Следующее повторение через ${next - today} ${plural(next - today, 'день', 'дня', 'дней')}.`, `Келесі қайталау ${next - today} күннен кейін.`)}</p>
      : <p>{t('Реши задание в любом уроке, и завтра оно вернётся сюда с другими числами.', 'Кез келген сабақта тапсырма орында, ертең ол басқа сандармен осында қайтады.')} <a href="#learn/virtual-circuit">{t('Начать с первого урока', 'Бірінші сабақтан бастау')}</a></p>}</section>
  </div>;
}

/** One line on the home page and in the catalogue: what is waiting today. */
export function TodayLink({ locale }) {
  const t = (ru, kk) => locale === 'kk' ? kk : ru;
  const [{ store, today }] = useState(open), count = store.due(today).length, solved = store.fault(today);
  const parts = [solved ? null : t('найди поломку дня', 'күннің ақауын тап'), count ? t(`повтори ${count} ${plural(count, 'задание', 'задания', 'заданий')}`, `${count} тапсырманы қайтала`) : null].filter(Boolean);
  return <a className="td-link" href="#learn/today" data-today-link><strong>{t('Сегодня', 'Бүгін')}</strong><span>{parts.length ? parts.join(t(' и ', ' және ')) : t('всё сделано, возвращайся завтра', 'бәрі дайын, ертең қайта кел')}</span><i aria-hidden="true">→</i><SnowCap seed={9} size={.5}/></a>;
}
