import fs from 'node:fs';
import path from 'node:path';
import { ExperimentConfigSchema, type ExperimentConfig } from '../shared/config';
import { MINUTES_PER_DAY, timeOfDay, STRUCTURES, ITEMS, seasonAt } from '../shared/catalog';
import type { ServerMessage, StatsView } from '../shared/protocol';
import { Simulation } from './sim/simulation';
import { Cognition } from './ai/cognition';
import { ExperimentDB, EXPERIMENTS_DIR } from './persist/db';
import * as V from './views';
import { lootFor } from './sim/loot';
import { Rng } from '../shared/rng';

export type Broadcast = (msg: ServerMessage) => void;

export const SPEEDS = [0.25, 0.5, 1, 2, 4, 8, 16, 32];

export class Experiment {
  sim: Simulation;
  cognition: Cognition;
  db: ExperimentDB;
  running = false;
  speed = 1;
  pausedReason: string | null = null;
  private timer: NodeJS.Timeout | null = null;
  private acc = 0;
  private last = Date.now();
  private lastFrame = 0;
  private lastFrameTick = -1;
  private lastStats = 0;
  private lastAgents = 0;
  private lastStructs = 0;
  private lastFlush = 0;
  private pendingEvents: any[] = [];
  private lastAutosaveTick = 0;
  blockedOnCognition = 0;
  private blockedSince = 0;

  constructor(public id: string, public config: ExperimentConfig, private broadcast: Broadcast, restore?: { state: any; tick: number }) {
    this.db = new ExperimentDB(path.join(EXPERIMENTS_DIR, id));
    this.sim = new Simulation(config, restore?.state);
    if (restore) {
      this.sim.memory.load(this.db.loadMemories(restore.tick));
      this.lastAutosaveTick = restore.tick;
    } else {
      this.db.setMeta('config', config);
      this.db.setMeta('created', new Date().toISOString());
    }
    this.db.setMeta('name', config.name);
    const spent = restore?.state?.apiSpent ?? 0;
    this.cognition = new Cognition(this.sim, config, spent);
    if (restore?.state?.cognitionStats) this.cognition.stats = { ...this.cognition.stats, ...restore.state.cognitionStats, inFlight: 0 };
    this.wire();
    if (!restore) {
      this.sim.emit({ type: 'experiment_start', text: `${this.sim.agents.length} survivors entered the world (seed "${config.seed}").`, importance: 10, actors: [], radius: -1, data: { groups: config.groups } });
      this.db.saveSnapshot(0, 'Initial state', 'initial', this.saveState());
    } else {
      this.sim.emit({ type: 'experiment_loaded', text: `Experiment resumed from a saved state at ${timeOfDay(this.sim.tick).label}.`, importance: 2, actors: [], radius: -1 });
    }
  }

  private wire() {
    const sim = this.sim;
    sim.memory.onAdd = (m) => this.db.queueMemory(m);
    sim.memory.onUpdate = (m) => this.db.queueMemoryUpdate(m);
    sim.listeners.event = (e) => {
      this.db.queueEvent(e);
      this.pendingEvents.push({ id: e.id, tick: e.tick, type: e.type, text: e.text, importance: e.importance, actors: e.actors, x: e.x, y: e.y, data: e.data });
    };
    sim.listeners.speech = (agentId, text, kind, meta) => this.broadcast({ t: 'speech', agentId, text, tick: sim.tick, kind, ...(meta ?? {}) });
    sim.listeners.fx = (kind, x, y, x2, y2) => this.broadcast({ t: 'fx', kind, x, y, x2, y2 });
    sim.listeners.message = (conversationId, m) => this.db.queueMessage({ conversationId, ...m });
    this.cognition.onRecord = (r) => this.db.queueDecision(r);
    this.cognition.onPauseRequest = (reason) => {
      if (!this.running) return;
      this.pause(`Paused automatically: ${reason}. Fix the provider or budget, then resume — or enable the traditional-AI fallback in settings.`);
      this.sim.emit({ type: 'auto_pause', text: `The experiment paused automatically: ${reason}.`, importance: 4, actors: [], radius: -1 });
    };
  }

  saveState() {
    return { ...this.sim.serialize(), apiSpent: this.cognition.budget.spent, cognitionStats: this.cognition.stats, speed: this.speed };
  }

  start() {
    if (this.timer) return;
    this.last = Date.now();
    this.timer = setInterval(() => this.loop(), 50);
  }

  resume() {
    if (this.sim.ended) return;
    this.running = true; this.pausedReason = null;
    this.cognition.resetProviders();
    this.last = Date.now();
  }
  pause(reason: string | null = null) { this.running = false; this.pausedReason = reason; }

  setSpeed(s: number) { this.speed = Math.max(0.25, Math.min(32, s)); }

  private ticksPerSecond() { return (MINUTES_PER_DAY / this.config.dayLengthSeconds) * this.speed; }

  private loop() {
    const now = Date.now();
    const dt = Math.min(0.5, (now - this.last) / 1000);
    this.last = now;
    const sim = this.sim;
    if (this.running && !sim.ended) {
      this.cognition.pump();
      this.acc += dt * this.ticksPerSecond();
      let steps = 0;
      while (this.acc >= 1 && steps < 60) {
        if (this.config.timeMode === 'fair') {
          this.blockedOnCognition = sim.agents.filter((a) => sim.blockedOnCognition(a)).length;
          if (this.blockedOnCognition > 0) { this.acc = Math.min(this.acc, 1); if (!this.blockedSince) this.blockedSince = now; break; }
          this.blockedSince = 0;
        }
        sim.step();
        this.acc -= 1;
        steps++;
        this.afterTick();
        if (steps % 4 === 0) this.cognition.pump();
      }
      if (this.acc > 30) this.acc = 30;
      if (sim.ended) {
        this.running = false;
        this.pausedReason = 'Experiment ended: ' + sim.ended;
        this.db.saveSnapshot(sim.tick, 'Final state', 'final', this.saveState());
        this.db.setMeta('ended', { reason: sim.ended, tick: sim.tick });
      }
    } else {
      this.blockedOnCognition = sim.agents.filter((a) => sim.blockedOnCognition(a)).length;
    }
    // network
    // send a snapshot right after the world advances (at most ~10 a second), so every snapshot
    // shows real movement and arrives at a steady rhythm; otherwise a heartbeat each second
    const advanced = sim.tick !== this.lastFrameTick;
    if ((advanced && now - this.lastFrame >= 90) || now - this.lastFrame > 1000) {
      this.lastFrame = now;
      this.lastFrameTick = sim.tick;
      this.broadcast({ t: 'frame', tick: sim.tick, agents: V.agentFrames(sim), animals: V.animalFrames(sim), zones: V.zoneViews(sim) });
      if (this.pendingEvents.length) { this.broadcast({ t: 'events', events: this.pendingEvents }); this.pendingEvents = []; }
      if (sim.dirty.nodes.size) { this.broadcast({ t: 'nodes', nodes: V.nodeViews(sim, sim.dirty.nodes) }); sim.dirty.nodes.clear(); }
    }
    if ((sim.dirty.structures || sim.dirty.containers) && now - this.lastStructs > 700) {
      this.lastStructs = now;
      if (sim.dirty.structures) this.broadcast({ t: 'structures', structures: V.structureViews(sim), corpses: V.corpseViews(sim), settlements: V.settlementViews(sim) });
      if (sim.dirty.containers) this.broadcast({ t: 'containers', containers: V.containerViews(sim) });
      sim.dirty.structures = false; sim.dirty.containers = false;
    }
    if (now - this.lastStats > 500) { this.lastStats = now; this.broadcast({ t: 'stats', stats: this.stats() }); }
    if (now - this.lastAgents > 1000) {
      this.lastAgents = now;
      this.broadcast({ t: 'agents', agents: V.agentSummaries(sim, this.config) });
      if (sim.dirty.groups || sim.tick % 30 === 0) { this.broadcast({ t: 'groups', groups: V.groupViews(sim) }); sim.dirty.groups = false; }
      this.broadcast({ t: 'territory', ...sim.territory });
    }
    if (now - this.lastFlush > 1000) { this.lastFlush = now; try { this.db.flush(); } catch (e) { console.error('DB flush failed', e); } }
  }

  private afterTick() {
    const sim = this.sim;
    if (sim.tick % 5 === 0) {
      this.db.queueFrame(sim.tick, { a: sim.agents.filter((a) => a.alive).map((a) => [a.id, Math.round(a.x * 10) / 10, Math.round(a.y * 10) / 10, a.anim === 'walk' ? 1 : a.anim === 'attack' ? 2 : a.sleeping ? 3 : a.anim === 'work' || a.anim === 'build' ? 4 : 0, a.facing, Math.round(a.health), a.groupId ?? 0]), s: sim.tick % 60 === 0 ? V.structureViews(sim) : undefined });
    }
    if (sim.tick % 60 === 0) this.db.queueMetric(sim.tick, V.metricsRow(sim, this.cognition.stats));
    if (sim.tick - this.lastAutosaveTick >= this.config.autosaveMinutes) {
      this.lastAutosaveTick = sim.tick;
      try { this.db.saveSnapshot(sim.tick, `Autosave ${timeOfDay(sim.tick).label}`, 'auto', this.saveState()); } catch (e) { console.error('Autosave failed', e); }
    }
  }

  stats(): StatsView {
    const c = this.cognition;
    return {
      ...V.summaryStats(this.sim),
      running: this.running, speed: this.speed, timeMode: this.config.timeMode, blockedOnCognition: this.blockedOnCognition,
      api: {
        requests: c.stats.requests, inFlight: c.inFlightCount(), queued: this.sim.agents.filter((a) => this.sim.needsDecision(a)).length,
        failures: c.stats.failures, invalid: c.stats.invalid, inputTokens: c.stats.inputTokens, outputTokens: c.stats.outputTokens,
        costUsd: c.stats.costUsd, reservedUsd: c.budget.reserved, budgetUsd: c.budget.limit, status: c.status(),
        avgLatencyMs: c.stats.latencyCount ? c.stats.latencySum / c.stats.latencyCount : 0,
      },
      ended: this.sim.ended, pausedReason: this.pausedReason ?? (this.cognition.unavailableReason && this.config.onUnavailable === 'wait' ? `Waiting for AI provider: ${this.cognition.unavailableReason}` : null),
      zone: this.sim.zone ? { x: this.sim.zone.x, y: this.sim.zone.y, r: this.sim.zone.r, active: this.sim.zoneActive(), startsIn: Math.max(0, (this.sim.zone.startTick ?? 0) - this.sim.tick), finalR: this.sim.zone.finalR, endsIn: Math.max(0, (this.sim.zone.endTick ?? 0) - this.sim.tick) } : null, sandbox: this.config.sandbox, interventions: this.sim.interventions.length,
      season: this.config.seasons ? seasonAt(this.sim.tick, this.config.seasonLengthDays) : null,
    };
  }

  /** An automatic snapshot (only the most recent 12 are kept). */
  autoSave(label: string): number {
    return this.db.saveSnapshot(this.sim.tick, label, 'auto', this.saveState());
  }

  manualSave(label: string): number {
    return this.db.saveSnapshot(this.sim.tick, label || `Manual save ${timeOfDay(this.sim.tick).label}`, 'manual', this.saveState());
  }

  end(reason = 'The observer ended the experiment.') {
    if (!this.sim.ended) {
      this.sim.ended = reason;
      this.sim.emit({ type: 'experiment_end', text: `Experiment ended: ${reason}`, importance: 10, actors: [], radius: -1 });
    }
    this.running = false;
    this.pausedReason = 'Experiment ended: ' + reason;
    this.db.saveSnapshot(this.sim.tick, 'Final state', 'final', this.saveState());
    this.db.setMeta('ended', { reason, tick: this.sim.tick });
  }

  dispose() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.cognition.stop();
    this.db.close();
  }

  /** Observer intervention (sandbox mode only). Always recorded in history and analytics. */
  intervene(type: string, p: { x?: number; y?: number; radius?: number; kind?: string; count?: number }): string {
    if (!this.config.sandbox) throw new Error('Interventions are only available in sandbox mode.');
    const sim = this.sim;
    const rng = new Rng(`intervention:${sim.tick}:${type}`);
    const x = p.x ?? sim.world.w / 2, y = p.y ?? sim.world.h / 2, r = p.radius ?? 25;
    let detail = '';
    switch (type) {
      case 'resource_shortage': {
        let n = 0;
        for (const nd of sim.world.nodes) if (Math.hypot(nd.x - x, nd.y - y) <= r && ['berry_bush', 'herb', 'wild_wheat'].includes(nd.kind)) { sim.world.setNodeAmount(nd, nd.amount * 0.2); sim.dirty.nodes.add(nd.id); n++; }
        detail = `Food plants within ${r} tiles of (${Math.round(x)},${Math.round(y)}) withered (${n} sources reduced by 80%).`;
        break;
      }
      case 'remove_resources': {
        let n = 0;
        for (const nd of sim.world.nodes) if (Math.hypot(nd.x - x, nd.y - y) <= r) { sim.world.setNodeAmount(nd, 0); sim.dirty.nodes.add(nd.id); n++; }
        detail = `${n} resource sources within ${r} tiles of (${Math.round(x)},${Math.round(y)}) were removed.`;
        break;
      }
      case 'supply_cache': {
        const id = `cont_cache_${sim.tick}`;
        const inv = lootFor(p.kind ?? 'warehouse', rng, 1.5);
        sim.world.containers.push({ id, kind: 'supply cache', x: Math.floor(x), y: Math.floor(y), ruinId: 'intervention', inventory: inv, searchedBy: [] });
        sim.dirty.containers = true;
        detail = `A supply cache appeared at (${Math.floor(x)},${Math.floor(y)}) containing ${Object.entries(inv).map(([k, v]) => `${v} ${k}`).join(', ')}.`;
        break;
      }
      case 'arm_t1': case 'arm_t3': {
        const top = type === 'arm_t3';
        const pool = (cat: string, slot?: string) => Object.values(ITEMS).filter((i) => i.category === cat && (slot ? (i.slot ?? 'body') === slot : true) && !i.throwable && !i.explosive?.structure && (top ? (i.tier ?? 0) >= 2 : i.tier === 1));
        const weapons = pool('weapon'), bodies = pool('armor', 'body'), heads = pool('armor', 'head');
        const got: string[] = [];
        for (const a of sim.agents) {
          if (!a.alive || Math.hypot(a.x - x, a.y - y) > r) continue;
          const w = rng.pick(weapons), b = rng.pick(bodies), h = rng.pick(heads);
          for (const it of [w, b, h]) if (it) sim.addItem(a.inventory, it.id, 1);
          if (w?.ammo) sim.addItem(a.inventory, w.ammo, w.ammo === 'rockets' ? 3 : 24);
          a.equipped.weapon = w?.id ?? a.equipped.weapon; a.equipped.armor = b?.id ?? a.equipped.armor; a.equipped.head = h?.id ?? a.equipped.head;
          sim.feedback(a, `A mysterious crate of gear appeared at your feet: ${[w, b, h].filter(Boolean).map((i) => i!.name.toLowerCase()).join(', ')}.`, 'event');
          got.push(a.name);
        }
        detail = `${got.length} survivors near (${Math.round(x)},${Math.round(y)}) received ${top ? 'military' : 'salvage'} gear.`;
        break;
      }
      case 'disease': {
        const victims = sim.agents.filter((a) => a.alive && Math.hypot(a.x - x, a.y - y) <= r);
        const n = Math.min(victims.length, p.count ?? 5);
        rng.shuffle(victims).slice(0, n).forEach((a) => { a.illness = 70; sim.feedback(a, 'You feel suddenly feverish and weak.', 'event'); });
        sim.diseaseUntil = sim.tick + MINUTES_PER_DAY * 2;
        detail = `A contagious illness broke out near (${Math.round(x)},${Math.round(y)}): ${n} people fell ill.`;
        break;
      }
      case 'disaster': {
        let damaged = 0;
        for (const s of sim.world.structures.values()) if (Math.hypot(s.x - x, s.y - y) <= r) { s.hp -= s.maxHp * 0.6; damaged++; if (s.hp <= 0) sim.world.removeStructure(s.id); }
        for (const a of sim.agents) if (a.alive && Math.hypot(a.x - x, a.y - y) <= r) { a.health -= 15; sim.feedback(a, 'An earthquake shook the ground violently!', 'event'); sim.trigger(a, 'immediate_threat'); if (a.health <= 0) sim.kill(a, 'natural disaster', null); }
        sim.weather = { kind: 'storm', until: sim.tick + 240 };
        sim.dirty.structures = true;
        detail = `An earthquake struck around (${Math.round(x)},${Math.round(y)}), damaging ${damaged} structures.`;
        break;
      }
      case 'weather': {
        const k = (p.kind ?? 'storm') as Simulation['weather']['kind'];
        sim.weather = { kind: k, until: sim.tick + 360 };
        detail = `The observer set the weather to ${k}.`;
        break;
      }
      case 'difficulty': {
        sim.difficultyScale = p.kind === 'harsh' ? 1.35 : p.kind === 'gentle' ? 0.7 : 1;
        detail = `Environmental difficulty changed to ${p.kind ?? 'normal'}.`;
        break;
      }
      case 'wildlife': {
        const n = p.count ?? 4;
        for (let i = 0; i < n; i++) {
          const pt = sim.world.nearestPassable(x + rng.int(-5, 5), y + rng.int(-5, 5), 8);
          if (!pt) continue;
          sim.world.animals.push({ id: `wolf_i${sim.tick}_${i}`, kind: 'wolf', x: pt[0] + 0.5, y: pt[1] + 0.5, hp: 40, facing: 0, anim: 'idle', tx: pt[0], ty: pt[1], homeX: pt[0], homeY: pt[1], cooldown: 0 });
        }
        detail = `${n} wolves were released near (${Math.round(x)},${Math.round(y)}).`;
        break;
      }
      default: throw new Error(`Unknown intervention "${type}".`);
    }
    sim.interventions.push({ tick: sim.tick, type, detail });
    sim.counters.interventions++;
    sim.emit({ type: 'intervention', text: `[OBSERVER INTERVENTION] ${detail}`, importance: 8, actors: [], x, y, radius: -1, data: { intervention: type, ...p } });
    return detail;
  }
}

// -------------------------------------------------------------- experiment registry on disk

export function listExperiments() {
  if (!fs.existsSync(EXPERIMENTS_DIR)) return [];
  return fs.readdirSync(EXPERIMENTS_DIR).filter((d) => fs.existsSync(path.join(EXPERIMENTS_DIR, d, 'sim.db'))).map((id) => {
    const db = new ExperimentDB(path.join(EXPERIMENTS_DIR, id));
    try {
      const config = db.getMeta<ExperimentConfig>('config');
      const snaps = db.listSnapshots();
      const ended = db.getMeta<{ reason: string; tick: number }>('ended');
      return { id, name: config?.name ?? id, preset: config?.preset, created: db.getMeta<string>('created'), lastTick: snaps[0]?.tick ?? 0, lastDay: timeOfDay(snaps[0]?.tick ?? 0).day, snapshots: snaps.length, ended: ended?.reason ?? null, agents: config?.groups.reduce((s, g) => s + g.count, 0) ?? 0, seed: config?.seed };
    } finally { db.close(); }
  }).sort((a, b) => String(b.created).localeCompare(String(a.created)));
}

export function loadConfig(id: string): ExperimentConfig {
  const db = new ExperimentDB(path.join(EXPERIMENTS_DIR, id));
  try {
    const c = db.getMeta<ExperimentConfig>('config');
    if (!c) throw new Error('Experiment has no stored configuration.');
    return ExperimentConfigSchema.parse(c);
  } finally { db.close(); }
}

export function newExperimentId(name: string) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'experiment';
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  return `${stamp}-${slug}`;
}

/** Creates a new experiment directory that branches from a snapshot of another one. */
export function branchExperiment(sourceId: string, snapshotId: number): string {
  const src = path.join(EXPERIMENTS_DIR, sourceId);
  const config = loadConfig(sourceId);
  const id = newExperimentId(config.name + '-branch');
  const dst = path.join(EXPERIMENTS_DIR, id);
  fs.mkdirSync(dst, { recursive: true });
  const srcDb = new ExperimentDB(src);
  srcDb.flush();
  srcDb.db.exec(`VACUUM INTO '${path.join(dst, 'sim.db').replace(/'/g, "''")}'`);
  srcDb.close();
  const db = new ExperimentDB(dst);
  const snap = db.loadSnapshot(snapshotId);
  if (!snap) throw new Error('Snapshot not found.');
  db.truncateAfter(snap.tick);
  db.setMeta('created', new Date().toISOString());
  db.setMeta('branchedFrom', { experiment: sourceId, snapshot: snapshotId, tick: snap.tick });
  db.db.prepare("DELETE FROM meta WHERE key='ended'").run();
  db.close();
  return id;
}

void STRUCTURES;
