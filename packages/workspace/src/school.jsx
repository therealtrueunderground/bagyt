import React, { useEffect, useRef, useState } from 'react';
import { courses } from './learning-catalog.mjs';
import { createLearningStore, learnerWork, textFor } from './learning-model.mjs';
import { dayNumber } from './engineering-model.mjs';
import { school, useSchool } from './school-client.mjs';
import { localDate } from './local-format.mjs';
import { downloadProjects } from './project-download';
import { Bars } from './bars';
import './school.css';

const lessons = new Map(courses.flatMap(c => c.modules.flatMap(m => m.lessons)).map(l => [l.id, l]));
// The engineering course comes first: it is the one built as a full path.
const ordered = [...courses].sort((a, b) => (b.id === 'engineering') - (a.id === 'engineering'));
const required = lesson => lesson.tasks.filter(task => !task.optional);
const words = locale => (ru, kk) => locale === 'kk' ? kk : ru;
const reasons = t => ({
  taken: t('Такой логин уже есть. Выбери другой.', 'Мұндай логин бар. Басқасын таңда.'),
  login: t('Логин: от 3 до 24 букв или цифр, без пробелов.', 'Логин: 3-тен 24-ке дейін әріп не цифр, бос орынсыз.'),
  name: t('Напиши имя или название.', 'Атын жаз.'),
  password: t('В пароле нужно хотя бы 8 символов.', 'Құпиясөзде кемінде 8 таңба болуы керек.'),
  credentials: t('Не подошло. Проверь логин и пароль или код.', 'Сәйкес келмеді. Логинді, құпиясөзді не кодты тексер.'),
  code: t('Класса с таким кодом нет. Проверь код у учителя.', 'Мұндай коды бар сынып жоқ. Кодты мұғалімнен сұра.'),
  full: t('Достигнут предел. Больше добавить нельзя.', 'Шекке жетті. Бұдан артық қосуға болмайды.'),
  'slow-down': t('Слишком много попыток. Подожди несколько минут.', 'Әрекет тым көп. Бірнеше минут күте тұр.'),
  network: t('Нет связи. Уроки работают и без неё.', 'Байланыс жоқ. Сабақтар онсыз да жұмыс істейді.'),
  session: t('Вход устарел. Войди снова.', 'Кіру мерзімі өтті. Қайта кір.'),
  missing: t('Это уже удалено.', 'Бұл жойылған.'),
});
/** One pending action at a time and one message about how it ended. */
function useAction(t) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const run = async work => {
    if (busy) return;
    setBusy(true); setError('');
    try { return await work(); }
    catch (e) { if (alive.current) setError(reasons(t)[e?.reason] ?? t('Не получилось. Попробуй ещё раз.', 'Болмады. Қайталап көр.')); }
    finally { if (alive.current) setBusy(false); }
  };
  return { busy, error, run };
}
const Problem = ({ children }) => <p className="sc-problem" role="alert">{children}</p>;
function Field({ label, hint, ...input }) {
  const id = 'sc-' + input.name;
  return <p className="sc-field"><label htmlFor={id}>{label}</label><input id={id} aria-describedby={hint ? id + '-hint' : undefined} {...input}/>{hint && <small id={id + '-hint'}>{hint}</small>}</p>;
}
const date = (value, locale) => localDate(new Date(value + 'T00:00:00Z'), locale);

function Entrance({ locale }) {
  const t = words(locale), [mode, setMode] = useState('login'), [role, setRole] = useState('student'), [lessons] = useState(() => school.guestWork()), [projects, setProjects] = useState(0), guest = lessons || projects > 0, action = useAction(t);
  useEffect(() => { let open = true; void school.guestProjects().then(n => { if (open) setProjects(n); }); return () => { open = false; }; }, []);
  const submit = event => {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget)), take = guest && form.take === 'on';
    void action.run(async () => {
      await (mode === 'new' ? school.register({ role, login: form.login, name: form.name, password: form.password, code: role === 'student' ? form.code : '' }, take)
        : mode === 'recover' ? school.recover({ login: form.login, recovery: form.recovery, password: form.password }, take)
        : school.login({ login: form.login, password: form.password }, take));
    });
  };
  return <><Bars pose="wave" size={128}/><h1>{mode === 'new' ? t('Создать аккаунт', 'Аккаунт ашу') : mode === 'recover' ? t('Вернуть доступ', 'Қолжетімділікті қайтару') : t('Войти', 'Кіру')}</h1>
    <p>{t('Аккаунт переносит уроки и проекты лабораторий на другие устройства и открывает класс. Учиться можно и без него.', 'Аккаунт сабақтар мен зертхана жобаларын басқа құрылғыларға көшіреді және сыныпты ашады. Онсыз да оқуға болады.')}</p>
    <form key={mode} className="sc-form" onSubmit={submit} data-school-form={mode}>
      {mode === 'new' && <fieldset className="sc-role"><legend>{t('Кто ты?', 'Сен кімсің?')}</legend>
        {[['student', t('Ученик', 'Оқушы')], ['teacher', t('Учитель', 'Мұғалім')]].map(([id, label]) => <label key={id}><input type="radio" name="role" value={id} checked={role === id} onChange={() => setRole(id)}/>{label}</label>)}</fieldset>}
      <Field name="login" label={t('Логин', 'Логин')} autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={24}/>
      {mode === 'new' && <Field name="name" label={t('Как тебя называть', 'Сені қалай атайық')} hint={t('Имя увидит учитель. Фамилия и почта не нужны.', 'Атыңды мұғалім көреді. Тегің мен поштаң керек емес.')} autoComplete="nickname" required maxLength={40}/>}
      {mode === 'recover' && <Field name="recovery" label={t('Код восстановления', 'Қалпына келтіру коды')} autoComplete="off" autoCapitalize="characters" spellCheck={false} required maxLength={20}/>}
      <Field name="password" type="password" label={mode === 'recover' ? t('Новый пароль', 'Жаңа құпиясөз') : t('Пароль', 'Құпиясөз')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'login' ? 1 : 8} maxLength={200}/>
      {mode === 'new' && role === 'student' && <Field name="code" label={t('Код класса', 'Сынып коды')} hint={t('Если учитель его дал. Можно ввести позже.', 'Мұғалім берсе ғана. Кейін де енгізуге болады.')} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={12}/>}
      {guest && <label className="sc-take"><input type="checkbox" name="take" defaultChecked={mode === 'new'}/>{t('Забрать уроки и проекты, сделанные в этом браузере без входа', 'Осы браузерде кірмей жасалған сабақтар мен жобаларды алу')}</label>}
      {action.error && <Problem>{action.error}</Problem>}
      <div className="sc-actions"><button className="sc-main" disabled={action.busy}>{mode === 'new' ? t('Создать', 'Ашу') : mode === 'recover' ? t('Сменить пароль и войти', 'Құпиясөзді ауыстырып кіру') : t('Войти', 'Кіру')}</button></div>
    </form>
    <div className="sc-links">{mode !== 'new' && <button type="button" data-school-mode="new" onClick={() => setMode('new')}>{t('Создать аккаунт', 'Аккаунт ашу')}</button>}
      {mode !== 'login' && <button type="button" data-school-mode="login" onClick={() => setMode('login')}>{t('У меня есть аккаунт', 'Менің аккаунтым бар')}</button>}
      {mode === 'login' && <button type="button" data-school-mode="recover" onClick={() => setMode('recover')}>{t('Забыл пароль', 'Құпиясөзді ұмыттым')}</button>}</div></>;
}
function Recovery({ code, locale, onDone }) {
  const t = words(locale);
  return <><h1>{t('Запиши этот код', 'Осы кодты жазып ал')}</h1>
    <p className="sc-code" data-recovery>{code}</p>
    <p>{t('Он вернёт доступ, если забудешь пароль. Показываем его один раз.', 'Құпиясөзді ұмытсаң, осы код қолжетімділікті қайтарады. Ол бір рет қана көрсетіледі.')}</p>
    <div className="sc-actions"><button type="button" className="sc-main" onClick={onDone}>{t('Записал', 'Жазып алдым')}</button></div></>;
}

/** What the teacher has set, with the learner's own progress. */
export function Assignments({ locale }) {
  const t = words(locale), { user, assignments, version } = useSchool();
  const [store] = useState(() => { try { return createLearningStore(globalThis.localStorage, courses); } catch { return null; } });
  const rows = assignments.filter(a => lessons.has(a.lesson)).map(a => ({ ...a, sum: store?.summary(a.lesson) }));
  if (user?.role !== 'student' || !rows.length) return null;
  const now = dayNumber();
  return <section className="sc-tasks" aria-labelledby="sc-tasks" data-version={version}><h2 id="sc-tasks">{t('От учителя', 'Мұғалімнен')}</h2>
    <ul>{rows.map(a => { const late = a.due && !a.sum?.completed && Date.parse(a.due) / 86400000 < now;
      return <li key={a.class + a.lesson}><a href={'#learn/' + a.lesson} data-assigned={a.lesson}>{textFor(lessons.get(a.lesson).title, locale)}</a>
        <span data-late={late || undefined}>{a.sum?.completed ? t('готово', 'дайын') : [t(`решено ${a.sum?.done ?? 0} из ${a.sum?.total}`, `${a.sum?.total} тапсырмадан ${a.sum?.done ?? 0} орындалды`), a.due && (late ? t(`срок был ${date(a.due, locale)}`, `мерзімі ${date(a.due, locale)} болған`) : t(`до ${date(a.due, locale)}`, `${date(a.due, locale)} дейін`))].filter(Boolean).join(', ')}</span></li>; })}</ul></section>;
}

function Room({ id, locale, onBack }) {
  const t = words(locale), action = useAction(t), [room, setRoom] = useState(null), [open, setOpen] = useState(null), [given, setGiven] = useState(null);
  const path = '/api/classes/' + id, change = work => action.run(async () => setRoom(await work()));
  useEffect(() => {
    let live = true; const load = () => school.get(path).then(data => { if (live) setRoom(data); }, () => {});
    void change(() => school.get(path));
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 20000);
    return () => { live = false; clearInterval(timer); };
  }, [path]);
  const back = <button type="button" className="sc-back" onClick={onBack}>{t('← Все классы', '← Барлық сынып')}</button>;
  if (!room) return <>{back}{action.error ? <Problem>{action.error}</Problem> : <p role="status">{t('Открываю класс…', 'Сынып ашылып жатыр…')}</p>}</>;
  const set = new Set(room.assignments.map(a => a.lesson)), given_ = room.assignments.filter(a => lessons.has(a.lesson));
  const count = (student, lesson) => required(lesson).filter(task => student.work[lesson.id]?.[task.id]?.solved).length;
  const student = open && room.students.find(s => s.id === open.student), lesson = open && lessons.get(open.lesson);
  return <>{back}<header className="sc-roomhead"><h1>{room.name}</h1><p>{t('Код класса', 'Сынып коды')} <strong className="sc-code" data-class-code>{room.code}</strong></p></header>
    <form className="sc-assign" data-assign onSubmit={event => { event.preventDefault(); const form = event.currentTarget, data = new FormData(form); void change(() => school.act('POST', path + '/assignments', { lesson: data.get('lesson'), due: data.get('due') || null })); }}>
      <p className="sc-field"><label htmlFor="sc-lesson">{t('Задать урок', 'Сабақ беру')}</label><select id="sc-lesson" name="lesson" required defaultValue=""><option value="" disabled>{t('Выбери урок', 'Сабақты таңда')}</option>
        {ordered.map(c => <optgroup key={c.id} label={textFor(c.title, locale)}>{c.modules.flatMap(m => m.lessons).map(l => <option key={l.id} value={l.id}>{textFor(l.title, locale)}{set.has(l.id) ? ' ✓' : ''}</option>)}</optgroup>)}</select></p>
      <Field name="due" type="date" label={t('Срок', 'Мерзімі')}/><button className="sc-main" disabled={action.busy}>{t('Задать', 'Беру')}</button></form>
    {action.error && <Problem>{action.error}</Problem>}
    {!room.students.length ? <p>{t(`Пока никого нет. Ученики вводят код ${room.code}, когда создают аккаунт, или позже на странице «Аккаунт».`, `Әзірге ешкім жоқ. Оқушылар ${room.code} кодын аккаунт ашқанда не кейін «Аккаунт» бетінде енгізеді.`)}</p>
    : <div className="sc-scroll" tabIndex={0} role="region" aria-label={t('Результаты класса', 'Сынып нәтижелері')}><table data-results><thead><tr><th scope="col">{t('Ученик', 'Оқушы')}</th>
        {given_.map(a => <th key={a.lesson} scope="col">{textFor(lessons.get(a.lesson).title, locale)}{a.due && <small>{t(`до ${date(a.due, locale)}`, `${date(a.due, locale)} дейін`)}</small>}
          <button type="button" aria-label={t('Снять урок ', 'Сабақты алып тастау: ') + textFor(lessons.get(a.lesson).title, locale)} onClick={() => void change(() => school.act('DELETE', path + '/assignments/' + a.lesson))}>{t('Снять', 'Алып тастау')}</button></th>)}<th scope="col"><span className="sc-hidden">{t('Действия', 'Әрекеттер')}</span></th></tr></thead>
      <tbody>{room.students.map(s => <tr key={s.id}><th scope="row">{s.name}<small>{s.login}</small></th>
        {given_.map(a => { const l = lessons.get(a.lesson), done = count(s, l), total = required(l).length, started = Object.values(s.work[a.lesson] ?? {}).some(x => x.tries);
          return <td key={a.lesson}><button type="button" data-cell={a.lesson} data-state={done === total ? 'done' : started ? 'going' : 'none'} aria-pressed={open?.student === s.id && open.lesson === a.lesson} onClick={() => setOpen({ student: s.id, lesson: a.lesson })}>{started ? t(`${done} из ${total}`, `${done} / ${total}`) : t('не начат', 'басталмаған')}</button></td>; })}
        <td className="sc-row"><button type="button" onClick={() => { if (window.confirm(t(`Выдать новый пароль для «${s.name}»? Старый перестанет работать.`, `«${s.name}» үшін жаңа құпиясөз берілсін бе? Ескісі жұмыс істемейді.`))) void action.run(async () => setGiven({ name: s.name, ...await school.act('POST', path + `/students/${s.id}/password`) })); }}>{t('Новый пароль', 'Жаңа құпиясөз')}</button>
          <button type="button" onClick={() => { if (window.confirm(t(`Убрать «${s.name}» из класса? Его уроки сохранятся.`, `«${s.name}» сыныптан шығарылсын ба? Сабақтары сақталады.`))) void change(() => school.act('DELETE', path + '/students/' + s.id)); }}>{t('Убрать', 'Шығару')}</button></td></tr>)}</tbody></table></div>}
    {given && <p className="sc-given" role="status">{given.name}: {t('логин', 'логин')} <b>{given.login}</b>, {t('новый пароль', 'жаңа құпиясөз')} <b>{given.password}</b> <button type="button" onClick={() => setGiven(null)}>{t('Скрыть', 'Жасыру')}</button></p>}
    {student && lesson && <section className="sc-answers" data-answers aria-labelledby="sc-answers"><h2 id="sc-answers">{student.name}. {textFor(lesson.title, locale)}</h2>
      <ol>{lesson.tasks.map(task => { const row = student.work[lesson.id]?.[task.id], last = row?.last;
        return <li key={task.id}><p>{textFor(task.prompt, locale)}</p>{!last ? <span>{t('Ответа нет', 'Жауап жоқ')}</span> : <><blockquote>{learnerWork(task, undefined, last.value, locale).answer || '—'}</blockquote>
          <span data-solved={row.solved || undefined}>{row.solved ? t('Решено', 'Орындалды') : last.status === 'review' ? t('Свободный ответ, ещё не сверен учеником', 'Еркін жауап, оқушы әлі салыстырмаған') : t('Пока не решено', 'Әзірге орындалмаған')}. {t('Попыток', 'Әрекет саны')}: {row.tries}{row.tries >= 20 ? '+' : ''}</span></>}</li>; })}</ol></section>}
    <div className="sc-links"><button type="button" onClick={() => { if (window.confirm(t(`Удалить класс «${room.name}»? Аккаунты и уроки учеников останутся.`, `«${room.name}» сыныбы жойылсын ба? Оқушылардың аккаунттары мен сабақтары қалады.`))) void action.run(async () => { await school.act('DELETE', path); onBack(); }); }}>{t('Удалить класс', 'Сыныпты жою')}</button></div></>;
}

function Teacher({ locale, onOpen }) {
  const t = words(locale), { classes } = useSchool(), action = useAction(t);
  return <section aria-labelledby="sc-classes"><h2 id="sc-classes">{t('Классы', 'Сыныптар')}</h2>
    {classes.length > 0 && <ul className="sc-list">{classes.map(c => <li key={c.id}><button type="button" data-class={c.id} onClick={() => onOpen(c.id)}><strong>{c.name}</strong><span>{t('код', 'код')} {c.code}, {t('учеников', 'оқушы')}: {c.students}</span></button></li>)}</ul>}
    <form className="sc-inline" data-new-class onSubmit={event => { event.preventDefault(); const name = new FormData(event.currentTarget).get('class'); void action.run(async () => { const room = await school.act('POST', '/api/classes', { name }); await school.refresh(); onOpen(room.id); }); }}>
      <Field name="class" label={t('Новый класс', 'Жаңа сынып')} placeholder={t('Например, 8 «Б»', 'Мысалы, 8 «Б»')} required maxLength={40} autoComplete="off"/><button className="sc-main" disabled={action.busy}>{t('Создать', 'Құру')}</button></form>
    {action.error && <Problem>{action.error}</Problem>}</section>;
}
function Student({ locale }) {
  const t = words(locale), { classes } = useSchool(), action = useAction(t);
  return <><Assignments locale={locale}/><section aria-labelledby="sc-classes"><h2 id="sc-classes">{t('Мой класс', 'Менің сыныбым')}</h2>
    <p>{t('Учитель видит твоё имя и ответы только в тех уроках, которые он задал.', 'Мұғалім атыңды және тек өзі берген сабақтардағы жауаптарыңды көреді.')}</p>
    {classes.length > 0 && <ul className="sc-list">{classes.map(c => <li key={c.id}><strong>{c.name}</strong><span>{c.teacher}</span><button type="button" onClick={() => { if (window.confirm(t(`Выйти из класса «${c.name}»?`, `«${c.name}» сыныбынан шығасың ба?`))) void action.run(() => school.act('POST', '/api/leave', { class: c.id })); }}>{t('Выйти', 'Шығу')}</button></li>)}</ul>}
    <form className="sc-inline" data-join onSubmit={event => { event.preventDefault(); const form = event.currentTarget, code = new FormData(form).get('join'); void action.run(async () => { await school.act('POST', '/api/join', { code }); form.reset(); }); }}>
      <Field name="join" label={t('Код класса', 'Сынып коды')} required maxLength={12} autoComplete="off" autoCapitalize="characters" spellCheck={false}/><button className="sc-main" disabled={action.busy}>{t('Войти в класс', 'Сыныпқа кіру')}</button></form>
    {action.error && <Problem>{action.error}</Problem>}</section></>;
}
function Account({ locale, user }) {
  const t = words(locale), { sync, refused } = useSchool(), action = useAction(t), [insist, setInsist] = useState(false), [file, setFile] = useState(null);
  return <section className="sc-account" aria-labelledby="sc-account"><h2 id="sc-account">{t('Аккаунт', 'Аккаунт')}</h2>
    <p role="status" data-school-sync={sync}>{sync === 'failed' ? t('Последние изменения пока только на этом устройстве. Отправим, когда появится связь.', 'Соңғы өзгерістер әзірге тек осы құрылғыда. Байланыс пайда болғанда жібереміз.') : sync === 'busy' ? t('Сохраняю…', 'Сақталып жатыр…') : refused.length ? t('Уроки сохранены в аккаунте.', 'Сабақтар аккаунтта сақталған.') : t('Уроки и проекты лабораторий сохранены в аккаунте. Проекты видишь только ты. Заметки, закладки и свои детали остаются в этом браузере.', 'Сабақтар мен зертхана жобалары аккаунтта сақталған. Жобаларды тек өзің көресің. Жазбалар, бетбелгілер мен өз бөлшектерің осы браузерде қалады.')}</p>
    {refused.length > 0 && <Problem>{refused.some(row => row.reason === 'full') ? t('В аккаунте закончилось место для проектов. Новые остаются на этом устройстве: скачай их файлом.', 'Аккаунтта жобаларға орын қалмады. Жаңалары осы құрылғыда қалады: оларды файлмен жүктеп ал.') : t(`Не удалось сохранить в аккаунт проектов: ${refused.length}. Они остались на этом устройстве.`, `Аккаунтқа сақталмаған жобалар: ${refused.length}. Олар осы құрылғыда қалды.`)}</Problem>}
    {insist && <Problem>{t('Не всё сохранено в аккаунте. Остальное дождётся твоего входа в этом браузере.', 'Бәрі бірдей аккаунтқа сақталмады. Қалғаны осы браузерде сен қайта кіргенше сақталады.')}</Problem>}
    <div className="sc-actions"><button type="button" className="sc-plain" data-school-leave disabled={action.busy} onClick={() => void action.run(async () => { if (!await school.leave(insist)) setInsist(true); })}>{insist ? t('Всё равно выйти', 'Бәрібір шығу') : t('Выйти', 'Шығу')}</button>
      <button type="button" className="sc-plain" data-projects-export disabled={action.busy} onClick={() => void action.run(async () => setFile(await downloadProjects(locale)))}>{t('Скачать проекты', 'Жобаларды жүктеу')}</button></div>
    {file !== null && <p role="status">{file ? t(`Проектов в архиве: ${file}. Каждый файл можно импортировать в лаборатории.`, `Архивтегі жобалар: ${file}. Әр файлды зертханаға импорттауға болады.`) : t('Проектов пока нет.', 'Әзірге жоба жоқ.')}</p>}
    <details><summary>{t('Сменить пароль', 'Құпиясөзді ауыстыру')}</summary><form className="sc-form" onSubmit={event => { event.preventDefault(); const form = event.currentTarget, d = new FormData(form); void action.run(async () => { await school.password({ password: d.get('old'), next: d.get('next') }); form.reset(); form.closest('details').open = false; }); }}>
      <input type="hidden" name="username" autoComplete="username" value={user.login} readOnly/><Field name="old" type="password" label={t('Сейчас', 'Қазіргі')} autoComplete="current-password" required/><Field name="next" type="password" label={t('Новый', 'Жаңа')} autoComplete="new-password" minLength={8} required/>
      <div className="sc-actions"><button className="sc-main" disabled={action.busy}>{t('Сменить', 'Ауыстыру')}</button></div></form></details>
    <details><summary>{t('Удалить аккаунт', 'Аккаунтты жою')}</summary><form className="sc-form" onSubmit={event => { event.preventDefault(); const password = new FormData(event.currentTarget).get('sure'); void action.run(() => school.remove(password)); }}>
      <p>{user.role === 'teacher' ? t('Удалятся аккаунт и классы. Уроки учеников останутся у них. Отменить нельзя.', 'Аккаунт пен сыныптар жойылады. Оқушылардың сабақтары өздерінде қалады. Қайтару мүмкін емес.') : t('Удалятся аккаунт, ответы и проекты лабораторий. Отменить нельзя. Проекты можно сначала скачать.', 'Аккаунт, жауаптар мен зертхана жобалары жойылады. Қайтару мүмкін емес. Алдымен жобаларды жүктеп алуға болады.')}</p>
      <Field name="sure" type="password" label={t('Пароль', 'Құпиясөз')} autoComplete="current-password" required/><div className="sc-actions"><button className="sc-danger" disabled={action.busy}>{t('Удалить навсегда', 'Біржола жою')}</button></div></form></details>
    {action.error && <Problem>{action.error}</Problem>}</section>;
}

export function SchoolPage({ locale }) {
  const t = words(locale), { phase, user, recovery } = useSchool(), [room, setRoom] = useState(null);
  return <div className="sc" data-school={user?.role ?? phase} data-room={room ? '' : undefined}>
    {recovery ? <Recovery code={recovery} locale={locale} onDone={() => school.forgetRecovery()}/>
    : user && room && user.role === 'teacher' ? <Room id={room} locale={locale} onBack={() => { setRoom(null); void school.refresh(); }}/>
    : user ? <><h1>{user.name}</h1>{user.role === 'teacher' ? <Teacher locale={locale} onOpen={setRoom}/> : <Student locale={locale}/>}<Account locale={locale} user={user}/></>
    : phase === 'on' ? <Entrance locale={locale}/>
    : <><h1>{t('Аккаунт', 'Аккаунт')}</h1><p>{phase === 'offline' ? t('Нет связи. Уроки работают, ответы сохраняются в этом браузере.', 'Байланыс жоқ. Сабақтар жұмыс істейді, жауаптар осы браузерде сақталады.') : t('На этом адресе аккаунтов нет. Уроки сохраняются в этом браузере.', 'Бұл мекенжайда аккаунт жоқ. Сабақтар осы браузерде сақталады.')}</p></>}
  </div>;
}
