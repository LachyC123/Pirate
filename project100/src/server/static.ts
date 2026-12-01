/** Serves the built observer UI: from the dist folder in development, or from inside the packaged executable. */
import fs from 'node:fs';
import path from 'node:path';
import type express from 'express';
import { IS_SEA } from './paths';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.map': 'application/json', '.woff2': 'font/woff2', '.txt': 'text/plain',
};

export function uiAvailable(): boolean {
  if (IS_SEA) return true;
  return fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html'));
}

export function serveUi(app: express.Express, expressStatic: (root: string) => express.RequestHandler) {
  if (IS_SEA) {
    const sea = require('node:sea');
    const keys: string[] = JSON.parse(Buffer.from(sea.getAsset('ui-manifest.json')).toString('utf8'));
    const files = new Set(keys);
    app.get(/^(?!\/api|\/ws).*/, (req, res) => {
      let p = decodeURIComponent(req.path).replace(/^\/+/, '');
      if (!p || !files.has(p)) p = 'index.html';
      res.setHeader('content-type', TYPES[path.extname(p)] ?? 'application/octet-stream');
      if (p.startsWith('assets/')) res.setHeader('cache-control', 'public, max-age=31536000, immutable');
      res.send(Buffer.from(sea.getAsset('ui/' + p)));
    });
    return;
  }
  const dist = path.resolve(process.cwd(), 'dist');
  if (!fs.existsSync(dist)) return;
  app.use(expressStatic(dist));
  app.get(/^(?!\/api|\/ws).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}
