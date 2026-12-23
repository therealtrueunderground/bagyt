// The page on a phone in the room. Everything is decided on the phone itself, so a slow network never stops the search.
import { LAMPS, reaches, review, search, useful } from './garland.mjs';

const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const keep = { get: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* private mode */ } } };
let kk = (keep.get('lang') ?? new URLSearchParams(location.search).get('lang')) === 'kk', id = keep.get('id'), state = null, path = [], touched = 0, fixed = false, sent = false, shining = false, lost = 0, at = 0, note = null;
const t = (ru, kaz) => kk ? kaz : ru;

// The wire runs like a snake: left to right, then back.
const buttons = Array.from({ length: LAMPS }, (_, cell) => {
  const row = Math.floor(cell / 4), n = row % 2 ? row * 4 + 4 - cell % 4 : cell + 1, b = document.createElement('button');
  b.type = 'button'; b.dataset.n = n; b.style.setProperty('--n', n); b.innerHTML = `<i></i><span>${n}</span>`; b.addEventListener('click', () => touch(n)); $('row').append(b); return b;
});
const shiver = pattern => { try { navigator.vibrate?.(pattern); } catch { /* not on this phone */ } };

function touch(n) {
  if (!state || state.stage === 'join' || fixed) return;
  const span = search(state.burnt, path); if (span.from === span.to) return;
  touched = n;
  if (!useful(span, n)) note = n >= span.to ? 'after' : 'before';
  else { path.push(n); note = reaches(state.burnt, n) ? 'yes' : 'no'; keep.set('path', JSON.stringify(path)); shiver(note === 'yes' ? 18 : [12, 60, 12]); }
  draw();
}
$('swap').addEventListener('click', () => { fixed = true; shiver([20, 40, 20, 40, 90]); draw(); setTimeout(() => { shining = true; draw(); }, calm ? 100 : 1300); send(); });
for (const b of document.querySelectorAll('[data-feel]')) b.addEventListener('click', async () => { if (!state) return; state.feel = b.dataset.feel; draw(); shiver(20); try { await post('feel', { id, value: b.dataset.feel }); } catch { /* the next press repeats it */ } });
$('lang').addEventListener('click', () => { kk = !kk; keep.set('lang', kk ? 'kk' : 'ru'); draw(); });

const post = (to, value = {}) => fetch(to, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value) });
async function send() {
  if (!fixed || sent) return;
  try { const r = await post('solved', { id, path }); sent = r.ok || r.status === 400; } catch { /* the next question repeats it */ }
}

function draw() {
  const wait = !state || state.stage === 'join', span = state ? search(state.burnt, path) : { from: 1, to: LAMPS }, found = span.from === span.to, last = path.at(-1);
  document.documentElement.lang = kk ? 'kk' : 'ru'; document.title = 'BAĞYT · ' + t('Гирлянда погасла', 'Гирлянда сөніп қалды');
  $('lang').textContent = t('Қаз', 'Рус'); $('lang').setAttribute('aria-label', t('Қазақша', 'По-русски'));
  $('me').textContent = state ? t('Мастер ', 'Шебер ') + state.number : '';
  $('title').textContent = wait ? t('Гирлянда погасла', 'Гирлянда сөніп қалды') : t('Твой участок погас', 'Сенің бөлігің сөніп қалды');
  $('task').textContent = wait ? t('Начнём вместе, по сигналу с экрана.', 'Экрандағы белгімен бірге бастаймыз.') : t('Перегорела одна лампочка из 16. Нажми на любую: тестер покажет, доходит ли до неё ток.', '16 шамның біреуі күйіп кеткен. Кез келгенін бас: тестер оған ток жететінін көрсетеді.');
  for (const b of buttons) {
    const n = Number(b.dataset.n); b.dataset.state = found && n === span.from ? 'found' : n < span.from ? 'whole' : n > span.to ? 'out' : 'open';
    b.toggleAttribute('data-touched', n === touched && !found); b.setAttribute('aria-label', t('Лампочка ', 'Шам ') + n + ({ whole: t(', целая', ', бүтін'), found: t(', перегорела', ', күйген'), out: '', open: '' })[b.dataset.state]); b.disabled = wait || fixed;
  }
  $('row').classList.toggle('on', fixed);
  // One cell of the snake is a sixteenth of the wire, plus the short tail at the socket.
  $('live').style.strokeDashoffset = String(1000 - (fixed ? 1000 : span.from > 1 ? 24 + (span.from - 1) * 60 : 14));
  const measured = note === 'yes' || note === 'no'; $('volts').textContent = fixed ? '220 В' : !path.length || !measured ? '– – –' : note === 'yes' ? '220 В' : '0 В';
  const say = fixed ? [t('Горит!', 'Жанды!'), ''] : found ? [t(`Нашёл: лампочка ${span.from}.`, `Таптың: ${span.from}-шам.`), t(`До неё ток есть, после неё нет.`, `Оған дейін ток бар, одан кейін жоқ.`)]
    : note === 'yes' ? [t('Ток есть.', 'Ток бар.'), t(`До ${last}-й всё цело. Ищи дальше.`, `${last}-шамға дейін бәрі бүтін. Әрі қарай ізде.`)] : note === 'no' ? [t('Тока нет.', 'Ток жоқ.'), t(`Поломка на ${last}-й или раньше.`, `Ақау ${last}-шамда не одан бұрын.`)]
    : note === 'after' ? [t('Здесь ток точно пропал.', 'Мұнда ток жоғы анық.'), t('Мерь ближе к розетке.', 'Розеткаға жақынырақ өлше.')] : note === 'before' ? [t('Эти уже проверены.', 'Бұлар тексерілген.'), t('Мерь дальше от розетки.', 'Розеткадан алысырақ өлше.')]
    : ['', wait ? t('Тестер готов.', 'Тестер дайын.') : t('С какой начнёшь?', 'Қайсысынан бастайсың?')];
  $('say').replaceChildren(...say[0] ? [Object.assign(document.createElement('b'), { textContent: say[0] })] : [], say[1]);
  $('swap').hidden = !found || fixed; $('swap').textContent = t(`Заменить лампочку ${span.from}`, `${span.from}-шамды ауыстыру`);
  const how = review(path), many = path.length;
  // When the room is lit, every phone shines, also the one that ran out of time.
  $('lamp').hidden = !(fixed && shining || state?.stage === 'light') || state?.stage === 'ask'; $('number').textContent = state?.number ?? '';
  $('up').textContent = state?.stage === 'light' ? t('Подними телефон!', 'Телефоныңды көтер!') : t('Горит!', 'Жанды!');
  $('why').replaceChildren(!fixed ? t(`Перегорела ${state?.burnt}-я. Дели пополам, и всегда хватит четырёх замеров.`, `${state?.burnt}-шам күйіп кеткен. Қақ бөліп ізде, әрқашан төрт өлшеу жетеді.`)
    : how === 'halves' ? t('4 замера. Ты делил пополам: так ищут поломку электрики, программисты и сетевые инженеры.', '4 өлшеу. Сен қақ бөліп іздедің: ақауды электриктер, бағдарламашылар мен желі инженерлері осылай табады.')
    : how === 'luck' ? t(`Замеров: ${many}. Повезло! А если каждый раз делить пополам, всегда хватит четырёх.`, `Өлшеу саны: ${many}. Жолың болды! Ал әр жолы қақ бөлсең, әрқашан төртеуі жетеді.`)
    : t(`Замеров: ${many}. Можно быстрее: дели пополам, и всегда хватит четырёх.`, `Өлшеу саны: ${many}. Тезірек болады: қақ бөліп ізде, әрқашан төртеуі жетеді.`),
  Object.assign(document.createElement('small'), { textContent: t('Дома гирлянду сначала выключи из розетки.', 'Үйде гирлянданы алдымен розеткадан ажырат.') }));
  $('ask').hidden = state?.stage !== 'ask'; $('was').textContent = fixed ? t('Минуту назад ты был электриком.', 'Бір минут бұрын сен электрик болдың.') : t('Сейчас зал работал электриком.', 'Қазір зал электрик болып жұмыс істеді.'); $('yours').textContent = t('Ну как, твоё?', 'Қалай, саған келе ме?');
  const words = { more: t('Хочу ещё', 'Тағы істегім келеді'), fine: t('Нормально', 'Жаман емес'), no: t('Не моё', 'Маған емес') };
  for (const b of document.querySelectorAll('[data-feel]')) { b.textContent = words[b.dataset.feel]; b.setAttribute('aria-pressed', state?.feel === b.dataset.feel); }
  $('thanks').textContent = !state?.feel ? '' : state.feel === 'no' ? t('Это тоже ответ. Теперь ты знаешь его не из теста.', 'Бұл да жауап. Енді оны тесттен емес, тәжірибеден білесің.') : t('Записали. В BAĞYT ждут остальные смены.', 'Жазып қойдық. BAĞYT-та басқа ауысымдар күтіп тұр.');
  $('lost').hidden = lost < 4; $('lost').textContent = t('Нет связи с экраном. Искать можно дальше, подключусь сам.', 'Экранмен байланыс жоқ. Іздей бер, өзім қосыламын.');
  if (state?.solved) sent = true;
}

function forget() { path = []; touched = 0; fixed = sent = shining = false; note = null; keep.set('path', '[]'); }
async function ask() {
  try {
    if (!id) { const r = await post('join'); if (!r.ok) throw new Error(); id = (await r.json()).id; keep.set('id', id); forget(); }
    const r = await fetch('state?id=' + encodeURIComponent(id), { cache: 'no-store' });
    // The program was started again and does not know this phone any more.
    if (r.status === 404) { id = null; keep.set('id', ''); state = null; return ask(); }
    if (!r.ok) throw new Error();
    const next = await r.json();
    if (state && state.round !== next.round) forget();
    if (!state) { // The page was reloaded in the middle of the search.
      try { const old = JSON.parse(keep.get('path') ?? '[]'); if (Array.isArray(old) && old.every(Number.isInteger)) path = old; } catch { /* starts from nothing */ }
      const { from, to } = search(next.burnt, path); if (next.solved && from === to) fixed = shining = sent = true; else if (next.solved) forget();
    }
    if (next.stage === 'work' && state?.stage === 'join') shiver([60, 50, 60]);
    if (next.stage === 'light' && state?.stage !== 'light' && fixed) shining = true;
    state = next; at = performance.now(); lost = 0; void send();
  } catch { lost++; }
  draw(); setTimeout(ask, document.hidden ? 2500 : 800);
}
// The clock and the soft wave of light through the raised phones: at most one slow swell in two and a half seconds.
function tick(now) {
  const left = state?.left == null ? null : Math.max(0, state.left - (now - at)); $('clock').textContent = left == null || fixed ? '' : '0:' + String(Math.min(59, Math.ceil(left / 1000))).padStart(2, '0');
  $('dim').style.opacity = state?.stage === 'light' && !calm ? String(.32 * (.5 + .5 * Math.sin(now / 400 + (state.number % 8) * Math.PI / 4))) : '0';
  requestAnimationFrame(tick);
}
draw(); requestAnimationFrame(tick); void ask();
