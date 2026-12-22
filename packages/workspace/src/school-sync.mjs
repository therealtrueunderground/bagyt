import { learningKey } from './learning-model.mjs';
import { learningReferenceLimit } from './learning-reference.mjs';
import { reportLimit } from './learning-lab-tracks.mjs';
import { reviewKey } from './learning-review.mjs';

// Keeps lesson progress in the browser and in the account the same. The browser copy stays
// the working one: lessons never wait for the network and go on without it.
export const accountKey = 'bagyt.account.v1';
const kinds = Object.freeze({ learning: learningKey, review: reviewKey });
const stashKey = (owner, kind) => `bagyt.kept.${owner || '-guest'}.${kind}`;
const plain = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const startsWith = (long, short) => short.length <= long.length && short.every((row, i) => same(row, long[i]));
const solved = row => row?.status === 'correct' || row?.status === 'reflected';

function mergeAttempts(local, remote) {
  if (startsWith(local, remote)) return local;
  if (startsWith(remote, local)) return remote;
  const known = new Set(remote.map(row => JSON.stringify(row))), all = [...remote, ...local.filter(row => !known.has(JSON.stringify(row)))];
  const kept = all.slice(-20);
  // A long tail of later tries must not hide that the task was solved.
  if (!kept.some(solved)) { const right = all.findLast(solved); if (right) kept[0] = right; }
  return kept;
}
function mergeTask(local, remote) {
  if (!plain(local)) return remote;
  if (!plain(remote)) return local;
  const a = Array.isArray(local.attempts) ? local.attempts : [], b = Array.isArray(remote.attempts) ? remote.attempts : [];
  const remoteAhead = b.length > a.length && startsWith(b, a);
  return { ...remote, ...local, draft: (remoteAhead ? remote.draft : local.draft) || local.draft || remote.draft || '', attempts: mergeAttempts(a, b) };
}
const union = (local, remote, limit) => {
  if (!Array.isArray(local) || !Array.isArray(remote)) return local ?? remote;
  const known = new Set(remote.map(row => JSON.stringify(row)));
  return [...remote, ...local.filter(row => !known.has(JSON.stringify(row)))].slice(0, limit);
};
const mapBoth = (local, remote, join) => {
  const a = plain(local) ? local : {}, b = plain(remote) ? remote : {};
  return Object.fromEntries([...new Set([...Object.keys(b), ...Object.keys(a)])].map(key => [key, Object.hasOwn(a, key) && Object.hasOwn(b, key) ? join(a[key], b[key]) : a[key] ?? b[key]]));
};
/** Both copies changed. Nothing solved on either side is lost. */
export function mergeProgress(kind, local, remote) {
  if (kind === 'review') return { ...remote, ...local,
    // An answered question always moves to a later day, so the later date is the newer record.
    items: mapBoth(local.items, remote.items, (a, b) => (b?.due ?? -1) > (a?.due ?? -1) ? b : a),
    days: mapBoth(local.days, remote.days, (a, b) => ({ ...b, ...a, ...(a?.reviewed || b?.reviewed ? { reviewed: Math.max(a?.reviewed ?? 0, b?.reviewed ?? 0) } : {}), ...(b?.fault ? { fault: b.fault } : {}) })) };
  return { ...remote, ...local, lastLesson: local.lastLesson ?? remote.lastLesson ?? null,
    lessons: mapBoth(local.lessons, remote.lessons, (a, b) => !plain(a) ? b : !plain(b) ? a : ({ ...b, ...a, tasks: mapBoth(a.tasks, b.tasks, mergeTask),
      ...(a.references || b.references ? { references: union(a.references, b.references, learningReferenceLimit) } : {}) })),
    ...(local.labReports || remote.labReports ? { labReports: mapBoth(local.labReports, remote.labReports, (a, b) => union(a, b, reportLimit)) } : {}) };
}

export function parseProgress(kind, raw) {
  if (typeof raw !== 'string') return null;
  try { const data = JSON.parse(raw); return data?.version === 1 && plain(kind === 'review' ? data.items : data.lessons) ? data : null; } catch { return null; }
}
// Tells whether this browser changed since the last exchange. Not a security check.
export function mark(raw) {
  if (raw === null || raw === undefined) return '';
  let x = 2166136261;
  for (let i = 0; i < raw.length; i++) x = Math.imul(x ^ raw.charCodeAt(i), 16777619);
  return raw.length + ':' + (x >>> 0).toString(36);
}

/** One request to the school service. Rejects with { reason, status, data }. */
export async function call(method, path, body, fetchImpl = globalThis.fetch) {
  let response;
  try {
    response = await fetchImpl(path, { method, credentials: 'same-origin', cache: 'no-store', ...(method === 'GET' ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) }) });
  } catch { throw { reason: 'network', status: 0 }; }
  // A static host answers unknown paths with a page. That is "no service", not an error to show.
  if (!/^application\/json\b/i.test(response.headers.get('content-type') ?? '')) throw { reason: 'absent', status: response.status };
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw { reason: data.error ?? 'server', status: response.status, data };
  return data;
}

/**
 * @param storage localStorage or a stand-in
 * @param request (method, path, body) => Promise
 * @param projects laboratory projects of this browser, see account-projects.ts
 */
export function createSchool({ storage, request = call, projects = null }) {
  let state = { phase: 'off', user: null, classes: [], assignments: [], sync: 'idle', version: 0, recovery: null, refused: [] };
  // An edit made while an exchange runs sets this again, so nothing is taken for saved too early.
  let edited = false, waiting = false;
  const listeners = new Set();
  const set = patch => { state = { ...state, ...patch }; for (const listener of listeners) listener(); };
  const read = key => { try { return storage.getItem(key); } catch { return null; } };
  const write = (key, value) => { if (value === null || value === undefined) storage.removeItem(key); else storage.setItem(key, value); };
  const owner = () => { try { const row = JSON.parse(read(accountKey) ?? 'null'); return plain(row) && typeof row.login === 'string' ? { login: row.login, revs: plain(row.revs) ? row.revs : {}, marks: plain(row.marks) ? row.marks : {} } : null; } catch { return null; } };
  const settle = (login, kind, rev, raw) => { const row = owner(); if (row?.login !== login) return; write(accountKey, JSON.stringify({ login, revs: { ...row.revs, [kind]: rev }, marks: { ...row.marks, [kind]: mark(raw) } })); };
  const accept = data => set({ phase: 'on', user: data.user, classes: data.classes ?? [], assignments: data.assignments ?? [] });

  /** Several people may use one browser: each one's copy is set aside, never mixed or erased. */
  function handOver(login, takeGuest) {
    const before = owner()?.login ?? '';
    if (before === login) return;
    for (const [kind, key] of Object.entries(kinds)) {
      const current = read(key), mine = parseProgress(kind, read(stashKey(login, kind)));
      const guest = takeGuest && !before && login ? parseProgress(kind, current) : null;
      write(stashKey(before, kind), guest ? null : current);
      const next = guest && mine ? mergeProgress(kind, guest, mine) : guest ?? mine;
      write(key, next ? JSON.stringify(next) : null);
      write(stashKey(login, kind), null);
    }
    write(accountKey, login ? JSON.stringify({ login, revs: {}, marks: {} }) : null);
    edited = waiting = false; projects?.handOver(before, login, Boolean(takeGuest) && !before && Boolean(login)); projects?.use(login || null);
    set({ version: state.version + 1, refused: [] });
  }

  async function exchange(kind, remote, login) {
    const key = kinds[kind];
    for (let round = 0; round < 4; round++) {
      // Read, merge and write without a pause, so an answer given meanwhile is not lost.
      const row = owner();
      if (row?.login !== login) return;
      const raw = read(key), local = parseProgress(kind, raw), stored = parseProgress(kind, remote.body);
      if (raw !== null && !local) return; // made by a newer version: leave it alone
      if (remote.body !== null && !stored) return;
      const dirty = mark(raw) !== (row.marks[kind] ?? '');
      const next = !local ? stored : !stored ? local : dirty ? (remote.rev === (row.revs[kind] ?? 0) ? local : mergeProgress(kind, local, stored)) : stored;
      if (!next) return;
      const text = next === local ? raw : JSON.stringify(next);
      if (text !== raw && !same(next, local)) { write(key, text); set({ version: state.version + 1 }); }
      if (same(next, stored)) { settle(login, kind, remote.rev, read(key)); return; }
      const body = read(key);
      try { const { rev } = await request('PUT', '/api/progress', { kind, base: remote.rev, body }); settle(login, kind, rev, body); return; }
      catch (error) { if (error?.reason !== 'conflict') throw error; remote = { rev: error.data.rev, body: error.data.body }; }
    }
  }
  let running = null;
  /** Returns true when everything on this device is also in the account. */
  function sync() {
    if (!state.user) return Promise.resolve(false);
    return running ??= (async () => {
      const login = state.user.login;
      set({ sync: 'busy' });
      try {
        const remote = await request('GET', '/api/progress');
        for (const kind of Object.keys(kinds)) await exchange(kind, remote[kind], login);
        edited = false;
        const labs = projects ? await projects.sync(login, request) : { waiting: [], refused: [] };
        waiting = labs.waiting.length > 0;
        set({ sync: 'done', refused: labs.refused }); return !changed() && !labs.refused.length;
      } catch (error) {
        edited = Boolean(projects);
        if (error?.status === 401) set({ user: null, classes: [], assignments: [], sync: 'idle' });
        else set({ sync: 'failed' });
        return false;
      } finally { running = null; }
    })();
  }
  const changed = () => { const row = owner(); return edited || waiting || Boolean(row) && Object.entries(kinds).some(([kind, key]) => mark(read(key)) !== (row.marks[kind] ?? '')); };

  async function refresh() {
    try {
      const data = await request('GET', '/api/me');
      if (!('user' in data)) { set({ phase: 'off' }); return; }
      if (data.user && owner()?.login !== data.user.login) handOver(data.user.login, false);
      accept(data);
      if (data.user) await sync();
    } catch (error) { if (error?.reason === 'absent') set({ phase: 'off' }); else if (state.phase === 'off' && owner()) set({ phase: 'offline' }); }
  }
  async function enter(path, input, takeGuest) {
    const data = await request('POST', path, input);
    if (takeGuest && !owner()) await projects?.take(data.user.login);
    handOver(data.user.login, takeGuest); set({ recovery: data.recovery ?? null }); accept(data); await sync();
    return state.recovery;
  }
  /** Leaves only after the last answers are saved, unless the learner insists. */
  async function leave(force = false) {
    if (!await sync() && !force && state.user) return false;
    try { await request('POST', '/api/logout'); } catch (error) { if (error?.status !== 401 && !force) throw error; }
    const safe = !changed() && !state.refused.length, login = owner()?.login;
    handOver('', false);
    if (safe && login) { for (const kind of Object.keys(kinds)) write(stashKey(login, kind), null); await projects?.drop(login, false); }
    set({ user: null, classes: [], assignments: [], sync: 'idle' });
    return true;
  }
  async function remove(password) {
    await request('DELETE', '/api/me', { password });
    const login = owner()?.login; handOver('', false);
    if (login) { for (const kind of Object.keys(kinds)) write(stashKey(login, kind), null); await projects?.drop(login, true); }
    set({ user: null, classes: [], assignments: [], sync: 'idle' });
  }
  const act = async (method, path, body) => { const data = await request(method, path, body); if ('user' in data) accept(data); return data; };
  /** Work done before signing in, worth asking about. */
  const guestProjects = async () => owner() || !projects ? 0 : projects.count().catch(() => 0);
  const guestWork = () => { if (owner()) return false; const data = parseProgress('learning', read(learningKey)); return Boolean(data) && Object.values(data.lessons).some(l => Object.values(l?.tasks ?? {}).some(t => t?.attempts?.length)); };

  let started = false;
  function start(page = globalThis.window) {
    if (started) return; started = true;
    void refresh();
    page.setInterval(() => { if (state.user && page.document.visibilityState === 'visible' && page.navigator.onLine !== false && changed()) void sync(); }, 5000);
    let seen = Date.now();
    page.document.addEventListener('visibilitychange', () => {
      if (page.document.visibilityState === 'hidden') { if (state.user && changed()) void sync(); }
      else if (Date.now() - seen > 30000) { seen = Date.now(); void refresh(); }
    });
    page.addEventListener('online', () => void refresh());
    // Somebody signed in or out in another tab: this one must not go on with the previous person's work.
    page.addEventListener('storage', event => { if (event.key !== accountKey) return; projects?.use(owner()?.login ?? null); set({ version: state.version + 1 }); void refresh(); });
  }
  return { start, refresh, sync, changed, guestWork, guestProjects,
    attachProjects: adapter => { projects = adapter; projects.use(owner()?.login ?? null); }, projectEdited: () => { edited = true; }, forgetRecovery: () => set({ recovery: null }),
    leave, remove, act, get: request.bind(null, 'GET'),
    register: (input, takeGuest) => enter('/api/register', input, takeGuest), login: (input, takeGuest) => enter('/api/login', input, takeGuest),
    recover: (input, takeGuest) => enter('/api/recover', input, takeGuest), password: input => enter('/api/password', input, false),
    subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); }, snapshot: () => state, owner: () => owner()?.login ?? null };
}
