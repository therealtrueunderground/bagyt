// The dark garland for a room full of phones. Everybody repairs their own stretch, the big screen shows the whole of it.
// Everything lives in memory and ends with the program: no accounts, no addresses, no names typed by people.
import { randomUUID } from 'node:crypto';
import { NotNow } from '../room.mjs';
import { LAMPS, honest } from '../../../packages/workspace/src/garland.mjs';

/** People gather, search for the burnt lamp, hold up their shining phones and say whether they liked the job. */
export const stages = ['join', 'work', 'light', 'ask'];
export const feels = ['more', 'fine', 'no'];
export const limits = { people: 400, minute: 60000 };

export function createGarland({ now = Date.now, random = Math.random } = {}) {
  const people = new Map(), listeners = new Set(), tell = () => { for (const listener of listeners) listener(); };
  let stage = 'join', since = 0, lit = 0, latest = [], round = 1;
  // The first and the last lamp are found by luck too easily.
  const burnt = () => 2 + Math.floor(random() * (LAMPS - 2));
  const count = test => { let n = 0; for (const person of people.values()) if (test(person)) n++; return n; };
  const left = () => stage === 'work' ? Math.max(0, limits.minute - (now() - since)) : null;
  const known = id => { const person = people.get(id); if (!person) throw new NotNow('unknown', 404); return person; };
  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    /** Something outside the room has changed, for example the address for phones. */
    touch: tell,
    join() {
      if (people.size >= limits.people) throw new NotNow('full');
      const id = randomUUID(); people.set(id, { number: people.size + 1, burnt: burnt(), path: null, feel: null });
      tell(); return { id };
    },
    solve(id, path) {
      const person = known(id); if (person.path) return;
      if (stage === 'join') throw new NotNow('early');
      if (!honest(person.burnt, path)) throw new NotNow('path', 400);
      person.path = [...path]; latest = [{ number: person.number, count: path.length }, ...latest].slice(0, 5);
      // Two people of three are enough for the whole garland: somebody always only came to watch. Light never goes back.
      const need = Math.max(1, Math.min(LAMPS, Math.ceil(people.size * .65)));
      lit = Math.max(lit, Math.min(LAMPS, Math.round(LAMPS * count(p => p.path) / need)));
      tell();
    },
    feel(id, value) {
      const person = known(id);
      if (stage !== 'ask') throw new NotNow('early');
      if (!feels.includes(value)) throw new NotNow('feel', 400);
      person.feel = value; tell();
    },
    to(next) {
      if (!stages.includes(next)) throw new NotNow('stage', 400);
      if (next === stage) return;
      if (next === 'work' && stage === 'join') since = now();
      if (next === 'light' || next === 'ask') lit = LAMPS;
      stage = next; tell();
    },
    again() { for (const person of people.values()) Object.assign(person, { burnt: burnt(), path: null, feel: null }); stage = 'join'; lit = 0; latest = []; round++; tell(); },
    phone(id) { const person = people.get(id); return person && { round, stage, left: left(), number: person.number, burnt: person.burnt, solved: person.path !== null, feel: person.feel }; },
    screen: () => ({ round, stage, left: left(), people: people.size, solved: count(p => p.path), lit, latest, feels: Object.fromEntries(feels.map(value => [value, count(p => p.feel === value)])) }),
  };
}
