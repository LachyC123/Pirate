/**
 * The traditional AI's longer-term drives, beyond day-to-day survival:
 * - trips to monuments for components and loot, recycling scrap at their recyclers,
 * - making a base harder to raid (stone and metal upgrades),
 * - planning and carrying out raids with explosives.
 * Like the rest of the traditional AI it only uses what the agent itself knows.
 */
import type { Action, Decision } from '../../shared/decision';
import { ITEMS, STRUCTURES, RECIPES, darkness, itemWeight, upgradeCost } from '../../shared/catalog';
import type { Simulation } from '../sim/simulation';
import type { Agent, Monument, Structure } from '../sim/types';
import type { Rng } from '../../shared/rng';

type Mk = (action: Action, thought: string, stg: string, emotion?: string, then?: Action[]) => Decision;

const lastTrip = new Map<string, number>();
const visited = new Map<string, number>();
const lastRaid = new Map<string, number>();

const has = (a: Agent, k: string, n = 1) => (a.inventory[k] ?? 0) >= n;
const dist = (a: Agent, x: number, y: number) => Math.hypot(a.x - x, a.y - y);
const weaponDamage = (a: Agent) => (a.equipped.weapon ? ITEMS[a.equipped.weapon]?.damage ?? 0 : 0);
const isRanged = (a: Agent) => !!a.equipped.weapon && (ITEMS[a.equipped.weapon]?.range ?? 1) > 3 && (!ITEMS[a.equipped.weapon]?.ammo || has(a, ITEMS[a.equipped.weapon]!.ammo!));
const armour = (a: Agent) => (a.equipped.armor ? ITEMS[a.equipped.armor]?.armor ?? 0 : 0) + (a.equipped.head ? ITEMS[a.equipped.head]?.armor ?? 0 : 0);

export function monumentAt(sim: Simulation, x: number, y: number): Monument | undefined {
  return sim.world.monuments.find((m) => x >= m.x - 0.5 && x <= m.x + m.w + 0.5 && y >= m.y - 0.5 && y <= m.y + m.h + 0.5);
}
const inside = (m: Monument, x: number, y: number) => x >= m.x && x < m.x + m.w && y >= m.y && y < m.y + m.h;
const turretsOf = (sim: Simulation, m: Monument) => [...sim.world.structures.values()].filter((s) => s.monumentId === m.id && s.type === 'auto_turret' && (s.inventory.rifle_rounds ?? 0) > 0);

/** Whether the agent is equipped to face a monument of this tier. */
function readyFor(a: Agent, m: Monument): boolean {
  const P = a.personality;
  return m.tier === 1
    || (m.tier === 2 && (weaponDamage(a) >= 4 || armour(a) >= 0.15 || P.riskTolerance > 65) && a.health > 70)
    || (m.tier === 3 && armour(a) >= 0.2 && weaponDamage(a) >= 6 && a.health > 80);
}

/** False for a crate inside a turret-guarded monument the agent is not equipped to face. */
export function safeToSearch(sim: Simulation, a: Agent, x: number, y: number): boolean {
  const m = monumentAt(sim, x, y);
  return !m || !turretsOf(sim, m).length || readyFor(a, m);
}

/** Under fire from a monument's turrets: shoot back if armed for it, otherwise get out of the compound. */
export function turretResponse(sim: Simulation, a: Agent, d: Mk): Decision | null {
  const m = monumentAt(sim, a.x, a.y);
  if (!m || !a.triggers.includes('attacked')) return null;
  const turrets = turretsOf(sim, m);
  if (!turrets.length) return null;
  const t = turrets.sort((p, q) => dist(a, p.x, p.y) - dist(a, q.x, q.y))[0];
  if (isRanged(a) && a.health > 55 && readyFor(a, m)) return d({ type: 'attack_structure', target: t.id }, `The turret at ${m.name} is shooting at me; take it out.`, `Clear ${m.name}`, 'determined');
  visited.set(a.id + m.id, sim.tick);
  return d({ type: 'move_to', x: Math.round(m.cx), y: Math.min(sim.world.h - 2, m.y + m.h + 5) }, `A turret at ${m.name} is shooting at me; get out of the compound.`, 'Escape the turret', 'afraid');
}

/** Components the agent's next upgrades need and does not have. */
function missingParts(a: Agent, owns: (type: string) => boolean): string[] {
  const out: string[] = [];
  if (!has(a, 'springs', 2)) out.push('springs');
  if (!has(a, 'pipes', 2)) out.push('pipes');
  if (!has(a, 'gears', 2) && owns('workshop')) out.push('gears');
  if (!has(a, 'electronics') && (owns('advanced_workshop') || owns('engineering_bench'))) out.push('electronics');
  if (owns('workshop') && !owns('advanced_workshop') && !owns('engineering_bench')) {
    if (!has(a, 'hq_metal', 4)) out.push('hq_metal');
    if (!has(a, 'metal', 10)) out.push('metal');
  }
  return out;
}

/** Which recycler recipe to run with the scrap carried, and how many times. */
function recyclePick(a: Agent, wanted: string[]): [string, number] | null {
  const scrap = a.inventory.scrap ?? 0;
  for (const part of ['hq_metal', 'electronics', 'springs', 'gears', 'pipes']) {
    if (!wanted.includes(part)) continue;
    const id = `recycle_${part}`, need = RECIPES[id].inputs.scrap;
    if (scrap >= need) return [id, Math.min(part === 'hq_metal' ? 4 : 3, Math.floor(scrap / need))];
  }
  if (scrap >= 6) return ['recycle_metal', Math.min(6, Math.floor(scrap / 3))];
  return null;
}

/** Trips to monuments: loot their crates, recycle scrap, then head on. */
export function monumentRun(sim: Simulation, a: Agent, d: Mk, rng: Rng, owns: (type: string) => boolean): Decision | null {
  if (!sim.world.monuments.length) return null;
  const P = a.personality;
  const here = monumentAt(sim, a.x, a.y);
  const wanted = missingParts(a, owns);
  if (here) {
    const under = turretResponse(sim, a, d);
    if (under) return under;
    if (!readyFor(a, here) && turretsOf(sim, here).length) return null;
    const crate = Object.values(a.knownPlaces)
      .filter((p) => p.kind === 'container' && !p.name.includes('(empty)') && inside(here, p.x, p.y))
      .sort((p, q) => dist(a, p.x, p.y) - dist(a, q.x, q.y))[0];
    if (crate && sim.carryRoom(a) > 4) return d({ type: 'search', target: crate.id }, `Search the ${crate.name} at ${here.name}.`, `Loot ${here.name}`, 'focused');
    const recycler = here.recycler ? [...sim.world.structures.values()].find((s) => s.monumentId === here.id && s.type === 'recycler') : undefined;
    const pick = recycler ? recyclePick(a, wanted) : null;
    if (pick) return d({ type: 'craft', item: pick[0], quantity: pick[1] }, `Run my scrap through the recycler for ${RECIPES[pick[0]].output}.`, 'Recycle scrap', 'focused');
    const heaps = Object.values(a.knownNodes).some((n) => n.k === 'scrap_heap' && n.a >= 1 && inside(here, n.x, n.y));
    if (heaps && (a.inventory.scrap ?? 0) < 25 && sim.carryRoom(a) > 6) return d({ type: 'gather', resource: 'scrap', quantity: 10 }, 'Pick through the scrap heaps here.', 'Collect scrap');
    visited.set(a.id + here.id, sim.tick);
    return null;
  }
  // set out?
  if (a.health < 65 || a.satiety < 50 || a.hydration < 50 || a.energy < 45 || darkness(sim.tick) > 0.5) return null;
  if (sim.tick - (lastTrip.get(a.id) ?? -1e9) < 480) return null;
  const drive = P.curiosity + P.ambition + P.riskTolerance;
  if (!wanted.length && drive < 150) return null;
  if (!rng.chance(wanted.length ? 0.6 : 0.3)) return null;
  const ok = (m: Monument) => readyFor(a, m) || !turretsOf(sim, m).length;
  const options = Object.values(a.knownPlaces)
    .filter((p) => p.kind === 'monument')
    .map((p) => ({ p, m: sim.world.monuments.find((m) => 'lm_' + m.id === p.id) }))
    .filter((o): o is { p: typeof o.p; m: Monument } => !!o.m && ok(o.m) && sim.tick - (visited.get(a.id + o.m.id) ?? -1e9) > 720 && dist(a, o.m.cx, o.m.cy) < 100)
    .sort((x, y) => (dist(a, x.m.cx, x.m.cy) - x.m.tier * 15) - (dist(a, y.m.cx, y.m.cy) - y.m.tier * 15));
  const go = options[0];
  if (!go) return null;
  const why = wanted.length ? `I need ${wanted.join(', ')}; ${go.m.name} should have them` : `${go.m.name} could have good loot`;
  const trip: Action = { type: 'move_to', x: go.m.x + Math.floor(go.m.w / 2), y: go.m.y + go.m.h - 2 };
  // a full pack leaves no room for loot: drop the bulky materials at home first
  if (sim.carryRoom(a) < 14) {
    const keep: Record<string, number> = { wood: 3, stone: 2, metal: 2, cloth: 2 };
    const bulky = Object.entries(a.inventory).filter(([k, v]) => ITEMS[k]?.category === 'material' && k !== 'scrap' && k !== 'hq_metal' && v > (keep[k] ?? 0)).map(([k, v]) => ({ item: k, quantity: v - (keep[k] ?? 0) }));
    const home = Object.keys(a.knownStructures).map((id) => sim.world.structures.get(id))
      .filter((st): st is Structure => !!st && st.complete && !!STRUCTURES[st.type].storage && !st.monumentId && st.type !== 'auto_turret' && (st.ownerId === a.id || (!!st.groupId && st.groupId === a.groupId)) && itemWeight(st.inventory) < STRUCTURES[st.type].storage! - 10 && dist(a, st.x, st.y) < 60)
      .sort((p, q) => dist(a, p.x, p.y) - dist(a, q.x, q.y))[0];
    if (!home || !bulky.length) { if (sim.carryRoom(a) < 6) return null; }
    else { lastTrip.set(a.id, sim.tick); return d({ type: 'store', target: home.id, items: bulky.slice(0, 6) }, `${why}. Stash my materials first so I can carry the loot back.`, `Loot ${go.m.name}`, 'excited', [trip]); }
  }
  lastTrip.set(a.id, sim.tick);
  return d(trip, `${why}. Time for a trip there.`, `Loot ${go.m.name}`, 'excited');
}

/** Make the base expensive to raid: stone, then metal, on whatever holds my things. */
export function fortify(sim: Simulation, a: Agent, d: Mk): Decision | null {
  const P = a.personality;
  if (P.conscientiousness + P.paranoia < 70) return null;
  const mine = Object.keys(a.knownStructures).map((id) => sim.world.structures.get(id))
    .filter((s): s is Structure => !!s && s.complete && (s.ownerId === a.id || (!!s.groupId && s.groupId === a.groupId)) && !!STRUCTURES[s.type].storage && ['storage_chest', 'storehouse', 'house'].includes(s.type) && (s.tier ?? 0) < 2 && dist(a, s.x, s.y) < 50)
    .sort((p, q) => itemWeight(q.inventory) - itemWeight(p.inventory));
  const s = mine[0];
  if (!s || itemWeight(s.inventory) < 15) return null;
  const tier = s.tier ?? 0;
  const cost = upgradeCost(s.w, s.h, tier + 1);
  const spare = tier === 0 ? (a.inventory.stone ?? 0) >= cost.stone + 2 : (a.inventory.metal ?? 0) >= (cost.metal ?? 0) + 6 && (a.inventory.stone ?? 0) >= (cost.stone ?? 0);
  if (!spare) return null;
  return d({ type: 'upgrade', target: s.id }, `My ${STRUCTURES[s.type].name.toLowerCase()} holds everything I own; reinforce it so raiders need more explosives.`, 'Reinforce my base', 'determined');
}

/** Raids: pick a poorly defended store, build up enough explosives, then blow it open and loot it. */
export function raidPlan(sim: Simulation, a: Agent, d: Mk, done: (type: string) => boolean, knows: (resource: string) => boolean): Decision | null {
  const P = a.personality;
  if (sim.tick < 2 * 1440) return null;
  const grp = a.groupId ? sim.groups.get(a.groupId) : undefined;
  const hostile = new Set(grp ? Object.entries(grp.relations).filter(([, r]) => r === 'hostile').map(([g]) => g) : []);
  const raider = (P.aggression >= 55 && P.honesty <= 60) || (P.ambition >= 70 && P.empathy <= 40);
  if (!raider && !hostile.size) return null;
  if (a.health < 70 || a.satiety < 45 || a.hydration < 45 || a.energy < 40) return null;
  if (sim.tick - (lastRaid.get(a.id) ?? -1e9) < 1440) return null;

  const fond = (ownerId: string | null) => !!ownerId && ((a.relationships[ownerId]?.affinity ?? 0) > 25 || (a.relationships[ownerId]?.trust ?? 0) > 30);
  const targets = Object.keys(a.knownStructures).map((id) => sim.world.structures.get(id))
    .filter((s): s is Structure => !!s && s.complete && !s.monumentId && ['storage_chest', 'storehouse', 'house'].includes(s.type)
      && s.ownerId !== a.id && !sim.isFriendlyTo(a, s) && dist(a, s.x, s.y) < 70
      && (hostile.has(s.groupId ?? '') || (raider && !fond(s.ownerId))))
    .map((s) => ({ s, score: ({ storehouse: 3, house: 2, storage_chest: 1 } as Record<string, number>)[s.type] - (s.tier ?? 0) * 1.2 - dist(a, s.x, s.y) / 40 + (hostile.has(s.groupId ?? '') ? 2 : 0) }))
    .sort((x, y) => y.score - x.score);
  const target = targets[0]?.s;
  if (!target) return null;
  const owner = target.groupId ? sim.groups.get(target.groupId)?.name ?? 'a group' : sim.nameFor(a, target.ownerId ?? '');

  // the easy cases first
  if (!target.locked && (target.tier ?? 0) === 0 && P.honesty < 45) {
    lastRaid.set(a.id, sim.tick);
    return d({ type: 'take', target: target.id }, `${owner}'s ${STRUCTURES[target.type].name.toLowerCase()} is not even locked.`, 'Raid an unguarded store', 'ruthless');
  }
  // barriers around it come down first: a gate if there is one, else the nearest wall
  const barrier = [...sim.world.structures.values()]
    .filter((b) => b.complete && ['gate', 'wall', 'fence'].includes(b.type) && b.ownerId === target.ownerId && (b.groupId ?? null) === (target.groupId ?? null) && Math.hypot(b.x - target.x, b.y - target.y) <= 3)
    .sort((p, q) => (p.type === 'gate' ? -5 : 0) + dist(a, p.x, p.y) - ((q.type === 'gate' ? -5 : 0) + dist(a, q.x, q.y)))[0];
  const perCharge = (ITEMS.satchel_charge.explosive?.structure ?? 260);
  const need = Math.ceil(target.hp / perCharge) + (barrier ? Math.ceil(barrier.hp / perCharge) : 0);
  const charges = (a.inventory.satchel_charge ?? 0) + (a.inventory.demolition_charge ?? 0) * 3 + (a.inventory.breaching_charge ?? 0) * 2;
  if (charges >= need) {
    lastRaid.set(a.id, sim.tick);
    const first = barrier ?? target;
    sim.emit({ type: 'raid_planned', text: `${a.name} set out to raid ${owner}'s ${STRUCTURES[target.type].name.toLowerCase()} with ${charges} explosive${charges > 1 ? 's' : ''}.`, importance: 6, actors: [a.id], x: target.x, y: target.y, radius: -1, data: { structure: target.id, owner: target.ownerId, group: target.groupId } });
    return d({ type: 'blast', target: first.id }, `${owner}'s ${STRUCTURES[target.type].name.toLowerCase()} is worth the explosives. ${barrier ? 'Blow the ' + STRUCTURES[barrier.type].name.toLowerCase() + ' first.' : 'Blow it open.'}`, `Raid ${owner}`, 'ruthless',
      [{ type: 'wait', minutes: 12 }, ...(barrier ? [{ type: 'blast', target: target.id } as Action, { type: 'wait', minutes: 12 } as Action] : []), { type: 'pick_up' }]);
  }
  // otherwise build up explosives: satchel charges from gunpowder, cloth and metal
  if (!done('workshop')) return null;
  const craft = (item: string, why: string): Decision => d({ type: 'craft', item }, why, 'Prepare explosives for a raid', 'scheming');
  if (has(a, 'gunpowder', 4) && has(a, 'cloth', 2) && has(a, 'metal', 2)) return craft('satchel_charge', `A satchel charge: ${need - charges} more and I can hit ${owner}'s stash.`);
  if (has(a, 'charcoal', 3) && has(a, 'sulfur', 2)) return d({ type: 'craft', item: 'gunpowder', quantity: Math.min(4, Math.floor((a.inventory.charcoal ?? 0) / 3), Math.floor((a.inventory.sulfur ?? 0) / 2)) }, 'Mix gunpowder for charges.', 'Prepare explosives for a raid', 'scheming');
  if (!done('furnace')) return null;
  if (!has(a, 'charcoal', 3) && has(a, 'wood', 3)) return d({ type: 'craft', item: 'charcoal', quantity: 2 }, 'Burn wood into charcoal for gunpowder.', 'Prepare explosives for a raid', 'scheming');
  if (!has(a, 'sulfur', 2) && has(a, 'sulfur_ore', 2) && has(a, 'wood')) return d({ type: 'craft', item: 'sulfur', quantity: Math.min(4, Math.floor((a.inventory.sulfur_ore ?? 0) / 2)) }, 'Smelt sulfur for gunpowder.', 'Prepare explosives for a raid', 'scheming');
  if (!has(a, 'sulfur', 2) && !has(a, 'sulfur_ore', 2) && knows('sulfur_ore') && Object.keys(a.inventory).some((k) => ITEMS[k]?.toolFor?.includes('sulfur_ore') || ITEMS[k]?.gatherMul?.sulfur_ore)) return d({ type: 'gather', resource: 'sulfur_ore', quantity: 8 }, 'Mine sulfur ore: explosives start with sulfur.', 'Prepare explosives for a raid', 'scheming');
  return null;
}
