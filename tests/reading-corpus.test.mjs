import assert from 'node:assert/strict';
import test from 'node:test';
import { loadWarAndPeace } from '../packages/workspace/src/reading-classic.ts';

test('the pinned Russian edition reads from local bundled data', async () => {
  const novel = await loadWarAndPeace();
  assert.equal(novel.format, 'bagyt.reading/1');
  assert.equal(novel.language, 'ru');
  assert.equal(novel.chapters.length, 360);
  const counts = novel.chapters.reduce((acc, c) => {
    const label = c.title.split(' · ')[0];
    acc[label] = (acc[label] ?? 0) + 1;
    return acc;
  }, {});
  assert.deepEqual(Object.values(counts), [65, 98, 95, 74, 28]);
  assert.equal(new Set(novel.chapters.map(c => c.title)).size, 360);
  assert.match(novel.chapters[0].text, /Eh bien, mon prince/);
  assert.ok(novel.chapters.at(-1).text.endsWith('Конец.'));
  assert.ok(novel.chapters.every(chapter => !/\[\d+\]|\bb\d+\.png\b/.test(chapter.text)));
});
