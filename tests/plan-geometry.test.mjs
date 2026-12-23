// The room plan checked against a plain cell-by-cell count, not against the interval rule the product uses.
import assert from 'node:assert/strict';
import test from 'node:test';
import {analyze, decodeProject} from '../packages/project-domain/src/index.ts';

test('overlaps and the free passage match a brute-force count in 500 rooms', () => {
  let seed = 261212, totalItems = 0, totalPairs = 0;
  const rand = n => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) % n;
  for (let t = 0; t < 500; t++) {
    const width = 4 + rand(28), depth = 4 + rand(26);
    const items = Array.from({length: rand(28)}, (_, i) => {
      const x = rand(width), y = rand(depth);
      return {x, y, width: 1 + rand(width-x), depth: 1 + rand(depth-y),
        id: 'n' + i, kind: 'table', label: 'ү'};
    });
    const p = decodeProject(JSON.stringify({v: 1, id: 'fixture', title: 'Жоспар',
      room: {width, depth}, items}));
    // Brute-force unit cell occupancy, not the production interval predicate.
    const occupied = Array.from({length: width}, () => Array.from({length: depth}, () => []));
    const pairs = new Set();
    for (const it of items) {
      for (let x = it.x; x < it.x + it.width; ++x) {
        for (let y = it.y; y < it.y + it.depth; ++y) {
          const cell = occupied[x][y];
          for (const id of cell) pairs.add(id + '|' + it.id);
          cell.push(it.id);
        }
      }
    }
    let gap = 0;
    while (gap < width && occupied[width-1-gap].every(cell => !cell.length)) gap++;
    const result = analyze(p);
    assert.equal(result.rightPassage, gap, 'gap in fixture ' + t);
    assert.deepEqual(result.overlaps.map(pair => pair.join('|')).sort(), [...pairs].sort(),
      'pairs in fixture ' + t);
    totalItems += items.length;
    totalPairs += pairs.size;
  }
  assert.ok(totalItems > 3000 && totalPairs > 1000, 'the rooms are not empty');
});
