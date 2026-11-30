import type { Hono } from 'hono';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import type { AppEnv } from './app.ts';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};
const RESERVED = /^\/(api|docs|health)(\/|$)|^\/bot[^/]*\//;

async function fileIn(root: string, urlPath: string) {
  const p = resolve(join(root, normalize(decodeURIComponent(urlPath))));
  if (p !== root && !p.startsWith(root + sep)) return null;
  try { return (await stat(p)).isFile() ? p : null; } catch { return null; }
}

/** Serves the PWA build with SPA fallback; leaves API/bot/docs paths alone. */
export function mountStatic(app: Hono<AppEnv>, dir: string) {
  const root = resolve(dir);
  app.get('*', async (c, next) => {
    const path = c.req.path;
    if (RESERVED.test(path)) return next();
    let file = await fileIn(root, path === '/' ? '/index.html' : path);
    if (!file && !extname(path)) file = await fileIn(root, '/index.html');
    if (!file) return next();
    const body = await readFile(file);
    const name = file.slice(root.length);
    const cache = name === '/sw.js' || name.startsWith('/icons/') || name.endsWith('.html') || name.endsWith('.webmanifest') ? 'no-cache' : name.startsWith(sep + 'assets' + sep) ? 'public, max-age=31536000, immutable' : 'public, max-age=3600';
    return c.body(body, 200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': cache });
  });
}
