// Platform-agnostic learning state for BAĞYT. No DOM, telemetry, or network.
export const MODES = Object.freeze(['simple', 'advanced']);
export const locales = Object.freeze(['ru', 'kk']);
export const message = (ru, kk) => Object.freeze({ ru, kk });
export const textFor = (value, locale) => value[locale === 'kk' ? 'kk' : 'ru'];

const unitKey = (value) => value.normalize('NFKC').toLowerCase().replace(/\s+/gu, '');
const tokens = (value) => value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
export function evaluate(task, response, practice = undefined) {
  const answer = typeof response === 'string' ? response.trim().slice(0, 4000) : '';
  if (task.kind === 'practice') {
    const matches = practice && practice.target === task.target && practice.result === task.expected;
    return matches ? 'correct' : practice?.target === task.target ? 'incorrect' : 'incomplete';
  }
  if (!answer) return 'incomplete';
  if (task.kind === 'choice') return task.options.some(({ id }) => id === answer) ? (answer === task.expected ? 'correct' : 'incorrect') : 'format';
  if (task.kind === 'numeric') {
    const m = /^([+\-−]?(?:\d+(?:[.,]\d+)?|[.,]\d+))\s*(\p{L}[\p{L}\p{N}²³^]*)$/u.exec(answer);
    if (!m) return 'format';
    const scale = task.units.find(([id]) => unitKey(id) === unitKey(m[2]))?.[1];
    if (typeof scale !== 'number') return 'unit';
    const result = Number(m[1].replace(',', '.').replace('−','-')) * scale;
    return Number.isFinite(result) && Math.abs(result - task.expected) <= task.tolerance + Number.EPSILON * Math.max(1, Math.abs(task.expected)) ? 'correct' : 'incorrect';
  }
  // Open writing isn't a string-match quiz. Offer a formative checklist and
  // allow the learner to self-assess; never represent this as AI grading.
  if (task.kind === 'open') return tokens(answer).length >= 4 ? 'review' : 'expand';
  return 'format';
}

export const learningKey = 'bagyt.learning.progress.v1';
const empty = () => ({ version: 1, lastLesson: null, lessons: {} });
export function createLearningStore(storage, catalog) {
  const known = new Map(catalog.flatMap(c => c.modules.flatMap(m => m.lessons)).map(l => [l.id, l]));
  const validStatuses = ['correct','incorrect','format','unit','review','expand','incomplete','reflected'];
  const safeText = (x) => typeof x === 'string' ? x.slice(0, 4000) : '';
  let persistenceFailed = false;
  function read() {
    try {
      const raw = storage.getItem(learningKey);
      if (!raw) return empty();
      const data = JSON.parse(raw);
      if (!data || data.version !== 1 || typeof data.lessons !== 'object' || data.lessons === null) return empty();
      const clean = empty();
      if (known.has(data.lastLesson)) clean.lastLesson = data.lastLesson;
      for (const [id, lesson] of known) {
        if (!Object.hasOwn(data.lessons, id)) continue;
        const old = data.lessons[id];
        if (!old || typeof old !== 'object' || typeof old.tasks !== 'object' || old.tasks === null) continue;
        clean.lessons[id] = { tasks: {} };
        for (const task of lesson.tasks) {
          if (!Object.hasOwn(old.tasks, task.id)) continue;
          const t = old.tasks[task.id];
          if (!t || typeof t !== 'object') continue;
          clean.lessons[id].tasks[task.id] = { draft: safeText(t.draft), attempts: Array.isArray(t.attempts) ? t.attempts.slice(-20).filter(a => a && validStatuses.includes(a.status)).map(a => ({value:safeText(a.value), status:a.status})) : [] };
        }
      }
      return clean;
    } catch { persistenceFailed = true; return empty(); }
  }
  let state = read();
  function save() {
    try { storage.setItem(learningKey, JSON.stringify(state)); persistenceFailed = false; } catch { persistenceFailed = true; }
  }
  function visit(id) {
    if (!known.has(id)) return false;
    state.lastLesson = id; save(); return true;
  }
  function stateFor(id, taskId) {
    const lesson = known.get(id);
    const task = lesson?.tasks.find(t => t.id === taskId);
    if (!task) throw new RangeError('Unknown lesson task');
    const entry = state.lessons[id] ??= { tasks: {} };
    return [task, entry.tasks[taskId] ??= { draft: '', attempts: [] }];
  }
  function draft(id, taskId, value) { stateFor(id, taskId)[1].draft = safeText(value); save(); }
  function attempt(id, taskId, value, evidence) {
    const [task, s] = stateFor(id, taskId);
    s.draft = safeText(value);
    const status = evaluate(task, s.draft, evidence);
    if (status !== 'incomplete') s.attempts = [...s.attempts.slice(-19), {value:s.draft,status}];
    save(); return status;
  }
  function reflect(id, taskId) {
    const [task, s] = stateFor(id, taskId);
    const last = s.attempts.at(-1);
    if (task.kind !== 'open' || last?.status !== 'review' || last.value !== s.draft) return false;
    s.attempts = [...s.attempts.slice(-19), {value:s.draft,status:'reflected'}]; save(); return true;
  }
  function summary(id) {
    const lesson = known.get(id);
    if (!lesson) return null;
    const tasks = state.lessons[id]?.tasks ?? {};
    const done = lesson.tasks.filter(t => tasks[t.id]?.attempts.some(a => a.status === 'correct' || a.status === 'reflected')).length;
    return { done, total: lesson.tasks.length, completed: done === lesson.tasks.length };
  }
  return { visit, draft, attempt, reflect, summary, persistenceFailed: () => persistenceFailed, snapshot: () => structuredClone(state) };
}

export function videoUrls({ youtubeId, start, end }, locale = 'ru') {
  if (!/^[\w-]{11}$/.test(youtubeId) || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start) throw new RangeError('Invalid approved clip');
  const u = new URL(`https://www.youtube-nocookie.com/embed/${youtubeId}`);
  u.search = new URLSearchParams({ start: String(start), end: String(end), controls:'1', fs:'1', playsinline:'1', cc_load_policy:'1', rel:'0', hl: locale === 'kk' ? 'kk' : 'ru' }).toString();
  const w = new URL('https://www.youtube.com/watch');
  w.search = new URLSearchParams({ v: youtubeId, t: `${start}s` }).toString();
  return { embed: u.href, watch: w.href };
}
