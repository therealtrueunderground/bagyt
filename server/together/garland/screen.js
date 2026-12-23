// The big screen. The server says what the room has done, this page turns it into light.
// Keys: → Space PageDown go on, ← goes back, Q makes the code big, A takes the next address, R starts again.
import { LAMPS as COUNT, reaches, review, search, useful } from './garland.mjs';
import { H, LAMPS, W, draw, loadArt, onScreen } from './steppe.js';
import { act, ayaz } from './ayaz.js';

const $ = id => document.getElementById(id), query = new URLSearchParams(location.search), kk = query.get('lang') === 'kk', t = (ru, kaz) => kk ? kaz : ru;
const WIDE = { x: 960, y: 540, z: 1 }, NEAR = { x: 1360, y: 545, z: 1.714 }, stages = ['join', 'work', 'light', 'ask'];
/** The first sixteen notes of Jingle Bells (James Pierpont, 1857): the room plays them lamp by lamp. */
const TUNE = [76, 76, 76, 76, 76, 76, 76, 79, 72, 74, 76, 77, 77, 77, 77, 77];
const REST_OF_TUNE = [[76, 1], [76, 1], [76, .5], [76, .5], [79, 1], [79, 1], [77, 1], [74, 1], [72, 3]];

document.documentElement.lang = kk ? 'kk' : 'ru';
const canvas = document.querySelector('canvas'), g = canvas.getContext('2d', { alpha: false }), start = performance.now(), shift = Number(query.get('t')) || 0, clock = () => (performance.now() - start) / 1000 + shift;
let art = null, state = null, at = 0, address = 0, alone = null, saidHurry = false, ended = false, rung = 0, typed = '';
const light = Array(COUNT).fill(0), wanted = Array(COUNT).fill(0), born = Array(COUNT).fill(-9);
const view = { from: WIDE, to: WIDE, at: -9, over: 1.6 }, scene = { far: 0, happy: 0, windows: 0, numbers: 0, dim: .16, sky: [] }, goal = { far: 0, happy: 0, windows: 0, numbers: 0, dim: .16 };
const man = { cues: [{ at: 0, pose: 'call' }], x: 790, y: 1010, k: .66, flip: true, seen: 1, to: null };

/* ---------- Sound: every lamp rings, voices come from the show that has them. ---------- */
let audio = null, ear = null; const voices = {}, sound = () => { audio ??= new AudioContext(); if (audio.state === 'suspended') void audio.resume(); return audio; };
function bell(note, when = 0, loud = .22) {
  const a = sound(), at = a.currentTime + when, f = 440 * 2 ** ((note - 69) / 12);
  for (const [k, level, long] of [[1, 1, 1.7], [2, .42, 1.1], [3.01, .2, .7], [5.43, .09, .35]]) { const o = a.createOscillator(), v = a.createGain(); o.frequency.value = f * k; v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(loud * level, at + .004); v.gain.exponentialRampToValueAtTime(.0001, at + long); o.connect(v).connect(a.destination); o.start(at); o.stop(at + long); }
}
async function speak(name, words) {
  caption(words); const url = voices[name]; if (!url) return void setTimeout(() => caption(''), 4200);
  try {
    const a = sound(), bytes = await (await fetch(url)).arrayBuffer(), voice = a.createBufferSource(); voice.buffer = await a.decodeAudioData(bytes);
    ear = a.createAnalyser(); ear.fftSize = 1024; voice.connect(ear).connect(a.destination); voice.start(); voice.onended = () => { ear = null; caption(''); };
  } catch { ear = null; setTimeout(() => caption(''), 4200); }
}
const wave = new Float32Array(1024); let mouth = 0;
function talking() { let level = 0; if (ear) { ear.getFloatTimeDomainData(wave); level = Math.sqrt(wave.reduce((s, v) => s + v * v, 0) / wave.length); } const open = Math.min(1, Math.max(0, level * 7 - .08)); mouth += (open - mouth) * (open > mouth ? .55 : .3); return mouth; }

/* ---------- Helpers for the picture. ---------- */
const ease = p => p <= 0 ? 0 : p >= 1 ? 1 : p < .5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
const camera = now => { const p = ease((now - view.at) / view.over), { from, to } = view; return { x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p, z: from.z * (to.z / from.z) ** p }; };
const fly = (to, over = 1.6) => { const now = clock(); Object.assign(view, { from: camera(now), to, at: now, over }); };
const pose = (name, add) => { man.cues = [...man.cues.slice(-3), { at: clock(), pose: name, add }]; };
const caption = words => { if (words) $('say').textContent = words; $('say').toggleAttribute('data-off', !words); };
const show = (...ids) => { for (const id of ['title', 'note', 'code', 'how', 'people', 'clock', 'done', 'tester', 'votes']) $(id).toggleAttribute('data-off', !ids.includes(id)); };
function ring(count) { for (let i = rung, n = 0; i < count; i++, n++) { const when = n * .11; wanted[i] = 1; born[i] = clock() + when; bell(TUNE[i], when); } rung = Math.max(rung, count); }
function code() {
  const list = state?.addresses ?? [], here = list[address % Math.max(1, list.length)]; if (!here) { $('code').textContent = ''; return; }
  const rows = here.code, n = rows.length; if ($('code').dataset.of === here.address) return; $('code').dataset.of = here.address;
  code.size = n; code.path = rows.flatMap((row, y) => row.map((v, x) => v ? `M${x} ${y}h1v1h-1z` : '')).join('');
  $('code').innerHTML = `<svg viewBox="0 0 ${n} ${n}" role="img" shape-rendering="crispEdges"><path fill="#0a1628" d="${code.path}"/></svg>`; $('code').firstChild.setAttribute('aria-label', here.address);
}
/** The same code on a board in his hands, for those who come late. */
const board = () => code.path ? `<g transform="translate(300 616)"><rect x="-148" y="-148" width="296" height="296" rx="16" fill="#fff" stroke="#1b1a33" stroke-width="8"/><path transform="translate(-118 -118) scale(${236 / code.size})" fill="#0a1628" shape-rendering="crispEdges" d="${code.path}"/></g>` : '';

/* ---------- What each stage looks like. ---------- */
const enter = {
  join() {
    wanted.fill(0); rung = 0; ended = saidHurry = false; alone = null; Object.assign(goal, { far: 0, happy: 0, windows: 0, numbers: 0, dim: .16 }); scene.sky = []; fly(WIDE); Object.assign(man, { x: 790, y: 1010, flip: true, board: false }); pose('call');
    show('code', 'how', 'people'); caption('');
  },
  work() {
    fly(NEAR, 1.9); goal.dim = .1; $('code').removeAttribute('data-big');
    if (state.people) { goal.numbers = 0; show('clock', 'done'); void speak('go', t('Минута пошла!', 'Бір минут кетті!')); } else { alone = { burnt: 2 + Math.floor(Math.random() * (COUNT - 2)), path: [], note: null, touched: 0 }; goal.numbers = 1; show('tester'); }
    // Without phones the hall names the lamps, so his hat must not hide the fifteenth.
    Object.assign(man, { x: 2180, y: state.people ? 926 : 984, flip: false, to: 1772, since: clock() + 1.1, board: state.people > 0 }); pose(man.board ? 'hold' : 'wait');
  },
  light() {
    ended = true; fly(WIDE, 1.5); ring(COUNT); Object.assign(goal, { far: 1, happy: 1, windows: 1, numbers: 0, dim: 0 }); Object.assign(man, { x: 790, y: 1010, flip: false, to: null, board: false }); pose('joy');
    const now = clock() + 1.2, colors = ['#ff9a3c', '#5fb0ff', '#ffe3a3', '#ff6f59', '#8fd6a4']; scene.sky = Array.from({ length: 26 }, (_, i) => ({ at: now + i * .55 + (i % 3) * .13, ...i % 3 ? { x: 850 + (i * 97) % 170, y: 110 + (i * 71) % 230, size: 95 + (i * 53) % 75 } : { x: 90 + (i * 151) % 480, y: 590 + (i * 37) % 60, size: 52 + (i * 17) % 26 }, color: colors[i % 5], seed: i + 1 }));
    let when = COUNT * .11 + .25; for (const [note, long] of REST_OF_TUNE) { bell(note, when, .2); bell(note - 12, when, .1); when += long * .3; }
    $('title').textContent = t('Поднимите телефоны!', 'Телефонды көтеріңдер!'); $('note').textContent = t('16\u00a0лампочек, 4\u00a0замера: быстрее всего делить пополам.', '16\u00a0шам, 4\u00a0өлшеу: ең жылдамы қақ бөліп іздеу.');
    if (alone) $('title').textContent = t('Горит!', 'Жанды!'); show('title', 'note'); setTimeout(() => speak('lit', t('Горит! Вот это мастера!', 'Жанды! Міне, шеберлер!')), 700);
  },
  ask() {
    rung = COUNT; wanted.fill(1); Object.assign(goal, { far: 1, happy: 1, windows: 1, numbers: 0, dim: 0 }); fly(WIDE, 1); Object.assign(man, { x: 960, y: 1012, flip: true, to: null, board: false }); pose('ask'); scene.sky = scene.sky.filter(shot => shot.at < clock()); $('title').textContent = t('Ну как, твоё?', 'Қалай, саған келе ме?'); show('title', 'votes'); caption('');
  },
};

function tell() {
  code(); const people = state.people, left = state.left == null ? null : Math.max(0, state.left - (performance.now() - at));
  $('how').replaceChildren(t('Наведи камеру', 'Камераны бағытта')); const here = state.addresses?.[address % Math.max(1, state.addresses.length)]?.address ?? '';
  if (here.startsWith('http://')) $('how').append(Object.assign(document.createElement('small'), { textContent: t('Wi-Fi тот же, что у ноутбука: ', 'Wi-Fi ноутбукпен бір: ') + here.replace(/^https?:\/\/|\/$/g, '') })); if (!here) $('how').textContent = t('Чиним на экране', 'Экранда жөндейміз');
  $('people').innerHTML = `${people}<span>${kk ? 'шебер дайын' : word(people, 'мастер готов', 'мастера готовы', 'мастеров готовы')}</span>`;
  if (left !== null) { const s = Math.ceil(left / 1000); $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('clock').toggleAttribute('data-late', s <= 10); }
  const [first] = state.latest; $('done').innerHTML = `${kk ? `${state.solved} / ${people}` : `${state.solved} из ${people}`}<span>${t('починили свой участок', 'өз бөлігін жөндеді')}<br>${first ? kk ? `${first.number}-шебер: ${first.count} өлшеу` : `Мастер ${first.number}: ${first.count} ${word(first.count, 'замер', 'замера', 'замеров')}` : ''}</span>`;
  const all = Math.max(1, state.feels.more + state.feels.fine + state.feels.no), names = { more: [t('Хочу ещё', 'Тағы істегім келеді'), '#ffc46b'], fine: [t('Нормально', 'Жаман емес'), '#8fc1ff'], no: [t('Не моё', 'Маған емес'), '#ff9b85'] };
  $('votes').innerHTML = Object.entries(names).map(([key, [name, ink]]) => `<div><span>${name}</span><b>${state.feels[key]}</b><i style="--share:${state.feels[key] / all};--ink:${ink}"></i></div>`).join('');
  $('next').textContent = { join: t('Начать', 'Бастау'), work: t('Зажечь всё', 'Бәрін жағу'), light: t('Спросить зал', 'Залдан сұрау'), ask: t('Сначала', 'Басынан') }[state.stage];
  if (alone && state.stage === 'work') solo();
}
const word = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a > 1 && a < 5 && (b < 12 || b > 14) ? few : many; };

/* ---------- Without phones the room names a lamp aloud and the speaker presses it here. ---------- */
function solo() {
  const { burnt, path, note, touched } = alone, span = search(burnt, path), found = span.from === span.to, last = path.at(-1);
  $('volts').textContent = !path.length ? '– – –' : reaches(burnt, last) ? '220 В' : '0 В';
  const say = found ? [t(`Нашли: лампочка ${span.from}!`, `Таптық: ${span.from}-шам!`), t('Нажми на неё, чтобы заменить.', 'Ауыстыру үшін оны бас.')] : note === 'after' ? [t('Здесь тока точно нет', 'Мұнда ток жоғы анық'), t('Мерь левее.', 'Солға қарай өлше.')] : note === 'before' ? [t('Эти уже проверены', 'Бұлар тексерілген'), t('Мерь правее.', 'Оңға қарай өлше.')]
    : !path.length ? [t('С какой начнём?', 'Қайсысынан бастаймыз?'), t('16 лампочек, перегорела одна.', '16 шамның біреуі күйген.')] : reaches(burnt, last) ? [t('Ток доходит', 'Ток жетеді'), t(`Поломка между ${span.from} и ${span.to}.`, `Ақау ${span.from} мен ${span.to} арасында.`)] : [t('Тока нет', 'Ток жоқ'), t(`Поломка между ${span.from} и ${span.to}.`, `Ақау ${span.from} мен ${span.to} арасында.`)];
  $('told').replaceChildren(say[0], Object.assign(document.createElement('small'), { textContent: say[1] }));
  alone.marks = LAMPS.map((_, i) => { const n = i + 1; return found && n === span.from ? 'found' : n < span.from ? 'whole' : n > span.to ? 'out' : n === touched ? 'here' : 'open'; });
}
function touch(n) {
  if (!alone || state?.stage !== 'work' || !(n >= 1 && n <= COUNT)) return; const span = search(alone.burnt, alone.path);
  if (span.from === span.to) { if (n === span.from) { alone.note = review(alone.path); void post('stage', { to: 'light' }); } return; }
  alone.touched = n; if (!useful(span, n)) alone.note = n >= span.to ? 'after' : 'before'; else { alone.path.push(n); alone.note = null; bell(reaches(alone.burnt, n) ? 84 : 48, 0, .16); }
  solo();
}
const nearest = (x, y) => { const box = canvas.getBoundingClientRect(), px = (x - box.left) / box.width * W, py = (y - box.top) / box.height * H, cam = camera(clock()); return LAMPS.map(([lx, ly], i) => { const [sx, sy] = onScreen(cam, lx, ly); return [Math.hypot(sx - px, (sy + 20 - py) * .8), i + 1]; }).sort((a, b) => a[0] - b[0])[0]; };

/* ---------- The link with the server and the person at the laptop. ---------- */
const post = (to, value = {}) => fetch(to, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) }).catch(() => {});
function next() { sound(); if (!state) return true; const i = stages.indexOf(state.stage); if (i === stages.length - 1) return false; void post('stage', { to: stages[i + 1] }); return true; }
function back() { if (!state) return true; const i = stages.indexOf(state.stage); if (!i) return false; void post('stage', { to: stages[i - 1] }); return true; }
function key(event) {
  const k = event.key; if (event.ctrlKey || event.altKey || event.metaKey) return;
  if (/^\d$/.test(k) && alone) { typed = (typed + k).slice(-2); clearTimeout(key.wait); key.wait = setTimeout(() => { touch(Number(typed)); typed = ''; }, typed.length > 1 ? 0 : 700); return; }
  if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(k)) { event.preventDefault(); if (!next() && !framed) void post('again'); } else if (['ArrowLeft', 'PageUp'].includes(k)) { event.preventDefault(); back(); }
  else if (/^[qй]$/i.test(k)) $('code').toggleAttribute('data-big'); else if (/^[aф]$/i.test(k)) { address++; tell(); } else if (/^[rк]$/i.test(k)) void post('again'); else if (/^[fа]$/i.test(k)) void document.documentElement.requestFullscreen?.();
}
const framed = window.parent !== window;
if (!framed) addEventListener('keydown', key);
$('next').addEventListener('click', event => { event.stopPropagation(); if (!next()) void post('again'); });
$('stage').addEventListener('click', event => { sound(); const [far, n] = nearest(event.clientX, event.clientY); if (alone && far < 90) touch(n); });
let hand; addEventListener('pointermove', () => { document.body.toggleAttribute('data-hand', true); clearTimeout(hand); hand = setTimeout(() => document.body.removeAttribute('data-hand'), 1800); });

const line = new EventSource('state');
line.onmessage = event => {
  const before = state; state = JSON.parse(event.data); at = performance.now(); $('lost').hidden = true;
  if (!before || before.stage !== state.stage || before.round !== state.round) { if (state.stage === 'join' || !before) enter.join(); if (state.stage !== 'join') enter[state.stage](); }
  if (state.stage === 'work' && state.people && alone && !alone.path.length) { alone = null; goal.numbers = 0; man.board = true; man.y = 926; pose('hold'); show('clock', 'done'); }
  if (state.stage === 'work' && state.lit > rung) { ring(state.lit); if (state.lit < COUNT) pose('hold', { brow: .5 + state.lit % 2 * .5, up: .6, look: -.7, smile: .5 + state.lit / COUNT * .5, tilt: state.lit % 2 ? -4 : 3 }); }
  tell();
};
line.onerror = () => { $('lost').textContent = t('Нет связи с программой', 'Бағдарламамен байланыс жоқ'); $('lost').hidden = false; };

function frame() {
  const now = clock();
  if (state?.stage === 'work' && !alone && state.left !== null) {
    const left = Math.max(0, state.left - (performance.now() - at)); if (Math.ceil(left / 1000) !== frame.second) { frame.second = Math.ceil(left / 1000); tell(); }
    if (left < 15000 && !saidHurry && rung < COUNT) { saidHurry = true; pose('hold', { brow: 1, up: .5, look: -.6, smile: -.2, tilt: -3 }); void speak('hurry', t('Пятнадцать секунд до Нового года!', 'Жаңа жылға он бес секунд қалды!')); }
    // The minute is over or everything shines: the light comes by itself, nobody has to press anything.
    if (!ended && (left <= 0 || rung >= COUNT)) { ended = true; setTimeout(() => state.stage === 'work' && post('stage', { to: 'light' }), rung >= COUNT ? 2600 : 0); }
  }
  for (const k of Object.keys(goal)) scene[k] += (goal[k] - scene[k]) * (k === 'far' ? .02 : k === 'happy' ? .5 : .07);
  for (let i = 0; i < COUNT; i++) { const age = now - born[i]; light[i] = !wanted[i] ? light[i] * .8 : age < 0 ? light[i] : age < .09 ? .7 : age < .15 ? .2 : 1 + .9 * Math.exp(-(age - .15) * 5); }
  if (man.to !== null && now > man.since) { const step = man.to - man.x; if (Math.abs(step) > 1) man.x += Math.sign(step) * Math.min(Math.abs(step), 5.2); else man.to = null; }
  const cam = camera(now); if (art) draw(g, art, { cam, light, ...scene, marks: alone?.marks, glow: 1 }, now);
  const [x, y] = onScreen(cam, man.x, man.y), k = man.k * cam.z, hop = man.to !== null && now > man.since ? Math.abs(Math.sin(now * 8)) * 12 * k : 0, who = act(man.cues, now, talking());
  $('man').innerHTML = `<ellipse cx="${x}" cy="${y}" rx="${175 * k}" ry="${24 * k}" fill="#0c1a30" opacity=".32"/><g transform="translate(${x} ${y - 892 * k - hop}) scale(${man.flip ? -k : k} ${k}) translate(-300 0)">${ayaz(who, now, man.board ? board() : '')}</g>`;
  requestAnimationFrame(frame);
}
/** For the slide deck this screen may stand in: it hides the picture under a film and shows the code over it. */
window.garland = { next, back, key, voices, clock, veil: on => document.body.toggleAttribute('data-veil', on), only: on => { if (on) show(); else show('code', 'how', 'people'); }, big: on => $('code').toggleAttribute('data-big', on), stage: () => state?.stage, address: () => state?.addresses?.[address % Math.max(1, state.addresses.length)]?.address ?? null, people: () => state?.people ?? 0, again: () => post('again') };
if (query.has('veil')) { window.garland.veil(true); }
await document.fonts.load('800 30px Head'); art = await loadArt(''); requestAnimationFrame(frame); document.body.dataset.ready = '';
