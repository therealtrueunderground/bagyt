// One daily limit for the OpenAI key on this computer: the public server, the local launcher and the
// desktop application (apps/native/src/ai.rs) take from the same count, so together they never pass it.
// A question takes the first free number of the day by creating an empty file with that name. Creating is
// atomic, so two programs cannot take one number. The day changes at 00:00 UTC.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const DAILY = 10;
/** BAGYT_AI_DAILY changes the limit; 0 switches the paid helper off. */
export function dailyLimit(env = process.env) {
  const text = env.BAGYT_AI_DAILY?.trim(); if (!text) return DAILY;
  const count = Number(text);
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('BAGYT_AI_DAILY: нужно целое число.');
  return count;
}
export const countDir = (env = process.env) => join(env.XDG_STATE_HOME || join(homedir(), '.local/state'), 'bagyt', 'ai');

/** Counts before sending: a failed request is counted too, because it may have been paid for. */
export function takeQuestion({ dir = countDir(), limit = dailyLimit(), now = Date.now() } = {}) {
  const day = String(Math.floor(now / 86400000)), today = join(dir, day);
  try {
    mkdirSync(today, { recursive: true });
    for (const old of readdirSync(dir)) if (/^\d+$/.test(old) && Number(old) < Number(day)) rmSync(join(dir, old), { recursive: true, force: true });
  } catch { throw 'storage'; }
  for (let n = 1; n <= limit; n++) {
    try { writeFileSync(join(today, String(n)), '', { flag: 'wx' }); return n; }
    catch (error) { if (error?.code !== 'EEXIST') throw 'storage'; } // No count, no paid question.
  }
  throw 'rate';
}
