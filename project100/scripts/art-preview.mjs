#!/usr/bin/env node
/**
 * Renders the procedural art contact sheet to docs/art-preview.png.
 *
 *   node scripts/art-preview.mjs                 # full sheet -> docs/art-preview.png
 *   node scripts/art-preview.mjs --sections DIR  # also save each section as DIR/<id>.png
 *
 * Bundles scripts/art-preview/main.ts with esbuild (a Vite dependency, already installed), loads it
 * into headless Chromium via Playwright (deviceScaleFactor 1) and screenshots the page.
 */
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function loadPlaywright() {
  for (const p of ['playwright', '/opt/node-tools/node_modules/playwright']) {
    try { return require(p); } catch { /* try next */ }
  }
  throw new Error('playwright not found (install it globally or in the project)');
}

const args = process.argv.slice(2);
const secIdx = args.indexOf('--sections');
const sectionsDir = secIdx >= 0 ? resolve(args[secIdx + 1] ?? 'art-sections') : null;
const out = resolve(root, 'docs/art-preview.png');

const bundle = await build({
  entryPoints: [resolve(root, 'scripts/art-preview/main.ts')],
  bundle: true,
  write: false,
  format: 'iife',
  target: 'es2020',
  logLevel: 'error',
});
const js = bundle.outputFiles[0].text;
const html = `<!doctype html><html><head><meta charset="utf-8"><title>Art preview</title></head><body><script>${js.replace(/<\/script>/g, '<\\/script>')}</script></body></html>`;

const { chromium } = loadPlaywright();
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setContent(html, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__done === true || document.querySelector('#timing'), null, { timeout: 120000 }).catch(() => {});
  if (errors.length) console.error('Page errors:\n' + errors.join('\n'));
  const timing = await page.evaluate(() => window.__timing ?? null);
  console.log('timing (ms):', JSON.stringify(timing));
  mkdirSync(dirname(out), { recursive: true });
  await page.screenshot({ path: out, fullPage: true });
  console.log('wrote', out);
  if (sectionsDir) {
    mkdirSync(sectionsDir, { recursive: true });
    const ids = await page.evaluate(() => [...document.querySelectorAll('body > div[id]')].map((d) => d.id));
    for (const id of ids) {
      await page.locator('#' + id).screenshot({ path: resolve(sectionsDir, id + '.png') });
    }
    console.log('sections ->', sectionsDir, ids.join(', '));
  }
} finally {
  await browser.close();
}
