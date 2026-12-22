// Accounts, saved progress and classes in one SQLite file. No e-mail, no surname, no tracking:
// a learner is a login, a chosen name and the progress that would otherwise stay in one browser.
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { chmodSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const derive = promisify(scrypt);
const cost = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const digest = value => createHash('sha256').update(value).digest();
const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no look-alikes: children type these by hand
const code = length => Array.from({ length }, () => letters[randomInt(letters.length)]).join('');
export const sessionDays = 30, maxBody = 1536 * 1024, kinds = Object.freeze(['learning', 'review']);
export const maxProject = 1024 * 1024;
const limits = { classes: 20, students: 60, assignments: 60, memberships: 10, projects: 200, projectBytes: 60 * 1024 * 1024 };

const migrations = [`
CREATE TABLE users (
  id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('student','teacher')), login TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL, password BLOB NOT NULL, salt BLOB NOT NULL, recovery BLOB NOT NULL, created INTEGER NOT NULL);
CREATE TABLE sessions (token BLOB PRIMARY KEY, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE INDEX sessions_user ON sessions(user);
CREATE TABLE progress (
  user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, kind TEXT NOT NULL CHECK (kind IN ('learning','review')),
  rev INTEGER NOT NULL, body TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (user, kind));
CREATE TABLE classes (id TEXT PRIMARY KEY, teacher TEXT NOT NULL REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL, code TEXT NOT NULL UNIQUE, created INTEGER NOT NULL);
CREATE TABLE members (class TEXT NOT NULL REFERENCES classes ON DELETE CASCADE, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, joined INTEGER NOT NULL, PRIMARY KEY (class, user));
CREATE INDEX members_user ON members(user);
CREATE TABLE assignments (id TEXT PRIMARY KEY, class TEXT NOT NULL REFERENCES classes ON DELETE CASCADE, lesson TEXT NOT NULL, due TEXT, created INTEGER NOT NULL, UNIQUE (class, lesson));
CREATE TABLE ai_use (user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, day TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (user, day));
`, `
CREATE TABLE projects (
  user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, slot TEXT NOT NULL, rev INTEGER NOT NULL, trashed INTEGER NOT NULL,
  body TEXT NOT NULL, size INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (user, slot));
`];

export class Refused extends Error { constructor(reason, status = 400, data) { super(reason); this.reason = reason; this.status = status; this.data = data; } }
const refuse = (reason, status, data) => { throw new Refused(reason, status, data); };
const plain = (value, max) => typeof value === 'string' ? value.normalize('NFKC').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, max) : '';
const cleanLogin = value => { const login = plain(value, 60).toLowerCase(); return /^[\p{L}\p{N}][\p{L}\p{N}._-]{2,23}$/u.test(login) ? login : refuse('login'); };
const cleanName = value => plain(value, 40) || refuse('name');
const cleanPassword = value => typeof value === 'string' && [...value].length >= 8 && value.length <= 200 ? value : refuse('password');

export function openSchool(file, { now = Date.now } = {}) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  if (file !== ':memory:') chmodSync(file, 0o600);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000; PRAGMA synchronous=NORMAL;');
  const at = db.prepare('PRAGMA user_version').get().user_version;
  if (at > migrations.length) throw new Error('This database was made by a newer BAĞYT server.');
  for (let i = at; i < migrations.length; i++) db.exec(`BEGIN; ${migrations[i]} PRAGMA user_version=${i + 1}; COMMIT;`);
  const prepared = new Map(), sql = text => prepared.get(text) ?? prepared.set(text, db.prepare(text)).get(text);
  const get = (text, ...args) => sql(text).get(...args), all = (text, ...args) => sql(text).all(...args), run = (text, ...args) => sql(text).run(...args);
  const atomically = work => { db.exec('BEGIN IMMEDIATE'); try { const out = work(); db.exec('COMMIT'); return out; } catch (error) { db.exec('ROLLBACK'); throw error; } };
  const hash = async (password, salt) => derive(password.normalize('NFKC'), salt, 32, cost);
  const view = user => ({ login: user.login, name: user.name, role: user.role });
  const nobody = randomBytes(16);

  async function matches(user, password) {
    // An unknown login costs the same time as a wrong password.
    const actual = await hash(typeof password === 'string' ? password.slice(0, 200) : '', user?.salt ?? nobody);
    return Boolean(user) && timingSafeEqual(actual, user.password);
  }
  function openSession(user) {
    const token = randomBytes(32);
    run('DELETE FROM sessions WHERE expires<=?', now());
    run('INSERT INTO sessions(token,user,expires) VALUES(?,?,?)', digest(token), user, now() + sessionDays * 86400000);
    return token.toString('base64url');
  }
  async function setPassword(user, password) {
    const salt = randomBytes(16), key = await hash(password, salt);
    atomically(() => { run('UPDATE users SET password=?,salt=? WHERE id=?', key, salt, user); run('DELETE FROM sessions WHERE user=?', user); });
  }
  const recoveryKey = value => digest('bagyt:recovery:' + String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''));

  async function register(input) {
    const role = ['student', 'teacher'].includes(input.role) ? input.role : refuse('role');
    const login = cleanLogin(input.login), name = cleanName(input.name), password = cleanPassword(input.password);
    if (get('SELECT 1 FROM users WHERE login=?', login)) refuse('taken', 409);
    const room = role === 'student' && plain(input.code, 20) ? findClass(input.code) : null;
    const id = randomUUID(), salt = randomBytes(16), key = await hash(password, salt), recovery = [code(4), code(4), code(4)].join('-');
    atomically(() => {
      if (get('SELECT 1 FROM users WHERE login=?', login)) refuse('taken', 409);
      run('INSERT INTO users(id,role,login,name,password,salt,recovery,created) VALUES(?,?,?,?,?,?,?,?)', id, role, login, name, key, salt, recoveryKey(recovery), now());
      if (room) enter(id, room);
    });
    return { token: openSession(id), recovery };
  }
  async function login(input) {
    const name = plain(input.login, 60).toLowerCase(), user = get('SELECT * FROM users WHERE login=?', name);
    if (!await matches(user, input.password)) refuse('credentials', 401);
    return { token: openSession(user.id) };
  }
  async function recover(input) {
    const user = get('SELECT * FROM users WHERE login=?', plain(input.login, 60).toLowerCase()), password = cleanPassword(input.password);
    if (!timingSafeEqual(recoveryKey(input.recovery), user?.recovery ?? randomBytes(32))) refuse('credentials', 401);
    const recovery = [code(4), code(4), code(4)].join('-');
    await setPassword(user.id, password); run('UPDATE users SET recovery=? WHERE id=?', recoveryKey(recovery), user.id);
    return { token: openSession(user.id), recovery };
  }
  function session(token) {
    if (typeof token !== 'string' || !/^[\w-]{43}$/.test(token)) return null;
    return get('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user WHERE s.token=? AND s.expires>?', digest(Buffer.from(token, 'base64url')), now()) ?? null;
  }
  const logout = token => { if (/^[\w-]{43}$/.test(token ?? '')) run('DELETE FROM sessions WHERE token=?', digest(Buffer.from(token, 'base64url'))); };
  async function remove(user, password) { if (!await matches(user, password)) refuse('credentials', 401); run('DELETE FROM users WHERE id=?', user.id); }
  async function changePassword(user, input) { if (!await matches(user, input.password)) refuse('credentials', 401); await setPassword(user.id, cleanPassword(input.next)); return { token: openSession(user.id) }; }

  function me(user) {
    const classes = user.role === 'teacher'
      ? all('SELECT c.id,c.name,c.code,(SELECT count(*) FROM members m WHERE m.class=c.id) AS students FROM classes c WHERE c.teacher=? ORDER BY c.created', user.id)
      : all('SELECT c.id,c.name,u.name AS teacher FROM members m JOIN classes c ON c.id=m.class JOIN users u ON u.id=c.teacher WHERE m.user=? ORDER BY m.joined', user.id);
    const assignments = user.role === 'teacher' ? [] : all('SELECT a.lesson,a.due,c.name AS class FROM members m JOIN assignments a ON a.class=m.class JOIN classes c ON c.id=a.class WHERE m.user=? ORDER BY a.due IS NULL,a.due,a.created', user.id);
    return { user: view(user), classes, assignments };
  }

  function progress(user) {
    const rows = all('SELECT kind,rev,body FROM progress WHERE user=?', user.id);
    return Object.fromEntries(kinds.map(kind => { const row = rows.find(r => r.kind === kind); return [kind, row ? { rev: row.rev, body: row.body } : { rev: 0, body: null }]; }));
  }
  function saveProgress(user, { kind, base, body }) {
    if (!kinds.includes(kind) || !Number.isSafeInteger(base) || base < 0 || typeof body !== 'string' || Buffer.byteLength(body) > maxBody) refuse('progress');
    let data; try { data = JSON.parse(body); } catch { refuse('progress'); }
    const shape = kind === 'learning' ? data?.lessons : data?.items;
    if (data?.version !== 1 || !shape || typeof shape !== 'object' || Array.isArray(shape)) refuse('progress');
    return atomically(() => {
      const row = get('SELECT rev,body FROM progress WHERE user=? AND kind=?', user.id, kind);
      // Two devices never overwrite each other: the later one gets the stored copy to merge.
      if ((row?.rev ?? 0) !== base) refuse('conflict', 409, { rev: row?.rev ?? 0, body: row?.body ?? null });
      run('INSERT INTO progress(user,kind,rev,body,updated) VALUES(?,?,?,?,?) ON CONFLICT(user,kind) DO UPDATE SET rev=excluded.rev,body=excluded.body,updated=excluded.updated', user.id, kind, base + 1, body, now());
      return { rev: base + 1 };
    });
  }

  // Laboratory projects. A teacher never sees them: no class query touches this table.
  const projects = user => ({ projects: all('SELECT slot,rev,trashed,updated FROM projects WHERE user=? ORDER BY slot', user.id).map(row => ({ ...row, trashed: Boolean(row.trashed) })) });
  function project(user, slot) {
    const row = get('SELECT slot,rev,trashed,body FROM projects WHERE user=? AND slot=?', user.id, slot) ?? refuse('missing', 404);
    return { ...row, trashed: Boolean(row.trashed) };
  }
  function saveProject(user, slot, { base, trashed, body }) {
    if (!/^(?:bagyt-spatial-v1|workspace|project:[a-f0-9-]{36})$/.test(slot) || !Number.isSafeInteger(base) || base < 0 || typeof trashed !== 'boolean' || typeof body !== 'string') refuse('project');
    const size = Buffer.byteLength(body); if (size > maxProject) refuse('size', 413);
    let data; try { data = JSON.parse(body); } catch { refuse('project'); }
    if (!data || typeof data !== 'object' || Array.isArray(data) || typeof data.title !== 'string') refuse('project');
    return atomically(() => {
      const row = get('SELECT rev,trashed,body,size FROM projects WHERE user=? AND slot=?', user.id, slot);
      if ((row?.rev ?? 0) !== base) refuse('conflict', 409, { rev: row?.rev ?? 0, trashed: Boolean(row?.trashed), body: row?.body ?? null });
      const used = get('SELECT count(*) AS n,coalesce(sum(size),0) AS bytes FROM projects WHERE user=?', user.id);
      if ((!row && used.n >= limits.projects) || used.bytes - (row?.size ?? 0) + size > limits.projectBytes) refuse('full', 409);
      run('INSERT INTO projects(user,slot,rev,trashed,body,size,updated) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user,slot) DO UPDATE SET rev=excluded.rev,trashed=excluded.trashed,body=excluded.body,size=excluded.size,updated=excluded.updated', user.id, slot, base + 1, trashed ? 1 : 0, body, size, now());
      return { rev: base + 1 };
    });
  }

  function findClass(value) { return get('SELECT id FROM classes WHERE code=?', plain(value, 20).toUpperCase().replace(/[^A-Z0-9]/g, ''))?.id ?? refuse('code', 404); }
  function enter(user, room) {
    if (get('SELECT count(*) AS n FROM members WHERE class=?', room).n >= limits.students) refuse('full', 409);
    if (get('SELECT count(*) AS n FROM members WHERE user=?', user).n >= limits.memberships) refuse('full', 409);
    run('INSERT OR IGNORE INTO members(class,user,joined) VALUES(?,?,?)', room, user, now());
  }
  function join(user, value) { if (user.role !== 'student') refuse('role', 403); const room = findClass(value); atomically(() => enter(user.id, room)); return me(user); }
  function leave(user, room) { run('DELETE FROM members WHERE class=? AND user=?', String(room), user.id); return me(user); }

  // Every teacher operation goes through this check: a class of somebody else does not exist.
  const own = (user, room) => user.role === 'teacher' && get('SELECT * FROM classes WHERE id=? AND teacher=?', String(room), user.id) || refuse('missing', 404);
  function createClass(user, name) {
    if (user.role !== 'teacher') refuse('role', 403);
    if (get('SELECT count(*) AS n FROM classes WHERE teacher=?', user.id).n >= limits.classes) refuse('full', 409);
    const id = randomUUID();
    for (let i = 0; ; i++) try { run('INSERT INTO classes(id,teacher,name,code,created) VALUES(?,?,?,?,?)', id, user.id, cleanName(name), code(6), now()); break; } catch (error) { if (i > 4 || error instanceof Refused) throw error; }
    return classroom(user, id);
  }
  const deleteClass = (user, room) => { own(user, room); run('DELETE FROM classes WHERE id=?', room); return me(user); };
  function assign(user, room, { lesson, due }) {
    own(user, room);
    if (typeof lesson !== 'string' || !/^[a-z][a-z-]{0,45}$/.test(lesson)) refuse('lesson');
    if (due !== null && due !== undefined && !(typeof due === 'string' && /^\d{4}-\d\d-\d\d$/.test(due) && !Number.isNaN(Date.parse(due)))) refuse('due');
    if (get('SELECT count(*) AS n FROM assignments WHERE class=?', room).n >= limits.assignments) refuse('full', 409);
    run('INSERT INTO assignments(id,class,lesson,due,created) VALUES(?,?,?,?,?) ON CONFLICT(class,lesson) DO UPDATE SET due=excluded.due', randomUUID(), room, lesson, due ?? null, now());
    return classroom(user, room);
  }
  const unassign = (user, room, lesson) => { own(user, room); run('DELETE FROM assignments WHERE class=? AND lesson=?', room, String(lesson)); return classroom(user, room); };
  const expel = (user, room, student) => { own(user, room); run('DELETE FROM members WHERE class=? AND user=?', room, String(student)); return classroom(user, room); };
  async function resetStudent(user, room, student) {
    own(user, room);
    const row = get("SELECT u.id,u.login FROM members m JOIN users u ON u.id=m.user WHERE m.class=? AND m.user=? AND u.role='student'", room, String(student)) ?? refuse('missing', 404);
    const password = code(4) + '-' + code(4); await setPassword(row.id, password);
    return { login: row.login, password };
  }
  /** Answers are shown for assigned lessons only; everything else a learner does stays private. */
  function classroom(user, room) {
    const row = own(user, room), assignments = all('SELECT lesson,due FROM assignments WHERE class=? ORDER BY due IS NULL,due,created', room);
    const students = all("SELECT u.id,u.name,u.login,p.body,p.updated FROM members m JOIN users u ON u.id=m.user LEFT JOIN progress p ON p.user=u.id AND p.kind='learning' WHERE m.class=? ORDER BY u.name", room).map(s => {
      let lessons = {}; try { lessons = JSON.parse(s.body ?? '{}').lessons ?? {}; } catch { /* an unreadable copy shows as no answers */ }
      const work = Object.fromEntries(assignments.map(({ lesson }) => [lesson, Object.fromEntries(Object.entries(Object.hasOwn(lessons, lesson) ? lessons[lesson]?.tasks ?? {} : {}).map(([task, t]) => {
        const attempts = Array.isArray(t?.attempts) ? t.attempts : [];
        return [task, { tries: attempts.length, solved: attempts.some(a => a?.status === 'correct' || a?.status === 'reflected'), last: attempts.length ? { value: String(attempts.at(-1)?.value ?? '').slice(0, 1000), status: String(attempts.at(-1)?.status ?? '') } : null }];
      }))]));
      return { id: s.id, name: s.name, login: s.login, updated: s.updated ?? null, work };
    });
    return { id: row.id, name: row.name, code: row.code, assignments, students };
  }

  /** Counts a question before it is sent, so parallel requests cannot pass the limit together. */
  function takeAi(user, { perUser, total }) {
    const day = new Date(now()).toISOString().slice(0, 10);
    return atomically(() => {
      if ((get('SELECT sum(count) AS n FROM ai_use WHERE day=?', day).n ?? 0) >= total) refuse('rate', 429);
      if ((get('SELECT count AS n FROM ai_use WHERE user=? AND day=?', user.id, day)?.n ?? 0) >= perUser) refuse('rate', 429);
      run('INSERT INTO ai_use(user,day,count) VALUES(?,?,1) ON CONFLICT(user,day) DO UPDATE SET count=count+1', user.id, day);
      run('DELETE FROM ai_use WHERE day<?', new Date(now() - 40 * 86400000).toISOString().slice(0, 10));
    });
  }
  return { register, login, recover, session, logout, remove, changePassword, me, progress, saveProgress, projects, project, saveProject, join, leave, createClass, deleteClass, assign, unassign, expel, resetStudent, classroom, takeAi, close: () => db.close() };
}
