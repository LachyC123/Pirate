// Visual check: starts an experiment through the API (mock preset unless one is loaded) and screenshots the observer.
// Usage: node scripts/look.mjs <outDir> [baseUrl]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] ?? 'shots';
const base = process.argv[3] ?? 'http://localhost:8100';
const status = await (await fetch(base + '/api/status')).json();
if (!status.experimentId) {
  const presets = await (await fetch(base + '/api/presets')).json();
  const cfg = { ...presets.find((p) => p.id === 'mock_demo').config, dayLengthSeconds: 90, sandbox: true };
  await fetch(base + '/api/experiments', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cfg) });
}
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 950 }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error') console.log('console error:', m.text()); });
page.on('pageerror', (e) => console.log('page error:', e.message));
await page.goto(base);
await page.waitForTimeout(Number(process.env.WAIT ?? 9000));
await page.screenshot({ path: `${out}/observe.png` });
// select first agent
const row = page.locator('.agent-row').first();
if (await row.count()) { await row.dblclick(); await page.waitForTimeout(2500); await page.screenshot({ path: `${out}/inspector.png` }); }
await page.mouse.move(800, 400);
for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, -300); await page.waitForTimeout(150); }
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/zoomed.png` });
for (const v of ['History', 'Analytics', 'Experiments']) {
  await page.getByRole('button', { name: v, exact: true }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${v.toLowerCase()}.png` });
}
await page.getByRole('button', { name: '＋ New' }).click();
await page.waitForTimeout(1200);
await page.screenshot({ path: `${out}/setup.png`, fullPage: false });
await browser.close();
