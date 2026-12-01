import type { Rng } from '../../shared/rng';
import type { Inventory } from './types';

type Table = [item: string, chance: number, min: number, max: number][];

const TABLES: Record<string, Table> = {
  supply_drop: [['canned_food', 0.9, 2, 4], ['medicine', 0.7, 1, 3], ['bandage', 0.8, 2, 4], ['metal', 0.6, 2, 5], ['lock', 0.5, 1, 2], ['satchel_charge', 0.35, 1, 2],
    ['bow', 0.3, 1, 1], ['arrows', 0.5, 6, 12], ['sword', 0.15, 1, 1], ['pistol', 0.15, 1, 1], ['bullets', 0.45, 4, 10], ['riot_vest', 0.15, 1, 1], ['canteen', 0.4, 1, 1], ['seeds', 0.4, 3, 6]],
  house: [['canned_food', 0.55, 1, 2], ['cloth', 0.5, 1, 3], ['seeds', 0.3, 2, 5], ['knife', 0.12, 1, 1], ['old_coin', 0.35, 2, 10], ['jewelry', 0.08, 1, 1], ['bandage', 0.25, 1, 2], ['canteen', 0.2, 1, 1], ['wood', 0.3, 2, 4]],
  hospital: [['medicine', 0.7, 1, 3], ['bandage', 0.85, 2, 5], ['cloth', 0.5, 2, 4], ['canteen', 0.25, 1, 1], ['herbs', 0.2, 2, 4]],
  warehouse: [['canned_food', 0.7, 2, 5], ['cloth', 0.6, 3, 6], ['seeds', 0.5, 3, 8], ['canteen', 0.4, 1, 2], ['hammer', 0.2, 1, 1], ['axe', 0.2, 1, 1], ['fishing_rod', 0.2, 1, 1], ['scrap', 0.3, 2, 4]],
  factory: [['scrap', 0.8, 3, 6], ['metal', 0.4, 1, 3], ['hammer', 0.35, 1, 1], ['pickaxe', 0.35, 1, 1], ['axe', 0.25, 1, 1], ['bullets', 0.15, 3, 8], ['pistol', 0.05, 1, 1], ['riot_vest', 0.06, 1, 1], ['lock', 0.2, 1, 1], ['satchel_charge', 0.08, 1, 1]],
  police: [['bullets', 0.5, 4, 12], ['pistol', 0.22, 1, 1], ['riot_vest', 0.25, 1, 1], ['bandage', 0.5, 1, 3], ['knife', 0.3, 1, 1], ['canned_food', 0.3, 1, 2], ['old_coin', 0.3, 3, 12], ['lock', 0.3, 1, 1]],
  farmstead: [['seeds', 0.8, 4, 10], ['wheat', 0.5, 3, 8], ['hoe', 0.35, 1, 1], ['canteen', 0.3, 1, 1], ['canned_food', 0.3, 1, 2], ['cloth', 0.3, 1, 2]],
  store: [['canned_food', 0.75, 2, 4], ['canteen', 0.4, 1, 2], ['fishing_rod', 0.3, 1, 1], ['knife', 0.25, 1, 1], ['bandage', 0.4, 1, 3], ['old_coin', 0.5, 5, 20], ['jewelry', 0.15, 1, 2], ['seeds', 0.4, 2, 5]],
};

export function lootFor(kind: string, rng: Rng, abundance: number): Inventory {
  const inv: Inventory = {};
  const table = TABLES[kind] ?? TABLES.house;
  const scale = Math.min(1.6, Math.max(0.3, abundance));
  for (const [item, chance, min, max] of table) {
    if (rng.chance(Math.min(0.97, chance * scale))) {
      const q = Math.max(1, Math.round(rng.int(min, max) * (item === 'pistol' || item === 'riot_vest' ? 1 : scale)));
      inv[item] = (inv[item] ?? 0) + q;
    }
  }
  return inv;
}
