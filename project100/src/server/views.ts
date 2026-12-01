/** Converts authoritative state into observer-side views for the spectator client. */
import { NODES, STRUCTURES, darkness, timeOfDay, MINUTES_PER_DAY, itemValue, ITEMS } from '../shared/catalog';
import type { ZoneView, AgentFrame, AgentSummary, AnimalFrame, ContainerView, CorpseView, GroupView, NodeView, SettlementView, StructureView, WorldStatic } from '../shared/protocol';
import { FLAG_BLEEDING, FLAG_BUILDING, FLAG_FALLBACK, FLAG_FIGHTING, FLAG_ILL, FLAG_LEADER, FLAG_PENDING, FLAG_SURRENDERED, FLAG_TALKING, FLAG_HIDDEN } from '../shared/protocol';
import type { Simulation } from './sim/simulation';
import type { Agent } from './sim/types';
import { bestGatherTool, armorOf, warmthOf, slowOf, bestOf, weaponMods, illnessResistOf, stealthOf, hasNightVision, carriesLight, ammoCount } from './sim/gear';
import { weaponOf } from './sim/combat';
import { itemWeight } from '../shared/catalog';
import type { ExperimentDB } from './persist/db';

export function worldStatic(sim: Simulation): WorldStatic {
  const w = sim.world;
  return {
    width: w.w, height: w.h, seed: sim.config.seed,
    terrain: Buffer.from(w.terrain).toString('base64'),
    regions: w.regions, regionMap: Buffer.from(w.region).toString('base64'),
    landmarks: w.landmarks.map((l) => ({ id: l.id, name: l.name, kind: l.kind, x: l.x, y: l.y, desc: l.desc })),
    ruins: w.ruins.map((r) => ({ id: r.id, kind: r.kind, x: r.x, y: r.y, w: r.w, h: r.h, door: r.door, name: r.name })),
  };
}

export function nodeViews(sim: Simulation, ids?: Iterable<number>): NodeView[] {
  const list = ids ? [...ids].map((i) => sim.world.nodes[i]) : sim.world.nodes;
  return list.filter((n) => n && (n.max > 0 || n.amount > 0)).map((n) => ({ id: n.id, k: n.kind, x: n.x, y: n.y, a: Math.floor(n.amount), m: n.max }));
}

export function containerViews(sim: Simulation): ContainerView[] {
  return sim.world.containers.map((c) => ({ id: c.id, x: c.x, y: c.y, kind: c.kind, empty: Object.keys(c.inventory).length === 0, drop: c.ruinId === 'drop' || undefined }));
}

export function structureViews(sim: Simulation): StructureView[] {
  return [...sim.world.structures.values()].map((s) => ({
    id: s.id, type: s.type, x: s.x, y: s.y, w: s.w, h: s.h, complete: s.complete, progress: Math.min(1, s.labor / STRUCTURES[s.type].labor),
    hp: Math.round(s.hp), maxHp: s.maxHp, owner: s.ownerId, group: s.groupId, label: s.label,
    lit: s.type === 'campfire' || s.type === 'furnace' ? (s.litUntil ?? 0) > sim.tick : undefined,
    tier: s.tier || undefined, locked: s.locked || undefined,
    crop: s.type === 'farm_plot' ? (s.cropReadyTick ? Math.min(1, (sim.tick - (s.plantedTick ?? sim.tick)) / Math.max(1, s.cropReadyTick - (s.plantedTick ?? 0))) : -1) : undefined,
  }));
}

export function corpseViews(sim: Simulation): CorpseView[] {
  return [...sim.world.corpses.values()].map((c) => ({ id: c.id, agentId: c.agentId, name: c.name, x: c.x, y: c.y, diedTick: c.diedTick }));
}

export function settlementViews(sim: Simulation): SettlementView[] {
  return [...sim.settlements.values()].map((s) => ({ id: s.id, name: s.name, x: s.x, y: s.y, structures: s.structureIds.length, groupId: s.groupId, residents: s.residents }));
}

export function agentFrames(sim: Simulation): AgentFrame[] {
  const night = darkness(sim.tick) > 0.5;
  return sim.agents.filter((a) => a.alive).map((a) => {
    let s = 0;
    if (a.pending) s |= FLAG_PENDING;
    if (a.bleeding) s |= FLAG_BLEEDING;
    if (a.illness > 0) s |= FLAG_ILL;
    if (a.anim === 'attack' || a.combatTarget) s |= FLAG_FIGHTING;
    if (a.conversationId) s |= FLAG_TALKING;
    if (a.anim === 'build') s |= FLAG_BUILDING;
    if (a.groupId && sim.groups.get(a.groupId)?.leaderId === a.id) s |= FLAG_LEADER;
    if (a.fallbackActive) s |= FLAG_FALLBACK;
    if (a.surrenderedTo) s |= FLAG_SURRENDERED;
    if (sim.cover(a).factor < 0.55) s |= FLAG_HIDDEN;
    const f: AgentFrame = { id: a.id, x: Math.round(a.x * 100) / 100, y: Math.round(a.y * 100) / 100, f: a.facing, a: a.sleeping ? 'sleep' : a.anim, h: Math.round(a.health), s };
    const tk = a.task;
    const taskTool = tk?.type === 'gather' ? bestGatherTool(a, tk.data.resource).tool ?? undefined
      : tk?.type === 'throw' ? tk.data.item
      : tk?.type === 'fish' && a.inventory.fishing_rod ? 'fishing_rod'
      : a.anim === 'build' && a.inventory.hammer ? 'hammer' : undefined;
    const fighting = !!a.combatTarget || tk?.type === 'attack' || tk?.type === 'attack_structure';
    const lamp = night && !fighting ? ['flashlight', 'lantern', 'torch'].find((k) => a.inventory[k]) : undefined;
    const held = taskTool ?? lamp ?? a.equipped.weapon ?? undefined;
    if (held) f.w = held;
    if (a.equipped.armor && a.inventory[a.equipped.armor]) f.ar = a.equipped.armor;
    if (a.equipped.head && a.inventory[a.equipped.head]) f.hd = a.equipped.head;
    const shield = bestOf(a, 'guard').id;
    if (shield) f.sh = shield;
    if (a.groupId) f.g = a.groupId;
    if (a.path && a.pathGoal) { f.tx = a.pathGoal[0]; f.ty = a.pathGoal[1]; }
    return f;
  });
}

export function zoneViews(sim: Simulation): ZoneView[] | undefined {
  const z = sim.zones.filter((q) => q.until > sim.tick);
  return z.length ? z.map((q) => ({ k: q.kind, x: Math.round(q.x * 10) / 10, y: Math.round(q.y * 10) / 10, r: q.r, left: q.until - sim.tick })) : undefined;
}

export function animalFrames(sim: Simulation): AnimalFrame[] {
  return sim.world.animals.filter((an) => an.hp > 0).map((an) => ({ id: an.id, k: an.kind, x: Math.round(an.x * 100) / 100, y: Math.round(an.y * 100) / 100, f: an.facing, a: an.anim }));
}

export function agentStatus(a: Agent): AgentSummary['status'] {
  if (!a.alive) return 'dead';
  if (a.fallbackActive) return 'fallback';
  if (a.pending) return 'thinking';
  return a.task ? 'acting' : 'idle';
}

export function describeAction(a: Agent): string {
  if (!a.alive) return `Died: ${a.causeOfDeath}`;
  if (a.sleeping) return 'Sleeping';
  const t = a.task;
  if (!t) return a.pending ? 'Thinking…' : 'Idle';
  const act = t.action;
  const bits = [t.type.replace(/_/g, ' ')];
  if (act.resource) bits.push(act.resource);
  if (act.item) bits.push(act.item);
  if (act.structure) bits.push(act.structure);
  if (act.target) bits.push(act.target);
  if (act.message) bits.push(`"${act.message.slice(0, 40)}${act.message.length > 40 ? '…' : ''}"`);
  return bits.join(' ');
}

export function agentSummaries(sim: Simulation, config: Simulation['config']): AgentSummary[] {
  const groupLabel = Object.fromEntries(config.groups.map((g) => [g.id, g.label]));
  return sim.agents.map((a) => {
    const g = a.groupId ? sim.groups.get(a.groupId) : undefined;
    return {
      id: a.id, name: a.name, alive: a.alive, groupLabel: groupLabel[a.modelGroupId] ?? a.modelGroupId, controller: a.controller, model: a.model ?? '', provider: a.provider ?? '',
      groupId: a.groupId, groupName: g?.name ?? null, isLeader: !!g && g.leaderId === a.id,
      health: Math.round(a.health), satiety: Math.round(a.satiety), hydration: Math.round(a.hydration), energy: Math.round(a.energy),
      action: describeAction(a), emotion: a.emotion, thought: a.thought.slice(0, 240), status: agentStatus(a), appearance: a.appearance,
      fighting: a.anim === 'attack' || !!a.combatTarget, talking: !!a.conversationId, building: a.anim === 'build', injured: a.health < 60 || a.bleeding > 0,
      playstyle: playstyle(sim, a).label,
    };
  });
}

export function groupViews(sim: Simulation): GroupView[] {
  return [...sim.groups.values()].map((g) => ({
    id: g.id, name: g.name, description: g.description, color: g.color, leaderId: g.leaderId, founderId: g.founderId,
    members: Object.entries(g.members).map(([id, m]) => ({ id, role: m.role })), decisionRule: g.decisionRule, admissionPolicy: g.admissionPolicy,
    rules: g.rules.map((r) => ({ id: r.id, text: r.text, adoptedTick: r.adoptedTick })), relations: g.relations, createdTick: g.createdTick, dissolved: g.dissolved, currency: g.currency,
  }));
}

/** Everything that follows from what the agent carries and wears, computed the way the simulation uses it. */
function gearSummary(sim: Simulation, a: Agent) {
  const w = weaponOf(sim, a);
  const wd = w.id ? ITEMS[w.id] : undefined;
  const pack = Object.keys(a.inventory).filter((k) => ITEMS[k]?.carryBonus).sort((p, q) => ITEMS[q].carryBonus! - ITEMS[p].carryBonus!)[0] ?? null;
  return {
    weapon: w.id, damage: Math.round(w.damage), range: Math.round(w.range * 10) / 10, ranged: w.ranged, rateMin: wd?.cooldown ?? (w.ranged ? 3 : 2),
    ammo: wd?.ammo ?? null, ammoCount: wd?.ammo ? ammoCount(a, wd.ammo) : 0, round: w.round ?? null, pierce: Math.round(w.pierce * 100),
    shield: bestOf(a, 'guard').id, pack, mods: Object.keys(a.inventory).filter((k) => ITEMS[k]?.mod),
    protection: Math.round(armorOf(a) * 100), warmth: Math.round(warmthOf(a) * 100), speed: Math.round(slowOf(a) * 100),
    vision: Math.round(sim.visionRadius(a) * 10) / 10, carry: { weight: Math.round(itemWeight(a.inventory) * 10) / 10, cap: sim.carryCap(a) },
    illnessResist: Math.round(illnessResistOf(a) * 100), stealth: Math.round((1 - stealthOf(a) * sim.cover(a).factor) * 100), coverWhy: sim.cover(a).why, nightVision: hasNightVision(a), light: carriesLight(a),
  };
}

/** Full observer view of one agent (the observer may see everything; agents never can). */
export function agentDetail(sim: Simulation, a: Agent, db: ExperimentDB | null, config: Simulation['config']) {
  const g = a.groupId ? sim.groups.get(a.groupId) : undefined;
  const mg = config.groups.find((x) => x.id === a.modelGroupId);
  const rels = Object.entries(a.relationships).map(([id, r]) => ({ id, name: sim.agentById.get(id)?.name ?? id, alive: sim.agentById.get(id)?.alive ?? false, nameKnown: !!a.knownAgents[id]?.nameKnown, ...r }))
    .sort((x, y) => (Math.abs(y.trust) + y.familiarity) - (Math.abs(x.trust) + x.familiarity));
  return {
    id: a.id, name: a.name, alive: a.alive, background: a.background, appearance: a.appearance,
    controller: a.controller, provider: a.provider, model: a.model, modelGroup: mg?.label ?? a.modelGroupId, memoryProfile: a.memoryProfile, fallbackActive: a.fallbackActive,
    ageDays: Math.round(((a.alive ? sim.tick : a.deathTick ?? sim.tick) - a.bornTick) / MINUTES_PER_DAY * 10) / 10,
    deathTick: a.deathTick, causeOfDeath: a.causeOfDeath,
    position: { x: Math.round(a.x), y: Math.round(a.y), region: sim.world.regionName(a.x, a.y) },
    personality: a.personality, skills: Object.fromEntries(Object.entries(a.skills).map(([k, v]) => [k, Math.round(v)])),
    needs: { health: Math.round(a.health), satiety: Math.round(a.satiety), hydration: Math.round(a.hydration), energy: Math.round(a.energy), bleeding: a.bleeding, illness: Math.round(a.illness), cold: Math.round(a.cold) },
    inventory: a.inventory, equipped: a.equipped, currency: a.currency, wealth: itemValue(a.inventory),
    emotion: a.emotion, thought: a.thought, shortTermGoal: a.shortTermGoal, longTermGoal: a.longTermGoal, beliefs: a.beliefs, selfImage: a.selfImage, combatStance: a.combatStance,
    status: agentStatus(a), action: describeAction(a), queue: a.queue.map((q) => q.type),
    group: g ? { id: g.id, name: g.name, role: g.members[a.id]?.role, isLeader: g.leaderId === a.id, color: g.color } : null,
    relationships: rels.slice(0, 40),
    knownPlaces: Object.values(a.knownPlaces).filter((p) => p.kind !== 'container' && p.kind !== 'water' && p.kind !== 'sea' && p.kind !== 'corpse').length,
    knownAgents: Object.keys(a.knownAgents).length,
    explored: Buffer.from(a.explored).toString('base64'),
    playstyle: playstyle(sim, a),
    gear: gearSummary(sim, a),
    stats: { ...a.stats, decisions: a.decisionCount, invalidDecisions: a.invalidDecisions, failedActions: a.failedActions, completedActions: a.completedActions },
    feedback: a.feedback.slice(-20),
    memories: db ? db.memoriesFor(a.id, 300) : sim.memory.all(a.id).slice(-300).reverse(),
    conversations: db ? db.messagesFor(a.id, 120) : [],
    decisions: db ? db.decisionsFor(a.id, 25) : [],
    timeline: db ? db.queryEvents({ agent: a.id, limit: 300 }) : [],
  };
}

export function summaryStats(sim: Simulation) {
  const alive = sim.agents.filter((a) => a.alive);
  return {
    tick: sim.tick, timeLabel: timeOfDay(sim.tick).label, day: timeOfDay(sim.tick).day, darkness: darkness(sim.tick), weather: sim.weather.kind,
    alive: alive.length, dead: sim.agents.length - alive.length,
    factions: [...sim.groups.values()].filter((g) => !g.dissolved).length,
    settlements: sim.settlements.size,
    structures: [...sim.world.structures.values()].filter((s) => s.complete).length,
  };
}

/** Per-model-group comparison. Raw counts and rates only — no composite "intelligence score". */
export function modelAnalytics(sim: Simulation, cognitionStats: any) {
  const out: Record<string, any> = {};
  for (const mg of sim.config.groups) {
    const members = sim.agents.filter((a) => a.modelGroupId === mg.id);
    if (!members.length) continue;
    const alive = members.filter((a) => a.alive);
    const lifespans = members.map((a) => ((a.alive ? sim.tick : a.deathTick ?? sim.tick) - a.bornTick) / MINUTES_PER_DAY);
    const deaths: Record<string, number> = {};
    for (const a of members) if (!a.alive) deaths[a.causeOfDeath ?? '?'] = (deaths[a.causeOfDeath ?? '?'] ?? 0) + 1;
    const sum = (f: (a: Agent) => number) => members.reduce((s, a) => s + f(a), 0);
    const cs = cognitionStats.perGroup?.[mg.id] ?? {};
    const groupsLed = [...sim.groups.values()].filter((g) => g.leaderId && members.some((m) => m.id === g.leaderId)).length;
    const founded = [...sim.groups.values()].filter((g) => members.some((m) => m.id === g.founderId)).length;
    out[mg.id] = {
      label: mg.label, controller: mg.controller, provider: mg.provider ?? null, model: mg.model ?? null, memory: mg.memory,
      agents: members.length, alive: alive.length, survivalRate: alive.length / members.length,
      meanSurvivalDays: lifespans.reduce((s, v) => s + v, 0) / members.length,
      deathsByCause: deaths,
      decisions: sum((a) => a.decisionCount), invalidDecisions: sum((a) => a.invalidDecisions),
      invalidRate: sum((a) => a.invalidDecisions) / Math.max(1, sum((a) => a.decisionCount)),
      failedActions: sum((a) => a.failedActions), completedActions: sum((a) => a.completedActions),
      actionFailureRate: sum((a) => a.failedActions) / Math.max(1, sum((a) => a.failedActions + a.completedActions)),
      conversations: sum((a) => a.stats.conversations), itemsGiven: sum((a) => a.stats.given), medicalAssists: sum((a) => a.stats.treated),
      kills: sum((a) => a.stats.kills), thefts: sum((a) => a.stats.stolen), structuresBuilt: sum((a) => a.stats.built),
      groupsFounded: founded, groupsLed, inGroups: alive.filter((a) => a.groupId).length,
      meanWealth: alive.length ? alive.reduce((s, a) => s + itemValue(a.inventory), 0) / alive.length : 0,
      playstyles: members.reduce((acc: Record<string, number>, a) => { const p = playstyle(sim, a).label ?? 'survivor'; acc[p] = (acc[p] ?? 0) + 1; return acc; }, {}),
      raids: sum((a) => a.stats.raids ?? 0),
      requests: cs.requests ?? 0, inputTokens: cs.inputTokens ?? 0, outputTokens: cs.outputTokens ?? 0, costUsd: cs.costUsd ?? 0,
      meanLatencyMs: cs.latencyCount ? cs.latencySum / cs.latencyCount : 0, providerFailures: cs.failures ?? 0,
    };
  }
  return out;
}

export function metricsRow(sim: Simulation, cognitionStats: any): Record<string, any> {
  const alive = sim.agents.filter((a) => a.alive);
  const wealth = alive.map((a) => itemValue(a.inventory)).sort((x, y) => x - y);
  const perGroupAlive: Record<string, number> = {};
  for (const a of alive) perGroupAlive[a.modelGroupId] = (perGroupAlive[a.modelGroupId] ?? 0) + 1;
  const food = ['berries', 'raw_meat', 'cooked_meat', 'raw_fish', 'cooked_fish', 'bread', 'vegetables', 'stew', 'canned_food', 'wheat'];
  return {
    alive: alive.length, dead: sim.agents.length - alive.length, perGroupAlive,
    avgHealth: avg(alive.map((a) => a.health)), avgSatiety: avg(alive.map((a) => a.satiety)), avgHydration: avg(alive.map((a) => a.hydration)),
    factions: [...sim.groups.values()].filter((g) => !g.dissolved).length,
    largestFaction: Math.max(0, ...[...sim.groups.values()].filter((g) => !g.dissolved).map((g) => Object.keys(g.members).length)),
    inGroups: alive.filter((a) => a.groupId).length,
    settlements: sim.settlements.size,
    structures: [...sim.world.structures.values()].filter((s) => s.complete).length,
    gini: gini(wealth), meanWealth: avg(wealth),
    foodStock: alive.reduce((s, a) => s + food.reduce((t, f) => t + (a.inventory[f] ?? 0), 0), 0),
    ...pick(sim.counters, ['raids', 'explosions', 'supplyDrops', 'conversations', 'messages', 'trades', 'gifts', 'attacks', 'kills', 'thefts', 'agreements', 'agreementsFulfilled', 'betrayals', 'alliances', 'groupsFounded', 'leadershipChanges', 'medicalAssists', 'structuresCompleted', 'votes', 'failedActions', 'completedActions']),
    produced: { ...sim.counters.produced }, consumed: { ...sim.counters.consumed },
    api: { requests: cognitionStats.requests, inputTokens: cognitionStats.inputTokens, outputTokens: cognitionStats.outputTokens, costUsd: cognitionStats.costUsd, invalid: cognitionStats.invalid, failures: cognitionStats.failures, meanLatencyMs: cognitionStats.latencyCount ? cognitionStats.latencySum / cognitionStats.latencyCount : 0 },
  };
}

/**
 * Observer-only label summarising how an agent has actually behaved so far. Computed from
 * recorded actions; never shown to the agents or included in any prompt.
 */
export function playstyle(sim: Simulation, a: Agent): { label: string | null; scores: Record<string, number> } {
  const st = a.stats;
  const daysAlive = ((a.alive ? sim.tick : a.deathTick ?? sim.tick) - a.bornTick) / MINUTES_PER_DAY;
  const violent = st.kills * 5 + st.damageDealt / 40;
  const raider = (st.raids ?? 0) * 4 + st.stolen * 2;
  const scores: Record<string, number> = {
    killer: violent,
    raider,
    trader: (st.trades ?? 0) * 2.5,
    medic: st.treated * 3,
    builder: st.built * 1.2,
    farmer: (st.farmed ?? 0) * 1.5,
    peacemaker: violent + raider > 0 || st.given === 0 ? 0 : st.given / 2 + st.conversations / 12,
    scavenger: (st.searched ?? 0) * 0.8,
    hermit: daysAlive >= 1 && st.conversations < 2 && !a.groupId ? 3 + daysAlive : 0,
  };
  let best: string | null = null, bv = 3.5;
  for (const [k, v] of Object.entries(scores)) if (v > bv) { bv = v; best = k; }
  return { label: best, scores: Object.fromEntries(Object.entries(scores).map(([k, v]) => [k, Math.round(v * 10) / 10])) };
}

function avg(v: number[]) { return v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0; }
function pick<T extends object>(o: T, keys: string[]): Record<string, any> { return Object.fromEntries(keys.map((k) => [k, (o as any)[k]])); }
export function gini(sorted: number[]): number {
  const n = sorted.length;
  if (!n) return 0;
  const total = sorted.reduce((s, v) => s + v, 0);
  if (total === 0) return 0;
  let cum = 0;
  for (let i = 0; i < n; i++) cum += (2 * (i + 1) - n - 1) * sorted[i];
  return cum / (n * total);
}

void NODES; void ITEMS;
