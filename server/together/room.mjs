// One shared task for a room full of phones. Everything lives in memory and ends with the program:
// no accounts, no addresses, no names typed by people.
import { randomUUID } from 'node:crypto';
import { QUEUE, BIG, trayFor, verdict } from '../../packages/workspace/src/home-puzzles.ts';

/** Names are given out, so nothing unexpected can appear on the big screen. */
const names = [
  ['Мотор', 'Мотор'], ['Реле', 'Реле'], ['Датчик', 'Датчик'], ['Компас', 'Компас'], ['Шестерня', 'Тегершік'], ['Пружина', 'Серіппе'], ['Магнит', 'Магнит'], ['Линза', 'Линза'],
  ['Турбина', 'Турбина'], ['Маятник', 'Маятник'], ['Рычаг', 'Иінтірек'], ['Антенна', 'Антенна'], ['Диод', 'Диод'], ['Резистор', 'Резистор'], ['Клапан', 'Клапан'], ['Насос', 'Сорғы'],
  ['Лазер', 'Лазер'], ['Призма', 'Призма'], ['Ротор', 'Ротор'], ['Поршень', 'Поршень'], ['Катушка', 'Орауыш'], ['Транзистор', 'Транзистор'], ['Спутник', 'Жерсерік'], ['Винт', 'Бұранда'],
];
export const limits = { people: 300, pause: 700, show: 25000 };
export class NotNow extends Error { constructor(reason, status = 409) { super(reason); this.reason = reason; this.status = status; } }

export function createRoom({ now = Date.now, later = setTimeout } = {}) {
  let people = new Map(), tries = [], running = null, next = null, round = 1, timer;
  const listeners = new Set(), tell = () => { for (const listener of listeners) listener(); };
  const result = threshold => ({ ...verdict(threshold), threshold, boxes: QUEUE.map(cm => { const tray = trayFor(cm, threshold); return { cm, tray, right: (cm >= BIG) === (tray === 'A') }; }) });
  const show = run => {
    running = run; next = null; clearTimeout(timer);
    // The screen may be closed in the middle of a run: nobody waits forever.
    timer = later(() => finish(run.key), limits.show); timer?.unref?.();
  };
  function finish(key) {
    if (!running || running.key !== key) return;
    const person = people.get(running.id);
    if (person?.waits === key) person.waits = null;
    clearTimeout(timer); running = null;
    if (next) show(next);
    tell();
  }
  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    join() {
      if (people.size >= limits.people) throw new NotNow('full');
      const id = randomUUID(), [ru, kk] = names[people.size % names.length], turn = Math.floor(people.size / names.length), tail = turn ? ' ' + (turn + 1) : '';
      people.set(id, { name: { ru: ru + tail, kk: kk + tail }, last: null, at: -Infinity, count: 0, waits: null, solved: false });
      tell(); return { id };
    },
    attempt(id, threshold) {
      const person = people.get(id); if (!person) throw new NotNow('unknown', 404);
      if (!Number.isInteger(threshold) || threshold < 20 || threshold > 80 || threshold % 5) throw new NotNow('threshold', 400);
      if (person.waits || now() - person.at < limits.pause) throw new NotNow('wait', 429);
      const last = result(threshold), key = randomUUID(), run = { key, id, name: person.name, threshold };
      Object.assign(person, { last, at: now(), count: person.count + 1, solved: person.solved || last.hint === null });
      tries.push(run);
      // One run at a time is shown to everybody and one more may wait; the rest see theirs on the phone.
      if (!running) { person.waits = key; show(run); } else if (!next) { person.waits = key; next = run; }
      tell();
    },
    finish,
    again() { people = new Map([...people].map(([id, p]) => [id, { ...p, last: null, count: 0, waits: null, solved: false }])); tries = []; running = next = null; round++; clearTimeout(timer); tell(); },
    phone(id) {
      const person = people.get(id); if (!person) return null;
      const { name, last, waits, solved, count } = person;
      return { round, name, solved, count, place: !waits ? 'own' : running?.key === waits ? 'screen' : 'next', last: waits ? null : last };
    },
    screen: () => ({
      round, people: people.size, tries: Object.entries(tries.filter(run => run.key !== running?.key && run.key !== next?.key).map(run => run.threshold).reduce((all, t) => ({ ...all, [t]: (all[t] ?? 0) + 1 }), {})).map(([threshold, count]) => ({ threshold: +threshold, count, right: verdict(+threshold).hint === null })),
      // A result must not be announced before the line itself has shown it.
      solved: [...people.values()].filter(p => p.solved && !p.waits).map(p => p.name), running: running && { key: running.key, name: running.name, threshold: running.threshold },
    }),
  };
}
