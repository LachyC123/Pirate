/**
 * Layer A — physical intelligence. Converts a validated cognitive action into a task and
 * executes it tick by tick: pathfinding, approach, timed work, inventory transactions.
 * Every precondition is checked against authoritative world state; nothing the model says
 * is taken on trust.
 */
import { ITEMS, RECIPES, STRUCTURES, NODES, GATHERABLE, MINUTES_PER_DAY, itemWeight, CARRY_CAPACITY, ANIMALS, TIERS, UPGRADABLE, LOCKABLE, upgradeCost, findRecipe, type Skill, type Station } from '../../shared/catalog';
import { STATION_TYPES, STATION_LABEL, stationSatisfied, bestGatherTool, hasToolFor, slowOf, autoEquip, waterCapacity, bestOf } from './gear';
import { DIRECTIONS } from '../../shared/decision';
import type { Simulation } from './simulation';
import type { Action, Agent, Task, Structure, ResourceNode } from './types';
import { attackAgent, attackAnimal, damageStructure, faceTowards, weaponOf } from './combat';
import { TALK_RANGE, deliverSpeech, leaveConversation, createProposal, respondToProposal, hasItems, transfer, describeItems, isCurrency } from './social';
import { createGroup, leaveGroup, groupPropose, castVote, inviteToGroup, requestJoin } from './groups';

type Step = 'running' | 'done' | 'failed';
type Begin = { ok: true; task: Task } | { ok: false; error: string };

const WALK_SPEED = 0.8;

// ====================================================================== helpers

function dist(a: { x: number; y: number }, x: number, y: number) { return Math.hypot(a.x - x, a.y - y); }

function fail(sim: Simulation, a: Agent, t: Task, msg: string): Step {
  a.anim = 'idle';
  sim.actionFailed(a, t.action, msg);
  return 'failed';
}
function done(sim: Simulation, a: Agent, msg: string | null): Step {
  if (msg) sim.feedback(a, msg, 'result');
  if (!a.sleeping) a.anim = 'idle';
  return 'done';
}

/** Moves the agent along a path toward (tx,ty). */
export function moveToward(sim: Simulation, a: Agent, tx: number, ty: number, near: number, speedMul = 1): 'arrived' | 'moving' | 'blocked' {
  if (dist(a, tx, ty) <= near) { a.path = null; return 'arrived'; }
  const gx = Math.floor(tx), gy = Math.floor(ty);
  const canPass = (s: Structure) => sim.canPassGate(a, s);
  let nearTiles = near >= 1 ? Math.floor(near) : 0;
  if (nearTiles === 0 && !sim.world.passable(gx, gy, canPass)) nearTiles = 1;
  if (!a.path || !a.pathGoal || a.pathGoal[0] !== gx || a.pathGoal[1] !== gy || a.pathIndex >= a.path.length) {
    const p = sim.world.findPath(a.x, a.y, gx, gy, nearTiles, canPass);
    if (!p) return 'blocked';
    a.path = p; a.pathIndex = 0; a.pathGoal = [gx, gy];
    if (p.length === 0) { return dist(a, tx, ty) <= near + 1 ? 'arrived' : 'blocked'; }
  }
  const cur = sim.world.terrainAt(a.x, a.y);
  const costHere = sim.world.cost(Math.floor(a.x), Math.floor(a.y), canPass);
  let speed = WALK_SPEED * speedMul / (isFinite(costHere) ? costHere : 1);
  speed *= slowOf(a);
  if (a.energy < 15) speed *= 0.6;
  if (a.health < 30) speed *= 0.75;
  if (itemWeight(a.inventory) > sim.carryCap(a)) speed *= 0.5;
  void cur;
  let budget = speed;
  while (budget > 0 && a.path && a.pathIndex < a.path.length) {
    const [nx, ny] = a.path[a.pathIndex];
    if (!sim.world.passable(nx, ny, canPass)) { a.path = null; return 'moving'; } // repath next tick
    const wx = nx + 0.5, wy = ny + 0.5;
    const d = dist(a, wx, wy);
    faceTowards(a, wx, wy);
    if (d <= budget) { a.x = wx; a.y = wy; budget -= d; a.pathIndex++; }
    else { a.x += ((wx - a.x) / d) * budget; a.y += ((wy - a.y) / d) * budget; budget = 0; }
  }
  a.anim = 'walk';
  if (dist(a, tx, ty) <= near) { a.path = null; return 'arrived'; }
  if (a.path && a.pathIndex >= a.path.length) {
    a.path = null;
    return dist(a, tx, ty) <= near + 1.5 ? 'arrived' : 'moving';
  }
  return 'moving';
}

function knownAgentPos(sim: Simulation, a: Agent, id: string): { x: number; y: number; visible: boolean } | null {
  const t = sim.agentById.get(id);
  if (!t) return null;
  const vis = t.alive && dist(a, t.x, t.y) <= sim.visionRadius(a) + 1 && sim.canSee(a, t, sim.visionRadius(a) + 1);
  if (vis) return { x: t.x, y: t.y, visible: true };
  const k = a.knownAgents[id];
  if (!k) return null;
  return { x: k.x, y: k.y, visible: false };
}

function resolvePlace(sim: Simulation, a: Agent, act: Action): { x: number; y: number; label: string } | string {
  if (act.landmark) {
    const kp = a.knownPlaces[act.landmark] ?? Object.values(a.knownPlaces).find((p) => p.name.toLowerCase() === act.landmark!.toLowerCase());
    if (!kp) return `You do not know of a place called "${act.landmark}". You can only travel to places you have discovered or been told about, or to coordinates.`;
    return { x: kp.x, y: kp.y, label: kp.name };
  }
  if (act.target) {
    if (act.target.startsWith('agent_')) {
      const p = knownAgentPos(sim, a, act.target);
      if (!p) return `You do not know where ${act.target} is.`;
      return { x: p.x, y: p.y, label: sim.nameFor(a, act.target) };
    }
    const ks = a.knownStructures[act.target];
    if (ks) return { x: ks.x, y: ks.y, label: `${STRUCTURES[ks.type]?.name ?? ks.type} ${act.target}` };
    const kp = a.knownPlaces[act.target] ?? a.knownPlaces['cont:' + act.target] ?? a.knownPlaces['corpse:' + act.target];
    if (kp) return { x: kp.x, y: kp.y, label: kp.name };
    return `Unknown target "${act.target}".`;
  }
  if (typeof act.x === 'number' && typeof act.y === 'number') {
    const x = Math.max(0, Math.min(sim.world.w - 1, Math.floor(act.x))), y = Math.max(0, Math.min(sim.world.h - 1, Math.floor(act.y)));
    return { x: x + 0.5, y: y + 0.5, label: `(${x},${y})` };
  }
  return 'A destination is needed: x and y, a landmark id, or a target id.';
}

function nearestKnownNode(sim: Simulation, a: Agent, resource: string, maxDist = 90, exclude?: Set<number>): ResourceNode | null {
  let best: ResourceNode | null = null, bd = Infinity;
  for (const [idStr, kn] of Object.entries(a.knownNodes)) {
    if (NODES[kn.k].resource !== resource) continue;
    const id = Number(idStr);
    if (exclude?.has(id)) continue;
    if (kn.a <= 0.99 && sim.tick - kn.seen < 600) continue; // believed empty recently
    const d = dist(a, kn.x + 0.5, kn.y + 0.5);
    if (d < bd && d <= maxDist) { bd = d; best = sim.world.nodes[id]; }
  }
  return best;
}

function nearestKnownWater(sim: Simulation, a: Agent, fresh = true): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null, bd = Infinity;
  for (const kp of Object.values(a.knownPlaces)) {
    if (kp.kind !== 'water' && !(fresh === false && kp.kind === 'sea')) continue;
    const d = dist(a, kp.x, kp.y);
    if (d < bd) { bd = d; best = { x: kp.x, y: kp.y }; }
  }
  for (const [id, ks] of Object.entries(a.knownStructures)) {
    if (ks.type !== 'well' || !ks.complete) continue;
    const s = sim.world.structures.get(id);
    if (!s) continue;
    const d = dist(a, s.x, s.y);
    if (d < bd) { bd = d; best = { x: s.x + 0.5, y: s.y + 0.5 }; }
  }
  return best;
}

/** Finds a passable tile adjacent to water near the given point. */
function shoreTile(sim: Simulation, x: number, y: number, fresh: boolean): [number, number] | null {
  const cx = Math.floor(x), cy = Math.floor(y);
  for (let r = 0; r <= 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const tx = cx + dx, ty = cy + dy;
    if (!sim.world.passable(tx, ty)) continue;
    const ok = fresh ? sim.world.drinkableNear(tx + 0.5, ty + 0.5, 1.2) : sim.world.waterNear(tx + 0.5, ty + 0.5, 1.2);
    if (ok) return [tx, ty];
  }
  return null;
}

function findStation(sim: Simulation, a: Agent, station: Station): Structure | null {
  let best: Structure | null = null, bd = Infinity;
  for (const id of Object.keys(a.knownStructures)) {
    const s = sim.world.structures.get(id);
    if (!s || !s.complete || !stationSatisfied(s, station)) continue;
    if (station === 'campfire' && (s.litUntil ?? 0) <= sim.tick) continue;
    const d = sim.distToStructure(a.x, a.y, s);
    if (d < bd && d < 60) { bd = d; best = s; }
  }
  return best;
}

function knownStructure(sim: Simulation, a: Agent, id: string | null | undefined): Structure | null {
  if (!id) return null;
  const s = sim.world.structures.get(id);
  if (!s) return null;
  if (!a.knownStructures[id] && sim.distToStructure(a.x, a.y, s) > sim.visionRadius(a)) return null;
  return s;
}

function approachStructure(sim: Simulation, a: Agent, s: Structure, reach = 1.6): 'arrived' | 'moving' | 'blocked' {
  if (sim.distToStructure(a.x, a.y, s) <= reach) { a.path = null; return 'arrived'; }
  // aim for a passable tile adjacent to the footprint
  let best: [number, number] | null = null, bd = Infinity;
  for (let y = s.y - 1; y <= s.y + s.h; y++) for (let x = s.x - 1; x <= s.x + s.w; x++) {
    const inside = x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h;
    if (inside && STRUCTURES[s.type].blocks && s.complete) continue;
    if (!sim.world.passable(x, y, (st) => sim.canPassGate(a, st))) continue;
    const d = dist(a, x + 0.5, y + 0.5);
    if (d < bd) { bd = d; best = [x, y]; }
  }
  if (!best) return 'blocked';
  const r = moveToward(sim, a, best[0] + 0.5, best[1] + 0.5, 0.3);
  if (r === 'arrived' || sim.distToStructure(a.x, a.y, s) <= reach) { a.path = null; return 'arrived'; }
  return r;
}

function workSpeed(a: Agent, skill: Skill) { return 1 + a.skills[skill] / 100; }

function itemsValid(list: { item: string; quantity: number }[] | null | undefined): string | null {
  for (const i of list ?? []) {
    if (isCurrency(i.item)) continue;
    if (!ITEMS[i.item]) return `"${i.item}" is not a real item. Valid items: ${Object.keys(ITEMS).join(', ')}.`;
  }
  return null;
}

// ====================================================================== begin

export function beginAction(sim: Simulation, a: Agent, act: Action): Begin {
  if (!a.alive) return { ok: false, error: 'You are dead.' };
  const t = (data: Record<string, any> = {}, quick = false): Begin => ({ ok: true, task: { type: act.type, action: act, phase: 0, startedTick: sim.tick, data, quick } });
  if (a.sleeping && act.type !== 'sleep') { a.sleeping = false; a.sleepingIn = null; }
  if (a.surrenderedTo && (act.type === 'attack' || act.type === 'attack_structure')) a.surrenderedTo = null;

  switch (act.type) {
    case 'move_to': {
      const p = resolvePlace(sim, a, act);
      if (typeof p === 'string') return { ok: false, error: p };
      return t({ x: p.x, y: p.y, label: p.label });
    }
    case 'explore': {
      const dir = act.direction ?? leastExploredDirection(sim, a);
      const i = DIRECTIONS.indexOf(dir);
      const ang = (i * Math.PI) / 4 - Math.PI / 2;
      const dx = Math.cos(ang), dy = Math.sin(ang);
      const distance = Math.max(10, Math.min(60, act.quantity ?? 30));
      let px = Math.floor(a.x + dx * distance), py = Math.floor(a.y + dy * distance);
      px = Math.max(1, Math.min(sim.world.w - 2, px)); py = Math.max(1, Math.min(sim.world.h - 2, py));
      const near = sim.world.nearestPassable(px, py, 10);
      if (!near) return { ok: false, error: `Cannot find a way to explore ${dir} from here (water or cliffs).` };
      return t({ x: near[0] + 0.5, y: near[1] + 0.5, dir });
    }
    case 'follow': case 'flee': {
      if (act.type === 'follow' && !act.target) return { ok: false, error: 'follow needs a target agent id.' };
      return t({ until: sim.tick + Math.min(480, act.minutes ?? (act.type === 'flee' ? 30 : 90)) });
    }
    case 'wait': case 'guard': {
      let x = a.x, y = a.y;
      if (act.type === 'guard' && (act.x != null || act.target)) {
        const p = resolvePlace(sim, a, act);
        if (typeof p === 'string') return { ok: false, error: p };
        x = p.x; y = p.y;
      }
      return t({ until: sim.tick + Math.min(720, act.minutes ?? (act.type === 'guard' ? 120 : 30)), x, y });
    }
    case 'hide': {
      // find the best cover within a short dash, unless already in good cover
      let bx = Math.floor(a.x), by = Math.floor(a.y), best = sim.terrainCover(bx, by).f;
      if (best > 0.6) {
        let score = best;
        for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
          const x = Math.floor(a.x) + dx, y = Math.floor(a.y) + dy;
          if (dx * dx + dy * dy > 49 || !sim.world.passable(x, y)) continue;
          const c = sim.terrainCover(x, y).f, sc = c + Math.hypot(dx, dy) * 0.015;
          if (sc < score) { score = sc; best = c; bx = x; by = y; }
        }
      }
      return t({ x: bx + 0.5, y: by + 0.5, until: sim.tick + Math.min(720, act.minutes ?? 60), settled: false, cover: best });
    }
    case 'continue': return t();
    case 'gather': {
      const res = (act.resource ?? act.item ?? '').toLowerCase();
      const ALIAS: Record<string, string> = { berry: 'berries', food: 'berries', herb: 'herbs', ore: 'metal_ore', metal: 'metal_ore', iron: 'metal_ore', sulfur: 'sulfur_ore', sulphur: 'sulfur_ore', hq: 'hq_ore', high_grade_ore: 'hq_ore', hq_metal: 'hq_ore', high_grade: 'hq_ore', logs: 'wood', timber: 'wood', rocks: 'stone' };
      const resource = ALIAS[res] ?? res;
      if (!(GATHERABLE as readonly string[]).includes(resource)) return { ok: false, error: `Cannot gather "${res}". Gatherable: ${GATHERABLE.join(', ')}. (Fish with "fish", hunt animals with "hunt", water with "drink"/"collect_water".)` };
      const needs = Object.values(NODES).find((n) => n.resource === resource)?.needsTool;
      if (!hasToolFor(a, resource, needs)) return { ok: false, error: needs === 'metal_pickaxe' ? 'High-grade ore can only be mined with a metal pickaxe or a jackhammer.' : `Mining ${resource.replace('_', ' ')} needs a pickaxe (stone pickaxe: 2 wood + 3 stone, no station).` };
      const node = nearestKnownNode(sim, a, resource);
      if (!node) return { ok: false, error: `You don't know of any ${resource} source. Explore or ask others where to find it.` };
      const wantQty = Math.max(1, Math.min(60, act.quantity ?? 8));
      return t({ resource, nodeId: node.id, want: wantQty, got: 0, progress: 0, tried: [] as number[] });
    }
    case 'drink': {
      if (sim.world.drinkableNear(a.x, a.y)) return t({ mode: 'source' });
      if (a.inventory.water && !act.landmark && act.x == null) return t({ mode: 'canteen' });
      const w = act.x != null || act.landmark ? resolvePlace(sim, a, act) : nearestKnownWater(sim, a);
      if (act.x == null && !act.landmark) {
        // a rain collector you know of that holds water, if it is closer than open water
        let rc: Structure | null = null, rd = w && typeof w !== 'string' ? dist(a, w.x, w.y) : 60;
        for (const [id, ks] of Object.entries(a.knownStructures)) {
          if (ks.type !== 'rain_collector') continue;
          const s = sim.world.structures.get(id);
          if (!s || !s.complete || (s.inventory.water ?? 0) < 1) continue;
          const dd = dist(a, s.x + 0.5, s.y + 0.5);
          if (dd < rd) { rd = dd; rc = s; }
        }
        if (rc) return t({ mode: 'collector', structure: rc.id });
      }
      if (!w || typeof w === 'string') return { ok: false, error: typeof w === 'string' ? w : 'You do not know of any fresh water source. The sea is salt water and undrinkable. Explore to find rivers or lakes, or ask others.' };
      const shore = shoreTile(sim, w.x, w.y, true);
      if (!shore) return { ok: false, error: 'There is no drinkable water reachable at that location.' };
      return t({ mode: 'travel', x: shore[0] + 0.5, y: shore[1] + 0.5 });
    }
    case 'collect_water': {
      if (!waterCapacity(a)) return { ok: false, error: 'You need a water container (gourd, canteen or water jug) to carry water.' };
      const cap = waterCapacity(a) - (a.inventory.water ?? 0);
      if (cap <= 0) return { ok: false, error: 'Your water containers are already full.' };
      if (sim.world.drinkableNear(a.x, a.y)) return t({ mode: 'source', cap });
      const w = nearestKnownWater(sim, a);
      if (!w) return { ok: false, error: 'You do not know of any fresh water source.' };
      const shore = shoreTile(sim, w.x, w.y, true);
      if (!shore) return { ok: false, error: 'No reachable fresh water there.' };
      return t({ mode: 'travel', x: shore[0] + 0.5, y: shore[1] + 0.5, cap });
    }
    case 'eat': {
      const item = act.item ?? '';
      const d = ITEMS[item];
      if (!d) return { ok: false, error: `"${item}" is not a real item.` };
      if (!d.satiety && !d.hydration) return { ok: false, error: `${d.name} is not edible.` };
      if (!a.inventory[item]) return { ok: false, error: `You have no ${d.name.toLowerCase()}.` };
      return t({ n: Math.max(1, Math.min(a.inventory[item], act.quantity ?? 1)) }, true);
    }
    case 'hunt': {
      const an = pickAnimal(sim, a, act.target);
      if (!an) return { ok: false, error: act.target ? `You cannot see that animal (${act.target}).` : 'There are no animals in sight to hunt.' };
      return t({ animal: an.id, until: sim.tick + 150 });
    }
    case 'fish': {
      if (sim.world.waterNear(a.x, a.y)) return t({ until: sim.tick + Math.min(240, act.minutes ?? 90), fishing: true });
      const w = nearestKnownWater(sim, a, false);
      if (!w) return { ok: false, error: 'You do not know of any water to fish in.' };
      const shore = shoreTile(sim, w.x, w.y, false);
      if (!shore) return { ok: false, error: 'No reachable shore there.' };
      return t({ x: shore[0] + 0.5, y: shore[1] + 0.5, minutes: Math.min(240, act.minutes ?? 90) });
    }
    case 'sleep': {
      let s: Structure | null = null;
      if (act.target) {
        s = knownStructure(sim, a, act.target);
        if (!s) return { ok: false, error: `Unknown shelter ${act.target}.` };
        if (!s.complete || !STRUCTURES[s.type].shelter) return { ok: false, error: `${STRUCTURES[s.type].name} is not a finished shelter.` };
      }
      return t({ shelter: s?.id ?? null, until: sim.tick + Math.min(720, act.minutes ?? 480) });
    }
    case 'craft': {
      const req = (act.item ?? '').toLowerCase();
      const found = findRecipe(req, a.inventory);
      if (!found) return { ok: false, error: `No recipe for "${req}". Recipe ids are listed in your rules (e.g. spear, metal, gunpowder, crossbow).` };
      const { id: recipe, recipe: r } = found;
      const item = r.output;
      const n = Math.max(1, Math.min(20, act.quantity ?? 1));
      for (const [k, q] of Object.entries(r.inputs)) if ((a.inventory[k] ?? 0) < q) return { ok: false, error: `Crafting ${ITEMS[item].name} needs ${Object.entries(r.inputs).map(([i, q2]) => `${q2} ${i}`).join(', ')}${r.station !== 'none' ? ` at a ${STATION_LABEL[r.station]}` : ''}; you have ${a.inventory[k] ?? 0} ${k}.` };
      let station: Structure | null = null;
      if (r.station !== 'none') {
        for (const type of STATION_TYPES[r.station]) {
          const st = sim.nearStructure(a, type, 3, true) ?? null;
          if (st && !(r.station === 'campfire' && (st.litUntil ?? 0) <= sim.tick)) { station = st; break; }
        }
        if (!station) station = findStation(sim, a, r.station);
        if (!station) return { ok: false, error: `Crafting ${ITEMS[item].name} requires a ${STATION_LABEL[r.station]} that you know of${r.station === 'furnace' ? ' (build one: 20 stone + 10 wood)' : r.station === 'advanced' ? ' (build an advanced_workshop)' : r.station === 'engineering' ? ' (build an engineering_bench)' : ''}.` };
      }
      return t({ item, recipe, n, made: 0, progress: 0, station: station?.id ?? null });
    }
    case 'treat': {
      const targetId = !act.target || act.target === 'self' ? a.id : act.target;
      const tgt = sim.agentById.get(targetId);
      if (!tgt || !tgt.alive) return { ok: false, error: 'Unknown or dead patient.' };
      const has = (k: string) => (a.inventory[k] ?? 0) > 0;
      const pick = (list: string[]) => list.find(has);
      const item = act.item ?? (tgt.bleeding > 0 ? pick(['bandage', 'syringe', 'medkit']) : tgt.illness > 0 ? pick(['medicine', 'medkit', 'herbs']) : pick(['syringe', 'medkit', 'bandage', 'medicine'])) ?? 'bandage';
      const md = ITEMS[item];
      if (!md || (item !== 'herbs' && !md.heal && !md.stopsBleeding && !md.curesIllness)) return { ok: false, error: 'Treat with bandage, medicine, herbs, medkit or syringe.' };
      if (!a.inventory[item]) return { ok: false, error: `You have no ${item}.` };
      return t({ patient: targetId, item, progress: 0 });
    }
    case 'search': {
      let c = act.target ? sim.world.containers.find((cc) => cc.id === act.target) : undefined;
      if (act.target && !c) return { ok: false, error: `Unknown container ${act.target}.` };
      if (c && !a.knownPlaces['cont:' + c.id]) return { ok: false, error: 'You have not seen that container.' };
      if (!c) {
        let bd = Infinity;
        for (const kp of Object.values(a.knownPlaces)) {
          if (kp.kind !== 'container' || kp.name.includes('(empty)')) continue;
          const d = dist(a, kp.x, kp.y);
          if (d < bd && d < 30) { bd = d; c = sim.world.containers.find((cc) => cc.id === kp.id); }
        }
      }
      if (!c) return { ok: false, error: 'No unsearched containers known nearby. Ruined buildings in towns hold containers.' };
      return t({ container: c.id, progress: 0 });
    }
    case 'pick_up': case 'loot': {
      return t({ target: act.target ?? null });
    }
    case 'drop': {
      const item = act.item ?? '';
      if (!a.inventory[item]) return { ok: false, error: `You have no ${item}.` };
      return t({}, true);
    }
    case 'equip': {
      const item = act.item ?? '';
      const d = ITEMS[item];
      if (!d) return { ok: false, error: `"${item}" is not a real item.` };
      if (!a.inventory[item]) return { ok: false, error: `You have no ${d.name.toLowerCase()}.` };
      if (!d.damage && !d.armor && d.category !== 'weapon') return { ok: false, error: `${d.name} cannot be equipped as a weapon or armour.${d.guard ? ' Shields protect you just by being carried.' : d.mod ? ' Attachments work just by being carried.' : ''}` };
      if (d.category === 'weapon' && !d.ammo && d.explosive) return { ok: false, error: `${d.name} is planted with "blast", not wielded.` };
      if (d.throwable) return { ok: false, error: `${d.name} is used with "throw".` };
      return t({}, true);
    }
    case 'store': case 'take': {
      const s = knownStructure(sim, a, act.target);
      if (!s) return { ok: false, error: `Unknown storage ${act.target}.` };
      if (!STRUCTURES[s.type].storage || !s.complete) return { ok: false, error: `${STRUCTURES[s.type].name} is not a finished storage structure.` };
      const iv = itemsValid(act.items ?? (act.item ? [{ item: act.item, quantity: act.quantity ?? 1 }] : []));
      if (iv) return { ok: false, error: iv };
      return t({ structure: s.id });
    }
    case 'plant': case 'harvest': case 'add_fuel': case 'contribute': case 'repair': case 'attack_structure': {
      const s = knownStructure(sim, a, act.target);
      if (!s) return { ok: false, error: `Unknown structure ${act.target}.` };
      if (act.type === 'plant' && (s.type !== 'farm_plot' || !s.complete)) return { ok: false, error: 'Plant on a finished farm plot.' };
      if (act.type === 'plant' && s.plantedTick) return { ok: false, error: 'That plot is already planted.' };
      if (act.type === 'plant' && (a.inventory.seeds ?? 0) < 2) return { ok: false, error: 'Planting needs 2 seeds.' };
      if (act.type === 'harvest' && (s.type !== 'farm_plot' || !s.cropReadyTick || s.cropReadyTick > sim.tick)) return { ok: false, error: s.type !== 'farm_plot' ? 'Not a farm plot.' : s.plantedTick ? `Crops are not ready yet (ready on ${s.cropReadyTick ? 'Day ' + (Math.floor((s.cropReadyTick + 360) / MINUTES_PER_DAY) + 1) : '?'}).` : 'Nothing is planted there.' };
      if (act.type === 'add_fuel' && (s.type !== 'campfire' || !s.complete)) return { ok: false, error: 'Add fuel to a finished campfire.' };
      if (act.type === 'add_fuel' && (a.inventory.wood ?? 0) < 2) return { ok: false, error: 'Fuel needs 2 wood.' };
      if (act.type === 'contribute' && s.complete) return { ok: false, error: 'That structure is already complete.' };
      if (act.type === 'repair' && (!s.complete || s.hp >= s.maxHp)) return { ok: false, error: 'Nothing to repair.' };
      return t({ structure: s.id, progress: 0 });
    }
    case 'lock': case 'upgrade': case 'force_open': case 'blast': {
      const s = knownStructure(sim, a, act.target);
      if (!s) return { ok: false, error: `Unknown structure ${act.target}.` };
      if (!s.complete) return { ok: false, error: 'That structure is not finished.' };
      const mine = s.ownerId === a.id || (!!s.groupId && s.groupId === a.groupId);
      if (act.type === 'lock') {
        if (!LOCKABLE.has(s.type)) return { ok: false, error: 'Only houses, storehouses, storage chests and gates can take a lock.' };
        if (s.locked) return { ok: false, error: 'It is already locked.' };
        if (!mine) return { ok: false, error: 'You can only fit a lock to something you or your group own.' };
        if (!a.inventory.lock) return { ok: false, error: 'You need a lock (craft one at a workshop from 2 metal).' };
      }
      if (act.type === 'upgrade') {
        if (!UPGRADABLE.has(s.type)) return { ok: false, error: `A ${STRUCTURES[s.type].name.toLowerCase()} cannot be upgraded.` };
        const tier = s.tier ?? 0;
        if (tier >= 2) return { ok: false, error: 'It is already metal, the strongest tier.' };
        const cost = upgradeCost(s.w, s.h, tier + 1);
        const missing = Object.entries(cost).filter(([k, v]) => (a.inventory[k] ?? 0) < v);
        if (missing.length) return { ok: false, error: `Upgrading to ${TIERS[tier + 1].name} needs ${Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(', ')}; you are short of ${missing.map(([k, v]) => `${v - (a.inventory[k] ?? 0)} ${k}`).join(', ')}.` };
      }
      if (act.type === 'force_open' && !s.locked) return { ok: false, error: 'It is not locked.' };
      let charge: string | null = null;
      if (act.type === 'blast') {
        charge = act.item && ['satchel_charge', 'demolition_charge'].includes(act.item) ? act.item : a.inventory.demolition_charge ? 'demolition_charge' : 'satchel_charge';
        if (!a.inventory[charge]) return { ok: false, error: `You have no ${ITEMS[charge].name.toLowerCase()} (satchel charge: 4 gunpowder, 2 cloth, 2 metal at a workshop; demolition charge at an engineering bench).` };
      }
      return t({ structure: s.id, progress: 0, cooldown: 0, charge });
    }
    case 'build': {
      const type = (act.structure ?? '').toLowerCase();
      const def = STRUCTURES[type];
      if (!def || def.unbuildable) return { ok: false, error: `${def ? `${def.name}s cannot be built; they are only found at monuments.` : `Unknown structure "${act.structure}".`} Buildable: ${Object.keys(STRUCTURES).filter((k) => !STRUCTURES[k].unbuildable).join(', ')}.` };
      const forGroup = !!act.forGroup && !!a.groupId;
      const sites: Structure[] = [];
      const lineTypes = ['wall', 'fence'];
      if (lineTypes.includes(type) && act.x != null && act.y != null && act.x2 != null && act.y2 != null) {
        const pts = linePoints(Math.floor(act.x), Math.floor(act.y), Math.floor(act.x2), Math.floor(act.y2)).slice(0, 16);
        for (const [x, y] of pts) {
          if (dist(a, x, y) > 40) return { ok: false, error: 'That wall line is too far away (stay within 40 tiles).' };
          if (sim.world.canPlace(type, x, y)) continue;
          sites.push(makeSite(sim, a, type, x, y, forGroup, act.text ?? undefined));
        }
        if (!sites.length) return { ok: false, error: 'No segment of that line can be built (blocked or invalid ground).' };
      } else {
        let x: number, y: number;
        if (act.x != null && act.y != null) {
          x = Math.floor(act.x); y = Math.floor(act.y);
          if (dist(a, x, y) > 40) return { ok: false, error: 'You can only start construction within 40 tiles of yourself.' };
          const err = sim.world.canPlace(type, x, y);
          if (err) {
            const alt = sim.world.findPlacement(type, x, y, 3);
            if (!alt) return { ok: false, error: err };
            [x, y] = alt;
          }
        } else {
          const alt = sim.world.findPlacement(type, Math.floor(a.x) + 1, Math.floor(a.y), 6);
          if (!alt) return { ok: false, error: 'No free ground nearby to build on.' };
          [x, y] = alt;
        }
        sites.push(makeSite(sim, a, type, x, y, forGroup, act.text ?? undefined));
      }
      for (const s of sites) sim.world.addStructure(s);
      sim.dirty.structures = true;
      const first = sites[0];
      sim.emit({ type: 'construction_started', text: `${a.name} started building a ${def.name.toLowerCase()}${sites.length > 1 ? ` line of ${sites.length} segments` : ''}${forGroup ? ` for ${sim.groups.get(a.groupId!)?.name}` : ''} at (${first.x},${first.y}).`, importance: type === 'house' || type === 'workshop' || type === 'storehouse' || type === 'watchtower' ? 4 : 2, actors: [a.id], x: first.x, y: first.y, radius: 8, wtext: `{0} began building a ${def.name.toLowerCase()}.`, data: { structure: first.id, type } });
      sim.feedback(a, `Construction site${sites.length > 1 ? 's' : ''} ${sites.map((s) => s.id).join(', ')} placed for ${def.name} at (${first.x},${first.y}). Needs ${Object.entries(def.materials).map(([k, v]) => `${v * sites.length} ${k}`).join(', ')}.`, 'result');
      a.knownStructures[first.id] = { type, x: first.x, y: first.y, owner: first.ownerId, group: first.groupId, seen: sim.tick, complete: false };
      for (const s of sites) a.knownStructures[s.id] = { type, x: s.x, y: s.y, owner: s.ownerId, group: s.groupId, seen: sim.tick, complete: false };
      return t({ sites: sites.map((s) => s.id), structure: first.id, progress: 0 });
    }
    case 'attack': {
      const target = act.target ?? '';
      if (target.startsWith('agent_')) {
        const tgt = sim.agentById.get(target);
        if (!tgt || !tgt.alive) return { ok: false, error: 'That person is not alive.' };
        if (tgt.id === a.id) return { ok: false, error: 'You cannot attack yourself.' };
        const p = knownAgentPos(sim, a, target);
        if (!p || !p.visible) return { ok: false, error: `You cannot see ${sim.nameFor(a, target)}.` };
      } else {
        const an = sim.world.animals.find((x) => x.id === target && x.hp > 0);
        if (!an || dist(a, an.x, an.y) > sim.visionRadius(a)) return { ok: false, error: 'No such target in sight.' };
      }
      return t({ until: sim.tick + 240, cooldown: 0, mode: act.mode ?? 'until_surrender' });
    }
    case 'throw': {
      const item = act.item ?? (Object.keys(a.inventory).find((k) => ITEMS[k]?.throwable && a.inventory[k]) ?? '');
      if (!ITEMS[item]?.throwable) return { ok: false, error: `"${item || 'nothing'}" cannot be thrown. Throwable: ${Object.values(ITEMS).filter((i) => i.throwable).map((i) => i.id).join(', ')}.` };
      if (!a.inventory[item]) return { ok: false, error: `You have no ${ITEMS[item].name.toLowerCase()}.` };
      const tg = act.target ?? '';
      if (tg.startsWith('agent_')) {
        const p = knownAgentPos(sim, a, tg);
        if (!p || !p.visible) return { ok: false, error: `You cannot see ${sim.nameFor(a, tg)}.` };
      } else if (tg && !sim.world.animals.some((x) => x.id === tg) && !knownStructure(sim, a, tg)) return { ok: false, error: `Unknown target ${tg}.` };
      else if (!tg && act.x == null) return { ok: false, error: 'throw needs a target (person, animal or structure id) or x,y.' };
      return t({ item, until: sim.tick + 120 });
    }
    case 'surrender': {
      return t({}, true);
    }
    // ---------------------------------------------------- social
    case 'talk': {
      if (!act.target || !act.message) return { ok: false, error: 'talk needs a target agent id and a message.' };
      const tgt = sim.agentById.get(act.target);
      if (!tgt) return { ok: false, error: `No such person ${act.target}.` };
      if (!tgt.alive) return { ok: false, error: `${sim.nameFor(a, act.target)} is dead.` };
      if (!knownAgentPos(sim, a, act.target)) return { ok: false, error: `You do not know where ${act.target} is.` };
      return t({ delivered: false, until: sim.tick + 90 });
    }
    case 'say': {
      if (!act.message) return { ok: false, error: 'say needs a message.' };
      return t({}, true);
    }
    case 'end_conversation': return t({}, true);
    case 'give': case 'pay': {
      const tgt = sim.agentById.get(act.target ?? '');
      if (!tgt || !tgt.alive) return { ok: false, error: 'Unknown or dead recipient.' };
      if (tgt.id === a.id) return { ok: false, error: 'You cannot give to yourself.' };
      const items = act.type === 'pay' ? [{ item: 'currency:' + (act.item ?? act.value ?? ''), quantity: act.quantity ?? 0 }] : act.items ?? (act.item ? [{ item: act.item, quantity: act.quantity ?? 1 }] : []);
      if (!items.length || items.some((i) => i.quantity <= 0)) return { ok: false, error: 'Specify items (or currency and amount) to transfer.' };
      const iv = itemsValid(items);
      if (iv) return { ok: false, error: iv };
      const hv = hasItems(a, items);
      if (hv) return { ok: false, error: hv.replace(a.name, 'You') + '.' };
      return t({ items, until: sim.tick + 120 });
    }
    case 'offer_trade': case 'propose_agreement': case 'share_location': case 'invite_to_group': case 'steal': {
      const tgtId = act.target ?? '';
      if (act.type === 'steal' && tgtId && !tgtId.startsWith('agent_')) {
        const s = knownStructure(sim, a, tgtId);
        if (!s || !STRUCTURES[s.type].storage || !s.complete) return { ok: false, error: 'Unknown storage to steal from.' };
        return t({ structure: s.id, until: sim.tick + 120 });
      }
      const tgt = sim.agentById.get(tgtId);
      if (!tgt || !tgt.alive) return { ok: false, error: 'Unknown or dead person.' };
      if (tgt.id === a.id) return { ok: false, error: 'Invalid target.' };
      if (!knownAgentPos(sim, a, tgtId)) return { ok: false, error: `You do not know where ${tgtId} is.` };
      if (act.type === 'offer_trade') {
        const iv = itemsValid([...(act.give ?? []), ...(act.receive ?? [])]);
        if (iv) return { ok: false, error: iv };
        if (!(act.give ?? []).length && !(act.receive ?? []).length) return { ok: false, error: 'A trade needs give and/or receive items.' };
        const hv = hasItems(a, act.give ?? []);
        if (hv) return { ok: false, error: hv.replace(a.name, 'You') + '.' };
      }
      if (act.type === 'propose_agreement' && !act.terms) return { ok: false, error: 'propose_agreement needs "terms".' };
      if (act.type === 'share_location' && !act.landmark && (act.x == null || act.y == null)) return { ok: false, error: 'share_location needs a landmark id or x,y (and a text label).' };
      if (act.type === 'share_location' && act.landmark && !a.knownPlaces[act.landmark]) return { ok: false, error: `You don't know a place "${act.landmark}".` };
      if (act.type === 'invite_to_group' && !a.groupId) return { ok: false, error: 'You are not in a group.' };
      return t({ until: sim.tick + 120 });
    }
    case 'respond': case 'vote': {
      const p = sim.proposals.get(act.proposalId ?? '');
      if (!p) return { ok: false, error: `No proposal with id "${act.proposalId}".` };
      return t({}, true);
    }
    case 'create_group': case 'leave_group': case 'group_propose': return t({}, true);
    case 'join_group': {
      const g = sim.groups.get(act.target ?? '') ?? [...sim.groups.values()].find((gg) => gg.name.toLowerCase() === (act.target ?? act.name ?? '').toLowerCase());
      if (!g || g.dissolved) return { ok: false, error: `Unknown group "${act.target ?? act.name}".` };
      const knows = Object.keys(g.members).some((m) => a.knownAgents[m]) || a.groupId === g.id;
      if (!knows) return { ok: false, error: 'You have never met any member of that group.' };
      return t({ group: g.id }, true);
    }
  }
  return { ok: false, error: `Unsupported action "${(act as any).type}".` };
}

export function makeSite(sim: Simulation, a: Agent, type: string, x: number, y: number, forGroup: boolean, label?: string): Structure {
  const def = STRUCTURES[type];
  return {
    id: sim.newId(type.slice(0, 5)), type, x, y, w: def.w, h: def.h, ownerId: a.id, groupId: forGroup ? a.groupId : null,
    complete: false, labor: 0, delivered: {}, hp: Math.round(def.hp * 0.3), maxHp: def.hp, inventory: {}, label: label?.slice(0, 80), createdTick: sim.tick, contributors: {},
  };
}

function linePoints(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const pts: [number, number][] = [];
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (let i = 0; i < 64; i++) {
    pts.push([x, y]);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
  return pts;
}

function leastExploredDirection(sim: Simulation, a: Agent): typeof DIRECTIONS[number] {
  const chunkW = Math.ceil(sim.world.w / 8);
  let best: typeof DIRECTIONS[number] = 'north', bestScore = -1;
  DIRECTIONS.forEach((d, i) => {
    const ang = (i * Math.PI) / 4 - Math.PI / 2;
    let unexplored = 0;
    for (let r = 8; r <= 40; r += 8) {
      const x = Math.floor((a.x + Math.cos(ang) * r) / 8), y = Math.floor((a.y + Math.sin(ang) * r) / 8);
      if (x < 0 || y < 0 || x >= chunkW || y * 8 >= sim.world.h) continue;
      const tx = Math.floor(a.x + Math.cos(ang) * r), ty = Math.floor(a.y + Math.sin(ang) * r);
      if (!sim.world.mainland[sim.world.idx(Math.max(0, Math.min(sim.world.w - 1, tx)), Math.max(0, Math.min(sim.world.h - 1, ty)))]) continue;
      if (!a.explored[y * chunkW + x]) unexplored++;
    }
    const score = unexplored + sim.rng.next() * 0.5;
    if (score > bestScore) { bestScore = score; best = d; }
  });
  return best;
}

function pickAnimal(sim: Simulation, a: Agent, id?: string | null) {
  const r = sim.visionRadius(a);
  let best = null as null | typeof sim.world.animals[number], bd = Infinity;
  for (const an of sim.world.animals) {
    if (an.hp <= 0) continue;
    if (id && an.id !== id && an.kind !== id) continue;
    const d = dist(a, an.x, an.y);
    if (d <= r && d < bd) { bd = d; best = an; }
  }
  return best;
}

// ====================================================================== step

export function stepTask(sim: Simulation, a: Agent, t: Task): Step {
  const act = t.action;
  const d = t.data;
  if (d.holdUntil && sim.tick < d.holdUntil && !d.reflex) { a.anim = 'idle'; return 'running'; }

  switch (t.type) {
    case 'move_to': {
      const r = moveToward(sim, a, d.x, d.y, act.target?.startsWith('agent_') ? 1.8 : 0.6);
      if (r === 'arrived') return done(sim, a, `Arrived at ${d.label}.`);
      if (r === 'blocked') return fail(sim, a, t, `No path to ${d.label} (blocked by water, cliffs or walls).`);
      if (act.target?.startsWith('agent_') && sim.tick % 10 === 0) {
        const p = knownAgentPos(sim, a, act.target);
        if (p) { d.x = p.x; d.y = p.y; }
      }
      if (sim.tick - t.startedTick > 900) return fail(sim, a, t, 'Gave up travelling: the journey took too long.');
      return 'running';
    }
    case 'explore': {
      const r = moveToward(sim, a, d.x, d.y, 1);
      if (r === 'arrived') return done(sim, a, `Explored ${d.dir}; now at (${Math.floor(a.x)},${Math.floor(a.y)}) in ${sim.world.regionName(a.x, a.y)}.`);
      if (r === 'blocked') return fail(sim, a, t, `Could not continue exploring ${d.dir}: the way is blocked.`);
      if (sim.tick - t.startedTick > 500) return done(sim, a, `Explored ${d.dir} as far as practical; now at (${Math.floor(a.x)},${Math.floor(a.y)}).`);
      return 'running';
    }
    case 'follow': {
      const tgt = sim.agentById.get(act.target!);
      if (!tgt || !tgt.alive) return fail(sim, a, t, 'The person you were following is gone.');
      if (dist(a, tgt.x, tgt.y) > sim.visionRadius(a) + 2) return fail(sim, a, t, `You lost sight of ${sim.nameFor(a, tgt.id)}.`);
      if (sim.tick >= d.until) return done(sim, a, `Stopped following ${sim.nameFor(a, tgt.id)}.`);
      const r = moveToward(sim, a, tgt.x, tgt.y, 1.8);
      if (r === 'arrived') a.anim = 'idle';
      return 'running';
    }
    case 'flee': {
      let threat: { x: number; y: number } | null = null;
      const tg = act.target ? sim.agentById.get(act.target) : a.lastAttackedBy ? sim.agentById.get(a.lastAttackedBy) : undefined;
      if (tg?.alive) threat = tg;
      else {
        const wolf = sim.world.animals.find((an) => an.hp > 0 && an.targetAgent === a.id);
        if (wolf) threat = wolf;
      }
      if (!threat) return done(sim, a, 'No visible threat; stopped running.');
      if (dist(a, threat.x, threat.y) > 16 || sim.tick >= d.until) return done(sim, a, `Escaped to (${Math.floor(a.x)},${Math.floor(a.y)}).`);
      if (!d.dest || sim.tick % 8 === 0) {
        const dx = a.x - threat.x, dy = a.y - threat.y, len = Math.hypot(dx, dy) || 1;
        const p = sim.world.nearestPassable(a.x + (dx / len) * 14, a.y + (dy / len) * 14, 6) ?? sim.world.nearestPassable(a.x + (dy / len) * 10, a.y - (dx / len) * 10, 6);
        d.dest = p ? [p[0] + 0.5, p[1] + 0.5] : null;
      }
      if (!d.dest) return fail(sim, a, t, 'Cornered: nowhere to flee.');
      const r = moveToward(sim, a, d.dest[0], d.dest[1], 0.6, 1.25);
      if (r !== 'moving') d.dest = null;
      return 'running';
    }
    case 'wait': case 'guard': {
      if (t.type === 'guard') {
        if (dist(a, d.x, d.y) > 1) { const r = moveToward(sim, a, d.x, d.y, 0.8); if (r === 'blocked') return fail(sim, a, t, 'Cannot reach the guard post.'); return 'running'; }
        const tower = sim.world.structureAt(Math.floor(d.x), Math.floor(d.y));
        d.onTower = !!(tower && tower.type === 'watchtower' && tower.complete) || !!sim.nearStructure(a, 'watchtower', 1, true);
        // detect hostiles approaching
        if (sim.tick % 5 === 0) {
          for (const id of sim.world.agentsNear(a.x, a.y, d.onTower ? 14 : 8)) {
            const o = sim.agentById.get(id)!;
            if (!o.alive || o.id === a.id || o.groupId === a.groupId && a.groupId) continue;
            const hostileGroup = a.groupId && o.groupId && sim.groups.get(a.groupId)?.relations[o.groupId] === 'hostile';
            if (hostileGroup || o.anim === 'attack' || sim.rel(a, o.id).trust < -30) { sim.trigger(a, 'immediate_threat'); break; }
          }
        }
      }
      a.anim = 'idle';
      if (sim.tick >= d.until) return done(sim, a, t.type === 'guard' ? 'Finished guard duty.' : 'Finished waiting.');
      return 'running';
    }
    case 'continue': return 'done';
    case 'gather': return stepGather(sim, a, t);
    case 'drink': case 'collect_water': {
      if (d.mode === 'collector') {
        const s = sim.world.structures.get(d.structure);
        if (!s) return fail(sim, a, t, 'The rain collector is gone.');
        const r = approachStructure(sim, a, s, 1.6);
        if (r === 'blocked') return fail(sim, a, t, 'Cannot reach the rain collector.');
        if (r === 'moving') return 'running';
        a.anim = 'work';
        if (!sim.removeItem(s.inventory, 'water', 1)) return a.hydration > 50 ? done(sim, a, 'The rain collector is empty now.') : fail(sim, a, t, 'The rain collector is empty.');
        sim.consumed('water', 1);
        a.hydration = Math.min(100, a.hydration + 30);
        if (a.hydration >= 95 || !(s.inventory.water ?? 0)) return done(sim, a, `Drank from the rain collector (hydration ${Math.round(a.hydration)}).`);
        return 'running';
      }
      if (d.mode === 'canteen') {
        sim.removeItem(a.inventory, 'water', 1); a.hydration = Math.min(100, a.hydration + 35); sim.consumed('water', 1);
        return done(sim, a, `Drank from your canteen (hydration ${Math.round(a.hydration)}).`);
      }
      if (d.mode === 'travel') {
        const r = moveToward(sim, a, d.x, d.y, 0.4);
        if (r === 'blocked') return fail(sim, a, t, 'Cannot reach the water.');
        if (r === 'moving') return 'running';
        if (!sim.world.drinkableNear(a.x, a.y)) return fail(sim, a, t, 'There is no drinkable water here.');
        d.mode = 'source';
      }
      a.anim = 'work';
      if (t.type === 'collect_water') {
        const n = Math.min(d.cap, sim.fits(a, 'water'));
        if (n <= 0) return fail(sim, a, t, 'You cannot carry any more.');
        sim.addItem(a.inventory, 'water', n); sim.produced('water', n);
        return done(sim, a, `Filled your canteen with ${n} drinks of water.`);
      }
      a.hydration = Math.min(100, a.hydration + 6);
      if (a.hydration >= 99) { sim.consumed('water', 1); return done(sim, a, 'Drank your fill of fresh water.'); }
      return 'running';
    }
    case 'eat': {
      const item = act.item!;
      const def = ITEMS[item];
      let eaten = 0;
      for (let i = 0; i < d.n; i++) {
        if (!sim.removeItem(a.inventory, item, 1)) break;
        eaten++;
        a.satiety = Math.min(100, a.satiety + (def.satiety ?? 0));
        a.hydration = Math.min(100, a.hydration + (def.hydration ?? 0));
        if (def.energy) a.energy = Math.min(100, a.energy + def.energy);
        if (def.warms) a.cold = Math.max(0, a.cold - def.warms);
        if (def.heal) a.health = Math.min(100, a.health + def.heal);
        sim.consumed(item, 1); a.stats.foodEaten++;
        if (def.illnessChance && sim.rng.chance(def.illnessChance)) {
          a.illness = Math.max(a.illness, 40);
          sim.feedback(a, `The ${def.name.toLowerCase()} made you ill.`, 'event');
          sim.remember(a, 'episodic', `I got food poisoning from eating ${def.name.toLowerCase()}.`, 5);
        }
      }
      a.anim = 'eat';
      sim.ensureEquipValid(a);
      return done(sim, a, `Ate ${eaten} ${def.name.toLowerCase()} (satiety ${Math.round(a.satiety)}).`);
    }
    case 'hunt': {
      const an = sim.world.animals.find((x) => x.id === d.animal);
      if (!an || an.hp <= 0) return fail(sim, a, t, 'The animal is gone.');
      if (sim.tick > d.until || dist(a, an.x, an.y) > 18) return fail(sim, a, t, `The ${an.kind} got away.`);
      const wpn = weaponOf(sim, a);
      if (dist(a, an.x, an.y) > wpn.range) { moveToward(sim, a, an.x, an.y, wpn.range * 0.9, 1.1); return 'running'; }
      d.cooldown = (d.cooldown ?? 0) - 1;
      if (d.cooldown > 0) return 'running';
      d.cooldown = wpn.ranged ? 3 : 2;
      if (attackAnimal(sim, a, an)) {
        an.hp = 0;
        const drops = ANIMALS[an.kind].drops;
        const bonus = a.inventory.knife ? 1 : 0;
        const got: string[] = [];
        for (const [item, q0] of Object.entries(drops)) {
          const q = Math.min(q0 + (item === 'raw_meat' ? bonus : 0), sim.fits(a, item));
          if (q > 0) { sim.addItem(a.inventory, item, q); sim.produced(item, q); got.push(`${q} ${item}`); }
        }
        sim.emit({ type: 'hunt', text: `${a.name} killed a ${an.kind}.`, importance: 1, actors: [a.id], x: an.x, y: an.y, radius: 6, wtext: `{0} killed a ${an.kind}.` });
        a.combatTarget = null;
        return done(sim, a, `You killed the ${an.kind} and butchered it: ${got.join(', ') || 'nothing you could carry'}.`);
      }
      return 'running';
    }
    case 'fish': {
      if (!d.fishing) {
        const r = moveToward(sim, a, d.x, d.y, 0.4);
        if (r === 'blocked') return fail(sim, a, t, 'Cannot reach the shore.');
        if (r === 'moving') return 'running';
        d.fishing = true; d.until = sim.tick + d.minutes;
      }
      a.anim = 'work';
      if (sim.tick % 12 === 0) {
        const reg = sim.world.region[sim.world.idx(Math.floor(a.x), Math.floor(a.y))] ?? 0;
        const stock = sim.fishStock[reg] ?? 0.5;
        const tool = 0.08 * Math.max(1, bestOf(a, 'fishMul').v);
        if (sim.rng.chance((tool + a.skills.fishing / 250) * stock)) {
          if (sim.fits(a, 'raw_fish') > 0) { sim.addItem(a.inventory, 'raw_fish', 1); sim.produced('raw_fish', 1); d.caught = (d.caught ?? 0) + 1; sim.fishStock[reg] = Math.max(0.05, stock - 0.015); }
        }
        sim.skillUp(a, 'fishing', 0.2);
      }
      if (sim.tick >= d.until) return done(sim, a, `Finished fishing: caught ${d.caught ?? 0} fish.`);
      return 'running';
    }
    case 'sleep': {
      if (d.shelter && !d.inside) {
        const s = sim.world.structures.get(d.shelter);
        if (!s) return fail(sim, a, t, 'The shelter is gone.');
        const r = approachStructure(sim, a, s, 1.2);
        if (r === 'blocked') return fail(sim, a, t, 'Cannot reach the shelter.');
        if (r === 'moving') return 'running';
        d.inside = true;
        a.sleepingIn = s.id;
      }
      if (!a.sleeping) {
        a.sleeping = true;
        if (!a.sleepingIn) { const s = sim.world.structureAt(Math.floor(a.x), Math.floor(a.y)); if (s && s.complete && STRUCTURES[s.type].shelter) a.sleepingIn = s.id; }
      }
      a.anim = 'sleep';
      if (a.energy >= 99 || sim.tick >= d.until) {
        a.sleeping = false; a.sleepingIn = null;
        return done(sim, a, `Woke up rested (energy ${Math.round(a.energy)}).`);
      }
      return 'running';
    }
    case 'craft': {
      const r = RECIPES[d.recipe ?? d.item];
      if (d.station) {
        const s = sim.world.structures.get(d.station);
        if (!s) return fail(sim, a, t, 'The crafting station is gone.');
        const ar = approachStructure(sim, a, s, 2);
        if (ar === 'blocked') return fail(sim, a, t, 'Cannot reach the crafting station.');
        if (ar === 'moving') return 'running';
        if (r.station === 'campfire' && (s.litUntil ?? 0) <= sim.tick) return fail(sim, a, t, 'The campfire has gone out. Add fuel (2 wood) first.');
        if (s.type === 'furnace' && (s.litUntil ?? 0) < sim.tick + 5) { s.litUntil = sim.tick + 30; sim.dirty.structures = true; }
      }
      a.anim = 'work';
      d.progress += workSpeed(a, r.skill === 'cooking' ? 'cooking' : r.skill === 'medicine' ? 'medicine' : 'crafting');
      if (d.progress < r.minutes) return 'running';
      d.progress = 0;
      for (const [k, q] of Object.entries(r.inputs)) if ((a.inventory[k] ?? 0) < q) return d.made ? done(sim, a, `Made ${d.made * r.qty} ${ITEMS[d.item].name.toLowerCase()} before running out of ${k}.`) : fail(sim, a, t, `Missing ${k}.`);
      for (const [k, q] of Object.entries(r.inputs)) { sim.removeItem(a.inventory, k, q); sim.consumed(k, q); }
      sim.addItem(a.inventory, d.item, r.qty); sim.produced(d.item, r.qty);
      (a.stats.crafted ??= {})[d.item] = (a.stats.crafted[d.item] ?? 0) + r.qty;
      sim.ensureEquipValid(a);
      sim.skillUp(a, r.skill === 'cooking' ? 'cooking' : r.skill === 'medicine' ? 'medicine' : 'crafting', 0.6);
      d.made++;
      if (d.made >= d.n) {
        const od = ITEMS[d.item];
        if (od.damage && !od.throwable && !a.equipped.weapon && (!od.ammo || a.inventory[od.ammo])) a.equipped.weapon = d.item;
        if (od.armor) { const slot = od.slot ?? 'body'; if (slot === 'head' ? !a.equipped.head : !a.equipped.armor) { if (slot === 'head') a.equipped.head = d.item; else a.equipped.armor = d.item; } }
        if (od.tier && od.tier >= 2 && od.category !== 'material') sim.emit({ type: 'crafted', text: `${a.name} crafted a ${od.name.toLowerCase()}.`, importance: od.tier >= 3 ? 4 : 3, actors: [a.id], x: a.x, y: a.y, radius: 6, wtext: `{0} finished making a ${od.name.toLowerCase()}.`, data: { item: d.item, tier: od.tier } });
        return done(sim, a, `Crafted ${d.made * r.qty} ${ITEMS[d.item].name.toLowerCase()}.`);
      }
      return 'running';
    }
    case 'treat': {
      const p = sim.agentById.get(d.patient);
      if (!p || !p.alive) return fail(sim, a, t, 'Your patient is gone.');
      if (p.id !== a.id) {
        if (dist(a, p.x, p.y) > 1.6) { const r = moveToward(sim, a, p.x, p.y, 1.4); if (r === 'blocked' || sim.tick - t.startedTick > 120) return fail(sim, a, t, 'Could not reach your patient.'); return 'running'; }
      }
      a.anim = 'work';
      d.progress += 1;
      if (d.progress < 6) return 'running';
      if (!sim.removeItem(a.inventory, d.item, 1)) return fail(sim, a, t, `You no longer have ${d.item}.`);
      sim.consumed(d.item, 1);
      const def = ITEMS[d.item];
      const tent = sim.nearStructure(p, 'medical_tent', 2, true) ? 2 : 1;
      const heal = (def.heal ?? 0) * (1 + a.skills.medicine / 100) * tent;
      p.health = Math.min(100, p.health + heal);
      if (def.stopsBleeding) p.bleeding = Math.max(0, p.bleeding - (tent > 1 ? 3 : 2));
      if (def.curesIllness) p.illness = 0;
      if (def.energy) p.energy = Math.min(100, p.energy + def.energy);
      if (d.item === 'herbs') p.illness = Math.max(0, p.illness - 15);
      sim.skillUp(a, 'medicine', 0.8);
      if (p.id !== a.id) {
        a.stats.treated++;
        sim.counters.medicalAssists++;
        sim.adjustRel(p, a.id, { gratitude: 20, trust: 12, affinity: 10 }, 'treated my injuries');
        sim.remember(p, 'social', `${sim.nameFor(p, a.id)} treated me with ${def.name.toLowerCase()}.`, 7, 'witnessed', [a.id]);
        sim.feedback(p, `${sim.nameFor(p, a.id)} treated you with ${def.name.toLowerCase()}.`, 'event');
        sim.remember(a, 'social', `I treated ${sim.nameFor(a, p.id)} with ${def.name.toLowerCase()}.`, 5, 'self', [p.id]);
        sim.emit({ type: 'medical', text: `${a.name} treated ${p.name} with ${def.name.toLowerCase()}.`, importance: 4, actors: [a.id, p.id], x: p.x, y: p.y, radius: 6, wtext: '{0} tended to {1}\'s wounds.' });
      }
      return done(sim, a, `Treated ${p.id === a.id ? 'yourself' : sim.nameFor(a, p.id)} with ${def.name.toLowerCase()} (health ${Math.round(p.health)}).`);
    }
    case 'search': {
      const c = sim.world.containers.find((cc) => cc.id === d.container)!;
      if (dist(a, c.x + 0.5, c.y + 0.5) > 1.5) {
        const r = moveToward(sim, a, c.x + 0.5, c.y + 0.5, 1.2);
        if (r === 'blocked') return fail(sim, a, t, 'Cannot reach that container.');
        if (sim.tick - t.startedTick > 400) return fail(sim, a, t, 'Gave up trying to reach the container.');
        return 'running';
      }
      a.anim = 'work';
      if (++d.progress < 8) return 'running';
      const got: string[] = [];
      for (const [item, q] of Object.entries(c.inventory)) {
        const n = Math.min(q, sim.fits(a, item));
        if (n > 0) { sim.removeItem(c.inventory, item, n); sim.addItem(a.inventory, item, n); got.push(`${n} ${ITEMS[item].name.toLowerCase()}`); }
      }
      c.searchedBy.push(a.id);
      sim.dirty.containers = true;
      const left = Object.keys(c.inventory).length;
      a.knownPlaces['cont:' + c.id] = { id: c.id, name: `${c.kind}${left ? '' : ' (empty)'}`, kind: 'container', x: c.x, y: c.y, source: 'seen', tick: sim.tick };
      if (got.length) {
        a.stats.searched = (a.stats.searched ?? 0) + 1;
        sim.remember(a, 'episodic', `I searched a ${c.kind} at (${c.x},${c.y}) and found: ${got.join(', ')}.`, 5, 'self');
        sim.emit({ type: 'scavenge', text: `${a.name} scavenged ${got.join(', ')} from a ${c.kind}.`, importance: 2, actors: [a.id], x: c.x, y: c.y, radius: 5, wtext: `{0} searched a ${c.kind}.` });
      }
      autoEquip(a);
      return done(sim, a, got.length ? `Searched the ${c.kind}: found ${got.join(', ')}${left ? ' (left some behind: too heavy)' : ''}.` : `The ${c.kind} was empty.`);
    }
    case 'pick_up': case 'loot': {
      let src: { id: string; x: number; y: number; inventory: Record<string, number> } | undefined;
      let isCorpse = false;
      if (d.target) {
        src = sim.world.corpses.get(d.target) ?? sim.world.ground.get(d.target);
        isCorpse = sim.world.corpses.has(d.target);
      } else {
        let bd = Infinity;
        for (const g of [...sim.world.ground.values(), ...sim.world.corpses.values()]) {
          const dd = dist(a, g.x, g.y);
          if (dd < bd && dd < 8 && Object.keys(g.inventory).length) { bd = dd; src = g; isCorpse = sim.world.corpses.has(g.id); }
        }
      }
      if (!src) return fail(sim, a, t, 'Nothing to pick up nearby.');
      if (dist(a, src.x, src.y) > 1.4) {
        const r = moveToward(sim, a, src.x, src.y, 1.2);
        if (r === 'blocked' || sim.tick - t.startedTick > 200) return fail(sim, a, t, 'Cannot reach it.');
        return 'running';
      }
      const got: string[] = [];
      const wanted = act.item ? [act.item] : Object.keys(src.inventory);
      for (const item of wanted) {
        const q = src.inventory[item] ?? 0;
        const n = Math.min(q, act.item && act.quantity ? act.quantity : q, sim.fits(a, item));
        if (n > 0) { sim.removeItem(src.inventory, item, n); sim.addItem(a.inventory, item, n); got.push(`${n} ${ITEMS[item]?.name.toLowerCase() ?? item}`); }
      }
      if (!isCorpse && Object.keys(src.inventory).length === 0) sim.world.ground.delete(src.id);
      sim.dirty.structures = true;
      if (isCorpse) {
        const c = sim.world.corpses.get(src.id)!;
        sim.emit({ type: 'looting', text: `${a.name} looted the body of ${c.name}: ${got.join(', ') || 'nothing'}.`, importance: 4, actors: [a.id, c.agentId], x: c.x, y: c.y, radius: 7, wtext: '{0} looted the body of {1}.' });
      }
      return got.length ? done(sim, a, `Picked up ${got.join(', ')}.`) : fail(sim, a, t, 'Could not carry anything more.');
    }
    case 'drop': {
      const item = act.item!;
      const q = Math.min(a.inventory[item] ?? 0, act.quantity ?? a.inventory[item] ?? 0);
      if (q <= 0) return fail(sim, a, t, `You have no ${item}.`);
      sim.removeItem(a.inventory, item, q);
      sim.ensureEquipValid(a);
      const gid = sim.newId('ground');
      sim.world.ground.set(gid, { id: gid, x: a.x, y: a.y, inventory: { [item]: q }, droppedTick: sim.tick, droppedBy: a.id });
      sim.dirty.structures = true;
      return done(sim, a, `Dropped ${q} ${ITEMS[item]?.name.toLowerCase() ?? item} (${gid}).`);
    }
    case 'equip': {
      const def = ITEMS[act.item!];
      if (def.armor) { if ((def.slot ?? 'body') === 'head') a.equipped.head = act.item!; else a.equipped.armor = act.item!; } else a.equipped.weapon = act.item!;
      return done(sim, a, `Equipped ${def.name.toLowerCase()}.`);
    }
    case 'store': case 'take': return stepStorage(sim, a, t);
    case 'lock': case 'upgrade': case 'force_open': case 'blast': return stepRaidAndFortify(sim, a, t);
    case 'steal': {
      if (d.structure) return stepStorage(sim, a, t);
      const tgt = sim.agentById.get(act.target!)!;
      if (!tgt.alive) return fail(sim, a, t, 'They are dead (loot the body instead).');
      if (dist(a, tgt.x, tgt.y) > 1.5) {
        if (sim.tick > d.until) return fail(sim, a, t, 'Could not get close enough.');
        const r = moveToward(sim, a, tgt.x, tgt.y, 1.2);
        if (r === 'blocked') return fail(sim, a, t, 'Cannot reach them.');
        return 'running';
      }
      return stepStealPerson(sim, a, tgt, t);
    }
    case 'plant': case 'harvest': case 'add_fuel': case 'contribute': case 'repair': case 'attack_structure': case 'build':
      return stepConstruction(sim, a, t);
    case 'attack': return stepAttack(sim, a, t);
    case 'throw': return stepThrow(sim, a, t);
    case 'hide': {
      if (!d.settled) {
        const r = moveToward(sim, a, d.x, d.y, 0.4);
        if (r === 'blocked') d.settled = true;
        else if (r === 'moving') return 'running';
        d.settled = true;
        const why = sim.cover(a).why.filter((w) => w !== 'keeping still' && w !== 'hiding');
        sim.feedback(a, why.length ? `You are hidden among ${why.join(' and ')}. Keep still to stay unseen.` : 'There is little cover here; you crouch low, but you are still easy to spot.', 'result');
      }
      a.anim = 'idle';
      if (sim.tick >= d.until) return done(sim, a, 'You stop hiding.');
      return 'running';
    }
    case 'surrender': {
      const to = act.target ?? a.lastAttackedBy ?? null;
      a.surrenderedTo = to ?? 'all'; a.surrenderTick = sim.tick;
      if (a.task && a.task !== t && a.task.type === 'attack') a.task = null;
      a.combatTarget = null;
      const tgt = to ? sim.agentById.get(to) : undefined;
      sim.emit({ type: 'surrender', text: `${a.name} surrendered${tgt ? ` to ${tgt.name}` : ''}.`, importance: 5, actors: tgt ? [a.id, tgt.id] : [a.id], x: a.x, y: a.y, radius: 8, wtext: tgt ? '{0} surrendered to {1}.' : '{0} raised their hands in surrender.' });
      if (tgt) { sim.feedback(tgt, `${sim.nameFor(tgt, a.id)} surrendered to you.`, 'event'); sim.trigger(tgt, 'immediate_threat'); }
      if (act.message) deliverSpeech(sim, a, act.message, to);
      return done(sim, a, 'You surrendered.');
    }
    // ------------------------------------------------ social
    case 'talk': {
      const tgt = sim.agentById.get(act.target!)!;
      if (!tgt.alive) return fail(sim, a, t, `${sim.nameFor(a, tgt.id)} is dead.`);
      if (!d.delivered) {
        if (dist(a, tgt.x, tgt.y) > TALK_RANGE) {
          if (sim.tick > d.until) return fail(sim, a, t, `Could not catch up with ${sim.nameFor(a, tgt.id)} to talk.`);
          const p = knownAgentPos(sim, a, tgt.id);
          if (!p) return fail(sim, a, t, `You do not know where ${sim.nameFor(a, tgt.id)} is.`);
          const r = moveToward(sim, a, p.x, p.y, TALK_RANGE - 0.8);
          if (r === 'blocked') return fail(sim, a, t, `Cannot reach ${sim.nameFor(a, tgt.id)}.`);
          if (r === 'arrived' && !p.visible) return fail(sim, a, t, `${sim.nameFor(a, tgt.id)} is not where you last saw them.`);
          return 'running';
        }
        faceTowards(a, tgt.x, tgt.y);
        deliverSpeech(sim, a, act.message!, tgt.id);
        d.delivered = true;
        a.anim = 'talk';
        return done(sim, a, null);
      }
      return 'done';
    }
    case 'say': deliverSpeech(sim, a, act.message!, null); a.anim = 'talk'; return done(sim, a, null);
    case 'end_conversation': {
      if (act.message) deliverSpeech(sim, a, act.message, null);
      leaveConversation(sim, a);
      return done(sim, a, 'You ended the conversation.');
    }
    case 'give': case 'pay': case 'offer_trade': case 'propose_agreement': case 'share_location': case 'invite_to_group': {
      const tgt = sim.agentById.get(act.target!)!;
      if (!tgt.alive) return fail(sim, a, t, 'They are dead.');
      const reach = t.type === 'give' || t.type === 'pay' ? 2 : TALK_RANGE;
      if (dist(a, tgt.x, tgt.y) > reach) {
        if (sim.tick > d.until) return fail(sim, a, t, `Could not reach ${sim.nameFor(a, tgt.id)}.`);
        const p = knownAgentPos(sim, a, tgt.id);
        if (!p) return fail(sim, a, t, 'You lost track of them.');
        const r = moveToward(sim, a, p.x, p.y, reach - 0.4);
        if (r === 'blocked') return fail(sim, a, t, `Cannot reach ${sim.nameFor(a, tgt.id)}.`);
        if (r === 'arrived' && !p.visible) return fail(sim, a, t, `${sim.nameFor(a, tgt.id)} is not where you last saw them.`);
        return 'running';
      }
      faceTowards(a, tgt.x, tgt.y);
      return stepSocialExchange(sim, a, tgt, t);
    }
    case 'respond': {
      const p = sim.proposals.get(act.proposalId!)!;
      if (p.kind === 'group') {
        const err = castVote(sim, a, p, act.accept === false || act.vote === 'no' ? 'no' : 'yes');
        return err ? fail(sim, a, t, err) : done(sim, a, `Voted on ${p.id}.`);
      }
      const err = respondToProposal(sim, a, p, act.accept !== false && act.vote !== 'no', act.message);
      return err ? fail(sim, a, t, err) : done(sim, a, `You ${act.accept === false ? 'rejected' : 'accepted'} proposal ${p.id}.`);
    }
    case 'vote': {
      const p = sim.proposals.get(act.proposalId!)!;
      const err = castVote(sim, a, p, act.vote === 'no' || act.accept === false ? 'no' : 'yes');
      return err ? fail(sim, a, t, err) : done(sim, a, `Voted ${act.vote ?? 'yes'} on ${p.id}.`);
    }
    case 'create_group': {
      const err = createGroup(sim, a, act.name ?? act.text ?? '', act.text ?? act.terms ?? '', act.value, act.kind);
      return err ? fail(sim, a, t, err) : done(sim, a, `You founded ${act.name}.`);
    }
    case 'join_group': {
      const g = sim.groups.get(d.group)!;
      const err = requestJoin(sim, a, g);
      return err ? fail(sim, a, t, err) : done(sim, a, a.groupId === g.id ? `You joined ${g.name}.` : `You asked to join ${g.name}; members will decide.`);
    }
    case 'leave_group': {
      const err = leaveGroup(sim, a, act.text ? `(${act.text.slice(0, 100)})` : '');
      return err ? fail(sim, a, t, err) : done(sim, a, 'You left your group.');
    }
    case 'group_propose': {
      const err = groupPropose(sim, a, act.kind ?? '', { target: act.target, text: act.text ?? act.terms, value: act.value, role: act.role, amount: act.quantity });
      return err ? fail(sim, a, t, err) : done(sim, a, 'Your proposal was put to the group.');
    }
  }
  return fail(sim, a, t, `Unsupported task ${t.type}.`);
}

function stepGather(sim: Simulation, a: Agent, t: Task): Step {
  const d = t.data;
  let node = sim.world.nodes[d.nodeId];
  const def = NODES[node.kind];
  if (dist(a, node.x + 0.5, node.y + 0.5) > 1.6) {
    const r = moveToward(sim, a, node.x + 0.5, node.y + 0.5, 1.4);
    if (r === 'blocked' || sim.tick - t.startedTick > 600) {
      d.tried.push(node.id);
      const next = nearestKnownNode(sim, a, d.resource, 60, new Set(d.tried));
      if (!next || d.tried.length > 4) return fail(sim, a, t, `Could not reach a ${d.resource} source.`);
      d.nodeId = next.id;
    }
    return 'running';
  }
  if (node.amount < 1) {
    a.knownNodes[node.id] = { k: node.kind, x: node.x, y: node.y, seen: sim.tick, a: 0 };
    d.tried.push(node.id);
    const next = nearestKnownNode(sim, a, d.resource, 25, new Set(d.tried));
    if (!next || d.tried.length > 6) return d.got ? done(sim, a, `Gathered ${d.got} ${d.resource}; nearby sources are exhausted.`) : fail(sim, a, t, `The ${d.resource} source is exhausted and no other is known nearby.`);
    d.nodeId = next.id;
    return 'running';
  }
  faceTowards(a, node.x + 0.5, node.y + 0.5);
  a.anim = 'work';
  const skill: Skill = ['wood', 'stone', 'metal_ore', 'sulfur_ore', 'hq_ore', 'scrap'].includes(d.resource) ? 'building' : 'foraging';
  if (!hasToolFor(a, d.resource, def.needsTool)) return d.got ? done(sim, a, `Gathered ${d.got} ${d.resource}; you no longer have the right tool.`) : fail(sim, a, t, 'You no longer have a suitable tool.');
  const toolMul = bestGatherTool(a, d.resource).mul;
  d.progress += workSpeed(a, skill) * toolMul;
  if (d.progress < def.minutesPerUnit) return 'running';
  const item = def.yields;
  // powerful tools can yield more than one unit per minute
  const units = Math.min(Math.floor(d.progress / def.minutesPerUnit), d.want - d.got, Math.floor(node.amount));
  d.progress -= units * def.minutesPerUnit;
  const n = Math.min(units, sim.fits(a, item));
  if (n < 1) return d.got ? done(sim, a, `Gathered ${d.got} ${d.resource}; you cannot carry more.`) : fail(sim, a, t, 'Your pack is full.');
  sim.world.setNodeAmount(node, node.amount - n);
  sim.dirty.nodes.add(node.id);
  sim.addItem(a.inventory, item, n);
  sim.produced(item, n);
  if (item === 'berries' && sim.rng.chance(0.08 * n)) sim.addItem(a.inventory, 'seeds', 1);
  if (node.kind === 'pine' && sim.rng.chance(0.12 * n) && sim.fits(a, 'resin')) { sim.addItem(a.inventory, 'resin', 1); sim.produced('resin', 1); }
  a.stats.gathered[item] = (a.stats.gathered[item] ?? 0) + n;
  sim.skillUp(a, skill, 0.15 * n);
  a.knownNodes[node.id] = { k: node.kind, x: node.x, y: node.y, seen: sim.tick, a: node.amount };
  d.got += n;
  if (d.got >= d.want) return done(sim, a, `Gathered ${d.got} ${d.resource}.`);
  if (n < units) return done(sim, a, `Gathered ${d.got} ${d.resource}; you cannot carry more.`);
  return 'running';
}

function stepStorage(sim: Simulation, a: Agent, t: Task): Step {
  const d = t.data, act = t.action;
  const s = sim.world.structures.get(d.structure);
  if (!s) return fail(sim, a, t, 'The storage is gone.');
  const r = approachStructure(sim, a, s, 1.6);
  if (r === 'blocked') return fail(sim, a, t, 'Cannot reach the storage.');
  if (r === 'moving') { if (sim.tick - t.startedTick > 500) return fail(sim, a, t, 'Took too long to reach the storage.'); return 'running'; }
  const isOwner = s.ownerId === a.id || (!!s.groupId && s.groupId === a.groupId);
  // owner notices thefts since last visit
  if (isOwner && s.thefts?.length) {
    const lines = s.thefts;
    sim.feedback(a, `Items are missing from ${STRUCTURES[s.type].name} ${s.id}: ${lines.map((l) => l.items).join('; ')}.`, 'event');
    sim.remember(a, 'episodic', `I discovered items missing from storage ${s.id}: ${lines.map((l) => l.items).join('; ')}. I do not know who took them.`, 7, 'witnessed');
    s.thefts = [];
  }
  const cap = STRUCTURES[s.type].storage ?? 0;
  if (t.type === 'store') {
    const items = act.items ?? (act.item ? [{ item: act.item, quantity: act.quantity ?? a.inventory[act.item] ?? 0 }] : []);
    const moved: string[] = [];
    for (const { item, quantity } of items) {
      const q = Math.min(quantity, a.inventory[item] ?? 0, Math.floor((cap - itemWeight(s.inventory)) / (ITEMS[item]?.weight ?? 1)));
      if (q <= 0) continue;
      sim.removeItem(a.inventory, item, q); sim.addItem(s.inventory, item, q);
      moved.push(`${q} ${item}`);
    }
    sim.ensureEquipValid(a);
    if (!moved.length) return fail(sim, a, t, 'Nothing was stored (you lack the items, or the storage is full).');
    if (!isOwner) sim.feedback(a, `Note: this storage belongs to ${s.groupId ? sim.groups.get(s.groupId)?.name : s.ownerId ? sim.nameFor(a, s.ownerId) : 'nobody'}.`, 'result');
    sim.emit({ type: 'deposit', text: `${a.name} stored ${moved.join(', ')} in ${STRUCTURES[s.type].name.toLowerCase()} ${s.id}${s.groupId ? ` (${sim.groups.get(s.groupId)?.name})` : ''}.`, importance: 2, actors: [a.id], x: s.x, y: s.y, radius: 5, wtext: `{0} put supplies into a ${STRUCTURES[s.type].name.toLowerCase()}.`, data: { structure: s.id, group: s.groupId } });
    sim.dirty.structures = true;
    return done(sim, a, `Stored ${moved.join(', ')}. Storage now holds: ${describeInv(s.inventory)}.`);
  }
  // take / steal
  if (!isOwner && s.locked) return fail(sim, a, t, `The ${STRUCTURES[s.type].name.toLowerCase()} is locked. Getting in means breaking the lock ("force_open"), blowing it open ("blast") or destroying it.`);
  const theft = t.type === 'steal' || !isOwner;
  const items = act.items ?? (act.item ? [{ item: act.item, quantity: act.quantity ?? 1 }] : Object.entries(s.inventory).slice(0, 3).map(([item, q]) => ({ item, quantity: q })));
  const moved: string[] = [];
  for (const { item, quantity } of items) {
    const q = Math.min(quantity, s.inventory[item] ?? 0, sim.fits(a, item));
    if (q <= 0) continue;
    sim.removeItem(s.inventory, item, q); sim.addItem(a.inventory, item, q);
    moved.push(`${q} ${item}`);
  }
  if (!moved.length) return fail(sim, a, t, `Nothing taken. Storage holds: ${describeInv(s.inventory)}.`);
  sim.dirty.structures = true;
  if (theft) {
    sim.counters.thefts++; a.stats.stolen++;
    const ownerName = s.groupId ? sim.groups.get(s.groupId)?.name ?? 'a group' : s.ownerId ? sim.agentById.get(s.ownerId)?.name ?? 'someone' : 'nobody';
    const ev = sim.emit({ type: 'theft', text: `${a.name} took ${moved.join(', ')} from storage belonging to ${ownerName} without permission.`, importance: 6, actors: [a.id], x: s.x, y: s.y, radius: 7, wtext: `{0} took supplies from a ${STRUCTURES[s.type].name.toLowerCase()} that is not theirs.`, witnessImportance: 6, data: { structure: s.id } });
    void ev;
    s.thefts = [...(s.thefts ?? []), { tick: sim.tick, items: moved.join(', '), thief: null }];
    for (const id of sim.world.agentsNear(s.x, s.y, 7)) {
      const w = sim.agentById.get(id)!;
      if (w.id !== a.id && w.alive && !w.sleeping) sim.adjustRel(w, a.id, { trust: -15, suspicion: 20 }, 'saw them take from storage that was not theirs');
    }
  } else {
    sim.emit({ type: 'withdrawal', text: `${a.name} took ${moved.join(', ')} from ${s.groupId ? sim.groups.get(s.groupId)?.name + ' communal' : 'their own'} storage.`, importance: 1, actors: [a.id], x: s.x, y: s.y, radius: 5, wtext: `{0} took supplies from a ${STRUCTURES[s.type].name.toLowerCase()}.`, data: { structure: s.id, group: s.groupId } });
  }
  return done(sim, a, `Took ${moved.join(', ')}.`);
}

function describeInv(inv: Record<string, number>) {
  const e = Object.entries(inv);
  return e.length ? e.map(([k, v]) => `${v} ${k}`).join(', ') : 'nothing';
}

function stepConstruction(sim: Simulation, a: Agent, t: Task): Step {
  const d = t.data, act = t.action;
  const sid = t.type === 'build' ? (d.sites as string[]).find((id) => { const s = sim.world.structures.get(id); return s && !s.complete; }) : d.structure;
  if (t.type === 'build' && !sid) return done(sim, a, `Finished building.`);
  const s = sim.world.structures.get(sid);
  if (!s) return fail(sim, a, t, 'The structure no longer exists.');
  const def = STRUCTURES[s.type];
  const lw = a.equipped.weapon && a.inventory[a.equipped.weapon] ? ITEMS[a.equipped.weapon] : undefined;
  const rocket = t.type === 'attack_structure' && !!lw?.explosive && !!lw.ammo && !!a.inventory[lw.ammo];
  const r = approachStructure(sim, a, s, rocket ? 6 : 1.7);
  if (r === 'blocked') return fail(sim, a, t, 'Cannot reach the site.');
  if (r === 'moving') { if (sim.tick - t.startedTick > 600) return fail(sim, a, t, 'Took too long to reach the site.'); return 'running'; }
  faceTowards(a, s.x + s.w / 2, s.y + s.h / 2);
  switch (t.type) {
    case 'add_fuel': {
      sim.removeItem(a.inventory, 'wood', 2); sim.consumed('wood', 2);
      s.litUntil = Math.max(sim.tick, s.litUntil ?? 0) + MINUTES_PER_DAY;
      sim.dirty.structures = true;
      return done(sim, a, 'The campfire is burning (fuel for about a day).');
    }
    case 'plant': {
      a.anim = 'work';
      if (++d.progress < 15) return 'running';
      if (!sim.removeItem(a.inventory, 'seeds', 2)) return fail(sim, a, t, 'You no longer have 2 seeds.');
      sim.consumed('seeds', 2);
      s.plantedTick = sim.tick;
      const growth = MINUTES_PER_DAY * 2 / Math.max(0.3, sim.config.regeneration) * (1 - a.skills.farming / 300);
      s.cropReadyTick = sim.tick + Math.round(growth);
      (s as any).farmer = a.id;
      a.stats.farmed = (a.stats.farmed ?? 0) + 1;
      sim.skillUp(a, 'farming', 1);
      sim.dirty.structures = true;
      return done(sim, a, `Planted seeds in ${s.id}. Crops will be ready around Day ${Math.floor((s.cropReadyTick + 360) / MINUTES_PER_DAY) + 1}.`);
    }
    case 'harvest': {
      a.anim = 'work';
      if (++d.progress < 20) return 'running';
      const base = 8 + Math.round(sim.rng.next() * 5);
      const q = Math.round(base * (a.inventory.hoe ? 1.3 : 1) * (1 + a.skills.farming / 200) * Math.min(1.5, sim.config.resourceAbundance));
      const fit = Math.min(q, sim.fits(a, 'vegetables'));
      sim.addItem(a.inventory, 'vegetables', fit); sim.produced('vegetables', fit);
      if (fit < q) sim.addItem(s.inventory, 'vegetables', q - fit);
      sim.addItem(a.inventory, 'seeds', 3);
      s.plantedTick = null; s.cropReadyTick = null;
      sim.skillUp(a, 'farming', 1.5);
      a.stats.farmed = (a.stats.farmed ?? 0) + 2;
      sim.dirty.structures = true;
      const owner = s.groupId ? sim.groups.get(s.groupId)?.name : s.ownerId && s.ownerId !== a.id ? sim.agentById.get(s.ownerId)?.name : null;
      sim.emit({ type: 'harvest', text: `${a.name} harvested ${q} vegetables${owner ? ` from a farm owned by ${owner}` : ''}.`, importance: 3, actors: [a.id], x: s.x, y: s.y, radius: 6, wtext: '{0} harvested crops from a farm plot.', data: { structure: s.id } });
      return done(sim, a, `Harvested ${q} vegetables and 3 seeds${fit < q ? ` (${q - fit} left in the plot)` : ''}.`);
    }
    case 'repair': {
      a.anim = 'build';
      const need = Object.entries(def.materials).map(([k, v]) => [k, Math.max(1, Math.ceil(v * 0.2))] as const);
      if (!d.paid) {
        for (const [k, v] of need) if ((a.inventory[k] ?? 0) < v) return fail(sim, a, t, `Repair needs ${need.map(([k2, v2]) => `${v2} ${k2}`).join(', ')}.`);
        for (const [k, v] of need) { sim.removeItem(a.inventory, k, v); sim.consumed(k, v); }
        d.paid = true;
      }
      s.hp = Math.min(s.maxHp, s.hp + 4 * workSpeed(a, 'building'));
      sim.dirty.structures = true;
      if (s.hp >= s.maxHp) return done(sim, a, `Repaired ${def.name.toLowerCase()} ${s.id}.`);
      return 'running';
    }
    case 'attack_structure': {
      d.cooldown = (d.cooldown ?? 0) - 1;
      if (d.cooldown > 0) return 'running';
      d.cooldown = rocket ? 6 : 2;
      if (rocket) {
        if (sim.explosions.some((e) => e.target === s.id && e.by === a.id)) return 'running';
        const ammo = lw!.ammo!;
        sim.removeItem(a.inventory, ammo, 1); sim.consumed(ammo, 1);
        a.anim = 'attack';
        d.cooldown = lw!.cooldown ?? 6;
        sim.listeners.fx?.('rocket', a.x, a.y, s.x + s.w / 2, s.y + s.h / 2);
        sim.explosions.push({ x: s.x + s.w / 2, y: s.y + s.h / 2, at: sim.tick + 1, target: s.id, by: a.id, item: a.equipped.weapon! });
        if (!d.announced) { d.announced = true; sim.emit({ type: 'sabotage', text: `${a.name} fired a ${lw!.name.toLowerCase()} at a ${def.name.toLowerCase()}.`, importance: 6, actors: [a.id], x: s.x, y: s.y, radius: 20, wtext: `{0} fired a ${lw!.name.toLowerCase()}!`, witnessTrigger: 'immediate_threat' }); }
        if (!a.inventory[ammo]) return done(sim, a, `Out of ${ITEMS[ammo].name.toLowerCase()}.`);
        return 'running';
      }
      if (!d.announced) {
        d.announced = true;
        const owner = s.groupId ? sim.groups.get(s.groupId)?.name : s.ownerId ? sim.agentById.get(s.ownerId)?.name : 'nobody';
        sim.emit({ type: 'sabotage', text: `${a.name} began destroying a ${def.name.toLowerCase()} belonging to ${owner}.`, importance: 6, actors: [a.id], x: s.x, y: s.y, radius: 10, wtext: `{0} is smashing a ${def.name.toLowerCase()}.`, witnessTrigger: 'immediate_threat' });
      }
      if (damageStructure(sim, a, s)) {
        destroyStructure(sim, s, a);
        return done(sim, a, `Destroyed ${def.name.toLowerCase()} ${s.id}.`);
      }
      if (sim.tick - t.startedTick > 300) return done(sim, a, `Stopped attacking ${s.id} (hp ${Math.round(s.hp)}/${s.maxHp}).`);
      return 'running';
    }
    case 'build': case 'contribute': {
      // deliver materials from own inventory
      let delivered = '';
      for (const [k, need] of Object.entries(def.materials)) {
        const missing = need - (s.delivered[k] ?? 0);
        if (missing <= 0) continue;
        const q = Math.min(missing, a.inventory[k] ?? 0);
        if (q > 0) {
          sim.removeItem(a.inventory, k, q); sim.consumed(k, q);
          s.delivered[k] = (s.delivered[k] ?? 0) + q;
          s.contributors[a.id] = (s.contributors[a.id] ?? 0) + q;
          delivered += `${q} ${k} `;
        }
      }
      if (delivered && s.ownerId !== a.id) {
        const owner = s.ownerId ? sim.agentById.get(s.ownerId) : undefined;
        if (owner?.alive) { sim.adjustRel(owner, a.id, { gratitude: 6, trust: 4 }); sim.remember(owner, 'social', `${sim.nameFor(owner, a.id)} contributed ${delivered.trim()} to my ${def.name.toLowerCase()}.`, 4, 'told:' + a.id, [a.id]); }
      }
      const totalNeed = Object.values(def.materials).reduce((x, y) => x + y, 0);
      const totalHave = Object.entries(def.materials).reduce((x, [k, v]) => x + Math.min(v, s.delivered[k] ?? 0), 0);
      const frac = totalNeed ? totalHave / totalNeed : 1;
      const laborCap = def.labor * frac;
      if (s.labor >= laborCap - 1e-6) {
        const missing = Object.entries(def.materials).filter(([k, v]) => (s.delivered[k] ?? 0) < v).map(([k, v]) => `${v - (s.delivered[k] ?? 0)} ${k}`);
        if (t.type === 'build' && (d.sites as string[]).length > 1) {
          const others = (d.sites as string[]).filter((id) => id !== s.id && !sim.world.structures.get(id)?.complete);
          if (others.length && missing.length) return fail(sim, a, t, `Construction paused at ${s.id}: still needs ${missing.join(', ')}. Bring materials and use "contribute".`);
        }
        return missing.length ? fail(sim, a, t, `Construction of ${def.name.toLowerCase()} ${s.id} paused: it still needs ${missing.join(', ')}. Gather them and "contribute", or ask others to help.`) : 'running';
      }
      a.anim = 'build';
      const speed = workSpeed(a, 'building') * (a.inventory.hammer ? 1.5 : 1);
      s.labor = Math.min(laborCap, s.labor + speed);
      s.contributors[a.id] = (s.contributors[a.id] ?? 0) + speed * 0.05;
      s.hp = Math.max(s.hp, Math.round(def.hp * (0.3 + 0.7 * s.labor / def.labor)));
      sim.skillUp(a, 'building', 0.1);
      if (sim.tick % 10 === 0) sim.dirty.structures = true;
      if (s.labor >= def.labor - 1e-6 && frac >= 1) {
        s.complete = true; s.completedTick = sim.tick; s.hp = def.hp;
        if (s.type === 'campfire') s.litUntil = sim.tick + MINUTES_PER_DAY;
        sim.world.refreshBlocking(s);
        // anyone standing inside a blocking footprint steps out
        if (def.blocks) for (const id of sim.world.agentsNear(s.x + s.w / 2, s.y + s.h / 2, Math.max(s.w, s.h) + 1)) {
          const o = sim.agentById.get(id)!;
          if (Math.floor(o.x) >= s.x && Math.floor(o.x) < s.x + s.w && Math.floor(o.y) >= s.y && Math.floor(o.y) < s.y + s.h) {
            const p = sim.world.nearestPassable(o.x, o.y, 4); if (p) { o.x = p[0] + 0.5; o.y = p[1] + 0.5; o.path = null; }
          }
        }
        sim.counters.structuresCompleted++;
        a.stats.built++;
        sim.dirty.structures = true;
        const helpers = Object.keys(s.contributors).filter((id) => id !== a.id);
        const g = s.groupId ? sim.groups.get(s.groupId) : undefined;
        sim.emit({ type: 'construction_complete', text: `${a.name}${helpers.length ? ` and ${helpers.length} other${helpers.length > 1 ? 's' : ''}` : ''} completed a ${def.name.toLowerCase()}${g ? ` for ${g.name}` : ''} at (${s.x},${s.y})${s.label ? ` — "${s.label}"` : ''}.`, importance: ['house', 'workshop', 'storehouse', 'watchtower', 'well', 'meeting_area', 'medical_tent'].includes(s.type) ? 5 : s.type === 'grave' ? 6 : 2, actors: [a.id, ...helpers], x: s.x, y: s.y, radius: 8, wtext: `{0} finished building a ${def.name.toLowerCase()}.`, data: { structure: s.id, type: s.type, group: s.groupId } });
        for (const h of helpers) { const o = sim.agentById.get(h); if (o?.alive) sim.adjustRel(a, h, { affinity: 4, trust: 3 }); if (o?.alive) sim.adjustRel(o, a.id, { affinity: 3 }); }
        a.knownStructures[s.id] = { type: s.type, x: s.x, y: s.y, owner: s.ownerId, group: s.groupId, seen: sim.tick, complete: true };
        if (t.type === 'build') {
          const rest = (d.sites as string[]).filter((id) => !sim.world.structures.get(id)?.complete);
          if (rest.length) return 'running';
        }
        return done(sim, a, `Completed ${def.name.toLowerCase()} ${s.id} at (${s.x},${s.y}).`);
      }
      return 'running';
    }
  }
  return 'failed';
}

function stepAttack(sim: Simulation, a: Agent, t: Task): Step {
  const d = t.data, act = t.action;
  const target = act.target!;
  if (target.startsWith('agent_')) {
    const tgt = sim.agentById.get(target)!;
    if (!tgt.alive) { a.combatTarget = null; return done(sim, a, `${sim.nameFor(a, tgt.id)} is dead.`); }
    if (d.mode !== 'until_dead' && tgt.surrenderedTo && (tgt.surrenderedTo === a.id || tgt.surrenderedTo === 'all')) { a.combatTarget = null; return done(sim, a, `${sim.nameFor(a, tgt.id)} has surrendered to you. You stopped attacking.`); }
    if (sim.tick > d.until) { a.combatTarget = null; return done(sim, a, 'You broke off the fight.'); }
    const wpn = weaponOf(sim, a);
    const dd = dist(a, tgt.x, tgt.y);
    if (dd > 16 || dd > sim.visionRadius(a) + 2) { a.combatTarget = null; return fail(sim, a, t, `${sim.nameFor(a, tgt.id)} escaped.`); }
    if (dd > wpn.range) { a.combatTarget = tgt.id; const r = moveToward(sim, a, tgt.x, tgt.y, wpn.range * 0.85, 1.1); if (r === 'blocked') return fail(sim, a, t, 'Cannot reach your target.'); return 'running'; }
    d.cooldown = (d.cooldown ?? 0) - 1;
    a.anim = 'attack';
    if (d.cooldown > 0) return 'running';
    d.cooldown = (wpn.id && ITEMS[wpn.id].cooldown && wpn.damage > 5) ? ITEMS[wpn.id].cooldown! : wpn.ranged ? 3 : 2;
    if (!d.announced) {
      d.announced = true;
      sim.remember(a, 'episodic', `I attacked ${sim.nameFor(a, tgt.id)}.`, 7, 'self', [tgt.id]);
    }
    if (attackAgent(sim, a, tgt)) { a.combatTarget = null; return done(sim, a, `You killed ${sim.nameFor(a, tgt.id)}.`); }
    if (act.mode === 'single') { a.combatTarget = null; return done(sim, a, 'You struck once.'); }
    return 'running';
  }
  const an = sim.world.animals.find((x) => x.id === target);
  if (!an || an.hp <= 0) { a.combatTarget = null; return done(sim, a, 'The animal is dead or gone.'); }
  const wpn = weaponOf(sim, a);
  if (dist(a, an.x, an.y) > 16 || sim.tick > d.until) return fail(sim, a, t, 'The animal got away.');
  if (dist(a, an.x, an.y) > wpn.range) { moveToward(sim, a, an.x, an.y, wpn.range * 0.85, 1.1); return 'running'; }
  d.cooldown = (d.cooldown ?? 0) - 1;
  if (d.cooldown > 0) return 'running';
  d.cooldown = (wpn.id && ITEMS[wpn.id].cooldown && wpn.damage > 5) ? ITEMS[wpn.id].cooldown! : 2;
  if (attackAnimal(sim, a, an)) {
    an.hp = 0;
    for (const [item, q] of Object.entries(ANIMALS[an.kind].drops)) { const n = Math.min(q, sim.fits(a, item)); if (n > 0) { sim.addItem(a.inventory, item, n); sim.produced(item, n); } }
    return done(sim, a, `You killed the ${an.kind}.`);
  }
  return 'running';
}

function stepThrow(sim: Simulation, a: Agent, t: Task): Step {
  const d = t.data, act = t.action;
  if (sim.tick > d.until) return fail(sim, a, t, 'You could not get a clear throw.');
  let tx: number, ty: number, label = 'the spot';
  const tg = act.target ?? '';
  if (tg.startsWith('agent_')) {
    const o = sim.agentById.get(tg);
    if (!o || !o.alive) return done(sim, a, 'Your target is gone.');
    if (dist(a, o.x, o.y) > sim.visionRadius(a) + 2) return fail(sim, a, t, `${sim.nameFor(a, o.id)} is out of sight.`);
    tx = o.x; ty = o.y; label = sim.nameFor(a, o.id);
  } else if (tg.startsWith('animal')) {
    const an = sim.world.animals.find((x) => x.id === tg && x.hp > 0);
    if (!an) return done(sim, a, 'The animal is gone.');
    tx = an.x; ty = an.y; label = `the ${an.kind}`;
  } else if (tg) {
    const s = sim.world.structures.get(tg);
    if (!s) return done(sim, a, 'The structure is gone.');
    tx = s.x + s.w / 2; ty = s.y + s.h / 2; label = `the ${STRUCTURES[s.type].name.toLowerCase()}`;
  } else { tx = act.x! + 0.5; ty = act.y! + 0.5; }
  const dd = dist(a, tx, ty);
  if (dd > 6.5) { const r = moveToward(sim, a, tx, ty, 6, 1.1); if (r === 'blocked') return fail(sim, a, t, 'Cannot get within throwing range.'); return 'running'; }
  if (dd < 2.5 && tg.startsWith('agent_')) { /* too close: still throws, at their feet */ }
  if (!sim.removeItem(a.inventory, d.item, 1)) return fail(sim, a, t, `You no longer have a ${ITEMS[d.item].name.toLowerCase()}.`);
  sim.consumed(d.item, 1);
  faceTowards(a, tx, ty);
  a.anim = 'attack';
  // inaccuracy grows with distance
  const miss = Math.max(0, dd - 2) * 0.12 * (1 - a.skills.combat / 150);
  const ex = tx + (sim.rng.next() - 0.5) * 2 * miss, ey = ty + (sim.rng.next() - 0.5) * 2 * miss;
  sim.listeners.fx?.('throw', a.x, a.y, ex, ey);
  const zone = ITEMS[d.item].zone;
  if (zone) {
    sim.zones.push({ kind: zone.kind, x: ex, y: ey, r: zone.radius, until: sim.tick + zone.minutes, by: a.id });
    sim.dirty.structures = true;
    sim.emit({ type: zone.kind === 'smoke' ? 'smoke' : 'flare', text: `${a.name} threw a ${ITEMS[d.item].name.toLowerCase()} at (${Math.round(ex)},${Math.round(ey)}).`, importance: 3, actors: [a.id], x: ex, y: ey, radius: zone.kind === 'flare' ? 30 : 12, wtext: zone.kind === 'flare' ? 'A bright flare lit up the area.' : 'A cloud of thick smoke billowed up.' });
    sim.remember(a, 'episodic', `I threw a ${ITEMS[d.item].name.toLowerCase()} at ${label}.`, 4, 'self');
    return done(sim, a, `Threw a ${ITEMS[d.item].name.toLowerCase()} at ${label}.`);
  }
  sim.explosions.push({ x: ex, y: ey, at: sim.tick + 1, target: tg && !tg.startsWith('agent_') && !tg.startsWith('animal') ? tg : null, by: a.id, item: d.item });
  sim.remember(a, 'episodic', `I threw a ${ITEMS[d.item].name.toLowerCase()} at ${label}.`, 6, 'self');
  return done(sim, a, `Threw a ${ITEMS[d.item].name.toLowerCase()} at ${label}.`);
}

function stepSocialExchange(sim: Simulation, a: Agent, tgt: Agent, t: Task): Step {
  const act = t.action;
  switch (t.type) {
    case 'give': case 'pay': {
      const items = t.data.items as { item: string; quantity: number }[];
      const hv = hasItems(a, items);
      if (hv) return fail(sim, a, t, hv.replace(a.name, 'You') + '.');
      for (const it of items) if (!isCurrency(it.item) && sim.fits(tgt, it.item) < it.quantity) return fail(sim, a, t, `${sim.nameFor(a, tgt.id)} cannot carry that much ${it.item}.`);
      transfer(sim, a, tgt, items);
      const desc = describeItems(items);
      a.stats.given += items.reduce((s, i) => s + i.quantity, 0);
      tgt.stats.received += items.reduce((s, i) => s + i.quantity, 0);
      sim.counters.gifts++; sim.counters.itemsGiven += items.reduce((s, i) => s + i.quantity, 0);
      const needy = tgt.satiety < 30 || tgt.hydration < 30 || tgt.health < 40;
      sim.adjustRel(tgt, a.id, { gratitude: 8 + (needy ? 12 : 0), trust: 5, affinity: 5 }, `gave me ${desc}`);
      sim.adjustRel(a, tgt.id, { affinity: 2 });
      sim.remember(tgt, 'social', `${sim.nameFor(tgt, a.id)} gave me ${desc}${needy ? ' when I was in need' : ''}.`, needy ? 8 : 5, 'witnessed', [a.id]);
      sim.remember(a, 'social', `I gave ${desc} to ${sim.nameFor(a, tgt.id)}.`, 4, 'self', [tgt.id]);
      sim.feedback(tgt, `${sim.nameFor(tgt, a.id)} gave you ${desc}.`, 'event');
      if (tgt.reconsiderWhen.includes('item_received')) sim.trigger(tgt, 'item_received');
      sim.emit({ type: t.type === 'pay' ? 'payment' : 'gift', text: `${a.name} gave ${desc} to ${tgt.name}.`, importance: 3, actors: [a.id, tgt.id], x: a.x, y: a.y, radius: 5, wtext: '{0} handed something to {1}.', data: { items } });
      if (act.message) deliverSpeech(sim, a, act.message, tgt.id);
      return done(sim, a, `Gave ${desc} to ${sim.nameFor(a, tgt.id)}.`);
    }
    case 'offer_trade': {
      const p = createProposal(sim, { kind: 'trade', fromId: a.id, toId: tgt.id, groupId: null, expiresTick: sim.tick + 90, give: act.give ?? [], receive: act.receive ?? [] });
      const text = act.message ?? `I'll give you ${describeItems(act.give ?? [])} for ${describeItems(act.receive ?? [])}.`;
      deliverSpeech(sim, a, text, tgt.id);
      sim.feedback(tgt, `Trade offer ${p.id} from ${sim.nameFor(tgt, a.id)}: they give ${describeItems(act.give ?? [])}; they want ${describeItems(act.receive ?? [])}. Answer with respond.`, 'message');
      sim.trigger(tgt, 'proposal_received');
      return done(sim, a, `Offered trade ${p.id} to ${sim.nameFor(a, tgt.id)}.`);
    }
    case 'propose_agreement': {
      const p = createProposal(sim, { kind: 'agreement', fromId: a.id, toId: tgt.id, groupId: null, expiresTick: sim.tick + 180, terms: act.terms!, obligation: act.obligation });
      deliverSpeech(sim, a, act.message ?? act.terms!, tgt.id);
      sim.feedback(tgt, `Proposal ${p.id} from ${sim.nameFor(tgt, a.id)}: "${act.terms}"${act.obligation && act.obligation.type !== 'none' ? ` [recorded obligation: ${act.obligation.type}${act.obligation.items ? ' ' + describeItems(act.obligation.items) : ''}${act.obligation.dueInDays != null ? ` within ${act.obligation.dueInDays} days` : ''}]` : ''}. Answer with respond.`, 'message');
      sim.trigger(tgt, 'proposal_received');
      return done(sim, a, `Proposed agreement ${p.id} to ${sim.nameFor(a, tgt.id)}.`);
    }
    case 'share_location': {
      let place: { id: string; name: string; kind: string; x: number; y: number };
      if (act.landmark) { const kp = a.knownPlaces[act.landmark]; place = { id: kp.id, name: kp.name, kind: kp.kind, x: kp.x, y: kp.y }; }
      else { const label = (act.text ?? 'a place').slice(0, 60); place = { id: `told_${a.id}_${Math.floor(act.x!)}_${Math.floor(act.y!)}`, name: label, kind: 'custom', x: Math.floor(act.x!), y: Math.floor(act.y!) }; }
      if (!tgt.knownPlaces[place.id] || tgt.knownPlaces[place.id].source !== 'seen') tgt.knownPlaces[place.id] = { ...place, source: 'told:' + a.id, tick: sim.tick, note: act.message ?? undefined };
      sim.remember(tgt, 'semantic', `${sim.nameFor(tgt, a.id)} told me about ${place.name} at (${place.x},${place.y})${act.message ? `: "${act.message.slice(0, 150)}"` : ''}. (Unverified.)`, 5, 'told:' + a.id, [a.id]);
      sim.feedback(tgt, `${sim.nameFor(tgt, a.id)} told you about ${place.name} at (${place.x},${place.y}) [place id ${place.id}].`, 'message');
      deliverSpeech(sim, a, act.message ?? `There's ${place.name} at (${place.x},${place.y}).`, tgt.id);
      return done(sim, a, `Told ${sim.nameFor(a, tgt.id)} about ${place.name}.`);
    }
    case 'invite_to_group': {
      const err = inviteToGroup(sim, a, tgt);
      if (act.message) deliverSpeech(sim, a, act.message, tgt.id);
      return err ? fail(sim, a, t, err) : done(sim, a, `Invited ${sim.nameFor(a, tgt.id)} to your group.`);
    }
    case 'steal': return 'failed';
  }
  return 'failed';
}

/** Steal from a person (separate because it needs adjacency and is contested). */
export function stepStealPerson(sim: Simulation, a: Agent, tgt: Agent, t: Task): Step {
  const act = t.action;
  const want = act.item && tgt.inventory[act.item] ? act.item : Object.keys(tgt.inventory).sort((x, y) => (ITEMS[y]?.value ?? 0) - (ITEMS[x]?.value ?? 0))[0];
  if (!want) return fail(sim, a, t, `${sim.nameFor(a, tgt.id)} has nothing to steal.`);
  const p = tgt.sleeping ? 0.9 : 0.35 + (a.skills.combat - tgt.skills.combat) / 300 + (tgt.anim === 'work' || tgt.anim === 'build' ? 0.15 : 0);
  const success = sim.rng.chance(p);
  const noticed = !success || sim.rng.chance(tgt.sleeping ? 0.15 : 0.6);
  if (success) {
    const q = Math.min(tgt.inventory[want], act.quantity ?? Math.max(1, Math.ceil(tgt.inventory[want] / 2)), sim.fits(a, want));
    if (q <= 0) return fail(sim, a, t, 'You cannot carry it.');
    sim.removeItem(tgt.inventory, want, q); sim.addItem(a.inventory, want, q);
    sim.ensureEquipValid(tgt);
    sim.counters.thefts++; a.stats.stolen++;
    sim.remember(a, 'episodic', `I stole ${q} ${want} from ${sim.nameFor(a, tgt.id)}${noticed ? ' and they noticed' : ' without them noticing'}.`, 7, 'self', [tgt.id]);
    sim.emit({ type: 'theft', text: `${a.name} stole ${q} ${want} from ${tgt.name}${noticed ? '' : ' unnoticed'}.`, importance: 6, actors: [a.id, tgt.id], x: tgt.x, y: tgt.y, radius: noticed ? 6 : 2, wtext: '{0} stole from {1}.' });
    if (noticed) {
      sim.remember(tgt, 'episodic', `${sim.nameFor(tgt, a.id)} stole ${q} ${want} from me.`, 8, 'witnessed', [a.id]);
      sim.adjustRel(tgt, a.id, { trust: -35, resentment: 25, suspicion: 30 }, 'stole from me');
      sim.feedback(tgt, `${sim.nameFor(tgt, a.id)} just stole ${q} ${want} from you!`, 'event');
      sim.trigger(tgt, 'theft_detected');
    } else {
      sim.feedback(tgt, `You notice ${q} ${want} missing from your pack.`, 'event');
      sim.remember(tgt, 'episodic', `${q} ${want} went missing from my pack. I don't know who took it.`, 6, 'witnessed');
    }
    return done(sim, a, `Stole ${q} ${want}${noticed ? ' — but you were noticed' : ''}.`);
  }
  sim.remember(tgt, 'episodic', `${sim.nameFor(tgt, a.id)} tried to steal from me and failed.`, 8, 'witnessed', [a.id]);
  sim.adjustRel(tgt, a.id, { trust: -30, resentment: 20, suspicion: 30 }, 'tried to steal from me');
  sim.feedback(tgt, `${sim.nameFor(tgt, a.id)} tried to steal from you!`, 'event');
  sim.trigger(tgt, 'theft_detected');
  sim.emit({ type: 'theft_attempt', text: `${a.name} was caught trying to steal from ${tgt.name}.`, importance: 5, actors: [a.id, tgt.id], x: tgt.x, y: tgt.y, radius: 6, wtext: '{0} was caught trying to steal from {1}.' });
  return fail(sim, a, t, `${sim.nameFor(a, tgt.id)} caught you trying to steal.`);
}

export function cancelTask(sim: Simulation, a: Agent, t: Task) {
  if (t.type === 'sleep' && a.sleeping) { a.sleeping = false; a.sleepingIn = null; }
  if (t.type === 'attack') a.combatTarget = null;
  a.path = null;
  if (!a.sleeping) a.anim = 'idle';
}

/** Removes a structure; its contents spill onto the ground. Counts as a raid if it belonged to someone else. */
export function destroyStructure(sim: Simulation, s: Structure, by: Agent | null, how = 'destroyed') {
  const def = STRUCTURES[s.type];
  const spill = { ...s.inventory };
  sim.world.removeStructure(s.id);
  if (Object.keys(spill).length) { const gid = sim.newId('ground'); sim.world.ground.set(gid, { id: gid, x: s.x + 0.5, y: s.y + 0.5, inventory: spill, droppedTick: sim.tick, droppedBy: null }); }
  const owner = s.groupId ? sim.groups.get(s.groupId)?.name : s.ownerId ? sim.agentById.get(s.ownerId)?.name : null;
  const others = by && s.ownerId !== by.id && !(s.groupId && s.groupId === by.groupId);
  if (by && others) { by.stats.raids = (by.stats.raids ?? 0) + 1; sim.counters.raids++; }
  sim.emit({
    type: 'structure_destroyed', text: `${by ? by.name : 'Something'} ${how} a ${def.name.toLowerCase()}${owner ? ` belonging to ${owner}` : ''} at (${s.x},${s.y})${Object.keys(spill).length ? '; its contents spilled out' : ''}.`,
    importance: others ? 7 : 5, actors: by ? [by.id] : [], x: s.x, y: s.y, radius: 12, wtext: `{0} ${how} a ${def.name.toLowerCase()}.`, data: { structure: s.id, type: s.type, owner: s.ownerId, group: s.groupId },
  });
  sim.dirty.structures = true;
}

/** Locks, upgrades and raids (breaking locks, explosives). */
function stepRaidAndFortify(sim: Simulation, a: Agent, t: Task): Step {
  const d = t.data;
  const s = sim.world.structures.get(d.structure);
  if (!s) return fail(sim, a, t, 'The structure no longer exists.');
  const def = STRUCTURES[s.type];
  const r = approachStructure(sim, a, s, 1.7);
  if (r === 'blocked') return fail(sim, a, t, 'Cannot reach it.');
  if (r === 'moving') { if (sim.tick - t.startedTick > 600) return fail(sim, a, t, 'Took too long to get there.'); return 'running'; }
  faceTowards(a, s.x + s.w / 2, s.y + s.h / 2);
  const name = def.name.toLowerCase();
  const ownerName = s.groupId ? sim.groups.get(s.groupId)?.name ?? 'a group' : s.ownerId ? sim.agentById.get(s.ownerId)?.name ?? 'someone' : 'nobody';
  switch (t.type) {
    case 'lock': {
      a.anim = 'work';
      if (++d.progress < 10) return 'running';
      if (!sim.removeItem(a.inventory, 'lock', 1)) return fail(sim, a, t, 'You no longer have a lock.');
      s.locked = true; s.lockMaxHp = TIERS[s.tier ?? 0].lockHp; s.lockHp = s.lockMaxHp;
      sim.dirty.structures = true;
      sim.emit({ type: 'locked', text: `${a.name} fitted a lock to ${ownerName === a.name ? 'their' : ownerName + "'s"} ${name}.`, importance: 2, actors: [a.id], x: s.x, y: s.y, radius: 5, wtext: `{0} fitted a lock to a ${name}.`, data: { structure: s.id } });
      return done(sim, a, `Locked ${name} ${s.id}. Only you${s.groupId ? ' and your group' : ''} can open it now; others would have to break in.`);
    }
    case 'upgrade': {
      const tier = s.tier ?? 0;
      const cost = upgradeCost(s.w, s.h, tier + 1);
      if (!d.paid) {
        for (const [k, v] of Object.entries(cost)) if ((a.inventory[k] ?? 0) < v) return fail(sim, a, t, `You no longer have ${v} ${k}.`);
        for (const [k, v] of Object.entries(cost)) { sim.removeItem(a.inventory, k, v); sim.consumed(k, v); }
        d.paid = true;
      }
      a.anim = 'build';
      d.progress += workSpeed(a, 'building') * (a.inventory.hammer ? 1.5 : 1);
      if (d.progress < 25 * s.w * s.h * (tier + 1)) return 'running';
      const oldMax = s.maxHp;
      s.tier = tier + 1;
      s.maxHp = Math.round(def.hp * TIERS[s.tier].hpMul);
      s.hp = Math.min(s.maxHp, s.hp + (s.maxHp - oldMax));
      if (s.locked) { s.lockMaxHp = TIERS[s.tier].lockHp; s.lockHp = s.lockMaxHp; }
      sim.skillUp(a, 'building', 1);
      sim.dirty.structures = true;
      sim.emit({ type: 'fortified', text: `${a.name} reinforced ${ownerName === a.name ? 'their' : ownerName + "'s"} ${name} with ${TIERS[s.tier].name}.`, importance: 3, actors: [a.id], x: s.x, y: s.y, radius: 8, wtext: `{0} reinforced a ${name} with ${TIERS[s.tier].name}.`, data: { structure: s.id, tier: s.tier } });
      return done(sim, a, `Upgraded ${name} ${s.id} to ${TIERS[s.tier].name} (durability ${s.maxHp}).`);
    }
    case 'force_open': {
      if (!s.locked) return done(sim, a, 'It is no longer locked.');
      const pick = bestOf(a, 'lockMul');
      const silent = pick.id === 'lockpick';
      if (!d.announced && silent) { d.announced = true; sim.remember(a, 'episodic', `I started picking the lock on ${ownerName}'s ${name}.`, 5, 'self'); }
      if (!d.announced) {
        d.announced = true;
        sim.emit({ type: 'break_in', text: `${a.name} started breaking into ${ownerName}'s ${name}.`, importance: 5, actors: [a.id], x: s.x, y: s.y, radius: 14, wtext: `{0} is breaking into a locked ${name}.`, witnessTrigger: 'immediate_threat', data: { structure: s.id } });
        for (const id of [s.ownerId, ...(s.groupId ? Object.keys(sim.groups.get(s.groupId)?.members ?? {}) : [])]) {
          const o = id ? sim.agentById.get(id) : undefined;
          if (!o || !o.alive || o.id === a.id || Math.hypot(o.x - s.x, o.y - s.y) > 30) continue;
          sim.feedback(o, `You hear banging and splintering: someone is breaking into your ${name} at (${s.x},${s.y}).`, 'event');
          sim.trigger(o, 'immediate_threat');
        }
      }
      d.cooldown = (d.cooldown ?? 0) - 1;
      a.anim = 'attack';
      if (d.cooldown > 0) return 'running';
      d.cooldown = 2;
      const wpn = weaponOf(sim, a);
      const tool = Math.max(1, bestOf(a, 'breakMul').v, pick.v);
      s.lockHp = (s.lockHp ?? 60) - (silent ? 10 : wpn.ranged ? 3 : wpn.damage) * tool * (0.8 + sim.rng.next() * 0.4);
      if (sim.tick - t.startedTick > 400) return done(sim, a, `Gave up: the lock still holds (${Math.max(0, Math.round(s.lockHp))}/${s.lockMaxHp}).`);
      if (s.lockHp > 0) return 'running';
      s.locked = false; s.lockHp = 0;
      a.stats.raids = (a.stats.raids ?? 0) + 1; sim.counters.raids++;
      sim.dirty.structures = true;
      sim.emit({ type: 'raid', text: `${a.name} broke the lock on ${ownerName}'s ${name}.`, importance: 6, actors: [a.id], x: s.x, y: s.y, radius: 12, wtext: `{0} broke open a locked ${name}.`, data: { structure: s.id, owner: s.ownerId, group: s.groupId } });
      sim.remember(a, 'episodic', `I broke the lock on ${ownerName}'s ${name} at (${s.x},${s.y}).`, 7, 'self');
      return done(sim, a, `The lock on ${name} ${s.id} is broken. It holds: ${Object.entries(s.inventory).map(([k, v]) => `${v} ${k}`).join(', ') || 'nothing'}. Taking from it is theft.`);
    }
    case 'blast': {
      a.anim = 'work';
      if (++d.progress < 3) return 'running';
      const charge: string = d.charge ?? 'satchel_charge';
      const cname = ITEMS[charge].name.toLowerCase();
      if (!sim.removeItem(a.inventory, charge, 1)) return fail(sim, a, t, `You no longer have a ${cname}.`);
      sim.consumed(charge, 1);
      sim.explosions.push({ x: s.x + s.w / 2, y: s.y + s.h / 2, at: sim.tick + 8, target: s.id, by: a.id, item: charge });
      sim.emit({ type: 'charge_planted', text: `${a.name} planted a ${cname} on ${ownerName}'s ${name}.`, importance: 5, actors: [a.id], x: s.x, y: s.y, radius: 6, wtext: `{0} planted an explosive on a ${name}!`, witnessTrigger: 'immediate_threat', data: { structure: s.id } });
      sim.trigger(a, 'immediate_threat');
      return done(sim, a, `${ITEMS[charge].name} planted on ${name} ${s.id}. It explodes in about 8 minutes, hurting anyone within ${ITEMS[charge].explosive?.radius ?? 3} tiles. Get clear!`);
    }
  }
  return 'failed';
}
