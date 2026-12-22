import { evaluate } from './learning-model.mjs';

// What to repeat today. Lives beside lesson progress and never changes it: a forgotten
// answer brings a question back sooner, but does not take a finished lesson away.
export const reviewKey = 'bagyt.review.v1';
export const intervals = Object.freeze([1, 3, 7, 21, 60]);
export const dailyLimit = 5;
const kinds = new Set(['choice', 'numeric', 'multiple', 'match']);
const whole = x => Number.isSafeInteger(x) && x >= 0;

export function createReviewStore(storage, catalog) {
  const tasks = new Map(catalog.flatMap(course => course.modules.flatMap(m => m.lessons.flatMap(lesson =>
    lesson.tasks.filter(task => kinds.has(task.kind) && !task.optional).map(task => [lesson.id + '/' + task.id, { course, lesson, task }])))));
  let failed = false;
  // Every operation starts from the stored copy, so two open tabs do not undo each other.
  function read() {
    const empty = { version: 1, items: {}, days: {} };
    let raw;
    try { raw = storage.getItem(reviewKey); } catch { failed = true; return null; }
    if (raw === null || raw === undefined) return empty;
    try {
      const data = JSON.parse(raw), plain = x => x && typeof x === 'object' && !Array.isArray(x);
      if (data?.version !== 1 || !plain(data.items) || !plain(data.days)) { failed = true; return null; }
      return data;
    } catch { failed = true; return null; }
  }
  function write(data) {
    try { storage.setItem(reviewKey, JSON.stringify(data)); failed = false; return true; } catch { failed = true; return false; }
  }
  const valid = item => item && whole(item.due) && whole(item.step);
  /**
   * Takes in every task that has been answered in a lesson. The lesson itself calls this with
   * a delay of one day; work found later was done at some earlier time and is due at once.
   */
  function collect(progress, today, delay = 0) {
    const data = read();
    if (!data) return false;
    let added = 0;
    for (const [key, { lesson, task }] of tasks) {
      if (valid(data.items[key]) || !progress.lessons[lesson.id]?.tasks[task.id]?.attempts?.length) continue;
      data.items[key] = { due: today + delay, step: 0 }; added++;
    }
    return !added || write(data);
  }
  function question(key, step) {
    const row = tasks.get(key);
    if (!row) return null;
    const versions = [row.task, ...(row.task.variants ?? []).map(v => ({ ...row.task, traps: undefined, ...v }))];
    return { key, lesson: row.lesson, course: row.course, task: versions[(step + 1) % versions.length] };
  }
  function due(today) {
    const data = read();
    if (!data) return [];
    const left = Math.max(0, dailyLimit - (data.days[today]?.reviewed ?? 0));
    return Object.entries(data.items).filter(([key, item]) => tasks.has(key) && valid(item) && item.due <= today)
      .sort(([a, x], [b, y]) => x.due - y.due || x.step - y.step || a.localeCompare(b)).slice(0, left)
      .map(([key, item]) => question(key, item.step));
  }
  const nextDue = today => {
    const list = Object.entries(read()?.items ?? {}).filter(([key, item]) => tasks.has(key) && valid(item) && item.due > today).map(([, item]) => item.due);
    return list.length ? Math.min(...list) : null;
  };
  /** The first answer of the day moves the schedule; a correction afterwards is only practice. */
  function answer({ key, task }, value, today) {
    const status = evaluate(task, value);
    if (status !== 'correct' && status !== 'incorrect') return status;
    const data = read(), item = data?.items[key];
    if (!data || !valid(item) || item.due > today) return status;
    const step = status === 'correct' ? Math.min(item.step + 1, intervals.length - 1) : 0;
    data.items[key] = { step, due: today + intervals[status === 'correct' ? step : 0] };
    const day = data.days[today] ?? {};
    data.days[today] = { ...day, reviewed: (day.reviewed ?? 0) + 1 };
    write(data);
    return status;
  }
  function solveFault(today, result) {
    const data = read();
    if (!data || data.days[today]?.fault) return false;
    data.days[today] = { ...data.days[today], fault: { probes: result.probes, tries: result.tries } };
    // A year of small marks is enough; older days are not shown anywhere.
    for (const day of Object.keys(data.days)) if (+day < today - 366) delete data.days[day];
    return write(data);
  }
  const fault = today => read()?.days[today]?.fault ?? null;
  const week = today => { const days = read()?.days ?? {}; return Array.from({ length: 7 }, (_, i) => ({ day: today - 6 + i, active: Boolean(days[today - 6 + i]) })); };
  return { collect, due, nextDue, answer, solveFault, fault, week, failed: () => failed };
}
