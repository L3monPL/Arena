import { readFile, realpath, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

/** Wspólne dla serwera i aplikacji desktopowej. Three.js potrzebuje blob:, a interfejs stylów w kodzie. */
export const CSP = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
  "font-src 'self' data:", "media-src 'self' data: blob:", "connect-src 'self' ws: wss: data: blob:",
  "worker-src 'self' blob:", "manifest-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8',
};

export interface StaticFile { body: Buffer; type: string; immutable: boolean }

/** Plik z katalogu root albo null. Odrzuca wyjście poza root, pliki ukryte i dowiązania na zewnątrz. */
export async function readStatic(root: string, urlPath: string): Promise<StaticFile | null> {
  let path: string;
  try { path = decodeURIComponent(urlPath); } catch { return null; }
  if (path.includes('\0') || path.includes('\\') || path.split('/').some((p) => p.startsWith('.'))) return null;
  if (path.endsWith('/')) path += 'index.html';
  try {
    const base = await realpath(root);
    const file = await realpath(resolve(base, `.${path.startsWith('/') ? '' : '/'}${path}`));
    if (!file.startsWith(base + sep) || !(await stat(file)).isFile()) return null;
    return {
      body: await readFile(file),
      type: TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      immutable: path.startsWith('/assets/'),
    };
  } catch {
    return null;
  }
}
