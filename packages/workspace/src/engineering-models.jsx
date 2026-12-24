import React, { useState } from 'react';
import { bandFor, blocks, dailyFault, latch, polledBoxes, probe, pushMiss, sortReadings, speedSteps, symptom, twoLamps } from './engineering-model.mjs';
import { localNumber } from './local-format.mjs';
import './engineering-models.css';

export const useWords = locale => ({
  t: (ru, kk) => locale === 'kk' ? kk : ru,
  f: localNumber,
});
export function Slider({ id, label, value, unit, min, max, step = 1, onChange, f }) {
  const shown = `${f(value)} ${unit}`.trim();
  return <div className="em-slider"><label htmlFor={'em-' + id}>{label}<output>{shown}</output></label>
    <input id={'em-' + id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={shown} onChange={e => onChange(e.target.valueAsNumber)}/></div>;
}
export const Say = ({ tone, children }) => <p className="em-say" role="status" data-tone={tone}>{children}</p>;

function Resistor({ t, f }) {
  const [r, setR] = useState(100), current = 9 / r * 1000, band = bandFor(current, 25, 35);
  return <><p>{t('Источник 9 В. Индикатору нужно от 25 до 35 мА. Найди подходящее сопротивление.', 'Көз 9 В. Индикаторға 25-тен 35 мА-ге дейін керек. Сәйкес кедергіні тап.')}</p>
    <div className="em-gauge" aria-hidden="true"><i className="em-gauge__band" style={{ insetInlineStart: '25%', inlineSize: '10%' }}/><b style={{ insetInlineStart: Math.min(100, current) + '%' }}/></div>
    <Slider id="r" label={t('Сопротивление', 'Кедергі')} value={r} unit="Ом" min={90} max={600} step={10} onChange={setR} f={f}/>
    <Say tone={band === 'ok' ? 'ok' : 'no'}>9 ÷ {f(r)} = {f(current / 1000, 3)} А = {f(current, 0)} мА. {band === 'ok' ? t('Индикатор горит нормально.', 'Индикатор қалыпты жанады.') : band === 'low' ? t('Слишком тускло.', 'Тым күңгірт.') : t('Ток больше допустимого.', 'Ток рұқсат етілгеннен көп.')}</Say></>;
}

function Lamps({ t, f }) {
  const [parallel, setParallel] = useState(false), [present, setPresent] = useState([true, true]);
  const r = [10, 20], currents = twoLamps(12, r, parallel, present), total = parallel ? currents[0] + currents[1] : currents[0];
  const at = parallel ? [[150, 38], [150, 92]] : [[110, 30], [190, 30]];
  return <><p>{t('Источник 12 В, лампы 10 и 20 Ом. Вынь одну лампу в каждом соединении.', 'Көз 12 В, шамдар 10 және 20 Ом. Әр қосу тәсілінде бір шамды алып көр.')}</p>
    <div className="em-switch" role="group" aria-label={t('Соединение', 'Қосу тәсілі')}>
      <button type="button" aria-pressed={!parallel} onClick={() => setParallel(false)}>{t('Последовательно', 'Тізбектей')}</button>
      <button type="button" aria-pressed={parallel} onClick={() => setParallel(true)}>{t('Параллельно', 'Параллель')}</button></div>
    <svg className="em-figure" viewBox="0 0 300 150" role="img" aria-label={t('Схема цепи с двумя лампами', 'Екі шамы бар тізбек сызбасы')}>
      <path className="em-wire" d={parallel ? 'M40 65V38H260V120H40V85 M75 38V92H225V38' : 'M40 65V30H260V120H40V85'}/>
      <path className="em-cell" d="M26 65H54 M33 85H47"/><text x="62" y="80">12 В</text>
      {at.map(([x, y], i) => <g key={i} opacity={present[i] ? 1 : .35}>
        <circle className="em-lamp" cx={x} cy={y} r="15" strokeDasharray={present[i] ? undefined : '4 4'} style={{ '--lit': Math.min(1, currents[i] * currents[i] * r[i] / 14.4) }}/>
        <text x={x} y={y + 5} textAnchor="middle">{i + 1}</text></g>)}
    </svg>
    <div className="em-switch">{present.map((on, i) => <button key={i} type="button" aria-pressed={!on} data-lamp={i} onClick={() => setPresent(old => old.map((v, j) => j === i ? !v : v))}>
      {on ? t(`Вынуть лампу ${i + 1}`, `${i + 1}-шамды алу`) : t(`Вернуть лампу ${i + 1}`, `${i + 1}-шамды қайтару`)}</button>)}</div>
    <Say>{t('Лампа', 'Шам')} 1: {f(currents[0])} А. {t('Лампа', 'Шам')} 2: {f(currents[1])} А. {t('Источник даёт', 'Көз береді')}: {f(total)} А.</Say></>;
}

function Power({ t, f }) {
  const [u, setU] = useState(12), i = u / 8, p = u * i;
  return <><p>{t('Мотор заменён сопротивлением 8 Ом, запас батареи 36 Вт·ч. Уменьши напряжение вдвое и посмотри на мощность.', 'Мотор 8 Ом кедергімен алмастырылған, батарея қоры 36 Вт·сағ. Кернеуді екі есе азайтып, қуатқа қара.')}</p>
    <Slider id="u" label={t('Напряжение', 'Кернеу')} value={u} unit="В" min={4} max={24} step={2} onChange={setU} f={f}/>
    <dl className="em-facts"><div><dt>{t('Ток', 'Ток')}</dt><dd>{f(i)} А</dd></div><div><dt>{t('Мощность', 'Қуат')}</dt><dd>{f(p)} Вт</dd></div><div><dt>{t('Хватит на', 'Жетеді')}</dt><dd>{f(36 / p, 1)} {t('ч', 'сағ')}</dd></div></dl></>;
}

const gearPath = (teeth, radius) => Array.from({ length: teeth * 4 }, (_, i) => {
  const a = (i + .5) / (teeth * 4) * Math.PI * 2, d = i % 4 < 2 ? radius + 4 : radius - 4;
  return `${i ? 'L' : 'M'}${(d * Math.cos(a)).toFixed(1)} ${(d * Math.sin(a)).toFixed(1)}`;
}).join('') + 'Z';
function Gears({ t, f }) {
  const [z, setZ] = useState(24), n2 = 60 * 12 / z, r1 = 24, r2 = 2 * z;
  return <><p>{t('Мотор: 12 зубьев, 60 об/мин. Меняй шестерню ленты.', 'Мотор: 12 тіс, 60 айн/мин. Таспа доңғалағын өзгерт.')}</p>
    <svg className="em-figure" viewBox="0 0 300 190" role="img" aria-label={t('Две сцепленные шестерни', 'Ілініскен екі доңғалақ')}>
      <g transform={`translate(${40 + r1 - 10} 95)`}><path className="em-gear" style={{ animationDuration: '1s' }} d={gearPath(12, r1)}/><circle r="4"/></g>
      <g transform={`translate(${40 + r1 * 2 - 10 + r2} 95)`}><path className="em-gear em-gear--back" style={{ animationDuration: z / 12 + 's' }} d={gearPath(z, r2)}/><circle r="4"/></g>
    </svg>
    <Slider id="z" label={t('Зубьев у ленты', 'Таспадағы тістер')} value={z} unit="" min={8} max={40} step={4} onChange={setZ} f={f}/>
    <Say>60 × 12 ÷ {z} = {f(n2, 1)} {t('об/мин', 'айн/мин')}. {t('Момент без трения', 'Үйкеліссіз момент')}: ×{f(z / 12)}.</Say></>;
}

function Rate({ t, f }) {
  const [values, setValues] = useState([40, 60, 25]), least = Math.min(...values);
  const names = [t('Подача', 'Бергіш'), t('Лента', 'Таспа'), t('Сортировщик', 'Сұрыптағыш')];
  return <><p>{t('Ускорь участок, который тормозит остальные. Каким станет следующее узкое место?', 'Қалғандарын тежеп тұрған учаскені жылдамдат. Келесі тар жер қайсысы болады?')}</p>
    {names.map((name, i) => <div key={i} className="em-station" data-narrow={values[i] === least || undefined}>
      <Slider id={'s' + i} label={name} value={values[i]} unit={t('в минуту', 'минутына')} min={10} max={90} step={5} onChange={v => setValues(old => old.map((x, j) => j === i ? v : x))} f={f}/></div>)}
    <Say>{t('Вся линия даёт', 'Бүкіл желі береді')}: {least}. {t('Узкое место', 'Тар жер')}: {names.filter((_, i) => values[i] === least).join(', ')}.</Say></>;
}

function Threshold({ t, f }) {
  const [cut, setCut] = useState(42), [error, setError] = useState(4);
  const rows = sortReadings(40, 60, error, cut), bad = rows.filter(row => !row.right).length, x = v => (v - 20) / 60 * 300;
  return <><p>{t('Чёрточки показывают, что датчик может сообщить о коробках 40 и 60 см. Поставь порог без ошибок, потом увеличь погрешность.', 'Сызықшалар 40 және 60 см қораптар туралы датчиктің не айта алатынын көрсетеді. Шекті қатесіз қой, сосын қателікті арттыр.')}</p>
    <svg className="em-figure" viewBox="0 0 300 92" role="img" aria-label={t(`Порог ${cut} см, ошибок ${bad}`, `Шек ${cut} см, қате ${bad}`)}>
      <path className="em-axis" d="M0 60H300"/>{[20, 40, 60, 80].map(v => <text key={v} x={Math.min(284, Math.max(8, x(v)))} y="80" textAnchor="middle">{v}</text>)}
      {rows.map((row, i) => <rect key={i} className="em-box" data-right={row.right} x={x(row.value) - 1.5} y={row.large ? 26 : 34} width="3" height={row.large ? 28 : 20} rx="1"/>)}
      <path className="em-cut" d={`M${x(cut)} 6V68`}/>
    </svg>
    <Slider id="cut" label={t('Порог', 'Шек')} value={cut} unit="см" min={30} max={70} onChange={setCut} f={f}/>
    <Slider id="err" label={t('Погрешность', 'Қателік')} value={error} unit="см" min={0} max={14} onChange={setError} f={f}/>
    <Say tone={bad ? 'no' : 'ok'}>{bad ? t(`Не туда уедут ${bad} из ${rows.length}.`, `${rows.length} ішінен ${bad} қорап басқа жаққа кетеді.`) : t('Все показания по нужную сторону порога.', 'Барлық көрсеткіш шектің дұрыс жағында.')}</Say></>;
}

function Sampling({ t, f }) {
  const [speed, setSpeed] = useState(1), [poll, setPoll] = useState(600);
  const rows = polledBoxes(.3, speed, poll), seen = rows.filter(row => row.seen).length, x = ms => ms / 7600 * 300;
  return <><p>{t('Полоски показывают, когда коробка стоит перед датчиком, а чёрточки, когда контроллер на него смотрит. Сделай так, чтобы не пропустить ни одной.', 'Жолақтар қораптың датчик алдында тұрған уақытын, ал сызықшалар контроллердің қараған сәтін көрсетеді. Бірде-бірін өткізіп алмайтындай ет.')}</p>
    <svg className="em-figure" viewBox="0 0 300 60" role="img" aria-label={t(`Замечено ${seen} из ${rows.length}`, `${rows.length} ішінен ${seen} байқалды`)}>
      {rows.map((row, i) => <rect key={i} className="em-box" data-right={row.seen} x={x(row.start)} y="14" width={Math.max(2, x(row.end - row.start))} height="20" rx="2"/>)}
      {Array.from({ length: Math.floor(7600 / poll) + 1 }, (_, i) => <path key={i} className="em-tick" d={`M${x(i * poll)} 6V46`}/>)}
    </svg>
    <Slider id="v" label={t('Скорость ленты', 'Таспа жылдамдығы')} value={speed} unit="м/с" min={.4} max={2} step={.2} onChange={setSpeed} f={f}/>
    <Slider id="p" label={t('Опрос каждые', 'Сұрау аралығы')} value={poll} unit="мс" min={50} max={800} step={50} onChange={setPoll} f={f}/>
    <Say tone={seen === rows.length ? 'ok' : 'no'}>{t('Коробка 0,3 м видна', '0,3 м қорап көрінеді')}: {f(300 / speed, 0)} мс. {t(`Замечено ${seen} из ${rows.length}.`, `${rows.length} ішінен ${seen} байқалды.`)}{' '}
      {seen === rows.length && poll > 300 / speed ? t('Сейчас повезло: опрос всё ещё реже, чем нужно.', 'Бұл жолы сәті түсті: сұрау әлі де керегінен сирек.') : ''}</Say></>;
}

function Gates({ t }) {
  const [on, setOn] = useState([true, false, false]), names = [t('Кнопка нажата', 'Түйме басылған'), t('Кожух закрыт', 'Қаптама жабық'), t('Авария', 'Апат')];
  const run = on[0] && on[1] && !on[2], yes = v => v ? t('да', 'иә') : t('нет', 'жоқ');
  return <><p>{t('Запусти линию. Потом по одному меняй условия и смотри, какое её останавливает.', 'Желіні қос. Сосын шарттарды біртіндеп өзгертіп, қайсысы тоқтататынын көр.')}</p>
    <div className="em-checks">{names.map((name, i) => <label key={i}><input type="checkbox" checked={on[i]} onChange={() => setOn(old => old.map((v, j) => j === i ? !v : v))}/>{name}</label>)}</div>
    <Say tone={run ? 'ok' : 'no'}>{yes(on[0])} {t('И', 'ЖӘНЕ')} {yes(on[1])} {t('И НЕ', 'ЖӘНЕ')} {yes(on[2])}{t('', ' ЕМЕС')} = {yes(run)}. {run ? t('Линия работает.', 'Желі жұмыс істейді.') : t('Линия стоит.', 'Желі тоқтап тұр.')}</Say></>;
}

function Memory({ t }) {
  const [run, setRun] = useState(false), [log, setLog] = useState([]);
  const press = (start, stop, name) => { const next = latch(run, start, stop); setRun(next); setLog(old => [...old.slice(-4), { name, run: next }]); };
  return <><p>{t('Каждая кнопка нажимается и сразу отпускается. Найди, что линия помнит, а что нет.', 'Әр түйме басылып, бірден жіберіледі. Желі нені есте сақтайтынын, нені сақтамайтынын тап.')}</p>
    <div className="em-switch"><button type="button" data-latch="start" onClick={() => press(true, false, t('Пуск', 'Іске қосу'))}>{t('Пуск', 'Іске қосу')}</button>
      <button type="button" data-latch="stop" onClick={() => press(false, true, t('Стоп', 'Тоқтату'))}>{t('Стоп', 'Тоқтату')}</button>
      <button type="button" data-latch="both" onClick={() => press(true, true, t('Обе', 'Екеуі'))}>{t('Обе сразу', 'Екеуі бірге')}</button></div>
    <Say tone={run ? 'ok' : undefined}>{run ? t('Кнопки отпущены, линия работает.', 'Түймелер жіберілген, желі жұмыс істейді.') : t('Линия стоит.', 'Желі тоқтап тұр.')}</Say>
    {log.length > 0 && <ol className="em-log">{log.map((row, i) => <li key={i}>{row.name}: {row.run ? t('работает', 'жұмыс істейді') : t('стоит', 'тоқтап тұр')}</li>)}</ol>}</>;
}

function Timer({ t, f }) {
  const [speed, setSpeed] = useState(.6), [delay, setDelay] = useState(1), miss = pushMiss(1.2, speed, delay), hit = Math.abs(miss) <= .1;
  const x = m => 40 + m / 2.4 * 240, at = Math.min(2.4, 1.2 + miss);
  return <><p>{t('От датчика до толкателя 1,2 м. Подбери задержку, потом измени скорость ленты.', 'Датчиктен итергішке дейін 1,2 м. Кідірісті таңда, сосын таспа жылдамдығын өзгерт.')}</p>
    <svg className="em-figure" viewBox="0 0 300 100" role="img" aria-label={t('Коробка в момент удара толкателя', 'Итергіш соққан сәттегі қорап')}>
      <path className="em-belt" d="M14 62H290"/><path className="em-cut" d={`M${x(0)} 18V62`}/><text x={x(0)} y="82" textAnchor="middle">{t('датчик', 'датчик')}</text>
      <path className="em-push" d={`M${x(1.2)} 8V30m-6-7 6 7 6-7`}/><text x={x(1.2)} y="82" textAnchor="middle">{t('толкатель', 'итергіш')}</text>
      <rect className="em-box" data-right={hit} x={x(at) - 11} y="38" width="22" height="22" rx="3"/>
    </svg>
    <Slider id="tv" label={t('Скорость ленты', 'Таспа жылдамдығы')} value={speed} unit="м/с" min={.4} max={1.2} step={.2} onChange={setSpeed} f={f}/>
    <Slider id="td" label={t('Задержка', 'Кідіріс')} value={delay} unit="с" min={.5} max={3} step={.1} onChange={setDelay} f={f}/>
    <Say tone={hit ? 'ok' : 'no'}>{hit ? t('Точно в коробку.', 'Дәл қорапқа тиді.') : miss < 0 ? t(`Рано: коробке ещё ехать ${f(-miss)} м.`, `Ерте: қорапқа әлі ${f(-miss)} м бар.`) : t(`Поздно: коробка уехала на ${f(miss)} м дальше.`, `Кеш: қорап ${f(miss)} м әрі кетті.`)}</Say></>;
}

function Feedback({ t, f }) {
  const [gain, setGain] = useState(.3), rows = speedSteps(1, .4, gain), y = v => 100 - Math.max(-.2, Math.min(2.2, v)) / 2.4 * 100;
  const settled = rows.findIndex((_, i) => rows.slice(i).every(v => Math.abs(v - 1) < .05));
  return <><p>{t('Цель 1 м/с, лента замедлилась до 0,4. Меняй силу поправки K.', 'Мақсат 1 м/с, таспа 0,4-ке дейін баяулады. Түзету күшін (K) өзгерт.')}</p>
    <svg className="em-figure" viewBox="0 0 300 120" role="img" aria-label={t('График скорости по шагам', 'Қадамдар бойынша жылдамдық графигі')}>
      <path className="em-goal" d={`M20 ${y(1)}H296`}/><text x="2" y={y(1) + 5}>1</text>
      <polyline className="em-line" points={rows.map((v, i) => `${24 + i * 20.5},${y(v)}`).join(' ')}/>
      {rows.map((v, i) => <circle key={i} className="em-dot" cx={24 + i * 20.5} cy={y(v)} r="3.5"/>)}
    </svg>
    <Slider id="k" label="K" value={gain} unit="" min={.1} max={2.4} step={.1} onChange={setGain} f={f}/>
    <Say tone={settled >= 0 ? 'ok' : 'no'}>{settled >= 0 ? t(`Скорость установилась. Поправок понадобилось: ${settled}.`, `Жылдамдық орнықты. Керек болған түзету саны: ${settled}.`) : gain >= 2 ? t('Колебания не затухают.', 'Тербеліс басылмайды.') : t('За 13 поправок скорость ещё не установилась.', '13 түзетуде жылдамдық әлі орныққан жоқ.')}</Say></>;
}

function Acceptance({ t, f }) {
  const [cut, setCut] = useState(80), [strict, setStrict] = useState(true), sizes = [30, 59, 60, 90];
  const rows = sizes.map(size => ({ size, want: size >= 60 ? 'A' : 'B', got: (strict ? size > cut : size >= cut) ? 'A' : 'B' })), bad = rows.filter(row => row.want !== row.got).length;
  return <><p>{t('Задание: от 60 см в лоток A, меньше в B. Настрой правило так, чтобы прошли все проверки.', 'Тапсырма: 60 см-ден бастап A науасына, азы B-ға. Барлық тексеру өтетіндей етіп ережені баптау керек.')}</p>
    <div className="em-switch" role="group" aria-label={t('Сравнение', 'Салыстыру')}><button type="button" aria-pressed={strict} onClick={() => setStrict(true)}>{t('больше порога', 'шектен үлкен')}</button><button type="button" aria-pressed={!strict} onClick={() => setStrict(false)}>{t('порог или больше', 'шекке тең не үлкен')}</button></div>
    <Slider id="ac" label={t('Порог', 'Шек')} value={cut} unit="см" min={40} max={80} step={5} onChange={setCut} f={f}/>
    <table className="em-table"><thead><tr><th scope="col">{t('Коробка', 'Қорап')}</th><th scope="col">{t('Нужно', 'Керегі')}</th><th scope="col">{t('Вышло', 'Шыққаны')}</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.size} data-right={row.want === row.got}><th scope="row">{row.size} см</th><td>{row.want}</td><td>{row.got} {row.want === row.got ? '✓' : '✗'}</td></tr>)}</tbody></table>
    <Say tone={bad ? 'no' : 'ok'}>{bad ? t(`Не прошло проверок: ${bad}.`, `Өтпеген тексеру: ${bad}.`) : t('Все проверки пройдены. Повтори то же на своей линии в лаборатории.', 'Барлық тексеру өтті. Соны зертханадағы өз желіңде қайтала.')}</Say></>;
}

/** Measure as little as possible, then name the broken block. Used in a lesson and as the task of the day. */
export function FaultHunt({ puzzle, locale, onSolved, solved = null }) {
  const { t, f } = useWords(locale), [seen, setSeen] = useState(solved?.probes ?? []), [guesses, setGuesses] = useState(solved ? [puzzle.fault] : []);
  const names = { battery: t('Батарея', 'Батарея'), switch: t('Ключ', 'Қосқыш'), motor: t('Мотор', 'Мотор'), belt: t('Лента', 'Таспа'), sensor: t('Датчик', 'Датчик'), rule: t('Порог', 'Шек'), sorter: t('Сортировщик', 'Сұрыптағыш') };
  const units = { volt: 'В', ampere: 'А', speed: 'м/с', cm: 'см' };
  const why = {
    battery: t('На самой батарее уже 0 В, дальше току взяться неоткуда.', 'Батареяның өзінде 0 В, әрі қарай ток алатын жер жоқ.'),
    switch: t('До ключа напряжение есть, после него нет.', 'Қосқышқа дейін кернеу бар, одан кейін жоқ.'),
    motor: t('Напряжение до мотора доходит, а ток через него не идёт: внутри обрыв.', 'Кернеу моторға жетеді, бірақ ток өтпейді: ішінде үзік бар.'),
    belt: t('Мотор берёт нормальный ток, но лента стоит: она проскальзывает.', 'Мотор қалыпты ток алады, бірақ таспа тұр: ол сырғып кетеді.'),
    sensor: t('Датчик показывает меньше, чем настоящий размер коробки.', 'Датчик қораптың нақты өлшемінен аз көрсетеді.'),
    rule: t('Датчик прав, но порог стоит выше размера большой коробки.', 'Датчик дұрыс, бірақ шек үлкен қорап өлшемінен жоғары.'),
    sorter: t('Команда была «в A», а коробка уехала в B: заело сам сортировщик.', 'Бұйрық «A-ға» болды, ал қорап B-ға кетті: сұрыптағыштың өзі тұрып қалған.'),
  };
  const last = guesses.at(-1), done = guesses.includes(puzzle.fault);
  const read = block => {
    const row = probe(puzzle, block), u = units[row.unit];
    if (row.value === null) return t('нет показаний: лента стоит', 'көрсеткіш жоқ: таспа тұр');
    if (row.unit === 'command') return t(`команда: в ${row.value}, коробка уехала в ${row.tray}`, `бұйрық: ${row.value}, қорап ${row.tray} науасына кетті`);
    return t(`${f(row.value)} ${u}, должно быть ${f(row.norm)} ${u}`, `${f(row.value)} ${u}, болуы керек ${f(row.norm)} ${u}`);
  };
  const name = block => {
    const next = [...guesses, block]; setGuesses(next);
    if (block === puzzle.fault) onSolved?.({ probes: seen, tries: next.length });
  };
  return <div className="em-hunt" data-fault-hunt data-solved={done || undefined}>
    <p>{symptom(puzzle) === 'stopped' ? t('Лента стоит, хотя линия включена.', 'Желі қосулы, бірақ таспа тұр.') : t(`Лента едет, но коробка ${puzzle.size} см уехала к маленьким, в лоток B.`, `Таспа жүріп тұр, бірақ ${puzzle.size} см қорап кішілерге, B науасына кетті.`)}{' '}
      {t('Измерь там, где это скажет больше всего.', 'Ең көп мәлімет беретін жерден өлше.')}</p>
    <ol>{blocks.map(block => <li key={block} data-seen={seen.includes(block) || undefined} data-broken={done && block === puzzle.fault || undefined}>
      <strong>{names[block]}</strong>
      {seen.includes(block) ? <span>{read(block)}</span> : done ? <span/> : <button type="button" data-probe={block} onClick={() => setSeen(old => [...old, block])}>{t('Измерить', 'Өлшеу')}</button>}
    </li>)}</ol>
    {!done && <fieldset><legend>{t('Что сломано?', 'Не бұзылған?')}</legend><div className="em-switch">{blocks.map(block => <button key={block} type="button" data-blame={block} disabled={!seen.length || guesses.includes(block)} onClick={() => name(block)}>{names[block]}</button>)}</div></fieldset>}
    <Say tone={done ? 'ok' : last ? 'no' : undefined}>{done ? <><b>{t('Нашёл.', 'Таптың.')}</b> {why[puzzle.fault]} {t('Замеров', 'Өлшем саны')}: {seen.length}.</>
      : last ? t('Нет, этот блок исправен. Сравни показание перед ним и после него.', 'Жоқ, бұл блок жарамды. Оның алдындағы және кейінгі көрсеткіштерді салыстыр.') : seen.length ? '' : t('Сначала сделай хотя бы один замер.', 'Алдымен кемінде бір өлшем жаса.')}</Say>
  </div>;
}
function FaultLesson({ locale, t }) {
  const [round, setRound] = useState(3), [solved, setSolved] = useState(false);
  return <><FaultHunt key={round} puzzle={dailyFault(round)} locale={locale} onSolved={() => setSolved(true)}/>
    {solved && <button type="button" onClick={() => { setRound(round + 1); setSolved(false); }}>{t('Другая поломка', 'Басқа ақау')}</button>}</>;
}

function DarkWire({ t, f }) {
  const [burnt, setBurnt] = useState(4), [on, setOn] = useState(true), x = n => 40 + n * 40;
  return <><p>{t('Передвинь сгоревшую лампу и найди, где в тёмном проводе осталось напряжение.', 'Күйген шамды жылжытып, қараңғы сымның қай жерінде кернеу қалғанын тап.')}</p>
    <div className="em-switch"><button type="button" aria-pressed={on} onClick={() => setOn(!on)}>{on ? t('Автомат включён', 'Автомат қосулы') : t('Автомат выключен', 'Автомат өшірулі')}</button></div>
    <svg className="em-figure" viewBox="0 0 300 110" role="img" aria-label={t('Провод с шестью лампами', 'Алты шамы бар сым')}>
      <path className="em-wire" d="M10 50H292"/>{on && <path className="em-wire" style={{ stroke: 'var(--b-red-600)', strokeWidth: 5 }} d={`M10 50H${x(burnt) - 12}`}/>}
      {[1, 2, 3, 4, 5, 6].map(n => <g key={n}><circle className="em-lamp" cx={x(n)} cy="50" r="12" strokeDasharray={n === burnt ? '4 4' : undefined} style={{ '--lit': 0 }}/><text x={x(n)} y="55" textAnchor="middle">{n}</text></g>)}
      <text x="10" y="92">{on ? t('220 В', '220 В') : '0 В'}</text><text x="292" y="92" textAnchor="end">0 В</text></svg>
    <Slider id="burnt" label={t('Сгорела лампа', 'Күйген шам')} value={burnt} unit="" min={1} max={6} onChange={setBurnt} f={f}/>
    <Say tone={on ? 'no' : 'ok'}>{on ? t(`Лампы не горят, но до лампы ${burnt} в проводе 220 В.`, `Шамдар жанбайды, бірақ ${burnt}-шамға дейін сымда 220 В бар.`) : t('Напряжения нет нигде. Осталось повесить плакат и проверить указателем.', 'Еш жерде кернеу жоқ. Енді плакат іліп, кернеу көрсеткішімен тексеру керек.')}</Say></>;
}

function Grip({ t, f }) {
  const [mass, setMass] = useState(300), [mu, setMu] = useState(.7), motor = 4, rival = 3, limit = mu * mass / 1000 * 10, push = Math.min(motor, limit), wins = push > rival, slips = limit < motor, long = v => v * 24;
  return <><p>{t('Мотор тянет с силой 4 Н, соперник упирается с силой 3 Н. Сдвинь его, не меняя мотор.', 'Мотор 4 Н күшпен тартады, қарсылас 3 Н күшпен тіреледі. Моторды ауыстырмай, оны жылжыт.')}</p>
    <svg className="em-figure" viewBox="0 0 300 130" role="img" aria-label={t('Два робота толкают друг друга', 'Екі робот бірін-бірі итеріп тұр')}>
      <path className="em-wire" d="M8 104H292"/><g transform={`translate(${wins ? 14 : 0} 0)`}><rect x="82" y="56" width="62" height="36" rx="5" style={{ fill: 'var(--b-blue-600)' }}/><circle className="em-lamp" cx="98" cy="92" r="12" style={{ '--lit': slips ? .9 : 0 }}/><circle className="em-lamp" cx="130" cy="92" r="12" style={{ '--lit': slips ? .9 : 0 }}/>
      <rect x="148" y="56" width="62" height="36" rx="5" style={{ fill: 'var(--b-n-600)' }}/><circle className="em-lamp" cx="164" cy="92" r="12" style={{ '--lit': 0 }}/><circle className="em-lamp" cx="196" cy="92" r="12" style={{ '--lit': 0 }}/></g>
      <path style={{ stroke: 'var(--b-blue-600)', strokeWidth: 8 }} d={`M146 28H${146 - long(push)}`}/><path style={{ stroke: 'var(--b-n-600)', strokeWidth: 8 }} d={`M150 28H${150 + long(rival)}`}/><text x="140" y="16" textAnchor="end">{f(push, 1)} Н</text><text x="156" y="16">{f(rival)} Н</text></svg>
    <Slider id="grip-mass" label={t('Масса на ведущих колёсах', 'Жетекші дөңгелектердегі масса')} value={mass} unit={t('г', 'г')} min={200} max={500} step={10} onChange={setMass} f={f}/>
    <Slider id="grip-mu" label={t('Цепкость резины μ', 'Резеңкенің ілінісуі μ')} value={mu} unit="" min={.3} max={.9} step={.1} onChange={v => setMu(+v.toFixed(1))} f={f}/>
    <Say tone={wins ? 'ok' : 'no'}>{t('Предел трения', 'Үйкеліс шегі')}: {f(mu)} × {f(mass / 1000)} × 10 = {f(limit, 2)} Н. {wins ? t('Соперник поехал.', 'Қарсылас жылжыды.') : t('Соперник стоит.', 'Қарсылас орнында.')} {slips ? t('Колёса проскальзывают: мотор мог бы дать больше.', 'Дөңгелек тайғанап тұр: мотор одан көп бере алар еді.') : t('Теперь всё решает мотор.', 'Енді бәрін мотор шешеді.')}</Say></>;
}

const models = { 'wheel-grip': Grip, 'choose-resistor': Resistor, 'two-loads': Lamps, 'switch-off-first': DarkWire, 'motor-power': Power, 'gear-ratio': Gears, 'line-rate': Rate, 'sensor-threshold': Threshold, 'sensor-sampling': Sampling, 'logic-gates': Gates, 'logic-memory': Memory, 'logic-timer': Timer, 'feedback-speed': Feedback, 'fault-finding': FaultLesson, 'line-project': Acceptance };
export const hasEngineeringModel = id => Object.hasOwn(models, id);
export function EngineeringModel({ id, locale }) {
  const words = useWords(locale), Model = models[id];
  return <div className="em" data-engineering-model={id}><Model locale={locale} {...words}/></div>;
}
