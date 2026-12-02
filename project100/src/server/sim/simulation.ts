import { Rng } from '../../shared/rng';
import { MAP_SIZES, type ExperimentConfig } from '../../shared/config';
import { ITEMS, STRUCTURES, NODES, MINUTES_PER_DAY, T, darkness, timeOfDay, itemWeight, CARRY_CAPACITY, seasonAt, type Skill, type Season } from '../../shared/catalog';
import { lootFor } from './loot';
import { damageAgent } from './combat';
import { armorOf, warmthOf, carriesLight, visionBonus, carryCapacity, illnessResistOf, stealthOf, hasNightVision, bestOf, ammoOptions } from './gear';
import { QUICK_ACTIONS, type Decision } from '../../shared/decision';
import { generateWorld } from './worldgen';
import { World } from './world';
import { createAgents, emptyRelationship } from './agents';
import { MemoryBank, type MemoryKind } from '../memory/memory';
import type { Agent, Agreement, Conversation, Group, Proposal, Relationship, Settlement, Task, WorldEvent, Action, Structure } from './types';
import { beginAction, stepTask, cancelTask, destroyStructure } from './actions';
import { updateAnimals } from './wildlife';
import { socialUpkeep } from './social';
import { groupUpkeep } from './groups';
import { computeTerritory, detectSettlements } from './territory';

export interface SimListeners {
  event?: (e: WorldEvent) => void;
  speech?: (agentId: string, text: string, kind: 'say' | 'think', meta?: { to?: string | null; conv?: string; heard?: number }) => void;
  fx?: (kind: 'arrow' | 'bullet' | 'hit' | 'death' | 'explosion' | 'throw' | 'rocket' | 'fire', x: number, y: number, x2?: number, y2?: number) => void;
  message?: (conversationId: string, m: { tick: number; speakerId: string; text: string; addressee: string | null; hearers: string[] }) => void;
}

export interface Counters {
  conversations: number; messages: number; trades: number; gifts: number; itemsGiven: number; attacks: number; kills: number; thefts: number;
  agreements: number; agreementsFulfilled: number; betrayals: number; alliances: number; groupsFounded: number; leadershipChanges: number;
  medicalAssists: number; structuresCompleted: number; proposalsAccepted: number; proposalsRejected: number; votes: number;
  produced: Record<string, number>; consumed: Record<string, number>; deathsByCause: Record<string, number>;
  failedActions: number; completedActions: number; interventions: number;
  raids: number; explosions: number; supplyDrops: number;
}

export function newCounters(): Counters {
  return {
    conversations: 0, messages: 0, trades: 0, gifts: 0, itemsGiven: 0, attacks: 0, kills: 0, thefts: 0, agreements: 0, agreementsFulfilled: 0,
    betrayals: 0, alliances: 0, groupsFounded: 0, leadershipChanges: 0, medicalAssists: 0, structuresCompleted: 0, proposalsAccepted: 0,
    proposalsRejected: 0, votes: 0, produced: {}, consumed: {}, deathsByCause: {}, failedActions: 0, completedActions: 0, interventions: 0,
    raids: 0, explosions: 0, supplyDrops: 0,
  };
}

export const URGENT_TRIGGERS = new Set(['attacked', 'immediate_threat', 'message_received', 'proposal_received', 'critical_thirst', 'critical_hunger', 'low_health', 'theft_detected', 'first_awakening']);

const GROUP_COLORS = ['#e6194b', '#3cb44b', '#ffe119', '#4363d8', '#f58231', '#911eb4', '#46f0f0', '#f032e6', '#bcf60c', '#fabebe', '#008080', '#e6beff', '#9a6324', '#fffac8', '#800000', '#aaffc3', '#808000', '#ffd8b1', '#000075', '#a9a9a9'];

export class Simulation {
  config: ExperimentConfig;
  world: World;
  agents: Agent[];
  agentById = new Map<string, Agent>();
  groups = new Map<string, Group>();
  proposals = new Map<string, Proposal>();
  conversations = new Map<string, Conversation>();
  agreements = new Map<string, Agreement>();
  settlements = new Map<string, Settlement>();
  memory = new MemoryBank();
  rng: Rng;
  tick = 0;
  nextEventId = 1;
  nextId = 1;
  weather: { kind: 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog'; until: number } = { kind: 'clear', until: 360 };
  /** Safe zone: fixed centre, radius shrinking from startR to finalR between startTick and endTick. */
  zone: { x: number; y: number; r: number; startR?: number; finalR?: number; startTick?: number; endTick?: number; warned?: number } | null = null;
  counters: Counters = newCounters();
  ended: string | null = null;
  territory: { cell: number; w: number; h: number; owners: (string | null)[] } = { cell: 8, w: 0, h: 0, owners: [] };
  listeners: SimListeners = {};
  dirty = { structures: true, nodes: new Set<number>(), containers: true, groups: true };
  /** Per-region fish stock (0..1). */
  fishStock: number[] = [];
  diseaseUntil = 0;
  difficultyScale = 1;
  interventions: { tick: number; type: string; detail: string }[] = [];
  recentEvents: WorldEvent[] = [];
  explosions: { x: number; y: number; at: number; target: string | null; by: string | null; item?: string }[] = [];
  /** Smoke clouds and flares on the ground. */
  zones: { kind: 'smoke' | 'flare'; x: number; y: number; r: number; until: number; by: string | null }[] = [];
  nextDropTick = -1;
  dropCount = 0;
  lastSeasonIndex = -1;

  constructor(config: ExperimentConfig, restore?: SimulationSave) {
    this.config = config;
    const [w, h] = MAP_SIZES[config.mapSize];
    const gen = generateWorld(config.seed, w, h, config.resourceAbundance, config.wildlife, config.monuments ?? false);
    this.world = new World(gen);
    this.rng = new Rng('sim:' + config.seed);
    this.difficultyScale = config.difficulty === 'gentle' ? 0.7 : config.difficulty === 'harsh' ? 1.35 : 1;
    this.fishStock = this.world.regions.map(() => 1);
    if (restore) {
      this.agents = [];
      this.restore(restore);
    } else {
      this.agents = createAgents(config, this.world);
      for (const a of this.agents) { this.agentById.set(a.id, a); this.world.updateAgentCell(a.id, a.x, a.y); }
      if (config.shrinkingZone) this.zone = { x: w / 2, y: h / 2, r: Math.hypot(w, h) / 2, startR: Math.hypot(w, h) / 2, finalR: 8, startTick: 0, endTick: 8 * MINUTES_PER_DAY };
      else if (config.endgame) this.zone = this.planEndgameZone();
      this.monumentFixtures(true);
      this.spreadRumours();
      // Everyone begins knowing only where they stand.
      for (const a of this.agents) this.perceive(a, true);
    }
  }

  // ======================================================== identity helpers
  newId(prefix: string): string { return `${prefix}_${(this.nextId++).toString(36)}`; }
  get time() { return timeOfDay(this.tick); }
  alive(): Agent[] { return this.agents.filter((a) => a.alive); }
  agent(id: string | null | undefined): Agent | undefined { return id ? this.agentById.get(id) : undefined; }

  /** How `viewer` refers to agent `id`: name if known, otherwise a description with the id. */
  nameFor(viewer: Agent | null, id: string): string {
    const target = this.agentById.get(id);
    if (!target) return id;
    if (!viewer) return target.name;
    if (viewer.id === id) return 'you';
    const k = viewer.knownAgents[id];
    if (k?.nameKnown) return `${target.name} [${id}]`;
    return `an unfamiliar survivor [${id}]`;
  }

  rel(a: Agent, otherId: string): Relationship {
    let r = a.relationships[otherId];
    if (!r) { r = emptyRelationship(); a.relationships[otherId] = r; }
    return r;
  }

  /** Mechanical relationship change, modulated by the observer's personality. */
  adjustRel(a: Agent, otherId: string, d: Partial<Record<'trust' | 'affinity' | 'fear' | 'respect' | 'loyalty' | 'suspicion' | 'gratitude' | 'resentment' | 'familiarity', number>>, note?: string) {
    if (!a.alive || a.id === otherId) return;
    const r = this.rel(a, otherId);
    const p = a.personality;
    for (const [k, v0] of Object.entries(d) as [keyof Relationship, number][]) {
      let v = v0;
      if (k === 'trust') v = v > 0 ? v * (1.2 - p.paranoia / 120) : v * (0.7 + p.paranoia / 120);
      if (k === 'fear') v = v * (1.4 - p.courage / 100);
      if (k === 'resentment') v = v * (0.6 + (100 - p.empathy) / 200 + p.aggression / 250);
      if (k === 'gratitude') v = v * (0.6 + p.empathy / 150);
      const min = ['trust', 'affinity', 'respect'].includes(k) ? -100 : 0;
      (r as any)[k] = Math.max(min, Math.min(100, ((r as any)[k] as number) + v));
    }
    r.lastInteractionTick = this.tick;
    r.interactions++;
    if (note) { r.notes.push(`Day ${this.time.day}: ${note}`); if (r.notes.length > 8) r.notes.shift(); }
  }

  // ======================================================== events, memory, feedback
  /**
   * Records an authoritative event. `wtext` (optional) is how witnesses perceive it, with {0},{1}...
   * replaced by each witness's own way of referring to actors[0], actors[1]...
   */
  emit(e: { type: string; text: string; importance: number; actors: string[]; x?: number; y?: number; data?: Record<string, unknown>; radius: number; wtext?: string; witnessImportance?: number; witnessTrigger?: string }): WorldEvent {
    const ev: WorldEvent = { id: this.nextEventId++, tick: this.tick, type: e.type, text: e.text, importance: e.importance, actors: e.actors, x: e.x, y: e.y, data: e.data, radius: e.radius };
    this.recentEvents.push(ev);
    if (this.recentEvents.length > 300) this.recentEvents.splice(0, this.recentEvents.length - 300);
    this.listeners.event?.(ev);
    if (e.radius > 0 && e.x !== undefined && e.y !== undefined && e.wtext) {
      for (const id of this.world.agentsNear(e.x, e.y, e.radius)) {
        const w = this.agentById.get(id);
        if (!w || !w.alive || e.actors.includes(id)) continue;
        const d = Math.hypot(w.x - e.x, w.y - e.y);
        if (d > e.radius) continue;
        if (w.sleeping && d > 3) continue;
        const text = e.wtext.replace(/\{(\d)\}/g, (_, k) => this.nameFor(w, e.actors[Number(k)]));
        this.remember(w, 'episodic', `I saw: ${text}`, e.witnessImportance ?? Math.max(2, e.importance - 1), 'witnessed', e.actors);
        this.feedback(w, `Witnessed: ${text}`, 'event');
        if (e.witnessTrigger) this.trigger(w, e.witnessTrigger);
      }
    }
    return ev;
  }

  remember(a: Agent, kind: MemoryKind, text: string, importance: number, source = 'self', about: string[] = []) {
    if (!a.alive) return;
    this.memory.add(a.id, this.tick, kind, `[${this.time.label}] ${text}`, importance, source, about);
  }

  feedback(a: Agent, text: string, kind: 'result' | 'failure' | 'event' | 'message' = 'result') {
    if (!a.alive) return;
    a.feedback.push({ tick: this.tick, text, kind });
    if (a.feedback.length > 30) a.feedback.splice(0, a.feedback.length - 30);
  }

  trigger(a: Agent, reason: string) {
    if (!a.alive) return;
    if (!a.triggers.includes(reason)) a.triggers.push(reason);
  }

  say(a: Agent, text: string, meta: { to?: string | null; conv?: string; heard?: number } = {}) { this.listeners.speech?.(a.id, text, 'say', meta); }

  produced(item: string, q: number) { this.counters.produced[item] = (this.counters.produced[item] ?? 0) + q; }
  consumed(item: string, q: number) { this.counters.consumed[item] = (this.counters.consumed[item] ?? 0) + q; }

  // ======================================================== inventory helpers (authoritative)
  has(a: { inventory: Record<string, number> }, item: string, q = 1): boolean { return (a.inventory[item] ?? 0) >= q; }
  addItem(inv: Record<string, number>, item: string, q: number) { if (q <= 0) return; inv[item] = (inv[item] ?? 0) + q; }
  removeItem(inv: Record<string, number>, item: string, q: number): boolean {
    if ((inv[item] ?? 0) < q) return false;
    inv[item] -= q;
    if (inv[item] <= 0) delete inv[item];
    return true;
  }
  carryCap(a: Agent): number { return carryCapacity(a, CARRY_CAPACITY); }
  carryRoom(a: Agent): number { return this.carryCap(a) - itemWeight(a.inventory); }
  /** Max units of item that fit in the agent's carrying capacity. */
  fits(a: Agent, item: string): number { return Math.max(0, Math.floor(this.carryRoom(a) / (ITEMS[item]?.weight ?? 1) + 1e-6)); }
  ensureEquipValid(a: Agent) {
    if (a.equipped.weapon && !a.inventory[a.equipped.weapon]) a.equipped.weapon = null;
    if (a.equipped.armor && !a.inventory[a.equipped.armor]) a.equipped.armor = null;
    if (a.equipped.head && !a.inventory[a.equipped.head]) a.equipped.head = null;
  }
  skillUp(a: Agent, s: Skill, amt = 0.15) { a.skills[s] = Math.min(100, a.skills[s] + amt * (1 + a.personality.curiosity / 200)); }

  // ======================================================== decisions
  needsDecision(a: Agent): boolean {
    if (!a.alive || a.pending) return false;
    if (a.controller === 'llm' && a.fallbackActive === false && false) return false;
    const gap = this.tick - a.lastDecisionTick;
    const urgent = a.triggers.some((t) => URGENT_TRIGGERS.has(t));
    if (urgent) return gap >= 2;
    const minGap = this.config.minDecisionGapMinutes * (a.invalidDecisions > 2 && a.decisionCount > 0 && a.invalidDecisions / a.decisionCount > 0.5 ? 3 : 1);
    if (gap < minGap) return false;
    if (a.triggers.length > 0) return true;
    if (!a.task && a.queue.length === 0 && !a.sleeping) return true;
    if (gap >= this.config.decisionIntervalMinutes) return true;
    return false;
  }

  decisionPriority(a: Agent): number {
    let p = 0;
    for (const t of a.triggers) {
      if (t === 'attacked' || t === 'immediate_threat') p += 100;
      else if (t === 'message_received' || t === 'proposal_received') p += 60;
      else if (t.startsWith('critical') || t === 'low_health') p += 50;
      else p += 10;
    }
    if (!a.task) p += 20;
    p += Math.min(30, (this.tick - a.lastDecisionTick) / 10);
    return p;
  }

  /** True if this agent is idle and waiting on its cognitive layer (fair-time mode stalls the clock on these). */
  blockedOnCognition(a: Agent): boolean {
    if (!a.alive || !a.pending) return false;
    if (!a.task && a.queue.length === 0 && !a.sleeping) return true;
    return a.triggers.some((t) => URGENT_TRIGGERS.has(t));
  }

  /**
   * Applies a validated decision. The model only proposes; every action is validated against
   * world state when it starts, and failures are fed back to the agent.
   */
  applyDecision(a: Agent, d: Decision): { accepted: boolean; error?: string } {
    if (!a.alive) return { accepted: false, error: 'Agent is dead.' };
    a.thought = d.thought; a.emotion = d.emotion;
    a.shortTermGoal = d.shortTermGoal; a.longTermGoal = d.longTermGoal;
    if (d.combatStance) a.combatStance = d.combatStance;
    a.reconsiderWhen = (d.reconsiderWhen ?? []).slice(0, 10);
    a.lastDecision = d;
    for (const rn of d.relationshipNotes ?? []) {
      if (!a.knownAgents[rn.agentId] || rn.agentId === a.id) continue;
      const r = this.rel(a, rn.agentId);
      if (typeof rn.trust === 'number') r.trust = Math.max(-100, Math.min(100, r.trust + rn.trust));
      if (typeof rn.affinity === 'number') r.affinity = Math.max(-100, Math.min(100, r.affinity + rn.affinity));
      if (rn.note) { r.notes.push(`Day ${this.time.day} (my view): ${rn.note}`); if (r.notes.length > 8) r.notes.shift(); }
    }
    if (d.remember) this.remember(a, 'note', `Note to self: ${d.remember}`, 6, 'self');
    if (d.thought) this.listeners.speech?.(a.id, d.thought, 'think');

    const first = d.action;
    const then = (d.then ?? []).filter(Boolean) as Action[];
    if (first.type === 'continue') {
      if (then.length) a.queue = then;
      return { accepted: true };
    }
    if (QUICK_ACTIONS.has(first.type) || this.isQuickInRange(a, first)) {
      const res = beginAction(this, a, first);
      if (!res.ok) {
        this.actionFailed(a, first, res.error);
        return { accepted: false, error: res.error };
      }
      const st = stepTask(this, a, res.task);
      if (st === 'running') {
        // needs more time (e.g. moved out of range): becomes the main plan
        if (a.task) cancelTask(this, a, a.task);
        a.task = res.task; a.queue = then;
      } else {
        if (then.length) { if (a.task) cancelTask(this, a, a.task); a.task = null; a.queue = then; }
      }
      return { accepted: true };
    }
    if (a.task) cancelTask(this, a, a.task);
    a.task = null;
    a.queue = [first, ...then];
    this.startNext(a);
    return { accepted: true };
  }

  private isQuickInRange(a: Agent, act: Action): boolean {
    if (!['talk', 'give', 'offer_trade', 'propose_agreement', 'share_location', 'invite_to_group', 'treat', 'join_group'].includes(act.type)) return false;
    if (act.type === 'treat' && (!act.target || act.target === a.id || act.target === 'self')) return false;
    if (act.type === 'join_group') return true;
    const t = act.target ? this.agentById.get(act.target) : undefined;
    if (!t || !t.alive) return false;
    return Math.hypot(t.x - a.x, t.y - a.y) <= (act.type === 'give' || act.type === 'treat' ? 2 : 3.5);
  }

  /** Immediate physical-layer response (combat stance reflex). Replaces the current plan. */
  reflexAction(a: Agent, act: Action) {
    const res = beginAction(this, a, act);
    if (!res.ok) return;
    if (a.task) cancelTask(this, a, a.task);
    a.task = res.task; a.queue = [];
    res.task.data.reflex = true;
  }

  actionFailed(a: Agent, act: Action, error: string) {
    a.failedActions++;
    this.counters.failedActions++;
    this.feedback(a, `Your action "${act.type}" failed: ${error}`, 'failure');
    this.trigger(a, 'task_failed');
  }

  startNext(a: Agent) {
    while (!a.task && a.queue.length) {
      const act = a.queue.shift()!;
      const res = beginAction(this, a, act);
      if (res.ok) { a.task = res.task; return; }
      this.actionFailed(a, act, res.error);
      a.queue = [];
    }
  }

  // ======================================================== main tick
  step() {
    if (this.ended) return;
    this.tick++;
    const tod = this.time;
    this.updateWeather();
    if (this.zone) this.updateZone();

    for (const a of this.agents) {
      if (!a.alive) continue;
      this.survival(a, tod.isNight);
      if (!a.alive) continue;
      this.reflexes(a);
      if (a.task) {
        let r: ReturnType<typeof stepTask>;
        try { r = stepTask(this, a, a.task); }
        catch (e) {
          // A bug in one task must never corrupt or halt the world; the agent is told its action failed.
          console.error(`[sim] task ${a.task.type} of ${a.id} threw:`, e);
          this.actionFailed(a, a.task.action, 'something went wrong while carrying it out');
          r = 'failed';
        }
        if (r !== 'running') {
          a.task = null;
          if (r === 'done') { a.completedActions++; this.counters.completedActions++; }
          if (a.queue.length) this.startNext(a);
          else if (r === 'done') this.trigger(a, 'task_completed');
        }
      } else if (a.queue.length) {
        this.startNext(a);
      } else if (!a.sleeping) {
        a.anim = a.conversationId ? 'talk' : 'idle';
      }
      this.world.updateAgentCell(a.id, a.x, a.y);
      if ((this.tick + a.index) % 3 === 0) this.perceive(a, false);
    }
    this.separate();
    if (this.config.wildlife) updateAnimals(this);
    socialUpkeep(this);
    if (this.tick % 5 === 0) groupUpkeep(this);
    this.structureUpkeep();
    if (this.tick % 30 === 0) this.lootUpkeep();
    if (this.tick % 60 === 30) this.monumentFixtures(false);
    this.updateExplosions();
    this.updateZones();
    if (this.config.supplyDrops !== 'off') this.updateSupplyDrops();
    if (this.config.seasons && this.tick % 60 === 0) this.updateSeason();
    if (this.tick % 60 === 0) {
      this.regenerate();
      detectSettlements(this);
      computeTerritory(this);
    }
    // time-of-day triggers
    if (tod.hour === 21 && tod.minute === 0) for (const a of this.agents) if (a.alive && a.reconsiderWhen.includes('nightfall')) this.trigger(a, 'nightfall');
    if (tod.hour === 6 && tod.minute === 0) for (const a of this.agents) if (a.alive && (a.reconsiderWhen.includes('morning') || a.sleeping)) this.trigger(a, 'morning');
    if (tod.hour === 6 && tod.minute === 0) {
      const alive = this.alive().length;
      this.emit({ type: 'day_start', text: `Day ${tod.day} begins. ${alive} survivor${alive === 1 ? '' : 's'} remain.`, importance: 3, actors: [], radius: -1 });
    }
    // memory consolidation, staggered
    if (this.tick % 30 === 0) for (const a of this.agents) if (a.alive && (a.index + this.tick / 30) % 20 === 0) this.memory.consolidate(a.id, this.tick);
    this.checkEnd();
  }

  private updateWeather() {
    if (this.tick < this.weather.until) return;
    const r = this.rng.next();
    const harsh = this.config.difficulty === 'harsh' ? 0.08 : 0;
    const kind = r < 0.55 - harsh ? 'clear' : r < 0.72 - harsh ? 'cloudy' : r < 0.9 - harsh / 2 ? 'rain' : r < 0.96 ? 'storm' : 'fog';
    const prev = this.weather.kind;
    this.weather = { kind: kind as any, until: this.tick + this.rng.int(180, 480) };
    if (kind !== prev && (kind === 'storm' || kind === 'rain' || prev === 'storm')) {
      this.emit({ type: 'weather', text: kind === 'clear' || kind === 'cloudy' ? 'The weather clears.' : kind === 'rain' ? 'Rain begins to fall.' : kind === 'storm' ? 'A storm rolls in.' : 'Fog settles over the land.', importance: 1, actors: [], radius: -1 });
    }
  }

  /** Picks a liveable final circle (land with fresh water near the middle of the map) for the endgame. */
  private planEndgameZone(): NonNullable<Simulation['zone']> {
    const { w, h } = this.world;
    const rng = new Rng(`${this.config.seed}:endgame`);
    let cx = w / 2, cy = h / 2;
    // fresh water inside the final circle, so the last survivors can live there
    for (const reach of [7, 10, 14]) {
      let found = false;
      for (let i = 0; i < 400 && !found; i++) {
        const x = Math.floor(w * (0.3 + rng.next() * 0.4)), y = Math.floor(h * (0.3 + rng.next() * 0.4));
        if (!this.world.passable(x, y) || !this.world.drinkableNear(x + 0.5, y + 0.5, reach)) continue;
        cx = x + 0.5; cy = y + 0.5; found = true;
      }
      if (found) break;
    }
    const startR = Math.max(Math.hypot(cx, cy), Math.hypot(w - cx, cy), Math.hypot(cx, h - cy), Math.hypot(w - cx, h - cy)) + 2;
    const startTick = Math.round(this.config.endgameStartDay * MINUTES_PER_DAY);
    return { x: cx, y: cy, r: startR, startR, finalR: 14, startTick, endTick: startTick + Math.round(this.config.endgameDays * MINUTES_PER_DAY), warned: 0 };
  }

  zoneActive(): boolean { return !!this.zone && this.tick >= (this.zone.startTick ?? 0); }

  private updateZone() {
    const z = this.zone!;
    if (z.startTick !== undefined && z.endTick !== undefined && z.startR !== undefined && z.finalR !== undefined) {
      const left = z.startTick - this.tick;
      const where = `around (${Math.round(z.x)},${Math.round(z.y)})`;
      const warn = (level: number, text: string) => {
        if ((z.warned ?? 0) >= level) return;
        z.warned = level;
        this.emit({ type: 'zone', text, importance: 6, actors: [], radius: -1 });
        for (const a of this.agents) if (a.alive) { this.feedback(a, text, 'event'); this.remember(a, 'semantic', text, 7, 'witnessed'); this.trigger(a, 'zone_closing'); }
      };
      if (left > 0) {
        if (left <= MINUTES_PER_DAY) warn(1, `A warning spreads: in about a day the land will start becoming deadly from the edges inward. Only a circle ${where} will stay safe, shrinking over ${this.config.endgameDays} day(s) to a radius of about ${Math.round(z.finalR)} tiles.`);
        if (left <= 120) warn(2, `The safe zone ${where} starts closing in about two hours.`);
        return;
      }
      warn(3, `The safe zone ${where} has started closing. Anyone outside it is hurt more and more the longer they stay out.`);
      const p = Math.min(1, (this.tick - z.startTick) / Math.max(1, z.endTick - z.startTick));
      const r = z.startR + (z.finalR - z.startR) * p;
      if (Math.abs(r - z.r) > 0.05) z.r = r;
      if ((this.tick - z.startTick) % (MINUTES_PER_DAY / 2) === 0 && p < 1) {
        this.emit({ type: 'zone', text: `The safe zone has shrunk to a radius of ${Math.round(r)} tiles ${where}.`, importance: 4, actors: [], radius: -1 });
      }
      if (p >= 1) warn(4, `The safe zone has closed to its final size: a radius of ${Math.round(z.finalR)} tiles ${where}.`);
      return;
    }
    const [w, h] = [this.world.w, this.world.h];
    const day = this.tick / MINUTES_PER_DAY;
    const startR = Math.hypot(w, h) / 2;
    const target = Math.max(8, startR * Math.max(0.06, 1 - day / 8));
    if (z.r > target) z.r = Math.max(target, z.r - 0.02);
    if (this.tick % MINUTES_PER_DAY === 0) {
      this.emit({ type: 'zone', text: `The safe zone contracts to a radius of ${Math.round(target)} tiles around (${Math.round(z.x)},${Math.round(z.y)}).`, importance: 4, actors: [], radius: -1 });
    }
  }

  // ======================================================== seasons, supply drops, explosions
  season(): Season | null { return this.config.seasons ? seasonAt(this.tick, this.config.seasonLengthDays).season : null; }

  private updateSeason() {
    const s = seasonAt(this.tick, this.config.seasonLengthDays);
    if (s.index === this.lastSeasonIndex) return;
    this.lastSeasonIndex = s.index;
    const desc: Record<Season, string> = {
      spring: 'Spring has come: the thaw begins and plants grow quickly again.',
      summer: 'Summer has arrived: long hot days make people thirstier; nights are mild.',
      autumn: 'Autumn has come: plants grow slowly now and nights are turning cold. Winter follows.',
      winter: 'Winter has arrived: freezing nights, bitter cold in bad weather even by day, and wild plants and crops all but stop growing until spring.',
    };
    const len = this.config.seasonLengthDays;
    this.emit({ type: 'season', text: `${desc[s.season]} It lasts ${len} day${len === 1 ? '' : 's'}.`, importance: 6, actors: [], radius: -1, data: { season: s.season } });
    for (const a of this.agents) if (a.alive) { this.feedback(a, desc[s.season], 'event'); this.remember(a, 'semantic', desc[s.season], 6, 'witnessed'); this.trigger(a, 'season_change'); }
  }

  private updateSupplyDrops() {
    const [lo, hi] = this.config.supplyDrops === 'frequent' ? [0.5, 1.2] : [1.5, 3];
    if (this.nextDropTick < 0) this.nextDropTick = this.tick + Math.round(MINUTES_PER_DAY * this.rng.range(lo * 0.5, lo));
    if (this.tick < this.nextDropTick) return;
    this.nextDropTick = this.tick + Math.round(MINUTES_PER_DAY * this.rng.range(lo, hi));
    const w = this.world;
    for (let tries = 0; tries < 300; tries++) {
      const x = this.rng.int(6, w.w - 7), y = this.rng.int(6, w.h - 7);
      if (!w.mainland[w.idx(x, y)] || !w.passable(x, y) || w.terrainAt(x, y) === T.FLOOR || w.structureAt(x, y)) continue;
      const id = `drop_${++this.dropCount}`;
      const inv = lootFor('supply_drop', this.rng, 1);
      w.containers.push({ id, kind: 'supply drop', x, y, ruinId: 'drop', inventory: inv, searchedBy: [] });
      this.dirty.containers = true;
      this.counters.supplyDrops++;
      this.emit({ type: 'supply_drop', text: `A supply crate fell from the sky at (${x},${y}), trailing red smoke.`, importance: 6, actors: [], x, y, radius: -1, data: { container: id, contents: inv } });
      // the plane and smoke are seen from far away
      for (const a of this.agents) {
        if (!a.alive || a.sleeping) continue;
        const d = Math.hypot(a.x - x, a.y - y);
        if (d > 55) continue;
        const ang = Math.atan2(y - a.y, x - a.x);
        const dir = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'][(Math.round(ang / (Math.PI / 4)) + 8) % 8];
        a.knownPlaces[id] = { id, name: 'Supply drop (red smoke)', kind: 'supply_drop', x, y, source: 'seen', tick: this.tick, note: 'A crate dropped from a plane. Whatever is inside is unknown.' };
        a.knownPlaces['cont:' + id] = { id, name: 'supply drop crate', kind: 'container', x, y, source: 'seen', tick: this.tick };
        this.feedback(a, `A plane roars overhead and drops a supply crate trailing red smoke, about ${Math.round(d)} tiles ${dir} of you near (${x},${y}) [${id}]. Others may have seen it too.`, 'event');
        this.remember(a, 'episodic', `I saw a supply crate dropped from a plane near (${x},${y}).`, 5, 'witnessed');
        this.trigger(a, 'supply_drop');
      }
      return;
    }
  }

  private updateExplosions() {
    if (!this.explosions.length) return;
    const due = this.explosions.filter((e) => e.at <= this.tick);
    if (!due.length) return;
    this.explosions = this.explosions.filter((e) => e.at > this.tick);
    for (const e of due) {
      const by = e.by ? this.agentById.get(e.by) ?? null : null;
      const item = e.item ?? 'satchel_charge';
      const ex = ITEMS[item]?.explosive ?? { agent: 45, structure: 260, radius: 3 };
      const R = ex.radius;
      const fire = !!ex.fire;
      if (!fire) this.counters.explosions++;
      this.listeners.fx?.(fire ? 'fire' : 'explosion', e.x, e.y);
      const what = fire ? 'A fire bomb burst into flames' : 'An explosion went off';
      this.emit({ type: fire ? 'fire_bomb' : 'explosion', text: `${what} at (${Math.round(e.x)},${Math.round(e.y)})${by ? `, ${fire ? 'thrown' : 'set off'} by ${by.name}` : ''}.`, importance: fire ? 5 : 6, actors: by ? [by.id] : [], x: e.x, y: e.y, radius: fire ? 14 : 30, wtext: fire ? 'Someone threw a fire bomb nearby.' : 'A loud explosion went off nearby.', witnessTrigger: 'immediate_threat', data: { item } });
      for (const s of [...this.world.structures.values()]) {
        const d = this.distToStructure(e.x, e.y, s);
        if (d > R - 0.5 && s.id !== e.target) continue;
        let dmg = s.id === e.target || d < 0.6 ? ex.structure : ex.structure * 0.45 * Math.max(0, 1 - d / (R + 0.5));
        if (fire) dmg *= (s.tier ?? 0) === 0 ? 1 : (s.tier ?? 0) === 1 ? 0.15 : 0; // fire only really burns wood
        if (dmg <= 0) continue;
        s.hp -= dmg;
        this.dirty.structures = true;
        if (s.hp <= 0) destroyStructure(this, s, by, fire ? 'burned down' : 'blew up');
      }
      for (const id of this.world.agentsNear(e.x, e.y, Math.ceil(R))) {
        const a = this.agentById.get(id)!;
        const d = Math.hypot(a.x - e.x, a.y - e.y);
        if (!a.alive || d > R) continue;
        damageAgent(this, a, ex.agent * (1 - d / (R + 0.5)) * this.config.combatLethality * (1 - armorOf(a) * 0.5), by && by.id !== a.id ? by : null, item, fire ? 'burns' : 'explosion');
      }
      for (const an of this.world.animals) {
        if (an.hp <= 0) continue;
        const d = Math.hypot(an.x - e.x, an.y - e.y);
        if (d <= R) { an.hp -= ex.agent * (1 - d / (R + 0.5)); an.fleeFrom = by?.id ?? an.fleeFrom; }
      }
    }
  }

  // ======================================================== survival
  private survival(a: Agent, isNight: boolean) {
    const ds = this.difficultyScale;
    const sleeping = a.sleeping;
    const season = this.season();
    a.satiety = Math.max(0, a.satiety - 0.0231 * ds * (sleeping ? 0.6 : 1) * (a.anim === 'work' || a.anim === 'attack' ? 1.4 : 1) * (season === 'winter' ? 1.2 : 1));
    a.hydration = Math.max(0, a.hydration - 0.0463 * ds * (sleeping ? 0.6 : 1) * (this.weather.kind === 'clear' && !isNight ? 1.15 : 1) * (season === 'summer' ? 1.2 : 1));
    if (sleeping) {
      const st = a.sleepingIn ? this.world.structures.get(a.sleepingIn) : undefined;
      const shelter = st ? (STRUCTURES[st.type].shelter ?? 1) : 1 + 0.35 * bestOf(a, 'bedroll').v;
      a.energy = Math.min(100, a.energy + 0.22 * shelter);
    } else {
      const exertion = a.anim === 'walk' ? 1.1 : a.anim === 'work' || a.anim === 'build' ? 1.3 : a.anim === 'attack' ? 2 : 0.8;
      a.energy = Math.max(0, a.energy - 0.06 * exertion * (a.satiety < 20 ? 1.5 : 1) * (a.illness > 0 ? 1.5 : 1));
    }
    // exposure
    const exposed = !this.isSheltered(a);
    const badWeather = this.weather.kind === 'rain' || this.weather.kind === 'storm' || this.weather.kind === 'fog';
    const coldNight = isNight || this.weather.kind === 'storm' || (season === 'winter' && badWeather);
    if (coldNight && exposed) {
      const wet = this.weather.kind === 'rain' ? 1.6 : this.weather.kind === 'storm' ? 2.4 : 1;
      const seasonal = season === 'winter' ? (isNight ? 1.6 : 0.6) : season === 'autumn' && isNight ? 1.25 : season === 'summer' ? 0.6 : 1;
      a.cold = Math.min(100, a.cold + 0.09 * ds * wet * seasonal * (a.inventory.cloth ? 0.9 : 1) * (1 - warmthOf(a)));
    } else {
      a.cold = Math.max(0, a.cold - (exposed ? 0.12 : 0.35));
    }
    let dmg = 0;
    if (a.satiety <= 0) dmg += 0.03;
    if (a.hydration <= 0) dmg += 0.08;
    if (a.cold > 70) dmg += (a.cold - 70) * 0.002;
    if (a.bleeding > 0) {
      dmg += 0.12 * a.bleeding;
      if (this.rng.chance(0.004 / a.bleeding)) a.bleeding--;
    }
    if (a.illness > 0) {
      dmg += 0.015 * (a.illness / 50);
      a.illness = Math.max(0, a.illness - 0.02);
      if (this.tick < this.diseaseUntil && this.tick % 30 === 0) this.spreadDisease(a);
    }
    if (this.zone && this.zoneActive() && Math.hypot(a.x - this.zone.x, a.y - this.zone.y) > this.zone.r) {
      // the longer the zone has been closing, the deadlier it is outside
      const z = this.zone;
      const p = z.endTick && z.startTick !== undefined ? Math.min(1, (this.tick - z.startTick) / Math.max(1, z.endTick - z.startTick)) : 0.5;
      dmg += 0.06 + 0.18 * p;
      // the pain of the zone wakes you and makes you think again
      if ((this.tick + a.index) % 30 === 0) {
        if (a.sleeping) { a.sleeping = false; a.sleepingIn = null; if (a.task?.type === 'sleep') a.task = null; }
        this.feedback(a, `You are outside the safe zone and it is hurting you. Its centre is at (${Math.round(z.x)},${Math.round(z.y)}).`, 'event');
        this.trigger(a, 'zone_closing');
      }
    }
    if (dmg > 0) {
      a.health -= dmg;
    } else if (a.satiety > 40 && a.hydration > 40 && a.cold < 50) {
      const nearMed = this.nearStructure(a, 'medical_tent', 2, true);
      a.health = Math.min(100, a.health + (sleeping ? 0.06 : 0.02) * (nearMed ? 2 : 1));
    }
    if (a.health <= 0) {
      const cause = a.hydration <= 0 ? 'dehydration' : a.satiety <= 0 ? 'starvation' : a.bleeding > 0 ? 'blood loss' : a.cold > 70 ? 'exposure' : a.illness > 0 ? 'illness' : this.zone && this.zoneActive() ? 'the closing zone' : 'unknown causes';
      this.kill(a, cause, a.bleeding > 0 ? a.lastAttackedBy : null);
      return;
    }
    // thresholds → triggers
    if (a.hydration < 12 && !a.triggers.includes('critical_thirst') && this.tick % 60 === a.index % 60) this.trigger(a, 'critical_thirst');
    if (a.satiety < 10 && this.tick % 90 === a.index % 90) this.trigger(a, 'critical_hunger');
    if (a.health < 30 && this.tick % 120 === a.index % 120) this.trigger(a, 'low_health');
    if (a.surrenderedTo && this.tick - a.surrenderTick > 180) a.surrenderedTo = null;
  }

  isSheltered(a: Agent): boolean {
    if (a.sleepingIn) return true;
    if (a.sleeping && bestOf(a, 'bedroll').v > 0 && this.weather.kind !== 'storm') return true;
    if (this.nearLitFire(a.x, a.y, 3)) return true;
    const s = this.world.structureAt(Math.floor(a.x), Math.floor(a.y));
    if (s && s.complete && STRUCTURES[s.type].shelter) return true;
    if (this.world.terrainAt(a.x, a.y) === T.FLOOR) return this.weather.kind !== 'storm';
    return false;
  }

  inSmoke(x: number, y: number): boolean { return this.zones.some((z) => z.kind === 'smoke' && z.until > this.tick && Math.hypot(z.x - x, z.y - y) <= z.r); }
  inFlare(x: number, y: number): boolean { return this.zones.some((z) => z.kind === 'flare' && z.until > this.tick && Math.hypot(z.x - x, z.y - y) <= z.r); }

  /** Whether `a` can make out `o`: sight range, camouflage, smoke and flares. */
  canSee(a: Agent, o: Agent, vision = this.visionRadius(a)): boolean {
    const d = Math.hypot(o.x - a.x, o.y - a.y);
    if (d <= 1.5) return true;
    if (this.inSmoke(o.x, o.y) || this.inSmoke((a.x + o.x) / 2, (a.y + o.y) / 2)) return d <= 2;
    const night = darkness(this.tick) > 0.3;
    // a light in the dark gives you away from far off, whatever cover you are in
    const lit = night && (carriesLight(o) || this.nearLitFire(o.x, o.y, 2) || this.inFlare(o.x, o.y));
    const fighting = o.anim === 'attack';
    let range = lit ? Math.max(vision, 13) : vision;
    range *= fighting ? 1 : stealthOf(o);
    range *= lit ? Math.max(0.85, this.cover(o).factor) : this.cover(o).factor;
    if (d > range) return false;
    // line of sight: walls, rocks, cliffs and trees block the view
    const ob = d > 3 ? this.world.obstruction(a.x, a.y, o.x, o.y) : 0;
    if (ob >= 2) return d <= 3;
    if (ob === 1) return d <= range * 0.7;
    return true;
  }

  /**
   * How exposed a person is (1 = in the open, lower = harder to spot): forest, nearby trees and
   * bushes hide people; keeping still and deliberately hiding help; fighting gives you away.
   */
  cover(o: Agent): { factor: number; why: string[] } {
    let { f, why } = this.terrainCover(Math.floor(o.x), Math.floor(o.y));
    why = [...why];
    const moving = o.anim === 'walk';
    if (o.task?.type === 'hide' && o.task.data.settled) { f *= why.length ? 0.45 : 0.75; why.push('hiding'); }
    else if (!moving && o.anim !== 'attack' && o.anim !== 'build' && o.anim !== 'work') { f *= 0.85; why.push('keeping still'); }
    if (o.anim === 'attack') return { factor: Math.max(f, 0.9), why: ['fighting'] };
    return { factor: f, why };
  }

  /** Cover offered by a tile: forest floor, trees and bushes around it. */
  terrainCover(tx: number, ty: number): { f: number; why: string[] } {
    let f = 1;
    const why: string[] = [];
    const w = this.world;
    if (w.terrainAt(tx, ty) === T.FOREST) { f *= 0.65; why.push('forest'); }
    let trees = 0, bush = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!w.inBounds(tx + dx, ty + dy)) continue;
      const ni = w.nodeAt[w.idx(tx + dx, ty + dy)];
      if (ni < 0) continue;
      const nd = w.nodes[ni];
      if (nd.amount < 1) continue;
      if (nd.kind === 'tree' || nd.kind === 'pine') trees++;
      else if (nd.kind === 'berry_bush' || nd.kind === 'herb' || nd.kind === 'wild_wheat') bush = true;
    }
    if (bush) { f *= 0.7; why.push('bushes'); }
    if (trees >= 2) { f *= 0.75; why.push('trees'); } else if (trees === 1) { f *= 0.88; why.push('a tree'); }
    return { f, why };
  }

  private updateZones() {
    if (!this.zones.length) return;
    const before = this.zones.length;
    this.zones = this.zones.filter((z) => z.until > this.tick);
    if (this.zones.length !== before) this.dirty.structures = true;
  }

  nearLitFire(x: number, y: number, r: number): boolean {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const s = this.world.structureAt(Math.floor(x) + dx, Math.floor(y) + dy);
      if (s && s.type === 'campfire' && s.complete && (s.litUntil ?? 0) > this.tick) return true;
    }
    return false;
  }

  nearStructure(a: Agent, type: string, r: number, complete: boolean) {
    for (let dy = -r - 2; dy <= r + 2; dy++) for (let dx = -r - 2; dx <= r + 2; dx++) {
      const s = this.world.structureAt(Math.floor(a.x) + dx, Math.floor(a.y) + dy);
      if (s && s.type === type && (!complete || s.complete) && this.distToStructure(a.x, a.y, s) <= r) return s;
    }
    return undefined;
  }

  distToStructure(x: number, y: number, s: { x: number; y: number; w: number; h: number }): number {
    const cx = Math.max(s.x, Math.min(x, s.x + s.w));
    const cy = Math.max(s.y, Math.min(y, s.y + s.h));
    return Math.hypot(x - cx, y - cy);
  }

  private spreadDisease(a: Agent) {
    for (const id of this.world.agentsNear(a.x, a.y, 3)) {
      const o = this.agentById.get(id);
      if (!o || !o.alive || o.illness > 0 || o.id === a.id) continue;
      if (this.rng.chance(0.08 * (1 - illnessResistOf(o)))) { o.illness = 60; this.feedback(o, 'You feel feverish and weak. You have fallen ill.', 'event'); this.remember(o, 'episodic', 'I fell ill with a fever after being near sick people.', 6); }
    }
  }

  /** Physical-layer reflexes: immediate, non-strategic responses. */
  private reflexes(a: Agent) {
    // exhaustion collapse
    if (a.energy <= 0 && !a.sleeping) {
      if (a.task) cancelTask(this, a, a.task);
      a.task = null; a.queue = [];
      a.sleeping = true; a.anim = 'sleep';
      this.feedback(a, 'You collapsed from exhaustion and fell asleep where you stood.', 'event');
      this.remember(a, 'episodic', 'I collapsed from exhaustion.', 5);
      this.trigger(a, 'exhausted');
    }
    if (a.sleeping && !a.task && a.energy >= 95) { a.sleeping = false; a.sleepingIn = null; a.anim = 'idle'; this.trigger(a, 'task_completed'); }
    // critical consumption from own inventory (survival reflex, documented)
    if (a.hydration < 6 && a.inventory.water && !a.sleeping) {
      this.removeItem(a.inventory, 'water', 1); a.hydration = Math.min(100, a.hydration + 35); this.consumed('water', 1);
      this.feedback(a, 'Reflex: you were dangerously thirsty and drank from your canteen.', 'event');
    }
    if (a.satiety < 4 && !a.sleeping) {
      const food = ['berries', 'bread', 'cooked_meat', 'cooked_fish', 'canned_food', 'vegetables', 'stew', 'wheat'].find((f) => a.inventory[f]);
      if (food) {
        this.removeItem(a.inventory, food, 1); a.satiety = Math.min(100, a.satiety + (ITEMS[food].satiety ?? 0)); this.consumed(food, 1); a.stats.foodEaten++;
        this.feedback(a, `Reflex: you were starving and ate ${ITEMS[food].name.toLowerCase()} from your pack.`, 'event');
      }
    }
  }

  /** Light separation so idle agents do not stand on exactly the same spot. */
  private separate() {
    if (this.tick % 2) return;
    for (const a of this.agents) {
      if (!a.alive || a.anim === 'walk' || a.sleeping) continue;
      for (const id of this.world.agentsNear(a.x, a.y, 1)) {
        if (id === a.id) continue;
        const o = this.agentById.get(id)!;
        if (!o.alive) continue;
        const dx = a.x - o.x, dy = a.y - o.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.45) {
          const nx = d > 0.01 ? dx / d : this.rng.range(-1, 1), ny = d > 0.01 ? dy / d : this.rng.range(-1, 1);
          const px = a.x + nx * 0.08, py = a.y + ny * 0.08;
          if (this.world.passable(Math.floor(px), Math.floor(py), (s) => this.canPassGate(a, s))) { a.x = px; a.y = py; }
        }
      }
    }
  }

  canPassGate(a: Agent, s: { ownerId: string | null; groupId: string | null }): boolean {
    if (s.ownerId === a.id) return true;
    if (s.groupId && a.groupId) {
      if (s.groupId === a.groupId) return true;
      const g = this.groups.get(s.groupId);
      if (g && g.relations[a.groupId] === 'allied') return true;
    }
    return false;
  }

  // ======================================================== perception (limited knowledge)
  visionRadius(a: Agent): number {
    if (a.sleeping) return 2;
    const dk = darkness(this.tick) * (hasNightVision(a) ? 0.15 : 1);
    let r = 10 - dk * 5;
    if (dk > 0.3 && this.inFlare(a.x, a.y)) r += 4;
    if (this.weather.kind === 'fog') r -= 4; else if (this.weather.kind === 'rain' || this.weather.kind === 'storm') r -= 2;
    if (darkness(this.tick) > 0.5 && (this.nearLitFire(a.x, a.y, 4) || carriesLight(a))) r += 2.5;
    r += visionBonus(a) * (darkness(this.tick) > 0.5 ? 0.4 : 1);
    const s = this.world.structureAt(Math.floor(a.x), Math.floor(a.y));
    if (s && s.type === 'watchtower' && s.complete) r += 8;
    else if (a.task?.data?.onTower) r += 8;
    if (this.inSmoke(a.x, a.y)) return 2;
    if (this.world.terrainAt(a.x, a.y) === T.ROCK) r += 2; // high ground
    if (this.world.terrainAt(a.x, a.y) === T.FOREST) r -= 1.5; // trees close in the view
    return Math.max(3, r);
  }

  perceive(a: Agent, initial: boolean) {
    const r = this.visionRadius(a);
    const w = this.world;
    const cx = Math.floor(a.x), cy = Math.floor(a.y);
    const ri = Math.ceil(r);
    // explored chunks
    const chunkW = Math.ceil(w.w / 8);
    for (let y = Math.floor((cy - ri) / 8); y <= Math.floor((cy + ri) / 8); y++) for (let x = Math.floor((cx - ri) / 8); x <= Math.floor((cx + ri) / 8); x++) {
      if (x < 0 || y < 0 || x >= chunkW || y * 8 >= w.h) continue;
      a.explored[y * chunkW + x] = 1;
    }
    // tiles: nodes, water, structures
    const seenStruct = new Set<string>();
    for (let dy = -ri; dy <= ri; dy++) for (let dx = -ri; dx <= ri; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      const x = cx + dx, y = cy + dy;
      if (!w.inBounds(x, y)) continue;
      const i = w.idx(x, y);
      const ni = w.nodeAt[i];
      if (ni >= 0) {
        const nd = w.nodes[ni];
        if (nd.max > 0) a.knownNodes[nd.id] = { k: nd.kind, x: nd.x, y: nd.y, seen: this.tick, a: nd.amount };
      }
      if (w.fresh[i] && (x % 4 === 0 && y % 4 === 0 || dx * dx + dy * dy <= 4)) {
        const key = `water_${Math.floor(x / 6)}_${Math.floor(y / 6)}`;
        if (!a.knownPlaces[key]) a.knownPlaces[key] = { id: key, name: 'Fresh water', kind: 'water', x, y, source: 'seen', tick: this.tick };
      } else if (w.isWater(x, y) && !w.fresh[i] && x % 6 === 0 && y % 6 === 0) {
        const key = `sea_${Math.floor(x / 12)}_${Math.floor(y / 12)}`;
        if (!a.knownPlaces[key]) a.knownPlaces[key] = { id: key, name: 'Sea shore (salt water)', kind: 'sea', x, y, source: 'seen', tick: this.tick };
      }
      const sk = w.structAt[i];
      if (sk >= 0) {
        const s = w.structureAt(x, y);
        if (s && !seenStruct.has(s.id)) {
          seenStruct.add(s.id);
          // spike traps are hidden: only their owners' side or someone right beside one notices it
          if (s.type === 'spike_trap' && s.complete && !this.isFriendlyTo(a, s) && dx * dx + dy * dy > 2) continue;
          a.knownStructures[s.id] = { type: s.type, x: s.x, y: s.y, owner: s.ownerId, group: s.groupId, seen: this.tick, complete: s.complete };
        }
      }
    }
    // remove knowledge of structures that should be visible but are gone
    for (const [id, ks] of Object.entries(a.knownStructures)) {
      if (Math.hypot(ks.x - a.x, ks.y - a.y) < r - 1 && !w.structures.has(id)) delete a.knownStructures[id];
    }
    // landmarks
    for (const lm of w.landmarks) {
      if (a.knownPlaces[lm.id]?.source === 'seen') continue;
      if (Math.hypot(lm.x - a.x, lm.y - a.y) <= r + 3) {
        const wasTold = !!a.knownPlaces[lm.id];
        a.knownPlaces[lm.id] = { id: lm.id, name: lm.name, kind: lm.kind, x: lm.x, y: lm.y, source: 'seen', tick: this.tick, note: lm.desc };
        if (!initial) {
          this.remember(a, 'semantic', `I found ${lm.name} at (${lm.x},${lm.y}). ${lm.desc}`, lm.kind === 'town' || lm.kind === 'hospital' || lm.kind === 'lake' ? 6 : 4, 'witnessed');
          this.feedback(a, `Discovered ${lm.name} at (${lm.x},${lm.y})${wasTold ? ' (you had heard of it before)' : ''}.`, 'event');
          this.emit({ type: 'discovery', text: `${a.name} discovered ${lm.name}.`, importance: 2, actors: [a.id], x: lm.x, y: lm.y, radius: -1, data: { landmark: lm.id } });
        }
      }
    }
    // containers (ruins)
    for (const c of w.containers) {
      if (Math.abs(c.x - a.x) > r || Math.abs(c.y - a.y) > r) continue;
      const key = 'cont:' + c.id;
      const empty = Object.keys(c.inventory).length === 0;
      a.knownPlaces[key] = { id: c.id, name: `${c.kind}${empty ? ' (empty)' : ''}`, kind: 'container', x: c.x, y: c.y, source: 'seen', tick: this.tick };
    }
    // settlements
    for (const st of this.settlements.values()) {
      if (Math.hypot(st.x - a.x, st.y - a.y) <= r + 4 && a.knownPlaces[st.id]?.source !== 'seen') {
        a.knownPlaces[st.id] = { id: st.id, name: st.name, kind: 'settlement', x: st.x, y: st.y, source: 'seen', tick: this.tick };
        if (!initial) this.remember(a, 'semantic', `I came across the settlement "${st.name}" at (${Math.round(st.x)},${Math.round(st.y)}).`, 5, 'witnessed');
      }
    }
    // agents
    for (const id of w.agentsNear(a.x, a.y, r)) {
      if (id === a.id) continue;
      const o = this.agentById.get(id)!;
      if (!o.alive) continue;
      const d = Math.hypot(o.x - a.x, o.y - a.y);
      if (d > r || !this.canSee(a, o, r)) continue;
      const k = a.knownAgents[id];
      const g = o.groupId ? this.groups.get(o.groupId) : undefined;
      const doing = describeVisibleActivity(this, o);
      if (!k) {
        a.knownAgents[id] = { id, nameKnown: false, name: '', lastSeenTick: this.tick, x: o.x, y: o.y, groupName: g?.name ?? null, lastSeenDoing: doing };
        if (!initial) {
          this.remember(a, 'episodic', `I encountered ${this.nameFor(a, id)} for the first time near (${Math.round(o.x)},${Math.round(o.y)}). They were ${doing}${o.equipped.weapon ? `, carrying a ${ITEMS[o.equipped.weapon].name.toLowerCase()}` : ''}.`, 4, 'witnessed', [id]);
          if (d < 8 && a.personality.sociability + a.personality.paranoia > 60) this.trigger(a, 'new_agent_nearby');
        }
      } else {
        if (this.tick - k.lastSeenTick > 600 && d < 8 && !initial) this.trigger(a, 'new_agent_nearby');
        k.lastSeenTick = this.tick; k.x = o.x; k.y = o.y; k.groupName = g?.name ?? null; k.lastSeenDoing = doing;
        if (k.believedDead) delete k.believedDead;
      }
      // threats in view
      if (o.combatTarget && o.anim === 'attack' && d < 8) {
        const victim = o.combatTarget;
        if (victim !== a.id && this.rel(a, victim).affinity > 30) this.trigger(a, 'ally_in_danger');
      }
    }
    // corpses
    for (const c of w.corpses.values()) {
      if (Math.hypot(c.x - a.x, c.y - a.y) > r) continue;
      const k = a.knownAgents[c.agentId];
      if (k && !k.believedDead) {
        k.believedDead = 'saw their body';
        this.remember(a, 'episodic', `I found the body of ${this.nameFor(a, c.agentId)} near (${Math.round(c.x)},${Math.round(c.y)}).`, 7, 'witnessed', [c.agentId]);
        this.feedback(a, `You found the body of ${this.nameFor(a, c.agentId)}.`, 'event');
      }
      a.knownPlaces['corpse:' + c.id] = { id: c.id, name: `body${k?.nameKnown ? ' of ' + this.agentById.get(c.agentId)?.name : ''}`, kind: 'corpse', x: c.x, y: c.y, source: 'seen', tick: this.tick };
    }
    // wolves nearby at night
    if (!initial && this.tick % 9 === a.index % 9) {
      for (const an of w.animals) {
        if (an.kind !== 'wolf' || an.hp <= 0) continue;
        if (Math.hypot(an.x - a.x, an.y - a.y) < Math.min(r, 7) && an.targetAgent === a.id) { this.trigger(a, 'immediate_threat'); break; }
      }
    }
  }

  // ======================================================== death
  kill(a: Agent, cause: string, killerId: string | null) {
    if (!a.alive) return;
    a.alive = false;
    a.health = 0;
    a.deathTick = this.tick;
    a.causeOfDeath = cause;
    if (a.task) cancelTask(this, a, a.task);
    a.task = null; a.queue = []; a.pending = false; a.sleeping = false; a.anim = 'dead';
    this.world.removeAgentCell(a.id);
    const inv = { ...a.inventory };
    const corpseId = this.newId('corpse');
    this.world.corpses.set(corpseId, { id: corpseId, agentId: a.id, name: a.name, x: a.x, y: a.y, diedTick: this.tick, inventory: inv, buried: false });
    a.inventory = {}; a.equipped = { weapon: null, armor: null, head: null };
    this.counters.deathsByCause[cause] = (this.counters.deathsByCause[cause] ?? 0) + 1;
    const killer = killerId ? this.agentById.get(killerId) : undefined;
    if (killer) { killer.stats.kills++; this.counters.kills++; }
    const g = a.groupId ? this.groups.get(a.groupId) : undefined;
    this.emit({
      type: 'death',
      text: killer ? `${a.name} was killed by ${killer.name}${cause !== 'combat' ? ` (${cause})` : ''}.` : `${a.name} died of ${cause}.`,
      importance: 9, actors: killer ? [a.id, killer.id] : [a.id], x: a.x, y: a.y, radius: 12,
      wtext: killer ? `{1} killed {0}.` : `{0} died (${cause}).`, witnessImportance: 9, witnessTrigger: 'death_witnessed',
      data: { cause, killer: killer?.id ?? null, ageDays: Math.round((this.tick - a.bornTick) / MINUTES_PER_DAY * 10) / 10, group: g?.name ?? null },
    });
    this.listeners.fx?.('death', a.x, a.y);
    // witnesses update their knowledge
    for (const id of this.world.agentsNear(a.x, a.y, 12)) {
      const w = this.agentById.get(id);
      if (!w || !w.alive) continue;
      const k = w.knownAgents[a.id];
      if (k) k.believedDead = 'witnessed their death';
      if (killer && w.id !== killer.id) {
        const r = this.rel(w, a.id);
        this.adjustRel(w, killer.id, { fear: 15, trust: -20 - r.affinity / 5, resentment: Math.max(0, r.affinity / 2) }, `I saw them kill ${a.name}`);
      }
    }
    if (g) {
      delete g.members[a.id];
      if (g.leaderId === a.id) {
        g.leaderId = null;
        this.emit({ type: 'leader_died', text: `${g.name} lost its leader, ${a.name}.`, importance: 7, actors: [a.id], radius: -1, data: { group: g.id } });
        this.counters.leadershipChanges++;
      }
      if (Object.keys(g.members).length === 0) { g.dissolved = true; this.emit({ type: 'group_dissolved', text: `${g.name} ceased to exist when its last member died.`, importance: 7, actors: [], radius: -1, data: { group: g.id } }); }
      this.dirty.groups = true;
    }
    a.groupId = null;
    if (a.conversationId) { const c = this.conversations.get(a.conversationId); if (c) c.participants = c.participants.filter((p) => p !== a.id); a.conversationId = null; }
    for (const p of this.proposals.values()) if (p.status === 'pending' && (p.fromId === a.id || p.toId === a.id)) p.status = 'expired';
    this.dirty.structures = true;
  }

  // ======================================================== world upkeep
  private turret(s: Structure) {
    const target0 = (x: number, y: number) => ({ x, y, anim: 'idle', id: s.id });
    const fake = { inventory: s.inventory } as Agent;
    const ammo = ammoOptions(fake, 'rifle_rounds')[0] ?? ammoOptions(fake, 'bullets')[0] ?? null;
    if (!ammo) return;
    const cx = s.x + 0.5, cy = s.y + 0.5;
    // monument guards only defend their own compound, and fire more slowly than a player's turret
    const mon = s.monumentId ? this.world.monuments.find((m) => m.id === s.monumentId) : undefined;
    if (mon && this.tick % 4 !== 0) return;
    let target: Agent | null = null, bd = 8.5;
    for (const id of this.world.agentsNear(cx, cy, 9)) {
      const a = this.agentById.get(id)!;
      if (!a.alive || this.isFriendlyTo(a, s)) continue;
      if (mon && !(a.x >= mon.x && a.x < mon.x + mon.w && a.y >= mon.y && a.y < mon.y + mon.h)) continue;
      const d = Math.hypot(a.x - cx, a.y - cy);
      if (d >= bd || !this.canSee({ ...target0(cx, cy), inventory: {} } as any, a, 9) || this.world.obstruction(cx + (a.x - cx) / (d || 1) * 0.75, cy + (a.y - cy) / (d || 1) * 0.75, a.x, a.y) >= 1) continue;
      bd = d; target = a;
    }
    const lastTarget = (s as any).turretTarget as string | undefined;
    if (!target) { if (lastTarget) (s as any).turretTarget = undefined; return; }
    s.inventory[ammo]--; if (s.inventory[ammo] <= 0) delete s.inventory[ammo];
    this.consumed(ammo, 1);
    this.listeners.fx?.('bullet', cx, cy - 0.5, target.x, target.y);
    if (lastTarget !== target.id) {
      (s as any).turretTarget = target.id;
      const owner = s.ownerId ? this.agentById.get(s.ownerId) : undefined;
      this.feedback(target, `An auto-turret at (${s.x},${s.y}) is shooting at you! Get out of its line of sight (8 tiles).`, 'event');
      this.remember(target, 'episodic', `An auto-turret${owner ? ` belonging to ${this.nameFor(target, owner.id)}` : ''} shot at me at (${s.x},${s.y}).`, 7, 'witnessed');
      this.trigger(target, 'attacked');
      this.counters.attacks++;
      this.emit({ type: 'turret', text: `${owner ? owner.name + "'s" : 'An'} auto-turret opened fire on ${target.name}.`, importance: 5, actors: owner ? [target.id, owner.id] : [target.id], x: s.x, y: s.y, radius: 12, wtext: 'An auto-turret opened fire on {0}.', witnessTrigger: 'immediate_threat' });
      if (owner && owner.alive && owner.id !== target.id) this.feedback(owner, `Your auto-turret at (${s.x},${s.y}) is firing at ${this.nameFor(owner, target.id)}.`, 'event');
    }
    if (!this.rng.chance(0.55)) return;
    const ad = ITEMS[ammo];
    const dmg = ((ad.ammoFamily ?? ammo) === 'rifle_rounds' ? 16 : 11) * (ad.ammoMul ?? 1) * this.config.combatLethality * (1 - armorOf(target) * (1 - (ad.pierce ?? 0)));
    if (this.rng.chance(0.3)) target.bleeding = Math.min(3, target.bleeding + 1);
    damageAgent(this, target, dmg, null, null, 'auto-turret');
  }

  isFriendlyTo(a: Agent, s: Structure): boolean {
    if (this.canPassGate(a, s)) return true;
    const o = s.ownerId ? this.agentById.get(s.ownerId) : undefined;
    return !!(o && o.groupId && o.groupId === a.groupId);
  }

  // ======================================================== monuments and loot

  /** Recyclers and guard turrets at monuments: placed at the start, rebuilt and re-armed while the world runs. */
  private monumentFixtures(initial: boolean) {
    for (const m of this.world.monuments) {
      const want: [string, number, number][] = [...(m.recycler ? [['recycler', ...m.recycler] as [string, number, number]] : []), ...m.turrets.map(([x, y]) => ['auto_turret', x, y] as [string, number, number])];
      for (const [type, x, y] of want) {
        const here = [...this.world.structures.values()].find((s) => s.monumentId === m.id && s.x === x && s.y === y);
        if (here) {
          // re-arm guard turrets every six hours
          if (type === 'auto_turret' && this.tick % 360 === 30 && (here.inventory.rifle_rounds ?? 0) < 40) { here.inventory.rifle_rounds = 60; this.dirty.structures = true; }
          continue;
        }
        // destroyed: the turrets come back online after the monument's crates have had time to refill
        if (!initial) {
          const lost = (m as any).lostAt?.[`${x},${y}`] as number | undefined;
          if (lost === undefined) { ((m as any).lostAt ??= {})[`${x},${y}`] = this.tick; continue; }
          if (this.tick - lost < 720 || this.world.agentsNear(x + 0.5, y + 0.5, 1.5).length) continue;
          delete (m as any).lostAt[`${x},${y}`];
        }
        const def = STRUCTURES[type];
        const s: Structure = {
          id: this.newId('mon'), type, x, y, w: 1, h: 1, ownerId: null, groupId: null, complete: true, labor: def.labor, delivered: {},
          hp: def.hp, maxHp: def.hp, inventory: type === 'auto_turret' ? { rifle_rounds: 60 } : {}, label: m.name, createdTick: this.tick, completedTick: this.tick,
          contributors: {}, monumentId: m.id,
        };
        this.world.addStructure(s);
        this.dirty.structures = true;
        if (!initial && type === 'auto_turret') this.emit({ type: 'monument', text: `The guard turrets at ${m.name} came back online.`, importance: 3, actors: [], x, y, radius: 10, wtext: 'A guard turret whirred back to life.' });
      }
    }
  }

  /** Everyone starts having heard of a couple of monuments: the rumours that pull people out exploring. */
  private spreadRumours() {
    const mons = this.world.monuments;
    if (!mons.length) return;
    for (const a of this.agents) {
      const near = [...mons].sort((p, q) => Math.hypot(p.cx - a.x, p.cy - a.y) - Math.hypot(q.cx - a.x, q.cy - a.y));
      const heard = new Set([near[0], mons[a.index % mons.length]]);
      for (const m of heard) {
        const lm = this.world.landmarks.find((l) => l.id === 'lm_' + m.id);
        if (lm && !a.knownPlaces[lm.id]) a.knownPlaces[lm.id] = { id: lm.id, name: lm.name, kind: 'monument', x: lm.x, y: lm.y, source: 'rumour', tick: 0, note: lm.desc };
      }
    }
  }

  /** Emptied containers refill after a while: monument crates within hours, town ruins over days. */
  private lootUpkeep() {
    for (const c of this.world.containers) {
      if (!c.refillMinutes) continue;
      if (Object.keys(c.inventory).length) { if (c.emptiedTick != null) c.emptiedTick = null; continue; }
      if (c.emptiedTick == null) { c.emptiedTick = this.tick; continue; }
      if (this.tick - c.emptiedTick < c.refillMinutes) continue;
      if (this.world.agentsNear(c.x + 0.5, c.y + 0.5, 4).length) continue; // nothing appears in front of anyone
      const town = !c.ruinId.startsWith('mon_');
      c.inventory = lootFor(c.loot ?? this.world.ruins.find((r) => r.id === c.ruinId)?.kind ?? 'house', this.rng, this.config.resourceAbundance * (town ? 0.6 : 1));
      if (!Object.keys(c.inventory).length) c.inventory = town ? { cloth: 1 } : { scrap: 3 };
      c.searchedBy = [];
      c.emptiedTick = null;
      this.dirty.containers = true;
    }
  }

  private structureUpkeep() {
    for (const s of [...this.world.structures.values()]) {
      if (!s.complete) continue;
      if (s.type === 'furnace' && s.litUntil && s.litUntil === this.tick) this.dirty.structures = true;
      if (s.type === 'spike_trap') {
        for (const id of this.world.agentsNear(s.x + 0.5, s.y + 0.5, 1)) {
          const a = this.agentById.get(id)!;
          if (!a.alive || Math.floor(a.x) !== s.x || Math.floor(a.y) !== s.y || this.isFriendlyTo(a, s)) continue;
          const owner = s.ownerId ? this.agentById.get(s.ownerId) ?? null : null;
          a.bleeding = Math.min(3, a.bleeding + 2);
          this.feedback(a, `You stepped on hidden spikes at (${s.x},${s.y})!`, 'event');
          this.remember(a, 'episodic', `I stepped on a hidden spike trap at (${s.x},${s.y}).`, 7, 'witnessed');
          this.trigger(a, 'attacked');
          this.emit({ type: 'trap', text: `${a.name} stepped on ${owner ? owner.name + "'s" : 'a'} spike trap.`, importance: 5, actors: owner ? [a.id, owner.id] : [a.id], x: s.x, y: s.y, radius: 8, wtext: '{0} stepped on a hidden spike trap.' });
          if (owner && owner.alive) this.feedback(owner, `Your spike trap at (${s.x},${s.y}) caught ${this.nameFor(owner, a.id)}.`, 'event');
          damageAgent(this, a, 30 * this.config.combatLethality * (1 - armorOf(a) * 0.5), null, null, 'spike trap');
          destroyStructure(this, s, null, 'was sprung');
          break;
        }
        continue;
      }
      if (s.type === 'auto_turret' && this.tick % 2 === 0) { this.turret(s); continue; }
      if (s.type === 'rain_collector' && this.tick % 60 === 0) {
        const rain = this.weather.kind === 'storm' ? 3 : this.weather.kind === 'rain' ? 2 : this.weather.kind === 'fog' ? 0.5 : 0.25;
        const acc = ((s as any).waterAcc ?? 0) + rain * (this.season() === 'winter' ? 0.5 : 1);
        const whole = Math.floor(acc);
        (s as any).waterAcc = acc - whole;
        if (whole > 0) { s.inventory.water = Math.min(10, (s.inventory.water ?? 0) + whole); }
        continue;
      }
      if (s.type === 'campfire' && s.litUntil && s.litUntil === this.tick) this.dirty.structures = true;
      if (s.type === 'campfire' && this.weather.kind === 'storm' && s.litUntil && s.litUntil > this.tick) s.litUntil -= 1;
      if (s.type === 'farm_plot' && s.cropReadyTick && s.cropReadyTick > this.tick && this.season() === 'winter') { s.cropReadyTick++; if (s.plantedTick) s.plantedTick++; continue; }
      if (s.type === 'farm_plot' && s.cropReadyTick && this.tick === s.cropReadyTick) {
        this.dirty.structures = true;
        if (s.ownerId) { const o = this.agentById.get(s.ownerId); if (o) this.feedback(o, `Crops at your farm plot (${s.x},${s.y}) are ready to harvest.`, 'event'); }
      }
    }
    // corpse decay after 3 days
    for (const c of [...this.world.corpses.values()]) {
      if (this.tick - c.diedTick > MINUTES_PER_DAY * 3 && !c.buried) {
        this.world.corpses.delete(c.id);
        if (Object.keys(c.inventory).length) this.world.ground.set(this.newId('ground'), { id: this.newId('g'), x: c.x, y: c.y, inventory: c.inventory, droppedTick: this.tick, droppedBy: null });
        this.dirty.structures = true;
      }
    }
  }

  private regenerate() {
    const perHour = this.config.regeneration / 24;
    const season = this.season();
    const plantMul = season === 'spring' ? 1.3 : season === 'autumn' ? 0.7 : season === 'winter' ? 0.1 : 1;
    for (const nd of this.world.nodes) {
      if (nd.regen <= 0 || nd.max <= 0 || nd.amount >= nd.max) continue;
      const before = nd.amount;
      const isPlant = nd.kind === 'berry_bush' || nd.kind === 'herb' || nd.kind === 'wild_wheat';
      const gain = nd.regen * perHour * (this.config.difficulty === 'harsh' ? 0.8 : 1) * (isPlant ? plantMul : season === 'winter' ? 0.3 : 1);
      const next = Math.min(nd.max, nd.amount + gain);
      if (Math.floor(next) !== Math.floor(before)) this.dirty.nodes.add(nd.id);
      this.world.setNodeAmount(nd, next);
    }
    for (let i = 0; i < this.fishStock.length; i++) this.fishStock[i] = Math.min(1, this.fishStock[i] + 0.01 * this.config.regeneration);
  }

  private checkEnd() {
    const alive = this.agents.filter((a) => a.alive);
    if (alive.length === 0) { this.ended = 'All agents have died.'; }
    else if (this.config.maxDays > 0 && this.tick >= this.config.maxDays * MINUTES_PER_DAY) this.ended = `The configured duration of ${this.config.maxDays} days elapsed.`;
    else {
      // the endgame always ends with a last person or group standing
      const victory = this.config.victory === 'none' && this.config.endgame && this.zoneActive() ? 'last_group' : this.config.victory;
      if (victory === 'last_individual' && alive.length === 1) this.ended = `${alive[0].name} is the last survivor.`;
      else if (victory === 'last_group') {
        const gs = new Set(alive.map((a) => a.groupId ?? 'solo:' + a.id));
        if (gs.size === 1) this.ended = alive[0].groupId ? `${this.groups.get(alive[0].groupId!)?.name} is the only group left.` : `${alive[0].name} is the last survivor.`;
      }
    }
    if (this.ended) this.emit({ type: 'experiment_end', text: `Experiment ended: ${this.ended}`, importance: 10, actors: [], radius: -1 });
  }

  groupColor(): string {
    const used = new Set([...this.groups.values()].filter((g) => !g.dissolved).map((g) => g.color));
    return GROUP_COLORS.find((c) => !used.has(c)) ?? GROUP_COLORS[this.groups.size % GROUP_COLORS.length];
  }

  // ======================================================== persistence
  serialize(): SimulationSave {
    return {
      version: 1,
      tick: this.tick, nextEventId: this.nextEventId, nextId: this.nextId, rng: this.rng.state(),
      weather: this.weather, zone: this.zone, counters: this.counters, ended: this.ended, fishStock: this.fishStock, diseaseUntil: this.diseaseUntil,
      interventions: this.interventions,
      explosions: this.explosions, zones: this.zones, nextDropTick: this.nextDropTick, dropCount: this.dropCount, lastSeasonIndex: this.lastSeasonIndex,
      drops: this.world.containers.filter((c) => c.ruinId === 'drop'),
      agents: this.agents.map((a) => ({ ...a, explored: Buffer.from(a.explored).toString('base64') as any, pending: false })),
      groups: [...this.groups.values()], proposals: [...this.proposals.values()], conversations: [...this.conversations.values()].filter((c) => c.active || this.tick - c.lastTick < 1440),
      agreements: [...this.agreements.values()], settlements: [...this.settlements.values()],
      nodes: this.world.nodes.map((n) => [n.id, Math.round(n.amount * 100) / 100, n.max]),
      containers: this.world.containers.map((c) => ({ id: c.id, inventory: c.inventory, searchedBy: c.searchedBy, emptiedTick: c.emptiedTick ?? null })),
      structures: [...this.world.structures.values()], corpses: [...this.world.corpses.values()], ground: [...this.world.ground.values()],
      animals: this.world.animals,
    };
  }

  private restore(s: SimulationSave) {
    this.tick = s.tick; this.nextEventId = s.nextEventId; this.nextId = s.nextId; this.rng = new Rng(s.rng);
    this.weather = s.weather; this.zone = s.zone; this.counters = { ...newCounters(), ...s.counters }; this.ended = s.ended;
    this.fishStock = s.fishStock; this.diseaseUntil = s.diseaseUntil ?? 0; this.interventions = s.interventions ?? [];
    this.explosions = s.explosions ?? []; this.zones = s.zones ?? []; this.nextDropTick = s.nextDropTick ?? -1; this.dropCount = s.dropCount ?? 0; this.lastSeasonIndex = s.lastSeasonIndex ?? 0;
    for (const c of s.drops ?? []) if (!this.world.containers.some((x) => x.id === c.id)) this.world.containers.push(c);
    this.agents = s.agents.map((a: any) => ({ ...a, explored: new Uint8Array(Buffer.from(a.explored, 'base64')), pending: false }));
    for (const a of this.agents) { this.agentById.set(a.id, a); if (a.alive) this.world.updateAgentCell(a.id, a.x, a.y); }
    for (const g of s.groups) this.groups.set(g.id, g);
    for (const p of s.proposals) this.proposals.set(p.id, p);
    for (const c of s.conversations) this.conversations.set(c.id, c);
    for (const ag of s.agreements) this.agreements.set(ag.id, ag);
    for (const st of s.settlements) this.settlements.set(st.id, st);
    for (const [id, amount, max] of s.nodes) { const n = this.world.nodes[id]; if (n) { n.amount = amount; n.max = max; } }
    const cmap = new Map(s.containers.map((c) => [c.id, c]));
    for (const c of this.world.containers) { const sc = cmap.get(c.id); if (sc) { c.inventory = sc.inventory; c.searchedBy = sc.searchedBy; c.emptiedTick = sc.emptiedTick ?? null; } }
    for (const st of s.structures) this.world.structures.set(st.id, st);
    for (const c of s.corpses) this.world.corpses.set(c.id, c);
    for (const g of s.ground) this.world.ground.set(g.id, g);
    this.world.animals = s.animals;
    this.world.rebuildIndex();
    computeTerritory(this);
  }
}

export interface SimulationSave {
  version: number;
  tick: number; nextEventId: number; nextId: number; rng: number[];
  weather: Simulation['weather']; zone: Simulation['zone']; counters: Counters; ended: string | null; fishStock: number[]; diseaseUntil: number;
  interventions: Simulation['interventions'];
  explosions?: Simulation['explosions']; zones?: Simulation['zones']; nextDropTick?: number; dropCount?: number; lastSeasonIndex?: number; drops?: any[];
  agents: any[]; groups: Group[]; proposals: Proposal[]; conversations: Conversation[]; agreements: Agreement[]; settlements: Settlement[];
  nodes: [number, number, number][];
  containers: { id: string; inventory: Record<string, number>; searchedBy: string[]; emptiedTick?: number | null }[];
  structures: any[]; corpses: any[]; ground: any[]; animals: any[];
}

export function describeVisibleActivity(sim: Simulation, o: Agent): string {
  if (o.sleeping) return 'sleeping';
  if (o.surrenderedTo) return 'surrendering with hands raised';
  const t = o.task?.type;
  switch (o.anim) {
    case 'attack': return o.combatTarget ? `fighting ${o.combatTarget.startsWith('agent_') ? 'someone' : 'an animal'}` : 'fighting';
    case 'build': return 'building something';
    case 'work': return t === 'gather' ? `gathering ${o.task?.action.resource ?? 'resources'}` : t === 'fish' ? 'fishing' : t === 'craft' ? 'crafting' : 'working';
    case 'walk': return t === 'flee' ? 'running away' : 'walking';
    case 'talk': return 'talking';
    case 'eat': return 'eating';
    default: return o.conversationId ? 'talking' : 'standing around';
  }
}

void NODES;
