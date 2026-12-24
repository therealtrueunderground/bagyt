import React, { useState } from 'react';
import { Say, Slider, useWords } from './engineering-models.jsx';
import { adding, assignment, branchRight, branchWrong, counting, functions, largestRight, largestWrong } from './lesson-programs.mjs';
import { evidence, phrases, readers, standing } from './lesson-texts.mjs';
import { any, bestCoins, findBooks, greedyCoins, mayOpen, noteSteps, pupils, runNote, toyPrint } from './lesson-safety.mjs';
import { measureModels } from './lesson-models-measure.jsx';
import './lesson-models.css';

/** Runs a program one line at a time and shows every variable after that line. */
function Runner({ t, program, input = [] }) {
  const [step, setStep] = useState(-1), frames = program.frames(...input), now = frames[Math.min(step, frames.length - 1)], done = step >= frames.length - 1;
  const names = [...new Set(frames.flatMap(frame => Object.keys(frame.vars)))];
  return <><ol className="lm-code" aria-label={t('Программа', 'Бағдарлама')}>{program.lines.map((line, i) => <li key={i} aria-current={now?.line === i ? 'step' : undefined}><code>{line || ' '}</code></li>)}</ol>
    <dl className="lm-vars" role="status">{names.map(name => <div key={name}><dt>{name}</dt><dd>{now && Object.hasOwn(now.vars, name) ? String(now.vars[name]) : '—'}</dd></div>)}</dl>
    <div className="em-switch"><button type="button" data-run-step disabled={done} onClick={() => setStep(step + 1)}>{step < 0 ? t('Выполнить первую строку', 'Бірінші жолды орындау') : t('Следующая строка', 'Келесі жол')}</button>
      <button type="button" disabled={done} onClick={() => setStep(frames.length - 1)}>{t('Сразу до конца', 'Бірден соңына дейін')}</button><button type="button" disabled={step < 0} onClick={() => setStep(-1)}>{t('Сначала', 'Басынан')}</button></div></>;
}
const Assign = ({ t }) => <><p>{t('Перед каждой строкой скажи, каким станет count.', 'Әр жолдың алдында count қандай болатынын айт.')}</p><Runner t={t} program={assignment(3, 2, 2)}/></>;
function Branch({ t, f }) {
  const [size, setSize] = useState(70), [fixed, setFixed] = useState(false);
  return <><p>{t('Подай коробку 70 см и проследи, до какой строки дойдёт программа. Потом поменяй порядок условий.', '70 см қорапты беріп, бағдарлама қай жолға жететінін бақыла. Кейін шарттардың ретін ауыстыр.')}</p>
    <div className="em-switch" role="group" aria-label={t('Порядок условий', 'Шарттардың реті')}><button type="button" aria-pressed={!fixed} onClick={() => setFixed(false)}>{t('Сначала > 20', 'Алдымен > 20')}</button><button type="button" aria-pressed={fixed} onClick={() => setFixed(true)}>{t('Сначала > 60', 'Алдымен > 60')}</button></div>
    <Slider id="size" label={t('Размер коробки', 'Қорап өлшемі')} value={size} unit={t('см', 'см')} min={5} max={95} step={5} onChange={setSize} f={f}/><Runner key={size + '/' + fixed} t={t} program={fixed ? branchRight : branchWrong} input={[size]}/></>;
}
function Loop({ t, f }) {
  const [n, setN] = useState(3);
  return <><p>{t('Назови total заранее, потом запусти. Начни с n = 1.', 'total мәнін алдын ала айтып, кейін іске қос. n = 1-ден баста.')}</p><Slider id="n" label="n" value={n} unit="" min={0} max={6} onChange={setN} f={f}/><Runner key={n} t={t} program={adding} input={[n]}/></>;
}
function List({ t, f }) {
  const [limit, setLimit] = useState(55);
  return <><p>{t('Поставь порог ровно 55 и посмотри, посчитается ли такая коробка.', 'Шекті дәл 55 етіп қойып, сондай қорап санала ма, соны көр.')}</p><Slider id="limit" label={t('Порог limit', 'limit шегі')} value={limit} unit={t('см', 'см')} min={25} max={90} step={5} onChange={setLimit} f={f}/><Runner key={limit} t={t} program={counting} input={[limit]}/></>;
}
const Functions = ({ t }) => <><p>{t('Следи, как программа уходит в функцию и возвращается с числом.', 'Бағдарламаның функцияға кіріп, санмен қайтқанын бақыла.')}</p><Runner t={t} program={functions}/></>;
function Bug({ t }) {
  const [fixed, setFixed] = useState(false);
  return <><p>{t('В списке есть 80. Дойди до конца и найди первую строку, где всё пошло не так.', 'Тізімде 80 бар. Соңына дейін өтіп, қате басталған бірінші жолды тап.')}</p>
    <div className="em-switch" role="group" aria-label={t('Граница цикла', 'Цикл шекарасы')}><button type="button" aria-pressed={!fixed} onClick={() => setFixed(false)}>0..2</button><button type="button" aria-pressed={fixed} onClick={() => setFixed(true)}>0..3</button></div><Runner key={String(fixed)} t={t} program={fixed ? largestRight : largestWrong}/></>;
}

/** Close a sentence and see which conclusions lose their support. */
function Evidence({ t, id, lang }) {
  const { sentences, claims } = evidence[id], [open, setOpen] = useState(sentences.map((_, i) => i));
  const verdict = { holds: t('Держится', 'Негізі бар'), falls: t('Опора закрыта', 'Тірегі жабық'), absent: t('В тексте этого нет', 'Мәтінде бұл жоқ') };
  return <><p>{t('Закрывай предложения по одному и смотри, какой вывод потеряет опору.', 'Сөйлемдерді бір-бірлеп жауып, қай қорытынды тірегін жоғалтатынын көр.')}</p>
    <ol className="lm-text">{sentences.map((s, i) => <li key={i}><button type="button" aria-pressed={!open.includes(i)} data-sentence={i} onClick={() => setOpen(open.includes(i) ? open.filter(x => x !== i) : [...open, i])}><span>{s[lang]}</span><small>{open.includes(i) ? t('закрыть', 'жабу') : t('открыть', 'ашу')}</small></button></li>)}</ol>
    <ul className="lm-claims" role="status">{claims.map((claim, i) => { const state = standing(claim, open); return <li key={i} data-standing={state}><span>{claim.label[lang]}</span><b>{verdict[state]}</b></li>; })}</ul></>;
}

/** Strike out parts of a phrase: the shorter text stays, lost facts are named. */
function Cutter({ t, id, lang }) {
  const parts = phrases[id][lang], [cut, setCut] = useState([]), left = parts.filter((_, i) => !cut.includes(i)), words = left.reduce((n, [text]) => n + text.split(/\s+/).length, 0);
  const lost = parts.filter(([, fact], i) => fact && cut.includes(i)).map(([, fact]) => fact), spare = parts.some(([, fact], i) => !fact && !cut.includes(i));
  return <><p>{t('Вычеркни всё, без чего смысл не изменится.', 'Мағынасы өзгермейтіндей нәрсенің бәрін сызып таста.')}</p>
    <div className="lm-cut" role="group" aria-label={t('Части фразы', 'Сөйлем бөліктері')}>{parts.map(([text], i) => <button key={i} type="button" data-part={i} aria-pressed={cut.includes(i)} onClick={() => setCut(cut.includes(i) ? cut.filter(x => x !== i) : [...cut, i])}>{text}</button>)}</div>
    <p className="lm-result">{left.map(([text]) => text).join(' ') || '—'}</p>
    <Say tone={lost.length ? 'no' : spare ? undefined : 'ok'}>{t('Слов', 'Сөз саны')}: {words}. {lost.length ? t('Потеряно', 'Жоғалды') + ': ' + lost.join(', ') + '.' : spare ? t('Все факты на месте, но ещё есть лишнее.', 'Деректердің бәрі орнында, бірақ артық сөз бар.') : t('Коротко, и все факты на месте.', 'Қысқа әрі деректердің бәрі орнында.')}</Say></>;
}
function Dates({ t }) {
  const [a, setA] = useState('03.04'), rows = { '03.04': [t('3 апреля', '3 сәуір'), t('4 марта', '4 наурыз')], '25.12': [t('25 декабря', '25 желтоқсан'), t('такого месяца нет', 'мұндай ай жоқ')], [t('3 апреля', '3 сәуір')]: [t('3 апреля', '3 сәуір'), t('3 апреля', '3 сәуір')] };
  return <><p>{t('Выбери запись и посмотри, как её прочтут два человека.', 'Жазбаны таңдап, оны екі адам қалай оқитынын көр.')}</p><div className="em-switch" role="group" aria-label={t('Запись даты', 'Күннің жазылуы')}>{Object.keys(rows).map(row => <button key={row} type="button" aria-pressed={a === row} onClick={() => setA(row)}>{row}</button>)}</div>
    <dl className="em-facts"><div><dt>{t('Сначала день', 'Алдымен күн')}</dt><dd>{rows[a][0]}</dd></div><div><dt>{t('Сначала месяц', 'Алдымен ай')}</dt><dd>{rows[a][1]}</dd></div></dl>
    <Say tone={rows[a][0] === rows[a][1] ? 'ok' : 'no'}>{rows[a][0] === rows[a][1] ? t('Оба поняли одинаково.', 'Екеуі де бірдей түсінді.') : a === '25.12' ? t('Здесь догадаться можно, но читателю пришлось думать.', 'Мұнда болжауға болады, бірақ оқырман ойлануға мәжбүр болды.') : t('Два человека придут в разные дни.', 'Екі адам әр күні келеді.')}</Say></>;
}

function Reader({ t, lang }) {
  const [at, setAt] = useState(0), names = { start: t('сбор 9:30', 'жиналу 9:30'), back: t('возвращение 14:00', 'қайту 14:00'), what: t('музей и мамонт', 'музей мен мамонт') };
  return <><p>{t('Событие одно. Смени читателя и посмотри, что поднялось в первую строку.', 'Оқиға біреу. Оқырманды ауыстырып, бірінші жолға не шыққанын көр.')}</p>
    <div className="em-switch" role="group" aria-label={t('Читатель', 'Оқырман')}>{readers.map((r, i) => <button key={i} type="button" aria-pressed={at === i} onClick={() => setAt(i)}>{r.label[lang]}</button>)}</div>
    <ol className="lm-note" role="status">{readers[at].lines.map((line, i) => <li key={i}><p>{line[lang]}</p><small>{names[readers[at].order[i]]}</small></li>)}</ol></>;
}

/** Strike out a step and walk the rest again: the mistake stays or goes. */
function Shorten({ t, lang }) {
  const [cut, setCut] = useState([]), [ran, setRan] = useState(false), ids = noteSteps.map(s => s.id).filter(id => !cut.includes(id)), run = runNote(ids), least = run.lost && ids.length === 4;
  return <><p>{t('Заметка пропадает. Убирай шаги по одному, проходи запись заново и оставь только нужные.', 'Жазба жоғалып жатыр. Қадамдарды бір-бірден алып, жазбаны қайта өтіп, тек керегін қалдыр.')}</p>
    <div className="lm-cut" role="group" aria-label={t('Шаги', 'Қадамдар')}>{noteSteps.map(s => <button key={s.id} type="button" data-part={s.id} aria-pressed={cut.includes(s.id)} onClick={() => { setRan(false); setCut(cut.includes(s.id) ? cut.filter(x => x !== s.id) : [...cut, s.id]); }}>{s[lang]}</button>)}</div>
    <div className="em-switch"><button type="button" data-run-note disabled={ran} onClick={() => setRan(true)}>{t('Пройти заново', 'Басынан өту')}</button></div>
    <Say tone={!ran ? undefined : least ? 'ok' : 'no'}>{!ran ? t(`Шагов в записи: ${ids.length}.`, `Жазбадағы қадам саны: ${ids.length}.`) : run.lost ? least ? t('Заметка пропала. Короче уже нельзя: это готовая запись.', 'Жазба жоғалды. Бұдан қысқарту мүмкін емес: бұл дайын есеп.') : t('Заметка пропала снова. Значит, убранные шаги были лишними. Есть ещё?', 'Жазба тағы жоғалды. Демек алынған қадамдар артық екен. Тағы бар ма?') : run.stuck ? t('Дальше не пройти: заметки не открыты.', 'Әрі қарай өту мүмкін емес: жазбалар ашылмаған.') : t('Ошибки нет. Последний убранный шаг был нужен, верни его.', 'Қате жоқ. Соңғы алынған қадам керек екен, қайтар.')}</Say></>;
}
function Coins({ t, f }) {
  const [sum, setSum] = useState(5), greedy = greedyCoins(sum), best = bestCoins(sum), worse = greedy.length > best.length;
  return <><p>{t('Монеты 4, 3 и 1. Найди сумму, на которой жадное правило проигрывает.', 'Тиындардың құны 4, 3 және 1. Ашкөз ереже ұтылатын соманы тап.')}</p><Slider id="sum" label={t('Сумма', 'Сома')} value={sum} unit="" min={1} max={14} onChange={setSum} f={f}/>
    <dl className="em-facts"><div><dt>{t('Жадное правило', 'Ашкөз ереже')}</dt><dd>{greedy.join(' + ')}</dd></div><div><dt>{t('Лучший ответ', 'Ең жақсы жауап')}</dt><dd>{best.join(' + ')}</dd></div></dl>
    <Say tone={worse ? 'no' : 'ok'}>{worse ? t(`Монет ${greedy.length}, а хватило бы ${best.length}. Первая четвёрка закрыла путь.`, `${greedy.length} тиын кетті, ал ${best.length} жетер еді. Төрттік жолды жауып тастады.`) : t('Здесь правило нашло лучший ответ.', 'Мұнда ереже ең жақсы жауапты тапты.')}</Say></>;
}
function Access({ t, lang }) {
  const [visitor, setVisitor] = useState(17), [page, setPage] = useState(18), [checks, setChecks] = useState(false), open = mayOpen(visitor, page, checks), own = visitor === page, name = id => pupils.find(p => p.id === id)[lang];
  return <><p>{t('Открой чужую страницу. Потом включи на сервере второй вопрос и попробуй снова.', 'Бөтен парақты аш. Кейін сервердегі екінші сұрақты қосып, қайта көр.')}</p>
    <div className="em-switch" role="group" aria-label={t('Кто вошёл', 'Кім кірді')}>{pupils.map(p => <button key={p.id} type="button" data-visitor={p.id} aria-pressed={visitor === p.id} onClick={() => setVisitor(p.id)}>{t('Вошёл(а):', 'Кірген:')} {p[lang]}</button>)}</div>
    <div className="em-switch" role="group" aria-label={t('Номер в адресе', 'Мекенжайдағы нөмір')}>{pupils.map(p => <button key={p.id} type="button" data-page={p.id} aria-pressed={page === p.id} onClick={() => setPage(p.id)}>{t('страница', 'парақ')}={p.id}</button>)}</div>
    <div className="em-switch"><button type="button" data-checks aria-pressed={checks} onClick={() => setChecks(!checks)}>{t('Сервер спрашивает «чья это страница?»', 'Сервер «бұл кімнің парағы?» деп сұрайды')}</button></div>
    <Say tone={open === own ? 'ok' : 'no'}>{open ? own ? t(`${name(visitor)} видит свою страницу.`, `${name(visitor)} өз парағын көріп тұр.`) : t(`${name(visitor)} читает чужую страницу. Её владелец: ${name(page)}.`, `${name(visitor)} бөтен парақты оқып тұр. Иесі: ${name(page)}.`) : t('Отказано: страница принадлежит другому.', 'Рұқсат жоқ: парақ басқа адамдікі.')}</Say></>;
}
function Command({ t, lang }) {
  const [glued, setGlued] = useState(true), title = t('Абай', 'Абай'), words = [title, `${title} ${any[lang]}`, `${t('Космос', 'Ғарыш')} ${any[lang]}`], [at, setAt] = useState(0), text = words[at], found = findBooks(text, glued, lang), leak = found.length > 1;
  return <><p>{t('Введи разные слова и посмотри, что прочитает программа.', 'Әртүрлі сөз енгізіп, бағдарлама нені оқитынын көр.')}</p>
    <div className="em-switch" role="group" aria-label={t('Что ввёл человек', 'Адам не енгізді')}>{words.map((word, i) => <button key={i} type="button" aria-pressed={at === i} onClick={() => setAt(i)}>{word}</button>)}</div>
    <div className="em-switch" role="group" aria-label={t('Как передают текст', 'Мәтін қалай беріледі')}><button type="button" aria-pressed={glued} onClick={() => setGlued(true)}>{t('Склеить с командой', 'Бұйрыққа жапсыру')}</button><button type="button" aria-pressed={!glued} onClick={() => setGlued(false)}>{t('Передать отдельно', 'Бөлек беру')}</button></div>
    <ol className="lm-code lm-said" aria-label={t('Что читает программа', 'Бағдарлама не оқиды')}>{glued ? <li aria-current="step"><code>{t('найти книгу', 'кітапты тап:')} {text}</code></li> : <><li><code>{t('найти книгу □', 'кітапты тап: □')}</code></li><li aria-current="step"><code>□ = «{text}»</code></li></>}</ol>
    <Say tone={leak ? 'no' : 'ok'}>{found.length ? t('Выдано: ', 'Берілді: ') + found.map(b => b[lang]).join('; ') + '.' : t(`Книги с названием «${text}» нет.`, `«${text}» деген кітап жоқ.`)}</Say></>;
}
function Prints({ t }) {
  const [salted, setSalted] = useState(false), [word, setWord] = useState('kaz2026'), rows = [[t('Аружан', 'Аружан'), 'k7'], [t('Дамир', 'Дамир'), 'q2']], prints = rows.map(([, salt]) => toyPrint(word + (salted ? salt : ''))), same = prints[0] === prints[1];
  return <><p>{t('У двоих один и тот же пароль. Поменяй его, потом добавь соль. Отпечаток здесь учебный, для настоящего сайта он не годится.', 'Екі адамның құпиясөзі бірдей. Оны ауыстырып, кейін тұз қос. Мұндағы із тек оқуға арналған, нағыз сайтқа жарамайды.')}</p>
    <div className="em-switch" role="group" aria-label={t('Пароль', 'Құпиясөз')}>{['kaz2026', 'kaz2027', 'barsik'].map(x => <button key={x} type="button" aria-pressed={word === x} onClick={() => setWord(x)}>{x}</button>)}</div>
    <div className="em-switch"><button type="button" data-salt aria-pressed={salted} onClick={() => setSalted(!salted)}>{t('Добавлять соль', 'Тұз қосу')}</button></div>
    <dl className="lm-vars" role="status">{rows.map(([name, salt], i) => <div key={name}><dt>{name}{salted ? t(`, соль ${salt}`, `, тұзы ${salt}`) : ''}</dt><dd>{prints[i]}</dd></div>)}</dl>
    <Say tone={same ? 'no' : 'ok'}>{same ? t('Отпечатки одинаковые: видно, что и пароли совпали. Узнал один, узнал оба.', 'Іздері бірдей: құпиясөздердің де бірдей екені көрініп тұр. Біреуін білсең, екеуін де білдің.') : t('Пароль один, а отпечатки разные. По таблице совпадение не заметить.', 'Құпиясөз біреу, ал іздері әртүрлі. Кестеден бірдей екенін байқай алмайсың.')}</Say></>;
}

const models = { 'repeat-bug': Shorten, 'greedy-choice': Coins, 'who-is-asking': Access, 'text-not-command': Command, 'password-print': Prints, 'variable-trace': Assign, 'branch-order': Branch, 'loop-total': Loop, 'list-count': List, 'function-reuse': Functions, 'find-bug': Bug,
  ...Object.fromEntries(Object.keys(evidence).map(id => [id, Evidence])), ...Object.fromEntries(Object.keys(phrases).map(id => [id, Cutter])), 'notice-numbers': Dates, 'reader-first': Reader, ...measureModels };
export const hasLessonModel = id => Object.hasOwn(models, id);
export function LessonModel({ id, locale }) {
  const { t, f } = useWords(locale), Model = models[id];
  return <div className="em lm" data-lesson-model={id}><Model id={id} t={t} f={f} lang={locale === 'kk' ? 'kk' : 'ru'}/></div>;
}
