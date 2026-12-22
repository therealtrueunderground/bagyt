import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// A page may contact YouTube only after the learner presses play. A cover image from
// their servers would already tell them who opened which lesson.
test('no picture is requested from another site before the learner asks', () => {
  const root = join(import.meta.dirname, '../src');
  for (const file of readdirSync(root, { recursive: true }).filter(name => /\.(tsx?|jsx|mjs|css)$/.test(name))) {
    const text = readFileSync(join(root, file), 'utf8');
    assert.doesNotMatch(text, /ytimg\.com|url\(\s*['"]?https?:/, file);
    assert.doesNotMatch(text, /<img[^>]+src=["'{`]+https?:/, file);
  }
});
