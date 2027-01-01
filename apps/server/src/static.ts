import type { Hono } from 'hono';
import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { brotliCompress } from 'node:zlib';
import { extname, join, normalize, resolve, sep } from 'node:path';
import type { AppEnv } from './app.ts';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
};
const RESERVED = /^\/(api|docs|health)(\/|$)|^\/bot[^/]*\//;

async function fileIn(root: string, urlPath: string) {
  const p = resolve(join(root, normalize(decodeURIComponent(urlPath))));
  if (p !== root && !p.startsWith(root + sep)) return null;
  try { return (await stat(p)).isFile() ? p : null; } catch { return null; }
}

const TEXT = new Set(['.html', '.js', '.mjs', '.css', '.json', '.webmanifest', '.svg', '.md', '.txt']);

/** The build never changes while the server runs, so each file is read and compressed once. */
async function load(file: string) {
  const raw = new Uint8Array(await readFile(file));
  const br = TEXT.has(extname(file)) ? new Uint8Array(await promisify(brotliCompress)(raw)) : null;
  return { raw, br, etag: `"${createHash('sha1').update(raw).digest('base64url')}"` };
}

/** Serves the PWA build with SPA fallback; leaves API/bot/docs paths alone. */
export function mountStatic(app: Hono<AppEnv>, dir: string) {
  const root = resolve(dir);
  const files = new Map<string, Awaited<ReturnType<typeof load>>>();
  app.get('*', async (c, next) => {
    const path = c.req.path;
    if (RESERVED.test(path)) return next();
    let file = await fileIn(root, path === '/' ? '/index.html' : path);
    if (!file && !extname(path)) file = await fileIn(root, '/index.html');
    if (!file) return next();
    const f = files.get(file) ?? await load(file);
    files.set(file, f);
    const name = file.slice(root.length);
    const cache = name.startsWith(sep + 'assets' + sep) || name.startsWith(sep + 'fonts' + sep) ? 'public, max-age=31536000, immutable' : 'no-cache';
    const headers = { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': cache, etag: f.etag, vary: 'Accept-Encoding' };
    if (c.req.header('if-none-match')?.includes(f.etag)) return c.body(null, 304, headers);
    if (f.br && /\bbr\b/.test(c.req.header('accept-encoding') ?? '')) return c.body(f.br, 200, { ...headers, 'content-encoding': 'br' });
    return c.body(f.raw, 200, headers);
  });
}
