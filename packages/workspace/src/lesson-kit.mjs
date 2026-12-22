import { message as T } from './learning-model.mjs';

// Shared building blocks of lessons written in code. A numeric task has several sets of
// givens: the first belongs to the lesson, the others return later in the daily review.
export { T };
export const n = x => String(+x.toFixed(4)).replace('.', ',');
export const trap = (value, ru, kk) => ({ value, hint: T(ru, kk) });
export const option = (id, ru, kk, whyRu, whyKk) => ({ id, label: T(ru, kk), ...(whyRu ? { why: T(whyRu, whyKk) } : {}) });
export const numeric = (id, quantity, tolerance, sets, build) => {
  const [first, ...rest] = sets.map(set => build(...set));
  return { id, kind: 'numeric', quantity, tolerance, ...first, variants: rest };
};
export const choice = (id, expected, prompt, options, hint, explanation) => ({ id, kind: 'choice', expected, prompt, options, hint, explanation });
export const multiple = (id, expected, prompt, options, hint, explanation) => ({ id, kind: 'multiple', expected, prompt, options, hint, explanation });
export const match = (id, prompt, pairs, options, hint, explanation) => ({ id, kind: 'match', prompt, pairs: pairs.map(([key, ru, kk, expected]) => ({ id: key, label: T(ru, kk), expected })), options, hint, explanation });
export const open = (id, prompt, hint, explanation) => ({ id, kind: 'open', prompt, hint, explanation });
/** `coach` is a topic and one leading question; the other two hints of Bagyt AI repeat the first task and the rule. */
export const lesson = (id, title, why, goal, theory, tasks, [topic, ru, kk], extra = {}) => ({
  id, title, why, goal, theory, tasks, dataset: { origin: 'classroom' }, sources: [], ...extra,
  coach: { topic, ru: [ru, tasks[0].hint.ru, theory[0].ru], kk: [kk, tasks[0].hint.kk, theory[0].kk] },
});
export const module = (id, ru, kk, ...lessons) => ({ id, name: T(ru, kk), lessons });
/** A short text followed by a question about it. */
export const about = (text, ru, kk) => T(`«${text.ru}» ${ru}`, `«${text.kk}» ${kk}`);
