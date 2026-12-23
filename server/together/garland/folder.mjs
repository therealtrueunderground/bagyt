// Finished files of one folder on this computer. Films are given in parts: a browser needs that to move inside them.
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4' };

export function localFolder(folder, prefix) {
  return async (req, res, next) => {
    let path; try { path = decodeURIComponent(new URL(req.url, 'http://deck').pathname); } catch { return next(); }
    if (path === prefix) { res.writeHead(302, { location: prefix + '/' }); return res.end(); }
    if (!path.startsWith(prefix + '/') || !['GET', 'HEAD'].includes(req.method) || !/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(req.headers.host ?? '')) return next();
    try {
      const base = await realpath(folder), asked = resolve(join(base, path.slice(prefix.length) + (path.endsWith('/') ? 'index.html' : ''))), file = await realpath(asked), info = await stat(file);
      if (!file.startsWith(base + sep) || !info.isFile() || file.slice(base.length).split(sep).some(part => part.startsWith('.')) || !types[extname(file)]) return next();
      const part = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? ''), head = { 'content-type': types[extname(file)], 'accept-ranges': 'bytes', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' };
      let from = 0, to = info.size - 1;
      if (part && (part[1] || part[2])) { if (part[1]) { from = Number(part[1]); if (part[2]) to = Math.min(to, Number(part[2])); } else from = Math.max(0, info.size - Number(part[2])); if (from > to) { res.writeHead(416, { 'content-range': `bytes */${info.size}` }); return res.end(); } head['content-range'] = `bytes ${from}-${to}/${info.size}`; }
      res.writeHead(head['content-range'] ? 206 : 200, { ...head, 'content-length': to - from + 1 });
      if (req.method === 'HEAD') return res.end();
      createReadStream(file, { start: from, end: to }).on('error', () => res.destroy()).pipe(res);
    } catch { next(); }
  };
}
