import type { Rng } from '../../shared/rng';
import type { Inventory } from './types';

type Table = [item: string, chance: number, min: number, max: number][];

/** Items that are never scaled by abundance (one is one). */
const UNIQUE = new Set(['tactical_vest', 'kevlar_helmet', 'night_vision', 'large_backpack', 'backpack', 'scope', 'silencer', 'riot_shield', 'hazmat_suit', 'gas_mask', 'nailgun', 'musket', 'gold_bar', 'blood_bag', 'adrenaline_shot', 'propane_tank', 'pistol', 'riot_vest', 'riot_helmet', 'revolver', 'smg', 'assault_rifle', 'pump_shotgun', 'bolt_rifle', 'rocket_launcher', 'hunting_rifle', 'double_barrel', 'plate_armor', 'heavy_helmet', 'electronics', 'gun_frame', 'demolition_charge', 'binoculars', 'medkit', 'syringe']);

const TABLES: Record<string, Table> = {
  // ---- monument crates (refill every few hours)
  barrel: [['scrap', 0.9, 2, 5], ['low_grade_fuel', 0.4, 2, 5], ['metal', 0.3, 1, 3], ['cloth', 0.3, 1, 3], ['rope', 0.15, 1, 1], ['nails', 0.3, 5, 20], ['pipes', 0.12, 1, 1], ['springs', 0.08, 1, 1], ['duct_tape', 0.15, 1, 1]],
  toolbox: [['scrap', 0.7, 3, 6], ['springs', 0.45, 1, 2], ['gears', 0.45, 1, 2], ['pipes', 0.45, 1, 2], ['sheet_metal', 0.35, 1, 2], ['duct_tape', 0.35, 1, 2], ['metal_pickaxe', 0.1, 1, 1], ['metal_axe', 0.08, 1, 1], ['hammer', 0.15, 1, 1], ['crowbar', 0.12, 1, 1], ['lockpick', 0.08, 1, 1], ['lock', 0.15, 1, 1], ['battery', 0.12, 1, 1]],
  tech: [['electronics', 0.55, 1, 2], ['battery', 0.5, 1, 2], ['lens', 0.4, 1, 2], ['gears', 0.4, 1, 2], ['springs', 0.4, 1, 2], ['scrap', 0.5, 3, 8], ['gun_frame', 0.1, 1, 1], ['binoculars', 0.12, 1, 1], ['flashlight', 0.2, 1, 1], ['scope', 0.08, 1, 1], ['night_vision', 0.04, 1, 1], ['hq_metal', 0.25, 1, 3], ['medkit', 0.15, 1, 1]],
  military: [['bullets', 0.6, 8, 20], ['rifle_rounds', 0.5, 6, 15], ['shells', 0.35, 4, 10], ['hv_pistol_rounds', 0.25, 6, 12], ['explosive_rifle_rounds', 0.12, 4, 10],
    ['pistol', 0.25, 1, 1], ['revolver', 0.2, 1, 1], ['pump_shotgun', 0.12, 1, 1], ['hunting_rifle', 0.12, 1, 1], ['smg', 0.1, 1, 1], ['assault_rifle', 0.06, 1, 1], ['bolt_rifle', 0.04, 1, 1], ['rockets', 0.05, 1, 2],
    ['riot_vest', 0.2, 1, 1], ['kevlar_helmet', 0.15, 1, 1], ['tactical_vest', 0.1, 1, 1], ['plate_armor', 0.05, 1, 1], ['heavy_helmet', 0.06, 1, 1],
    ['satchel_charge', 0.3, 1, 2], ['frag_grenade', 0.25, 1, 2], ['explosive_compound', 0.2, 1, 2], ['demolition_charge', 0.04, 1, 1], ['gunpowder', 0.45, 5, 15],
    ['gun_frame', 0.15, 1, 1], ['electronics', 0.2, 1, 1], ['medkit', 0.3, 1, 1], ['syringe', 0.25, 1, 2], ['silencer', 0.05, 1, 1]],
  supply_drop: [['canned_food', 0.9, 2, 4], ['medkit', 0.5, 1, 2], ['syringe', 0.45, 1, 3], ['bandage', 0.6, 2, 4], ['metal', 0.5, 5, 12], ['hq_metal', 0.45, 3, 8], ['lock', 0.4, 1, 2,],
    ['tactical_vest', 0.12, 1, 1], ['kevlar_helmet', 0.15, 1, 1], ['mre', 0.6, 1, 3], ['scope', 0.12, 1, 1], ['silencer', 0.08, 1, 1], ['large_backpack', 0.12, 1, 1], ['hv_pistol_rounds', 0.25, 6, 12], ['explosive_rifle_rounds', 0.12, 3, 8], ['frag_grenade', 0.15, 1, 2], ['smoke_grenade', 0.2, 1, 2], ['adrenaline_shot', 0.15, 1, 1], ['blood_bag', 0.12, 1, 1], ['night_vision', 0.04, 1, 1], ['battery', 0.3, 1, 2], ['lens', 0.3, 1, 2], ['launcher_grenade', 0.05, 2, 4], ['gold_bar', 0.05, 1, 1],
    ['satchel_charge', 0.3, 1, 2], ['pipe_grenade', 0.3, 1, 2], ['gunpowder', 0.4, 6, 15], ['springs', 0.35, 1, 2], ['gears', 0.3, 1, 2], ['gun_frame', 0.15, 1, 1], ['electronics', 0.2, 1, 1],
    ['revolver', 0.15, 1, 1], ['hunting_rifle', 0.12, 1, 1], ['smg', 0.07, 1, 1], ['assault_rifle', 0.05, 1, 1], ['bolt_rifle', 0.03, 1, 1], ['rocket_launcher', 0.02, 1, 1], ['rockets', 0.04, 1, 2],
    ['bullets', 0.45, 8, 20], ['rifle_rounds', 0.35, 6, 15], ['shells', 0.3, 4, 10], ['riot_vest', 0.12, 1, 1], ['riot_helmet', 0.15, 1, 1], ['plate_armor', 0.05, 1, 1], ['heavy_helmet', 0.06, 1, 1],
    ['binoculars', 0.15, 1, 1], ['winter_coat', 0.15, 1, 1], ['canteen', 0.3, 1, 1]],
  house: [['canned_food', 0.55, 1, 2], ['cloth', 0.5, 1, 3], ['seeds', 0.3, 2, 5], ['knife', 0.12, 1, 1], ['old_coin', 0.35, 2, 10], ['jewelry', 0.08, 1, 1], ['bandage', 0.25, 1, 2], ['canteen', 0.2, 1, 1], ['wood', 0.3, 2, 4], ['torch', 0.15, 1, 1], ['springs', 0.04, 1, 1], ['pipes', 0.06, 1, 1],
    ['crackers', 0.25, 1, 2], ['canned_beans', 0.25, 1, 2], ['chocolate', 0.15, 1, 2], ['soda', 0.2, 1, 2], ['coffee', 0.12, 1, 2], ['pocket_watch', 0.06, 1, 1], ['silver_ring', 0.06, 1, 1], ['sewing_kit', 0.15, 1, 1], ['rope', 0.2, 1, 2], ['duct_tape', 0.2, 1, 2], ['painkillers', 0.12, 1, 2], ['lens', 0.04, 1, 1], ['backpack', 0.04, 1, 1], ['flashlight', 0.05, 1, 1], ['battery', 0.06, 1, 1]],
  hospital: [['medicine', 0.7, 1, 3], ['bandage', 0.85, 2, 5], ['cloth', 0.5, 2, 4], ['canteen', 0.25, 1, 1], ['herbs', 0.2, 2, 4], ['medkit', 0.25, 1, 1], ['syringe', 0.3, 1, 2], ['electronics', 0.05, 1, 1],
    ['painkillers', 0.5, 1, 3], ['antibiotics', 0.3, 1, 2], ['suture_kit', 0.35, 1, 2], ['gas_mask', 0.12, 1, 1], ['hazmat_suit', 0.06, 1, 1], ['blood_bag', 0.12, 1, 1], ['adrenaline_shot', 0.06, 1, 1], ['lens', 0.1, 1, 1], ['battery', 0.1, 1, 1]],
  warehouse: [['canned_food', 0.7, 2, 5], ['cloth', 0.6, 3, 6], ['seeds', 0.5, 3, 8], ['canteen', 0.4, 1, 2], ['hammer', 0.2, 1, 1], ['axe', 0.2, 1, 1], ['fishing_rod', 0.2, 1, 1], ['scrap', 0.3, 2, 4], ['low_grade_fuel', 0.35, 3, 8], ['pipes', 0.25, 1, 2], ['gears', 0.12, 1, 1], ['winter_coat', 0.1, 1, 1],
    ['canned_beans', 0.4, 1, 3], ['canned_fish', 0.35, 1, 3], ['crackers', 0.3, 1, 3], ['rope', 0.45, 2, 4], ['tarp', 0.3, 1, 2], ['nails', 0.35, 10, 40], ['duct_tape', 0.35, 1, 3], ['propane_tank', 0.1, 1, 1], ['sleeping_bag', 0.1, 1, 1], ['backpack', 0.08, 1, 1], ['crowbar', 0.15, 1, 1], ['shovel', 0.15, 1, 1], ['lantern', 0.12, 1, 1], ['water_jug', 0.15, 1, 1]],
  factory: [['scrap', 0.8, 3, 6], ['metal', 0.4, 1, 3], ['hammer', 0.35, 1, 1], ['pickaxe', 0.35, 1, 1], ['axe', 0.25, 1, 1], ['bullets', 0.15, 3, 8], ['pistol', 0.05, 1, 1], ['riot_vest', 0.06, 1, 1], ['lock', 0.2, 1, 1], ['satchel_charge', 0.08, 1, 1], ['pipes', 0.5, 1, 3], ['gears', 0.35, 1, 2], ['springs', 0.3, 1, 2], ['metal_pickaxe', 0.12, 1, 1], ['metal_axe', 0.1, 1, 1], ['low_grade_fuel', 0.3, 2, 6], ['electronics', 0.08, 1, 1], ['gun_frame', 0.04, 1, 1], ['metal_helmet', 0.1, 1, 1],
    ['nails', 0.5, 20, 60], ['sheet_metal', 0.35, 1, 3], ['propane_tank', 0.15, 1, 1], ['battery', 0.15, 1, 2], ['duct_tape', 0.3, 1, 2], ['sledgehammer', 0.12, 1, 1], ['crowbar', 0.2, 1, 1], ['nailgun', 0.06, 1, 1], ['gas_mask', 0.08, 1, 1], ['lens', 0.08, 1, 1]],
  police: [['bullets', 0.5, 4, 12], ['pistol', 0.22, 1, 1], ['revolver', 0.1, 1, 1], ['shells', 0.3, 3, 8], ['pump_shotgun', 0.03, 1, 1], ['smg', 0.02, 1, 1], ['riot_vest', 0.25, 1, 1], ['riot_helmet', 0.3, 1, 1], ['bandage', 0.5, 1, 3], ['knife', 0.3, 1, 1], ['canned_food', 0.3, 1, 2], ['old_coin', 0.3, 3, 12], ['lock', 0.3, 1, 1], ['binoculars', 0.12, 1, 1], ['electronics', 0.06, 1, 1], ['springs', 0.2, 1, 1],
    ['kevlar_helmet', 0.08, 1, 1], ['tactical_vest', 0.05, 1, 1], ['riot_shield', 0.12, 1, 1], ['hv_pistol_rounds', 0.25, 4, 10], ['slug_shells', 0.2, 2, 6], ['smoke_grenade', 0.12, 1, 1], ['flashlight', 0.3, 1, 1], ['lockpick', 0.08, 1, 1], ['scope', 0.05, 1, 1], ['painkillers', 0.25, 1, 2], ['energy_bar', 0.3, 1, 3], ['coffee', 0.3, 1, 2]],
  farmstead: [['seeds', 0.8, 4, 10], ['wheat', 0.5, 3, 8], ['hoe', 0.35, 1, 1], ['canteen', 0.3, 1, 1], ['canned_food', 0.3, 1, 2], ['cloth', 0.3, 1, 2], ['hunting_rifle', 0.04, 1, 1], ['rifle_rounds', 0.1, 3, 6], ['dried_meat', 0.3, 1, 3], ['animal_fat', 0.3, 2, 4], ['bone', 0.3, 2, 5],
    ['pitchfork', 0.3, 1, 1], ['shovel', 0.25, 1, 1], ['rope', 0.4, 1, 3], ['bone_sickle', 0.15, 1, 1], ['metal_sickle', 0.12, 1, 1], ['fishing_net', 0.1, 1, 1], ['gourd', 0.25, 1, 1], ['musket', 0.03, 1, 1], ['coffee', 0.15, 1, 1], ['tarp', 0.2, 1, 1]],
  store: [['canned_food', 0.75, 2, 4], ['canteen', 0.4, 1, 2], ['fishing_rod', 0.3, 1, 1], ['knife', 0.25, 1, 1], ['bandage', 0.4, 1, 3], ['old_coin', 0.5, 5, 20], ['jewelry', 0.15, 1, 2], ['seeds', 0.4, 2, 5], ['torch', 0.3, 1, 2], ['low_grade_fuel', 0.25, 2, 5], ['binoculars', 0.06, 1, 1], ['winter_coat', 0.12, 1, 1],
    ['chocolate', 0.45, 1, 3], ['energy_bar', 0.35, 1, 3], ['soda', 0.45, 1, 3], ['coffee', 0.35, 1, 2], ['crackers', 0.4, 1, 3], ['canned_beans', 0.35, 1, 2], ['canned_fish', 0.3, 1, 2], ['painkillers', 0.2, 1, 2], ['flashlight', 0.15, 1, 1], ['battery', 0.25, 1, 2], ['backpack', 0.1, 1, 1], ['sleeping_bag', 0.08, 1, 1], ['pocket_watch', 0.08, 1, 1], ['silver_ring', 0.1, 1, 2], ['gold_bar', 0.01, 1, 1], ['spyglass', 0.06, 1, 1]],
};

export function lootFor(kind: string, rng: Rng, abundance: number): Inventory {
  const inv: Inventory = {};
  const table = TABLES[kind] ?? TABLES.house;
  const scale = Math.min(1.6, Math.max(0.3, abundance));
  for (const [item, chance, min, max] of table) {
    if (rng.chance(Math.min(0.97, chance * scale))) {
      const q = Math.max(1, Math.round(rng.int(min, max) * (UNIQUE.has(item) ? 1 : scale)));
      inv[item] = (inv[item] ?? 0) + q;
    }
  }
  return inv;
}
