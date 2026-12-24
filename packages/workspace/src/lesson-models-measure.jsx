import React, { useMemo, useState } from 'react';
import { Say, Slider } from './engineering-models.jsx';
import { localDate } from './local-format.mjs';
import { afterTwo, breakEven, between, daylight, dimmer, dip, flowering, mean, median, minutes, peak, perHundred, pocket, profit, school, share, strength } from './lesson-figures.mjs';

const Pick = ({ label, items, value, onChange }) => <div className="em-switch" role="group" aria-label={label}>{items.map(([key, name]) => <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{name}</button>)}</div>;
const Bars = ({ rows, most, f, unit }) => <dl className="lm-bars">{rows.map(([name, value, tone], i) => <div key={i} data-tone={tone}><dt>{name}</dt><dd><i style={{ inlineSize: Math.max(0, value) / most * 100 + '%' }}/><b>{f(value, 1)} {unit}</b></dd></div>)}</dl>;
const Figure = ({ label, box = '0 0 300 150', children }) => <svg className="em-figure" viewBox={box} role="img" aria-label={label}>{children}</svg>;

function Middle({ t, f }) {
  const [last, setLast] = useState(7000), all = pocket(last), x = v => 14 + v / 12000 * 272;
  return <><p>{t('Увеличивай самую большую сумму. Какая отметка побежит за ней?', 'Ең үлкен соманы арттыр. Қай белгі соңынан ереді?')}</p>
    <Figure label={t('Пять сумм на числовой оси', 'Сан осіндегі бес сома')} box="0 0 300 96"><path className="em-axis" d="M10 60H290"/>{all.map((v, i) => <circle key={i} className="em-dot" cx={x(v)} cy="60" r="6"/>)}
      <path className="lm-mean" d={`M${x(mean(all))} 34V74`}/><path className="lm-median" d={`M${x(median(all))} 46V86`}/><text x={x(mean(all))} y="26" textAnchor="middle">{t('среднее', 'орташа')}</text><text x={Math.max(40, x(median(all)))} y="95" textAnchor="middle">{t('медиана', 'медиана')}</text></Figure>
    <Slider id="last" label={t('Пятый ученик', 'Бесінші оқушы')} value={last} unit="₸" min={1000} max={12000} step={500} onChange={setLast} f={f}/>
    <Say>{t('Среднее', 'Орташа мән')} {f(mean(all))} ₸, {t('медиана', 'медиана')} {f(median(all))} ₸.</Say></>;
}
function Axis({ t, f }) {
  const [from, setFrom] = useState(45), h = v => (v - from) / (60 - from) * 110;
  return <><p>{t('Опусти начало оси до нуля и сравни впечатление.', 'Ось басын нөлге дейін түсіріп, әсерін салыстыр.')}</p>
    <Figure label={t('Два столбика: 50 и 55', 'Екі баған: 50 және 55')}><path className="em-axis" d="M50 130H270"/><text x="42" y="134" textAnchor="end">{from}</text>{[50, 55].map((v, i) => <g key={v}><rect className="lm-bar" x={90 + i * 90} y={130 - h(v)} width="54" height={h(v)}/><text x={117 + i * 90} y={124 - h(v)} textAnchor="middle">{v}</text></g>)}</Figure>
    <Slider id="from" label={t('Начало оси', 'Ось басы')} value={from} unit="" min={0} max={49} onChange={setFrom} f={f}/>
    <Say tone={from ? 'no' : 'ok'}>{t('На рисунке второй выше в', 'Суретте екіншісі биік:')} {f(h(55) / h(50), 1)} {t('раза, на деле в 1,1.', 'есе, шын мәнінде 1,1 есе.')}</Say></>;
}
function Asked({ t, f }) {
  const [place, setPlace] = useState('library'), names = { library: t('У дверей библиотеки', 'Кітапхана есігінде'), stadium: t('На стадионе', 'Стадионда'), list: t('По списку школы', 'Мектеп тізімі бойынша') }, value = share(school[place]), truth = share(school.everyone);
  return <><p>{t('В учебной школе читает ровно половина. Выбери, где спрашивать.', 'Оқу мысалындағы мектептің дәл жартысы оқиды. Қай жерде сұрайтыныңды таңда.')}</p><Pick label={t('Место опроса', 'Сауалнама орны')} items={Object.entries(names)} value={place} onChange={setPlace}/>
    <Bars f={f} unit="%" most={100} rows={[[t('Опрос показал', 'Сауалнама көрсетті'), value, value === truth ? 'ok' : 'no'], [t('На самом деле', 'Шын мәнінде'), truth]]}/>
    <Say>{t('Ответили', 'Жауап берді')} {school[place][1]}, {t('читают', 'оқиды')} {school[place][0]}. {place === 'list' ? t('Обычно случайный список попадает близко, но не точно.', 'Әдетте кездейсоқ тізім жақын көрсетеді, бірақ дәл емес.') : t('Спросили не всех, кто мог ответить иначе.', 'Басқаша жауап беретіндердің бәрінен сұралмаған.')}</Say></>;
}
function Twice({ t, f }) {
  const [off, setOff] = useState(20), [on, setOn] = useState(20), low = 1000 * (1 - off / 100), end = afterTwo(1000, off, on);
  return <><p>{t('Подбери прибавку, которая вернёт цену 1000 ₸ после скидки 20%.', '20% жеңілдіктен кейін 1000 ₸ бағаны қайтаратын өсімді тап.')}</p>
    <Slider id="off" label={t('Скидка', 'Жеңілдік')} value={off} unit="%" min={0} max={60} step={5} onChange={setOff} f={f}/><Slider id="on" label={t('Потом прибавка', 'Кейін өсім')} value={on} unit="%" min={0} max={150} step={5} onChange={setOn} f={f}/>
    <Bars f={f} unit="₸" most={2500} rows={[[t('Было', 'Бұрын'), 1000], [t('После скидки', 'Жеңілдіктен кейін'), low], [t('Стало', 'Енді'), end, Math.abs(end - 1000) < 1 ? 'ok' : 'no']]}/></>;
}
function Coin({ t, f }) {
  const [run, setRun] = useState({ n: 0, heads: 0 }), toss = n => setRun(old => ({ n: old.n + n, heads: old.heads + Array.from({ length: n }, () => Math.random() < .5).filter(Boolean).length })), part = run.n ? run.heads / run.n * 100 : 0;
  return <><p>{t('Брось десять раз, запомни долю, потом добавь тысячу.', 'Он рет лақтырып, үлесін есте сақта, кейін мыңын қос.')}</p><div className="em-switch">{[10, 100, 1000].map(n => <button key={n} type="button" data-toss={n} onClick={() => toss(n)}>+{n}</button>)}<button type="button" disabled={!run.n} onClick={() => setRun({ n: 0, heads: 0 })}>{t('Сначала', 'Басынан')}</button></div>
    <div className="em-gauge" aria-hidden="true"><i className="em-gauge__band" style={{ insetInlineStart: '49%', inlineSize: '2%' }}/><b style={{ insetInlineStart: part + '%' }}/></div>
    <Say>{run.n ? <>{t('Бросков', 'Лақтыру')} {f(run.n)}, {t('орлов', 'елтаңба')} {f(run.heads)}: {f(part, 1)}%.</> : t('Ещё ни одного броска.', 'Әлі бірде-бір лақтыру жоқ.')}</Say></>;
}
function Walk({ t, f }) {
  const [m, setM] = useState(1000), [wait, setWait] = useState(8), foot = minutes(m, 5), bus = minutes(m, 20, wait);
  return <><p>{t('Найди расстояние, при котором автобус начинает выигрывать.', 'Автобус озып шыға бастайтын қашықтықты тап.')}</p>
    <Slider id="m" label={t('Расстояние', 'Қашықтық')} value={m} unit={t('м', 'м')} min={200} max={5000} step={100} onChange={setM} f={f}/><Slider id="wait" label={t('Ждать автобус', 'Автобус күту')} value={wait} unit={t('мин', 'мин')} min={0} max={20} onChange={setWait} f={f}/>
    <Bars f={f} unit={t('мин', 'мин')} most={60} rows={[[t('Пешком, 5 км/ч', 'Жаяу, 5 км/сағ'), foot, foot <= bus ? 'ok' : undefined], [t('Автобус, 20 км/ч', 'Автобус, 20 км/сағ'), bus, bus < foot ? 'ok' : undefined]]}/></>;
}
function Turned({ t, f }) {
  const [turn, setTurn] = useState(90), sides = [t('север', 'солтүстік'), t('северо-восток', 'солтүстік-шығыс'), t('восток', 'шығыс'), t('юго-восток', 'оңтүстік-шығыс'), t('юг', 'оңтүстік'), t('юго-запад', 'оңтүстік-батыс'), t('запад', 'батыс'), t('северо-запад', 'солтүстік-батыс')];
  return <><p>{t('Поверни схему. Парк остаётся к северу от школы, куда бы он ни переехал на листе.', 'Сызбаны бұр. Саябақ парақта қайда ауысса да, мектептің солтүстігінде қалады.')}</p>
    <Figure label={t('Схема со стрелкой севера', 'Солтүстік көрсеткіші бар сызба')} box="0 0 300 190"><g transform={`rotate(${turn} 150 95)`}><rect className="lm-land" x="60" y="20" width="180" height="150" rx="8"/><path className="em-wire" d="M150 95V48M150 95H200"/><g className="lm-place"><circle cx="150" cy="42" r="13"/><rect x="138" y="84" width="24" height="22"/><path d="M192 88h22v14h-22z"/></g><path className="lm-north" d="M86 60l8-24 8 24-8-6z"/></g>
      {[[150, 42, t('парк', 'саябақ')], [150, 95, t('школа', 'мектеп')], [203, 95, t('мост', 'көпір')], [94, 74, t('С', 'С')]].map(([x, y, name]) => { const a = turn * Math.PI / 180, dx = x - 150, dy = y - 95; return <text key={name} x={150 + dx * Math.cos(a) - dy * Math.sin(a)} y={95 + dx * Math.sin(a) + dy * Math.cos(a) + 26} textAnchor="middle">{name}</text>; })}</Figure>
    <Slider id="turn" label={t('Поворот листа', 'Парақты бұру')} value={turn} unit="°" min={0} max={315} step={45} onChange={setTurn} f={f}/><Say>{t('Верх листа сейчас', 'Парақтың жоғарғы жағы қазір')}: {sides[(8 - turn / 45) % 8]}.</Say></>;
}
function Contours({ t, f }) {
  const [level, setLevel] = useState(20), rows = [0, 1, 2, 3, 4], ring = i => ({ cx: 150 + 14 * i, rx: 120 - 22 * i, ry: 52 - 10 * i });
  return <><p>{t('Подними воду и посмотри, где берег отступает быстрее. Там склон пологий.', 'Суды көтеріп, жаға қай жақта тезірек шегінетінін көр. Ол жерде беткей жайпақ.')}</p>
    <Figure label={t('Холм сверху и сбоку', 'Төбенің үстінен және бүйірінен көрінісі')} box="0 0 300 200"><rect className={level ? 'lm-water' : 'lm-land'} x="10" y="6" width="280" height="112" rx="8"/>{rows.map(i => <ellipse key={i} className="lm-ring" data-land={(i + 1) * 10 >= level || undefined} {...ring(i)} cy="62"/>)}
      {rows.map(i => <text key={i} x={ring(i).cx - ring(i).rx + 4} y="65">{(i + 1) * 10}</text>)}<path className="lm-hill" d={`M30 190 ${rows.map(i => `L${30 + 36 * i} ${190 - (i + 1) * 10}`).join(' ')} L212 132 ${[...rows].reverse().map(i => `L${270 - 8 * i} ${190 - (i + 1) * 10}`).join(' ')} L270 190Z`}/>{level > 0 && <path className="lm-level" d={`M14 ${190 - level}H286`}/>}</Figure>
    <Slider id="level" label={t('Уровень воды', 'Су деңгейі')} value={level} unit={t('м', 'м')} min={0} max={50} step={10} onChange={setLevel} f={f}/><Say>{t('Справа линии теснее: там круче.', 'Оң жақта сызықтар тығызырақ: онда тігірек.')}</Say></>;
}
function Fair({ t, f }) {
  const [count, setCount] = useState(30), money = profit(count, 300, 150, 6000), zero = breakEven(300, 150, 6000);
  return <><p>{t('Коробка обходится в 150 ₸ и стоит 300 ₸, стол 6000 ₸. Найди продажу, на которой ты вышел в ноль.', 'Бір қорап 150 ₸-ге түсіп, 300 ₸-ге сатылады, үстел 6000 ₸. Шығынды жабатын сатылымды тап.')}</p>
    <Slider id="count" label={t('Продано коробок', 'Сатылған қорап')} value={count} unit="" min={0} max={100} onChange={setCount} f={f}/>
    <Bars f={f} unit="₸" most={30000} rows={[[t('Получили', 'Түсті'), count * 300], [t('Потратили', 'Жұмсалды'), count * 150 + 6000]]}/><Say tone={money < 0 ? 'no' : 'ok'}>{money < 0 ? t('Убыток', 'Шығын') : money ? t('Прибыль', 'Пайда') : t('Ровно ноль', 'Дәл нөл')}{money ? <>: {f(Math.abs(money))} ₸</> : null}. {count < zero && <>{t('До нуля ещё', 'Нөлге дейін тағы')} {zero - count}.</>}</Say></>;
}
function Packs({ t, f }) {
  const [eaten, setEaten] = useState(100), small = perHundred(900, 300), big = perHundred(1400, 500 * eaten / 100);
  return <><p>{t('Маленькая: 300 г за 900 ₸. Большая: 500 г за 1400 ₸. Сколько от большой ты успеешь съесть?', 'Кішісі: 300 г, 900 ₸. Үлкені: 500 г, 1400 ₸. Үлкенінің қаншасын жеп үлгересің?')}</p><Slider id="eaten" label={t('Съедено из большой', 'Үлкенінен желінгені')} value={eaten} unit="%" min={30} max={100} step={5} onChange={setEaten} f={f}/>
    <Bars f={f} unit="₸" most={950} rows={[[t('Маленькая, за 100 г', 'Кішісі, 100 г үшін'), small, small <= big ? 'ok' : undefined], [t('Большая, за съеденные 100 г', 'Үлкені, желінген 100 г үшін'), big, big < small ? 'ok' : undefined]]}/></>;
}
function Saving({ t, f }) {
  const [weeks, setWeeks] = useState(12), [missed, setMissed] = useState(0), step = 60000 / (weeks - missed);
  return <><p>{t('Цель 60 000 ₸. Пропусти пару недель и посмотри, что станет с шагом.', 'Мақсат 60 000 ₸. Бірер аптаны өткізіп жіберіп, қадам қалай өзгеретінін көр.')}</p><Slider id="weeks" label={t('Недель до цели', 'Мақсатқа дейінгі апта')} value={weeks} unit="" min={8} max={30} onChange={setWeeks} f={f}/><Slider id="missed" label={t('Пропущено', 'Өткізілген')} value={missed} unit="" min={0} max={6} onChange={setMissed} f={f}/>
    <Say>60 000 ÷ {weeks - missed} = <b>{f(step, 0)} ₸</b> {t('в каждую оставшуюся неделю.', 'қалған әр аптада.')}</Say></>;
}
const Beaker = ({ t, water, dots, crystals = 0 }) => { const h = Math.max(2, water / 400 * 100); return <Figure label={t('Стакан с раствором', 'Ерітіндісі бар стакан')} box="0 0 300 140"><rect className="lm-water" x="100" y={126 - h} width="100" height={h}/>{Array.from({ length: Math.round(dots) }, (_, i) => <circle key={i} className="lm-salt" cx={106 + i * 37 % 88} cy={122 - i * 53 % Math.max(4, h - 6)} r="2"/>)}{Array.from({ length: Math.round(crystals) }, (_, i) => <rect key={i} className="lm-crystal" x={104 + i * 9} y="119" width="7" height="7"/>)}<path className="em-wire" d="M98 14V128H202V14"/></Figure>; };
function Salt({ t, f }) {
  const [salt, setSalt] = useState(10), [water, setWater] = useState(190);
  return <><p>{t('Соли столько же, воды вдвое больше. Предскажи долю, потом проверь.', 'Тұз сол мөлшерде, су екі есе көп. Үлесті болжап, кейін тексер.')}</p><Beaker t={t} water={water} dots={salt}/><Slider id="salt" label={t('Соль', 'Тұз')} value={salt} unit={t('г', 'г')} min={0} max={40} step={2} onChange={setSalt} f={f}/><Slider id="water" label={t('Вода', 'Су')} value={water} unit={t('г', 'г')} min={110} max={390} step={10} onChange={setWater} f={f}/>
    <Say>{salt} ÷ ({salt} + {water}) = <b>{f(strength(salt, water), 1)}%</b></Say></>;
}
function Drying({ t, f }) {
  const [gone, setGone] = useState(0), water = 190 - gone, solved = Math.min(10, water * .36), left = 10 - solved;
  return <><p>{t('Было 200 г раствора, в нём 10 г соли. Испаряй воду до конца.', '200 г ерітінді болды, ішінде 10 г тұз бар. Суды соңына дейін буландыр.')}</p><Beaker t={t} water={water * 2} dots={solved} crystals={left}/><Slider id="gone" label={t('Испарилось', 'Буланды')} value={gone} unit={t('г', 'г')} min={0} max={190} step={5} onChange={setGone} f={f}/>
    <Say>{water ? <>{t('Доля соли в растворе', 'Ерітіндідегі тұз үлесі')} {f(strength(solved, water), 1)}%. {left > .05 && <>{t('В кристаллах', 'Кристалда')} {f(left, 1)} {t('г', 'г')}.</>}</> : t('Воды нет, осталось 10 г сухой соли.', 'Су жоқ, 10 г құрғақ тұз қалды.')}</Say></>;
}
function Drip({ t, f }) {
  const [drops, setDrops] = useState(1), [hours, setHours] = useState(24), liters = drops * .05 * hours * 3.6;
  return <><p>{t('Капля 0,05 мл. Сколько полуторалитровых бутылок наберётся за ночь? За сутки?', 'Тамшы 0,05 мл. Бір түнде неше бір жарым литрлік бөтелке толады? Ал тәулікте ше?')}</p><Slider id="drops" label={t('Капель в секунду', 'Секундына тамшы')} value={drops} unit="" min={1} max={5} onChange={setDrops} f={f}/><Slider id="hours" label={t('Время', 'Уақыт')} value={hours} unit={t('ч', 'сағ')} min={1} max={24} onChange={setHours} f={f}/>
    <Say><b>{f(liters, 2)} {t('л', 'л')}</b>, {t('это бутылок', 'бұл бөтелке')}: {f(liters / 1.5, 1)}.</Say></>;
}

function Poster({ t }) {
  const [big, setBig] = useState('all'), [blur, setBlur] = useState(false), size = id => big === 'all' ? 26 : big === id ? 34 : 14;
  return <><p>{t('Прищурься кнопкой и назови, что осталось видно.', 'Батырмамен көзді сығырайтып, не көрініп қалғанын айт.')}</p><Pick label={t('Что крупнее', 'Не үлкенірек')} value={big} onChange={setBig} items={[['all', t('Всё крупно', 'Бәрі үлкен')], ['name', t('Название', 'Атауы')], ['when', t('Время', 'Уақыты')]]}/>
    <div className="lm-poster" data-blur={blur || undefined}><b style={{ fontSize: size('name') }}>{t('Весенний концерт', 'Көктемгі концерт')}</b><b style={{ fontSize: size('when') }}>{t('пятница, 18:00', 'жұма, 18:00')}</b><b style={{ fontSize: size('where') }}>{t('актовый зал', 'мәжіліс залы')}</b></div>
    <div className="em-switch"><button type="button" aria-pressed={blur} onClick={() => setBlur(!blur)}>{t('Прищуриться', 'Көзді сығырайту')}</button></div><Say tone={big === 'all' ? 'no' : 'ok'}>{big === 'all' ? t('Три пятна одного размера: начать не с чего.', 'Бір өлшемді үш дақ: неден бастау белгісіз.') : t('Одно пятно крупнее: с него и начнут.', 'Бір дақ үлкенірек: содан бастайды.')}</Say></>;
}
function Near({ t, f }) {
  const [gap, setGap] = useState(20), other = 40 - gap, state = Math.abs(gap - other) < 12 ? 'none' : gap < other ? 'top' : 'low';
  return <><p>{t('Подвинь подпись. Когда становится ясно, к какому снимку она относится?', 'Жазуды жылжыт. Оның қай суретке қатысты екені қашан анық болады?')}</p>
    <Figure label={t('Два снимка и подпись между ними', 'Екі сурет және олардың арасындағы жазу')} box="0 0 300 200"><rect className="lm-photo" x="80" y="8" width="140" height="62" rx="4"/><path className="lm-hill" d="M80 70l40-34 26 20 30-30 44 44z"/><rect className="lm-photo" x="80" y="130" width="140" height="62" rx="4"/><circle className="lm-sun" cx="150" cy="161" r="18"/><text x="150" y={70 + gap + 15} textAnchor="middle">{t('Летний день', 'Жазғы күн')}</text></Figure>
    <Slider id="gap" label={t('Отступ сверху', 'Жоғарғы аралық')} value={gap} unit="" min={2} max={38} step={2} onChange={setGap} f={f}/><Say tone={state === 'none' ? 'no' : 'ok'}>{state === 'none' ? t('Непонятно, чья это подпись.', 'Бұл жазу кімдікі екені белгісіз.') : state === 'top' ? t('Подпись к верхнему снимку.', 'Жоғарғы суреттің жазуы.') : t('Подпись к нижнему снимку.', 'Төменгі суреттің жазуы.')}</Say></>;
}
function Signals({ t }) {
  const [grey, setGrey] = useState(false), [marks, setMarks] = useState(false), rows = [['12 × 3 = 36', true], ['7 × 8 = 54', false], ['9 × 6 = 54', true], ['4 × 7 = 32', false]];
  return <><p>{t('Убери цвет и попробуй найти ошибки. Потом добавь знаки.', 'Түсті алып тастап, қателерді тауып көр. Кейін белгілерді қос.')}</p><ul className="lm-signals" data-grey={grey || undefined}>{rows.map(([text, right]) => <li key={text} data-right={right}>{marks && <b>{right ? '✓' : '✗'}</b>}{text}</li>)}</ul>
    <div className="em-switch"><button type="button" aria-pressed={grey} onClick={() => setGrey(!grey)}>{t('Без цвета', 'Түссіз')}</button><button type="button" aria-pressed={marks} onClick={() => setMarks(!marks)}>{t('Знаки ✓ и ✗', '✓ және ✗ белгілері')}</button></div><Say tone={grey && !marks ? 'no' : 'ok'}>{grey && !marks ? t('Верные и неверные теперь одинаковы.', 'Дұрысы мен қатесі енді бірдей.') : t('Различие видно.', 'Айырмасы көрінеді.')}</Say></>;
}
function Kinds({ t, f }) {
  const [kind, setKind] = useState('pie'), data = [22, 19, 18, 16, 14, 11], x = i => 40 + i * 44; let turn = -Math.PI / 2;
  const slices = data.map(v => { const a = turn, b = turn += v / 100 * 2 * Math.PI; return `M150 75L${150 + 62 * Math.cos(a)} ${75 + 62 * Math.sin(a)}A62 62 0 0 1 ${150 + 62 * Math.cos(b)} ${75 + 62 * Math.sin(b)}Z`; });
  return <><p>{t('Шесть кружков, доли в процентах. На каком рисунке быстрее видно, какой третий по величине?', 'Алты үйірме, үлестері пайызбен. Үшінші орындағысы қай суретте тезірек көрінеді?')}</p><Pick label={t('Вид графика', 'График түрі')} value={kind} onChange={setKind} items={[['pie', t('Круг', 'Дөңгелек')], ['bars', t('Столбики', 'Бағандар')], ['line', t('Линия', 'Сызық')]]}/>
    <Figure label={t('Доли шести кружков', 'Алты үйірменің үлестері')}>{kind === 'pie' ? slices.map((d, i) => <path key={i} className="lm-slice" style={{ '--i': i }} d={d}/>) : <><path className="em-axis" d="M20 130H280"/>{kind === 'bars' ? data.map((v, i) => <g key={i}><rect className="lm-bar" x={x(i) - 14} y={130 - v * 4.6} width="28" height={v * 4.6}/><text x={x(i)} y={124 - v * 4.6} textAnchor="middle">{f(v)}</text></g>) : <><path className="em-line" d={'M' + data.map((v, i) => `${x(i)} ${130 - v * 4.6}`).join('L')}/>{data.map((v, i) => <circle key={i} className="em-dot" cx={x(i)} cy={130 - v * 4.6} r="4"/>)}</>}</>}</Figure>
    <Say tone={kind === 'bars' ? 'ok' : 'no'}>{kind === 'pie' ? t('19 и 18 процентов на глаз не различить.', '19 бен 18 пайызды көзбен ажырату мүмкін емес.') : kind === 'bars' ? t('Длины сравнить легко.', 'Ұзындықтарды салыстыру оңай.') : t('Линия обещает переход между кружками, а его нет.', 'Сызық үйірмелер арасында өту бар деп көрсетеді, ал ол жоқ.')}</Say></>;
}
function Column({ t, f }) {
  const [chars, setChars] = useState(120), state = chars < 40 ? 'short' : chars > 80 ? 'long' : 'ok';
  return <><p>{t('Найди ширину, при которой глаз не теряет строку и не прыгает слишком часто.', 'Көз жолдан жаңылмайтын әрі тым жиі секірмейтін енді тап.')}</p><div className="lm-column"><p style={{ '--chars': chars }}>{t('Снежный барс живёт высоко в горах. Длинный хвост помогает ему держать равновесие на скалах, а в мороз барс укрывает им нос. Лапы у него широкие, поэтому по глубокому снегу он идёт как на снегоступах. Рычать, как лев, он не умеет.', 'Қар барысы биік тауларда тіршілік етеді. Ұзын құйрығы жартаста тепе-теңдік сақтауға көмектеседі, ал аязда барыс онымен тұмсығын жауып алады. Табандары жалпақ, сондықтан қалың қарда қаршаңғымен жүргендей қозғалады. Ол арыстандай ақыра алмайды.')}</p></div>
    <Slider id="chars" label={t('Знаков в строке', 'Жолдағы таңба')} value={chars} unit="" min={20} max={140} step={5} onChange={setChars} f={f}/><Say tone={state === 'ok' ? 'ok' : 'no'}>{state === 'ok' ? t('Удобная длина.', 'Ыңғайлы ұзындық.') : state === 'long' ? t('Длинно: легко сбиться при возврате.', 'Ұзын: қайтқанда жаңылу оңай.') : t('Коротко: фразы рвутся.', 'Қысқа: сөйлемдер үзіледі.')}</Say></>;
}
function Years({ t, f }) {
  const [a, setA] = useState(44), [b, setB] = useState(14);
  return <><p>{t('Поставь 1 год до н. э. и 1 год н. э. Сколько лет между ними?', 'Б. з. д. 1 жыл мен б. з. 1 жылын қой. Олардың арасында неше жыл бар?')}</p>
    <Figure label={t('Лента времени', 'Уақыт таспасы')} box="0 0 300 84"><path className="em-axis" d="M10 46H290"/><path className="em-cut" d="M150 30V62"/><path className="lm-span" d={`M${150 - a * 1.35} 46H${150 + b * 1.35}`}/><circle className="em-dot" cx={150 - a * 1.35} cy="46" r="6"/><circle className="em-dot" cx={150 + b * 1.35} cy="46" r="6"/><text x="80" y="20" textAnchor="middle">{t('до н. э.', 'б. з. д.')}</text><text x="220" y="20" textAnchor="middle">{t('н. э.', 'б. з.')}</text><text x="150" y="78" textAnchor="middle">{t('нулевого года нет', 'нөлінші жыл жоқ')}</text></Figure>
    <Slider id="a" label={t('Год до н. э.', 'Б. з. д. жыл')} value={a} unit="" min={1} max={100} onChange={setA} f={f}/><Slider id="b" label={t('Год н. э.', 'Б. з. жыл')} value={b} unit="" min={1} max={100} onChange={setB} f={f}/><Say>{a} + {b} − 1 = <b>{between(-a, b)}</b></Say></>;
}
function Invented({ t, f }) {
  const [year, setYear] = useState(1890), things = [[1830, t('поезд между городами', 'қалааралық пойыз')], [1839, t('фотография', 'фотография')], [1876, t('телефон', 'телефон')], [1936, t('регулярные телепередачи', 'тұрақты телехабарлар')], [1973, t('звонок с ручного мобильного', 'қол ұялы телефонынан қоңырау')], [1991, t('открытые веб-сайты', 'ашық веб-сайттар')]];
  return <><p>{t('Поставь год на письме и посмотри, о чём автор мог написать.', 'Хаттағы жылды қойып, автор не туралы жаза алатынын көр.')}</p><Slider id="year" label={t('Год письма', 'Хат жылы')} value={year} unit="" min={1820} max={2000} step={5} onChange={setYear} f={v => String(v)}/>
    <ul className="lm-claims">{things.map(([from, name]) => <li key={from} data-standing={year >= from ? 'holds' : 'falls'}><span>{name}</span><b>{year >= from ? t('возможно', 'мүмкін') : <>{t('появится в', 'пайда болады:')} {from}</>}</b></li>)}</ul></>;
}
function Spread({ t, f }) {
  const [k, setK] = useState(1), size = 110 / 5;
  return <><p>{t('Тот же свет ложится на всё большую площадь. Считай клетки.', 'Сол жарық барған сайын үлкен ауданға түседі. Торкөздерді сана.')}</p><Figure label={t('Освещённые клетки на экране', 'Экрандағы жарықталған торкөздер')} box="0 0 300 130"><circle className="lm-sun" cx="26" cy="65" r="12"/><path className="em-axis" d={`M38 65L170 ${65 - k * size / 2}M38 65L170 ${65 + k * size / 2}`}/>{Array.from({ length: k * k }, (_, i) => <rect key={i} className="lm-lit" style={{ '--lit': Math.max(.12, 1 / (k * k)) }} x={176 + i % k * size} y={65 - k * size / 2 + Math.floor(i / k) * size} width={size - 2} height={size - 2}/>)}</Figure>
    <Slider id="k" label={t('Расстояние', 'Қашықтық')} value={k} unit={t('×', '×')} min={1} max={5} onChange={setK} f={f}/><Say>{t('Клеток', 'Торкөз')}: {dimmer(k)}. {t('На каждую приходится', 'Әрқайсысына түседі')}: 1/{dimmer(k)} {t('света.', 'жарық.')}</Say></>;
}
const stops = [[2500, 255, 138, 60], [3500, 255, 180, 107], [5800, 255, 243, 224], [7500, 244, 246, 255], [10000, 207, 220, 255], [20000, 169, 193, 255]];
const glow = k => { const i = Math.max(0, stops.findIndex(s => s[0] >= k) - 1), a = stops[i], b = stops[i + 1], q = (k - a[0]) / (b[0] - a[0]); return `rgb(${[1, 2, 3].map(j => Math.round(a[j] + (b[j] - a[j]) * q)).join(' ')})`; };
function Star({ t, f }) {
  const [k, setK] = useState(5800), nm = peak(k), where = nm > 750 ? t('инфракрасный, глазу не виден', 'инфрақызыл, көзге көрінбейді') : nm > 620 ? t('красный', 'қызыл') : nm > 570 ? t('жёлтый', 'сары') : nm > 495 ? t('зелёный', 'жасыл') : nm > 380 ? t('синий', 'көк') : t('ультрафиолет, глазу не виден', 'ультракүлгін, көзге көрінбейді');
  return <><p>{t('Нагревай звезду от 2500 до 20 000 К.', 'Жұлдызды 2500-ден 20 000 К-ге дейін қыздыр.')}</p><Figure label={t('Звезда выбранной температуры', 'Таңдалған температурадағы жұлдыз')} box="0 0 300 130"><rect className="lm-night" width="300" height="130" rx="6"/><circle cx="150" cy="65" r="44" fill={glow(k)}/></Figure>
    <Slider id="k" label={t('Температура', 'Температура')} value={k} unit="К" min={2500} max={20000} step={100} onChange={setK} f={f}/><Say>{t('Сильнее всего светит на', 'Ең күшті жарқырауы')} {f(nm, 0)} {t('нм', 'нм')}: {where}. {k > 5000 && k < 6500 && t('Все цвета вместе дают почти белый.', 'Барлық түс бірігіп, аққа жуық түс береді.')}</Say></>;
}
function Transit({ t, f }) {
  const [ratio, setRatio] = useState(.2), [at, setAt] = useState(50), drop = dip(ratio), x = 150 + (at - 50) * 2.6, inside = Math.abs(x - 150), r = 46, cover = Math.min(1, Math.max(0, (r + r * ratio - inside) / (2 * r * ratio))), now = drop * cover, y = v => 122 + v * 5.2, w0 = r + r * ratio, w1 = r - r * ratio;
  return <><p>{t('Проведи планету перед звездой, потом увеличь её вдвое. Во сколько раз углубится провал?', 'Планетаны жұлдыздың алдынан өткіз, кейін оны екі есе үлкейт. Төмендеу неше есе тереңдейді?')}</p>
    <Figure label={t('Звезда, планета и кривая яркости', 'Жұлдыз, планета және жарықтық қисығы')} box="0 0 300 180"><rect className="lm-night" width="300" height="108" rx="6"/><circle className="lm-sun" cx="150" cy="54" r={r}/><circle className="lm-planet" cx={x} cy="54" r={r * ratio}/><path className="em-line" d={`M10 ${y(0)}H${150 - w0}L${150 - w1} ${y(drop)}H${150 + w1}L${150 + w0} ${y(0)}H290`}/><circle className="em-dot" cx={x} cy={y(now)} r="5"/></Figure>
    <Slider id="at" label={t('Время', 'Уақыт')} value={at} unit="" min={0} max={100} onChange={setAt} f={f}/><Slider id="ratio" label={t('Радиус планеты к радиусу звезды', 'Планета радиусының жұлдыз радиусына қатынасы')} value={ratio} unit="" min={.05} max={.3} step={.05} onChange={setRatio} f={f}/><Say>{t('Сейчас яркость ниже на', 'Қазір жарықтық төмен:')} {f(now, 2)}%.</Say></>;
}
/** Averages real frames: each has its own noise, the star sits in the same cell. */
function averaged(count) {
  let seed = 7; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647, cells = Array(24 * 10).fill(0);
  for (let i = 0; i < count; i++) for (let c = 0; c < cells.length; c++) cells[c] += (random() + random() + random() - 1.5) * .5 + (c === 24 * 4 + 15 ? .22 : c === 24 * 7 + 6 ? .14 : 0);
  return cells.map(v => v / count);
}
function Stack({ t, f }) {
  const [power, setPower] = useState(0), count = 4 ** power, cells = useMemo(() => averaged(count), [count]);
  return <><p>{t('В кадре две слабые звезды. Сколько снимков нужно, чтобы увидеть обе?', 'Кадрда екі әлсіз жұлдыз бар. Екеуін де көру үшін неше сурет керек?')}</p><Figure label={t('Усреднённый снимок неба', 'Орташаланған аспан суреті')} box="0 0 288 120">{cells.map((v, i) => <rect key={i} x={i % 24 * 12} y={Math.floor(i / 24) * 12} width="12.2" height="12.2" fill={`hsl(212 45% ${Math.min(96, Math.max(4, 24 + v * 260))}%)`}/>)}</Figure>
    <Slider id="power" label={t('Снимков сложено', 'Қосылған сурет')} value={power} unit="" min={0} max={5} onChange={setPower} f={v => f(4 ** v)}/><Say>{t('Шум меньше в', 'Шу аз:')} {f(2 ** power)} {t('раз.', 'есе.').replace('раз.', 2 ** power > 1 && 2 ** power < 5 ? 'раза.' : 'раз.')}</Say></>;
}
const dateOf = (day, lang) => localDate(new Date(Date.UTC(2025, 0, day)), lang);
function Bloom({ t, f, lang }) {
  const [now, setNow] = useState(87), [old, setOld] = useState(99);
  return <><p>{t('Передвинь дату через границу месяца и следи за номером дня.', 'Күнді ай шекарасынан өткізіп, күн нөмірін бақыла.')}</p><Slider id="now" label={t('В этом году', 'Биыл')} value={now} unit="" min={60} max={130} onChange={setNow} f={v => dateOf(v, lang)}/><Slider id="old" label={t('В прошлом году', 'Былтыр')} value={old} unit="" min={60} max={130} onChange={setOld} f={v => dateOf(v, lang)}/>
    <Say>{t('День года', 'Жыл күні')} {now} {t('и', 'және')} {old}. {old === now ? t('Разницы нет.', 'Айырма жоқ.') : <><b>{f(Math.abs(old - now))}</b> {old > now ? t('дн. раньше.', 'күнге ерте.') : t('дн. позже.', 'күнге кеш.')}</>}</Say></>;
}
function Trend({ t, f }) {
  const [a, setA] = useState(5), [b, setB] = useState(9), x = i => 20 + i * 13.7, y = v => 20 + (120 - v) * 4.2, gap = flowering[b] - flowering[a], early = mean(flowering.slice(0, 10)), late = mean(flowering.slice(10));
  return <><p>{t('Выбери два года так, чтобы весна «запаздывала», хотя весь ряд идёт к более ранней.', 'Бүкіл қатар ерте көктемге қарай жүрсе де, көктем «кешіккендей» көрінетін екі жылды таңда.')}</p>
    <Figure label={t('Первый цветок за двадцать лет, учебный ряд', 'Жиырма жылдағы алғашқы гүл, оқу қатары')} box="0 0 300 130"><path className="em-axis" d="M12 124H290"/>{flowering.map((v, i) => <circle key={i} className="em-dot" data-picked={i === a || i === b || undefined} cx={x(i)} cy={y(v)} r={i === a || i === b ? 7 : 4}/>)}<path className="em-cut" d={`M${x(a)} ${y(flowering[a])}L${x(b)} ${y(flowering[b])}`}/></Figure>
    <Slider id="a" label={t('Первый год', 'Бірінші жыл')} value={a + 1} unit="" min={1} max={10} onChange={v => setA(v - 1)} f={f}/><Slider id="b" label={t('Второй год', 'Екінші жыл')} value={b + 1} unit="" min={10} max={20} onChange={v => setB(v - 1)} f={f}/>
    <Say tone={gap > 0 ? 'no' : undefined}>{t('По двум годам', 'Екі жыл бойынша')}: {f(Math.abs(gap))} {gap > 0 ? t('дн. позже', 'күнге кеш') : t('дн. раньше', 'күнге ерте')}. {t('По десяткам лет', 'Ондаған жыл бойынша')}: {f(early - late, 1)} {t('дн. раньше.', 'күнге ерте.')}</Say></>;
}
function Day({ t, f, lang }) {
  const [day, setDay] = useState(20), [city, setCity] = useState(43), h = daylight(day, city);
  return <><p>{t('Пройди год и сравни два города. Где зимний день короче?', 'Жылды өтіп, екі қаланы салыстыр. Қысқы күн қай жерде қысқа?')}</p><Pick label={t('Город', 'Қала')} value={city} onChange={setCity} items={[[43, t('Алматы, 43°', 'Алматы, 43°')], [51, t('Астана, 51°', 'Астана, 51°')]]}/>
    <Figure label={t('Свет и темнота за сутки', 'Тәуліктегі жарық пен қараңғы')} box="0 0 300 64"><rect className="lm-night" x="6" y="12" width="288" height="30" rx="4"/><rect className="lm-day" x={150 - h * 6} y="12" width={h * 12} height="30"/>{[0, 6, 12, 18, 24].map(v => <text key={v} x={Math.min(288, Math.max(12, 6 + v * 12))} y="58" textAnchor="middle">{v}</text>)}</Figure>
    <Slider id="day" label={t('Дата', 'Күні')} value={day} unit="" min={1} max={365} step={7} onChange={setDay} f={v => dateOf(v, lang)}/><Say>{t('День длится', 'Күн ұзақтығы')} <b>{Math.floor(h)} {t('ч', 'сағ')} {Math.floor(h % 1 * 60)} {t('мин', 'мин')}</b>. {t('Так будет в эту дату каждый год.', 'Бұл күні жыл сайын осылай болады.')}</Say></>;
}
function Moon({ t, f }) {
  const [m, setM] = useState(20);
  return <><p>{t('Меняй массу рюкзака и сравни силу, с которой его тянет вниз.', 'Рюкзак массасын өзгертіп, оны төмен тартатын күшті салыстыр.')}</p><Slider id="mass" label={t('Масса, одинаковая везде', 'Масса, барлық жерде бірдей')} value={m} unit={t('кг', 'кг')} min={5} max={100} step={5} onChange={setM} f={f}/>
    <Bars f={f} unit={t('Н', 'Н')} most={980} rows={[[t('На Земле', 'Жерде'), m * 9.8], [t('На Луне', 'Айда'), m * 1.6]]}/><Say>{t('Весы с Земли показали бы на Луне', 'Жердегі таразы Айда көрсетер еді')} {f(m * 1.6 / 9.8, 1)} {t('кг.', 'кг.')}</Say></>;
}
function Braking({ t, f }) {
  const [v, setV] = useState(40), [a, setA] = useState(4), [h, setH] = useState(120), path = v * v / (2 * a), left = h - path;
  return <><p>{t('Выбери высоту включения двигателя. Потом удвой скорость и посмотри, что стало с путём.', 'Қозғалтқышты қосу биіктігін таңда. Сосын жылдамдықты екі есе арттырып, жолдың қалай өзгергенін қара.')}</p>
    <Slider id="fall" label={t('Скорость снижения', 'Төмендеу жылдамдығы')} value={v} unit={t('м/с', 'м/с')} min={10} max={60} step={5} onChange={setV} f={f}/><Slider id="push" label={t('Замедление', 'Баяулау')} value={a} unit={t('м/с²', 'м/с²')} min={2} max={6} onChange={setA} f={f}/><Slider id="start" label={t('Высота включения', 'Қосу биіктігі')} value={h} unit={t('м', 'м')} min={20} max={900} step={10} onChange={setH} f={f}/>
    <Bars f={f} unit={t('м', 'м')} most={900} rows={[[t('Высота', 'Биіктік'), h], [t('Нужно на торможение', 'Тежеуге керек'), path, left >= 0 ? 'ok' : 'no']]}/>
    <Say tone={left >= 0 ? 'ok' : 'no'}>{left >= 0 ? <>{t('Корабль остановится, запас', 'Кеме тоқтайды, артық биіктік:')} {f(left, 1)} {t('м.', 'м.')}</> : <>{t('Не хватит', 'Жетпейтін биіктік:')} {f(-left, 1)} {t('м: корабль ударится о поверхность.', 'м. Кеме Ай бетіне соғылады.')}</>}</Say></>;
}

export const measureModels = {
  'mean-median': Middle, 'chart-axis': Axis, 'who-was-asked': Asked, 'percent-of-what': Twice, 'chance-memory': Coin, 'walk-or-ride': Walk, 'map-compass': Turned, 'contour-lines': Contours,
  'fair-profit': Fair, 'unit-price': Packs, 'saving-goal': Saving, 'salt-share': Salt, 'evaporate-salt': Drying, 'water-count': Drip,
  'first-glance': Poster, 'near-together': Near, 'colour-alone': Signals, 'chart-kind': Kinds, 'line-length': Column, 'year-zero': Years, 'out-of-time': Invented,
  'flux-square': Spread, 'star-colour': Star, 'planet-dip': Transit, 'stack-photos': Stack, 'bloom-shift': Bloom, 'one-year-trend': Trend, 'day-length': Day, 'moon-weight': Moon, 'braking-height': Braking,
};
