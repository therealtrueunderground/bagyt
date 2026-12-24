// HTTP edge of the school service: same-origin JSON, one HttpOnly cookie, bounded bodies and attempts.
import { maxBody, maxProject, Refused, sessionDays } from './store.mjs';
import { askOpenAi, currentKey, MODEL } from '../../scripts/bagyt-ai-server.mjs';
import { DAILY } from '../../scripts/ai-daily.mjs';

const cookieName = secure => secure ? '__Host-bagyt-school' : 'bagyt-school';

/** Fixed windows in memory. A restart forgives everybody, which is fine for one small server. */
export function createLimiter(now = Date.now) {
  const rows = new Map();
  return (key, max, minutes) => {
    const at = now(); let row = rows.get(key);
    if (!row || row.until <= at) {
      if (rows.size > 20000) for (const [k, r] of rows) if (r.until <= at) rows.delete(k);
      rows.set(key, row = { count: 0, until: at + minutes * 60000 });
    }
    if (++row.count > max) throw new Refused('slow-down', 429);
  };
}
function body(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', chunk => { size += chunk.length; if (size > limit) { reject(new Refused('size', 413)); req.destroy(); } else chunks.push(chunk); });
    req.on('end', () => { try { const data = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); data && typeof data === 'object' && !Array.isArray(data) ? resolve(data) : reject(new Refused('json')); } catch { reject(new Refused('json')); } });
    req.on('error', () => reject(new Refused('json')));
  });
}

/**
 * @param origins public origins allowed to call the API, e.g. ['https://bagyt.example'].
 *   When empty the server is a local one and only loopback hosts are accepted.
 */
export function schoolMiddleware(store, { origins = [], trustProxy = false, ai = { perUser: DAILY, total: DAILY }, ask = askOpenAi, key = currentKey, limit = createLimiter() } = {}) {
  // One server may answer on two addresses: plain on this computer and encrypted for the phone.
  const secure = req => originOf(req)?.startsWith('https://') ?? false;
  const originOf = req => {
    const host = req.headers.host ?? '';
    if (origins.length) return origins.find(o => new URL(o).host === host) ?? null;
    return /^(127\.0\.0\.1|localhost):\d{2,5}$/.test(host) ? 'http://' + host : null;
  };
  const cookie = (req, token, age) => `${cookieName(secure(req))}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure(req) ? '; Secure' : ''}`;
  const tokenOf = req => (req.headers.cookie ?? '').split(/;\s*/).find(c => c.startsWith(cookieName(secure(req)) + '='))?.slice(cookieName(secure(req)).length + 1);
  const ipOf = req => (trustProxy && String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim()) || req.socket.remoteAddress || '';

  return async (req, res, next) => {
    // Not `new URL`: a request for "//" is legal and would throw.
    const path = (req.url ?? '/').split('?')[0], method = req.method ?? 'GET';
    if (!path.startsWith('/api/') && !path.startsWith('/__bagyt/ai/')) return next();
    const send = (status, data, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers }); res.end(JSON.stringify(data)); };
    const enter = ({ token, recovery }, status = 200) => send(status, { ...store.me(store.session(token)), ...(recovery ? { recovery } : {}) }, { 'set-cookie': cookie(req, token, sessionDays * 86400) });
    try {
      const origin = originOf(req);
      if (!origin) throw new Refused('origin', 403);
      if (method !== 'GET') {
        // Another site can neither set this content type nor hide its Origin.
        if (req.headers.origin !== undefined && req.headers.origin !== origin) throw new Refused('origin', 403);
        if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) throw new Refused('type', 415);
      }
      const input = method === 'GET' ? {} : await body(req, path === '/api/progress' ? maxBody * 2 : path.startsWith('/api/projects/') ? maxProject * 2 + 1024 : 64 * 1024);
      const ip = ipOf(req), token = tokenOf(req), route = method + ' ' + path;
      // A whole class sits behind one address, so the address limits are wide and the login ones narrow.
      if (route === 'POST /api/register') { limit('new:' + ip, 90, 60); return enter(await store.register(input), 201); }
      if (route === 'POST /api/login') { limit('ip:' + ip, 240, 10); limit('login:' + String(input.login).toLowerCase().slice(0, 60), 10, 10); return enter(await store.login(input)); }
      if (route === 'POST /api/recover') { limit('ip:' + ip, 240, 10); limit('recover:' + String(input.login).toLowerCase().slice(0, 60), 6, 60); return enter(await store.recover(input)); }
      const user = store.session(token);
      if (route === 'GET /api/me') return send(200, user ? store.me(user) : { user: null });
      if (route === 'POST /__bagyt/ai/status') return send(200, { configured: Boolean(user && key()), model: MODEL });
      if (!user) throw new Refused('session', 401);
      if (route === 'POST /__bagyt/ai/ask') { limit('ai:' + user.id, 8, 1); store.takeAi(user, ai); return send(200, { text: await ask(input) }); }
      if (route === 'POST /api/logout') { store.logout(token); return send(200, { user: null }, { 'set-cookie': cookie(req, '', 0) }); }
      if (route === 'DELETE /api/me') { limit('sure:' + user.id, 10, 10); await store.remove(user, input.password); return send(200, { user: null }, { 'set-cookie': cookie(req, '', 0) }); }
      if (route === 'POST /api/password') { limit('sure:' + user.id, 10, 10); return enter(await store.changePassword(user, input)); }
      if (route === 'GET /api/progress') return send(200, store.progress(user));
      if (route === 'PUT /api/progress') return send(200, store.saveProgress(user, input));
      if (route === 'GET /api/projects') return send(200, store.projects(user));
      const slot = /^\/api\/projects\/([\w:-]{1,60})$/.exec(path)?.[1];
      if (slot && method === 'GET') return send(200, store.project(user, slot));
      if (slot && method === 'PUT') { limit('project:' + user.id, 600, 10); return send(200, store.saveProject(user, slot, input)); }
      if (route === 'POST /api/join') { limit('join:' + user.id, 12, 10); return send(200, store.join(user, input.code)); }
      if (route === 'POST /api/leave') return send(200, store.leave(user, input.class));
      if (route === 'POST /api/classes') return send(201, store.createClass(user, input.name));
      const [, room, section, item, action] = /^\/api\/classes\/([\w-]{36})(?:\/(assignments|students)(?:\/([\w-]{1,46})(?:\/(password))?)?)?$/.exec(path) ?? [];
      if (room && !section) { if (method === 'GET') return send(200, store.classroom(user, room)); if (method === 'DELETE') return send(200, store.deleteClass(user, room)); }
      if (section === 'assignments') { if (method === 'POST' && !item) return send(200, store.assign(user, room, input)); if (method === 'DELETE' && item) return send(200, store.unassign(user, room, item)); }
      if (section === 'students' && item) { if (method === 'DELETE' && !action) return send(200, store.expel(user, room, item)); if (method === 'POST' && action) return send(200, await store.resetStudent(user, room, item)); }
      throw new Refused('missing', 404);
    } catch (error) {
      if (res.headersSent) return;
      if (error instanceof Refused) return send(error.status, { error: error.reason, ...error.data });
      if (typeof error === 'string') return send(error === 'request' ? 400 : 502, { error }); // the AI bridge reports plain codes
      console.error('BAĞYT school:', error?.message ?? error); send(500, { error: 'server' });
    }
  };
}
