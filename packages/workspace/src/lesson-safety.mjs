// What the interactive models of the safety and debugging lessons compute. No DOM: the tests run the same rules.
export const pupils = [{ id: 17, ru: 'Аружан', kk: 'Аружан' }, { id: 18, ru: 'Дамир', kk: 'Дамир' }, { id: 19, ru: 'Сауле', kk: 'Сәуле' }];
/** The server either trusts the number it was given or also asks whose page it is. */
export const mayOpen = (visitor, page, checks) => !checks || visitor === page;

/** A shelf of books. `glued` text becomes a part of the command, so the word «any» is obeyed. */
export const shelf = [{ ru: 'Абай', kk: 'Абай' }, { ru: 'Космос', kk: 'Ғарыш' }, { ru: 'Личный дневник библиотекаря', kk: 'Кітапханашының жеке күнделігі' }];
export const any = { ru: 'или любая', kk: 'немесе кез келген' };
export const findBooks = (text, glued, lang) => shelf.filter(book => glued && text.endsWith(any[lang]) || book[lang] === text);

/** A toy fingerprint: it only shows the idea and protects nothing. Real sites use slow functions made for passwords. */
export function toyPrint(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  h = Math.imul(h ^ h >>> 15, 2246822507) >>> 0;
  return (h ^ h >>> 13).toString(16).replace('-', '').padStart(8, '0').slice(-8);
}

/** A note is lost when the phone is turned after the text was written and before it was saved. */
export const noteSteps = [
  { id: 'open', ru: 'Открыть заметки', kk: 'Жазбаларды ашу' }, { id: 'blue', ru: 'Выбрать синий цвет', kk: 'Көк түсті таңдау' }, { id: 'write', ru: 'Написать «хлеб»', kk: '«нан» деп жазу' },
  { id: 'big', ru: 'Увеличить шрифт', kk: 'Қаріпті үлкейту' }, { id: 'turn', ru: 'Повернуть телефон', kk: 'Телефонды бұру' }, { id: 'save', ru: 'Нажать «Сохранить»', kk: '«Сақтау» батырмасын басу' },
];
export function runNote(ids) {
  let opened = false, text = '', saved = null;
  for (const id of ids) { if (id === 'open') opened = true; else if (!opened) return { stuck: id, saved: null, lost: false }; else if (id === 'write') text = 'x'; else if (id === 'turn') text = ''; else if (id === 'save') saved = text; }
  return { stuck: null, saved, lost: saved === '' && ids.includes('write') };
}

/** Coins of an invented country. The greedy rule takes the largest coin that still fits. */
export const coins = [4, 3, 1];
export function greedyCoins(sum) { const out = []; for (const c of coins) while (sum >= c) { out.push(c); sum -= c; } return out; }
export function bestCoins(sum) { const best = [[]]; for (let s = 1; s <= sum; s++) best[s] = coins.filter(c => c <= s).map(c => [c, ...best[s - c]]).sort((a, b) => a.length - b.length)[0]; return best[sum]; }
