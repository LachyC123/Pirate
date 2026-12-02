import './boot';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { ExperimentConfigSchema, PRESETS, totalAgents, type ExperimentConfig } from '../shared/config';
import type { ServerMessage } from '../shared/protocol';
import { Experiment, listExperiments, loadConfig, newExperimentId, branchExperiment, SPEEDS } from './experiment';
import { ExperimentDB, EXPERIMENTS_DIR } from './persist/db';
import { describeProviders, getProviders, resetProviders, keyVarFor } from './ai/registry';
import os from 'node:os';
import { exec } from 'node:child_process';
import { APP_HOME, IS_SEA } from './paths';
import { saveSettings } from './settings';
import { serveUi, uiAvailable } from './static';
import { scrubSecrets } from './ai/providers/base';
import { priceFor } from './ai/pricing';
import * as V from './views';
import { exportCsv, exportJson } from './analytics/export';
import { itemValue, timeOfDay } from '../shared/catalog';
import { installAuth, isAuthed, passwordEnabled, cloudMode } from './auth';

const PORT = Number(process.env.P100_PORT ?? process.env.PORT ?? 8100);
let HOST = process.env.P100_HOST ?? '127.0.0.1';
const VERSION = '1.3.0';

let current: Experiment | null = null;
const clients = new Set<WebSocket>();
/** Whether each open page is currently visible (phones report hidden tabs and locked screens). */
const visibleClients = new WeakMap<WebSocket, boolean>();

if (cloudMode() && !passwordEnabled()) {
  console.error('\n  P100_CLOUD=1 requires P100_PASSWORD to be set: refusing to start an unprotected server.\n');
  process.exit(1);
}

function broadcast(msg: ServerMessage) {
  if (!clients.size) return;
  const data = JSON.stringify(msg);
  for (const c of clients) if (c.readyState === WebSocket.OPEN && c.bufferedAmount < 4_000_000) c.send(data);
}

function sendInitial(ws: WebSocket) {
  const send = (m: ServerMessage) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m));
  send({ t: 'hello', experimentId: current?.id ?? null, config: current?.config ?? null });
  if (!current) return;
  const sim = current.sim;
  send({ t: 'static', world: V.worldStatic(sim), nodes: V.nodeViews(sim), containers: V.containerViews(sim) });
  send({ t: 'structures', structures: V.structureViews(sim), corpses: V.corpseViews(sim), settlements: V.settlementViews(sim) });
  send({ t: 'agents', agents: V.agentSummaries(sim, current.config) });
  send({ t: 'groups', groups: V.groupViews(sim) });
  send({ t: 'territory', ...sim.territory });
  send({ t: 'stats', stats: current.stats() });
  send({ t: 'events', events: current.db.queryEvents({ limit: 150, minImportance: 2 }).reverse() });
  try { current.db.flush(); send({ t: 'chat', lines: current.db.recentMessages(120) }); } catch { /* history is optional */ }
  send({ t: 'frame', tick: sim.tick, agents: V.agentFrames(sim), animals: V.animalFrames(sim), zones: V.zoneViews(sim) });
}

function startExperiment(id: string, config: ExperimentConfig, restore?: { state: any; tick: number }) {
  if (current) { current.dispose(); current = null; }
  current = new Experiment(id, config, broadcast, restore);
  if (restore?.state?.speed) current.setSpeed(restore.state.speed);
  current.start();
  for (const c of clients) sendInitial(c);
  return current;
}

const app = express();
app.set('trust proxy', cloudMode());
installAuth(app, () => express.urlencoded({ extended: false, limit: '4kb' }));
app.use(express.json({ limit: '2mb' }));
const api = express.Router();
const wrap = (fn: (req: express.Request, res: express.Response) => any) => async (req: express.Request, res: express.Response) => {
  try { const out = await fn(req, res); if (out !== undefined && !res.headersSent) res.json(out); }
  catch (e: any) { if (!res.headersSent) res.status(400).json({ error: scrubSecrets(String(e?.message ?? e)) }); }
};
const need = () => { if (!current) throw new Error('No experiment is loaded.'); return current; };

api.get('/status', wrap(() => ({ experimentId: current?.id ?? null, config: current?.config ?? null, stats: current?.stats() ?? null, speeds: SPEEDS })));
api.get('/providers', wrap(() => describeProviders()));
api.post('/providers/test', wrap(async (req) => {
  const { provider, model } = req.body ?? {};
  const p = (getProviders() as any)[provider];
  if (!p) throw new Error('Unknown provider.');
  if (!p.configured()) return { ok: false, error: `${p.label} is not configured. Add its key/endpoint to .env and restart the server.` };
  const t0 = Date.now();
  try {
    const out = await p.complete({ model, system: 'You are a connectivity check. Reply with exactly {"ok": true} as JSON.', user: 'Reply now.', maxTokens: 1500, effort: 'low', timeoutMs: 60000 });
    return { ok: true, latencyMs: Date.now() - t0, reply: out.text.slice(0, 200), servedModel: out.servedModel, usage: out.usage, priceKnown: priceFor(provider, model).known };
  } catch (e: any) {
    return { ok: false, latencyMs: Date.now() - t0, error: scrubSecrets(String(e?.message ?? e)) };
  }
}));
/**
 * Settings that touch secrets or the network may only be changed by the owner: from this computer
 * itself, or — when a password is set — by anyone signed in with it. In cloud mode loopback is not
 * trusted, because a hosting proxy may connect from 127.0.0.1.
 */
const isLocal = (req: express.Request) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '');
const isAdmin = (req: express.Request) => passwordEnabled() ? isAuthed(req) : !cloudMode() && isLocal(req);
const needLocal = (req: express.Request) => { if (!isAdmin(req)) throw new Error('For safety, keys and network settings can only be changed on the computer running Project 100 (or after signing in, when a password is set).'); };

function lanUrls(): string[] {
  const out: string[] = [];
  for (const list of Object.values(os.networkInterfaces())) for (const n of list ?? []) {
    if (n.family === 'IPv4' && !n.internal) out.push(`http://${n.address}:${PORT}`);
  }
  return out;
}

api.get('/system', wrap((req) => ({
  version: VERSION, packaged: IS_SEA, dataDir: APP_HOME, canAdmin: isAdmin(req), cloud: cloudMode(), passwordSet: passwordEnabled(),
  watchOnly: watchOnly(), watchers: watcherCount(),
  allowLan: HOST === '0.0.0.0', lanUrls: HOST === '0.0.0.0' ? lanUrls() : [], port: PORT,
})));

api.post('/settings/provider', wrap((req) => {
  needLocal(req);
  const { provider, key, baseUrl, models } = req.body ?? {};
  const keyVar = keyVarFor(String(provider));
  if (!keyVar) throw new Error('Unknown provider.');
  const values: Record<string, string | null> = {};
  if (key !== undefined) values[keyVar] = key ? String(key) : null;
  if (provider === 'local') {
    if (baseUrl !== undefined) values.LOCAL_LLM_BASE_URL = baseUrl ? String(baseUrl) : null;
    if (models !== undefined) values.LOCAL_LLM_MODELS = models ? String(models) : null;
  }
  saveSettings(values);
  resetProviders();
  if (current) current.cognition.resetProviders();
  return describeProviders();
}));

api.post('/settings/watch', wrap((req) => {
  needLocal(req);
  const on = !!req.body?.watchOnly;
  saveSettings({ P100_WATCH_ONLY: on ? '1' : '0' });
  if (!on && current && current.pausedReason === UNWATCHED) current.resume();
  return { watchOnly: on };
}));

api.post('/settings/password', wrap((req) => {
  needLocal(req);
  const pw = String(req.body?.password ?? '');
  if (pw && pw.length < 8) throw new Error('Use at least 8 characters.');
  if (!pw && cloudMode()) throw new Error('A cloud server must keep a password.');
  saveSettings({ P100_PASSWORD: pw || null });
  return { passwordSet: !!pw };
}));

api.post('/settings/network', wrap((req) => {
  needLocal(req);
  if (cloudMode()) throw new Error('On a cloud server the network is managed by the host.');
  const allow = !!req.body?.allowLan;
  saveSettings({ P100_HOST: allow ? '0.0.0.0' : '127.0.0.1' });
  HOST = allow ? '0.0.0.0' : '127.0.0.1';
  // re-bind the listening socket; open pages reconnect automatically
  setTimeout(() => {
    server.close();
    server.closeAllConnections?.();
    server.listen(PORT, HOST);
  }, 200);
  return { allowLan: allow, lanUrls: allow ? lanUrls() : [] };
}));

api.get('/presets', wrap(() => PRESETS.map((p) => ({ id: p.id, title: p.title, summary: p.summary, config: p.build() }))));
api.get('/pricing', wrap((req) => priceFor(String(req.query.provider ?? ''), String(req.query.model ?? ''))));
api.get('/experiments', wrap(() => listExperiments()));

api.post('/experiments', wrap((req) => {
  // new worlds get monuments unless switched off; reruns of older worlds keep their original map
  const config = ExperimentConfigSchema.parse({ monuments: true, ...req.body });
  if (totalAgents(config) < 1 || totalAgents(config) > 100) throw new Error('Agent count must be between 1 and 100.');
  for (const g of config.groups) if (g.controller === 'llm' && g.count > 0) {
    if (!g.provider || !g.model) throw new Error(`Group "${g.label}" needs a provider and a model.`);
  }
  const id = newExperimentId(config.name);
  const exp = startExperiment(id, config);
  if (req.body?.autostart !== false) exp.resume();
  return { id };
}));

api.post('/experiments/:id/load', wrap((req) => {
  const id = String(req.params.id);
  const config = loadConfig(id);
  const db = new ExperimentDB(path.join(EXPERIMENTS_DIR, id));
  const snap = db.loadSnapshot(req.body?.snapshotId ? Number(req.body.snapshotId) : undefined);
  db.close();
  if (!snap) throw new Error('This experiment has no saved state.');
  if (req.body?.snapshotId) {
    // loading an older snapshot creates a branch so the original history is never overwritten
    const latest = new ExperimentDB(path.join(EXPERIMENTS_DIR, id));
    const newest = latest.listSnapshots()[0];
    latest.close();
    if (newest && newest.id !== snap.id) {
      const bid = branchExperiment(id, snap.id);
      startExperiment(bid, loadConfig(bid), { state: snap.state, tick: snap.tick });
      return { id: bid, branched: true };
    }
  }
  startExperiment(id, config, { state: snap.state, tick: snap.tick });
  return { id, branched: false };
}));
api.get('/experiments/:id/snapshots', wrap((req) => {
  const db = new ExperimentDB(path.join(EXPERIMENTS_DIR, String(req.params.id)));
  try { return db.listSnapshots(); } finally { db.close(); }
}));
api.post('/experiments/:id/restart', wrap((req) => {
  const config = loadConfig(String(req.params.id));
  const id = newExperimentId(config.name + '-rerun');
  const exp = startExperiment(id, { ...config, name: config.name + ' (rerun)' });
  exp.resume();
  return { id };
}));
api.delete('/experiments/:id', wrap((req) => {
  const id = String(req.params.id);
  if (current?.id === id) { current.dispose(); current = null; for (const c of clients) sendInitial(c); }
  const dir = path.join(EXPERIMENTS_DIR, id);
  if (!dir.startsWith(EXPERIMENTS_DIR) || id.includes('..')) throw new Error('Invalid id.');
  fs.rmSync(dir, { recursive: true, force: true });
  return { ok: true };
}));

api.post('/control', wrap((req) => {
  const exp = need();
  const { action, value, label } = req.body ?? {};
  switch (action) {
    case 'pause': exp.pause(); break;
    case 'resume': exp.resume(); break;
    case 'speed': exp.setSpeed(Number(value)); break;
    case 'save': return { snapshotId: exp.manualSave(String(label ?? '')) };
    case 'end': exp.end(); break;
    case 'step': if (!exp.running) { exp.sim.step(); } break;
    case 'retry_providers': exp.cognition.resetProviders(); break;
    case 'fallback': exp.config.onUnavailable = value ? 'fallback_traditional' : 'pause'; exp.db.setMeta('config', exp.config); break;
    case 'time_mode': exp.config.timeMode = value === 'fair' ? 'fair' : 'realtime'; exp.db.setMeta('config', exp.config); break;
    default: throw new Error('Unknown control action.');
  }
  return exp.stats();
}));
api.post('/intervene', wrap((req) => {
  const exp = need();
  const { type, ...params } = req.body ?? {};
  return { detail: exp.intervene(String(type), params) };
}));

api.get('/agents/:id', wrap((req) => {
  const exp = need();
  const a = exp.sim.agentById.get(String(req.params.id));
  if (!a) throw new Error('No such agent.');
  exp.db.flush();
  return V.agentDetail(exp.sim, a, exp.db, exp.config);
}));
api.get('/agents/:id/decisions/:did', wrap((req) => {
  const exp = need();
  const rows = exp.db.decisionsFor(String(req.params.id), 500, true);
  const d = rows.find((r) => r.id === Number(req.params.did));
  if (!d) throw new Error('Decision not found.');
  return d;
}));
api.get('/groups', wrap(() => V.groupViews(need().sim)));
api.get('/groups/:id', wrap((req) => {
  const exp = need();
  const g = exp.sim.groups.get(String(req.params.id));
  if (!g) throw new Error('No such group.');
  exp.db.flush();
  return { ...V.groupViews(exp.sim).find((x) => x.id === g.id), history: g.history, treasury: g.treasury ?? 0, events: exp.db.queryEvents({ group: g.id, limit: 200 }) };
}));
api.get('/history', wrap((req) => {
  const exp = need();
  exp.db.flush();
  const q = req.query;
  return exp.db.queryEvents({
    q: q.q ? String(q.q) : undefined, type: q.type ? String(q.type) : undefined, agent: q.agent ? String(q.agent) : undefined, group: q.group ? String(q.group) : undefined,
    minImportance: q.minImportance ? Number(q.minImportance) : undefined, fromTick: q.from ? Number(q.from) : undefined, toTick: q.to ? Number(q.to) : undefined,
    limit: Math.min(1000, Number(q.limit ?? 300)), offset: Number(q.offset ?? 0),
  });
}));
api.get('/analytics', wrap(() => {
  const exp = need();
  exp.db.flush();
  return {
    metrics: exp.db.metrics(), models: V.modelAnalytics(exp.sim, exp.cognition.stats), counters: exp.sim.counters, interventions: exp.sim.interventions,
    providers: Object.fromEntries([...exp.cognition.providerState.entries()].map(([k, v]) => [k, { status: v.status, lastError: v.lastError, consecutiveFailures: v.consecutiveFailures }])),
    cognition: exp.cognition.stats, wealth: exp.sim.agents.filter((a) => a.alive).map((a) => ({ id: a.id, name: a.name, wealth: itemValue(a.inventory) })),
  };
}));
api.get('/replay/range', wrap(() => need().db.frameRange()));
api.get('/replay/frames', wrap((req) => {
  const exp = need();
  exp.db.flush();
  const from = Number(req.query.from ?? 0), to = Math.min(from + 1440, Number(req.query.to ?? from + 720));
  return { frames: exp.db.frames(from, to), events: exp.db.queryEvents({ fromTick: from, toTick: to, limit: 1000, minImportance: 3 }).reverse() };
}));
api.get('/export/:id.json', wrap((req, res) => {
  const id = String(req.params.id);
  res.setHeader('content-disposition', `attachment; filename="${id}.json"`);
  if (current?.id === id) current.db.flush();
  return exportJson(id, current?.id === id ? current : null);
}));
api.get('/export/:id/:table.csv', wrap((req, res) => {
  const id = String(req.params.id);
  if (current?.id === id) current.db.flush();
  const csv = exportCsv(id, String(req.params.table), current?.id === id ? current : null);
  res.setHeader('content-type', 'text/csv');
  res.setHeader('content-disposition', `attachment; filename="${id}-${req.params.table}.csv"`);
  res.send(csv);
}));

app.use('/api', api);
serveUi(app, express.static);

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws, req) => {
  if (!isAuthed(req)) { ws.close(4401, 'Sign in required'); return; }
  clients.add(ws);
  visibleClients.set(ws, true);
  sendInitial(ws);
  ws.on('message', (raw) => {
    try {
      const m = JSON.parse(String(raw));
      if (m?.t === 'visibility') { visibleClients.set(ws, !!m.visible); checkWatchers(); }
    } catch { /* ignore malformed */ }
  });
  ws.on('close', () => { clients.delete(ws); checkWatchers(); });
  ws.on('error', () => { clients.delete(ws); checkWatchers(); });
  checkWatchers();
});

// ------------------------------------------------------------------ run only while watched
const UNWATCHED = 'Paused: nobody is watching. It resumes by itself when someone opens the page.';
function watchOnly() { return process.env.P100_WATCH_ONLY === '1'; }
function watcherCount() { let n = 0; for (const c of clients) if (c.readyState === WebSocket.OPEN && visibleClients.get(c)) n++; return n; }
let unwatchedSince: number | null = null;
function checkWatchers() {
  if (!watchOnly() || !current || current.sim.ended) { unwatchedSince = null; return; }
  const n = watcherCount();
  if (n > 0) {
    unwatchedSince = null;
    if (!current.running && current.pausedReason === UNWATCHED) {
      current.resume();
      console.log(`  [watch] a viewer is back: resumed at ${timeOfDay(current.sim.tick).label}`);
      broadcast({ t: 'stats', stats: current.stats() });
    }
    return;
  }
  if (!current.running) return;
  unwatchedSince ??= Date.now();
}
setInterval(() => {
  checkWatchers();
  // a short grace period covers page reloads and brief network drops
  if (current && unwatchedSince !== null && current.running && Date.now() - unwatchedSince > 6000) {
    current.pause(UNWATCHED);
    unwatchedSince = null;
    try { current.autoSave(`Saved when the last viewer left (${timeOfDay(current.sim.tick).label})`); } catch (e) { console.error('Save on pause failed', e); }
    console.log(`  [watch] nobody is watching: paused and saved at ${timeOfDay(current.sim.tick).label}`);
  }
}, 2000).unref();

/** Reopens the most recent unfinished experiment, paused, so a restart never loses your place. */
function reopenLast() {
  if (process.env.P100_RESUME_LAST === '0' || current) return;
  try {
    const last = listExperiments().find((e) => !e.ended && e.snapshots > 0);
    if (!last) return;
    const db = new ExperimentDB(path.join(EXPERIMENTS_DIR, last.id));
    const snap = db.loadSnapshot();
    db.close();
    if (!snap) return;
    startExperiment(last.id, loadConfig(last.id), { state: snap.state, tick: snap.tick });
    current!.pause(watchOnly() ? UNWATCHED : 'Reopened after the server restarted. Press Resume to continue.');
    console.log(`  Reopened "${last.name}" at ${timeOfDay(snap.tick).label} (paused).`);
  } catch (e) { console.error('Could not reopen the last experiment:', e); }
}

server.on('error', (e: NodeJS.ErrnoException) => {
  if (e.code === 'EADDRINUSE') {
    console.log(`\n  Project 100 already seems to be running on port ${PORT}. Opening it in your browser.\n`);
    openBrowser(`http://localhost:${PORT}`);
    setTimeout(() => process.exit(0), 1500);
    return;
  }
  console.error(e);
});

let announced = false;
server.on('listening', () => {
  if (announced) { console.log(`  Network setting changed: listening on ${HOST}:${PORT}`); return; }
  announced = true;
  const configured = describeProviders().filter((p) => p.configured).map((p) => p.label);
  const url = `http://localhost:${PORT}`;
  console.log(`\n  PROJECT 100 — simulation server ${VERSION}`);
  console.log(`  Observer:  ${url}${uiAvailable() ? '' : '   (client not built: run "npm run dev" and open http://localhost:5173)'}`);
  if (HOST === '0.0.0.0') for (const u of lanUrls()) console.log(`  On your phone (same Wi-Fi): ${u}`);
  console.log(`  AI providers with keys: ${configured.length ? configured.join(', ') : 'none yet (add keys on the setup screen)'}`);
  console.log(`  Data folder: ${APP_HOME}`);
  console.log(`  Keep this window open while experiments run. Closing it saves and stops the simulation.\n`);
  if (passwordEnabled()) console.log('  Password protection: on');
  if (watchOnly()) console.log('  Runs only while someone is watching: on');
  reopenLast();
  if (IS_SEA || process.env.P100_OPEN === '1') openBrowser(url);
});
server.listen(PORT, HOST);

function openBrowser(url: string) {
  const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, () => { /* ignore: the URL is also printed */ });
}

function shutdown() {
  console.log('\nSaving and shutting down…');
  if (current) { try { current.manualSave('Shutdown save'); } catch { /* ignore */ } current.dispose(); }
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
// Windows sends SIGHUP when the console window is closed.
process.on('SIGHUP', shutdown);
