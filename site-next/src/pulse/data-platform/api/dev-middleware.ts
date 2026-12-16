import { createReadStream, realpathSync, statSync } from 'node:fs';
import { relative, resolve, isAbsolute } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

/** Inspect the raw path before URL normalization can erase traversal segments. */
export function pulseApiMiddleware(root: string) {
  const inside = (base: string, file: string) => {
    const path = relative(base, file);
    return path !== '..' && !path.startsWith('../') && !isAbsolute(path);
  };
  return (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const raw = (request.url ?? '').split('?')[0];
    let path: string;
    try { path = decodeURIComponent(raw); } catch { response.statusCode = 400; response.end(); return; }
    if (!path.startsWith('/pulse/api/')) return next();
    const tail = path.slice('/pulse/api/'.length);
    if (tail.split(/[\\/]/).some(part => part === '..' || part === '.' || part.startsWith('.pulse-')) || /[\\%\0]/.test(tail)) {
      response.statusCode = 403; response.end(); return;
    }
    try {
      const base = realpathSync(root);
      const candidate = resolve(base, tail);
      if (!inside(base, candidate)) { response.statusCode = 403; response.end(); return; }
      const file = realpathSync(candidate);
      if (!inside(base, file)) { response.statusCode = 403; response.end(); return; }
      if (!file.endsWith('.json') || !statSync(file).isFile()) { response.statusCode = 404; response.end(); return; }
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.setHeader('Cache-Control', 'public, max-age=300');
      const stream = createReadStream(file);
      stream.on('error', () => { response.destroy(); });
      stream.pipe(response);
    } catch {
      response.statusCode = 404; response.end();
    }
  };
}
