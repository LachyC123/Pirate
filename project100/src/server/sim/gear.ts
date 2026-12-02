import { ITEMS, STATION_RANK, type Station } from '../../shared/catalog';
import type { Agent, Structure } from './types';

/** Structure types that satisfy each crafting station (higher workbenches cover lower ones). */
export const STATION_TYPES: Record<Station, string[]> = {
  none: [],
  campfire: ['campfire'],
  furnace: ['furnace'],
  workshop: ['workshop', 'advanced_workshop', 'engineering_bench'],
  advanced: ['advanced_workshop', 'engineering_bench'],
  engineering: ['engineering_bench'],
  recycler: ['recycler'],
};
const BENCH_RANK: Record<string, number> = { workshop: 1, advanced_workshop: 2, engineering_bench: 3 };

export function stationSatisfied(s: Structure, station: Station): boolean {
  if (station === 'none') return true;
  if (station === 'campfire' || station === 'furnace' || station === 'recycler') return s.type === station;
  return (BENCH_RANK[s.type] ?? 0) >= STATION_RANK[station];
}

export const STATION_LABEL: Record<Station, string> = {
  none: 'no station', campfire: 'lit campfire', furnace: 'furnace', workshop: 'workshop (or better workbench)',
  advanced: 'advanced workshop (or engineering bench)', engineering: 'engineering bench', recycler: 'recycler (found at scrapyards and radio stations)',
};

/** Combined damage reduction from body and head armour (multiplicative). */
export function armorOf(a: Agent): number {
  const b = a.equipped.armor && a.inventory[a.equipped.armor] ? ITEMS[a.equipped.armor]?.armor ?? 0 : 0;
  const h = a.equipped.head && a.inventory[a.equipped.head] ? ITEMS[a.equipped.head]?.armor ?? 0 : 0;
  const g = bestOf(a, 'guard').v;
  return 1 - (1 - b) * (1 - h) * (1 - g);
}

/** 0..0.85 protection from cold from worn clothing. */
export function warmthOf(a: Agent): number {
  let w = 0;
  for (const id of [a.equipped.armor, a.equipped.head]) if (id && a.inventory[id]) w += ITEMS[id]?.warmth ?? (ITEMS[id]?.armor ? 0.1 : 0);
  return Math.min(0.85, w);
}

/** Movement multiplier from heavy armour. */
export function slowOf(a: Agent): number {
  let m = 1;
  for (const id of [a.equipped.armor, a.equipped.head, a.equipped.weapon]) if (id && a.inventory[id]) m *= ITEMS[id]?.slow ?? 1;
  const sh = bestOf(a, 'guard').id;
  if (sh) m *= ITEMS[sh].slow ?? 1;
  return m;
}

/** Best gathering multiplier from any carried tool, and that tool's id. */
export function bestGatherTool(a: Agent, resource: string): { mul: number; tool: string | null } {
  let best = 1, tool: string | null = null;
  for (const [id, n] of Object.entries(a.inventory)) {
    if (!n) continue;
    const m = ITEMS[id]?.gatherMul?.[resource];
    if (m && m > best) { best = m; tool = id; }
  }
  // any listed tool counts (multiplier 1 = "can mine it")
  if (!tool) for (const [id, n] of Object.entries(a.inventory)) if (n && ITEMS[id]?.gatherMul?.[resource]) { tool = id; break; }
  return { mul: best, tool };
}

/** True if the agent carries something able to work a node needing `needs` (e.g. 'pickaxe', 'metal_pickaxe'). */
export function hasToolFor(a: Agent, resource: string, needs: string | undefined): boolean {
  if (!needs) return true;
  const req = ITEMS[needs]?.tier ?? 0;
  for (const [id, n] of Object.entries(a.inventory)) {
    if (!n) continue;
    const d = ITEMS[id];
    if (d?.gatherMul?.[resource] && (d.tier ?? 0) >= req) return true;
  }
  return false;
}

export function visionBonus(a: Agent): number {
  let v = 0;
  for (const [id, n] of Object.entries(a.inventory)) if (n && ITEMS[id]?.vision) v = Math.max(v, ITEMS[id].vision!);
  return v;
}

export function carriesLight(a: Agent): boolean {
  return Object.entries(a.inventory).some(([id, n]) => n && ITEMS[id]?.light);
}

/** Picks the strongest usable weapon in the inventory (has ammo if it needs it). */
export function bestWeapon(a: Agent): string | null {
  let best: string | null = null, score = 0;
  for (const [id, n] of Object.entries(a.inventory)) {
    const d = ITEMS[id];
    if (!n || !d || (!d.damage && !d.explosive) || d.throwable || d.category !== 'weapon' && d.category !== 'tool') continue;
    if (d.ammo && !ammoCount(a, d.ammo)) continue;
    if (!d.ammo && d.explosive) continue; // planted charges are not wielded
    const s = (d.damage || (d.explosive?.agent ?? 0) * 0.6) / (d.cooldown ?? ((d.range ?? 1) > 3 ? 3 : 2)) * ((d.range ?? 1) > 3 ? 1.3 : 1) * (1 + (d.pierce ?? 0) * 0.5);
    if (s > score) { score = s; best = id; }
  }
  return best;
}

export function bestArmor(a: Agent, slot: 'body' | 'head'): string | null {
  let best: string | null = null, score = 0;
  for (const [id, n] of Object.entries(a.inventory)) {
    const d = ITEMS[id];
    if (!n || !d || d.category !== 'armor' || (d.slot ?? 'body') !== slot) continue;
    const s = (d.armor ?? 0) + (d.warmth ?? 0) * 0.3;
    if (s > score) { score = s; best = id; }
  }
  return best;
}

/** Equips the best weapon/armour if the agent has nothing in that slot. */
export function autoEquip(a: Agent) {
  if (!a.equipped.weapon || !a.inventory[a.equipped.weapon]) a.equipped.weapon = bestWeapon(a);
  if (!a.equipped.armor || !a.inventory[a.equipped.armor]) a.equipped.armor = bestArmor(a, 'body');
  if (!a.equipped.head || !a.inventory[a.equipped.head]) a.equipped.head = bestArmor(a, 'head');
}

// ------------------------------------------------------------------ expansion II helpers

/** The ammunition family a weapon uses ('arrows', 'bullets', 'shells', 'rifle_rounds', 'stone', ...). */
export function ammoFamilyOf(item: string): string { return ITEMS[item]?.ammoFamily ?? item; }

/** All carried ammunition of a family, best first (damage × armour piercing). */
export function ammoOptions(a: Agent, family: string): string[] {
  return Object.entries(a.inventory).filter(([id, n]) => n > 0 && ITEMS[id] && (id === family || ITEMS[id].ammoFamily === family))
    .map(([id]) => id).sort((p, q) => score(q) - score(p));
  function score(id: string) { const d = ITEMS[id]; return (d.ammoMul ?? 1) * (1 + (d.pierce ?? 0)) + (d.incendiary ? 0.05 : 0); }
}
export function ammoCount(a: Agent, family: string): number {
  return ammoOptions(a, family).reduce((s, id) => s + (a.inventory[id] ?? 0), 0);
}

export function carryCapacity(a: Agent, base: number): number {
  let bonus = 0;
  for (const [id, n] of Object.entries(a.inventory)) if (n && ITEMS[id]?.carryBonus) bonus = Math.max(bonus, ITEMS[id].carryBonus!);
  return base + bonus;
}

export function waterCapacity(a: Agent): number {
  let cap = 0;
  for (const [id, n] of Object.entries(a.inventory)) if (n && ITEMS[id]?.waterCap) cap += ITEMS[id].waterCap! * n;
  return cap;
}

export function bestOf(a: Agent, field: 'breakMul' | 'lockMul' | 'fishMul' | 'guard' | 'bedroll'): { v: number; id: string | null } {
  let v = 0, id: string | null = null;
  for (const [k, n] of Object.entries(a.inventory)) { const x = n ? (ITEMS[k]?.[field] as number | undefined) : undefined; if (x && x > v) { v = x; id = k; } }
  return { v, id };
}

/** Attachment effects for the equipped ranged weapon. */
export function weaponMods(a: Agent): { range: number; hit: number; quiet: boolean } {
  const m = { range: 1, hit: 0, quiet: false };
  for (const [k, n] of Object.entries(a.inventory)) {
    const mod = n ? ITEMS[k]?.mod : undefined;
    if (!mod) continue;
    if (mod.range) m.range = Math.max(m.range, mod.range);
    if (mod.hit) m.hit += mod.hit;
    if (mod.quiet) m.quiet = true;
  }
  return m;
}

export function illnessResistOf(a: Agent): number {
  let r = 0;
  for (const id of [a.equipped.armor, a.equipped.head]) if (id && a.inventory[id]) r = 1 - (1 - r) * (1 - (ITEMS[id]?.illnessResist ?? 0));
  return r;
}

export function stealthOf(a: Agent): number {
  const id = a.equipped.armor;
  return id && a.inventory[id] ? ITEMS[id]?.stealth ?? 1 : 1;
}

export function hasNightVision(a: Agent): boolean {
  const id = a.equipped.head;
  return !!(id && a.inventory[id] && ITEMS[id]?.nightVision);
}
