/**
 * Static world catalogue: terrain, items, recipes, structures, animals.
 * Shared by server (authoritative rules) and client (rendering + labels).
 */

export const TILE_PX = 16;
export const MINUTES_PER_DAY = 1440;
/** Tick 0 is Day 1, 06:00. One tick is one in-world minute. */
export const START_MINUTE = 360;

export enum T {
  DEEP_WATER = 0,
  WATER = 1,
  SHALLOW = 2,
  SAND = 3,
  GRASS = 4,
  FOREST = 5,
  DIRT = 6,
  ROCK = 7,
  MOUNTAIN = 8,
  ROAD = 9,
  FLOOR = 10,
  FARMLAND = 11,
  BRIDGE = 12,
  RUIN_WALL = 13,
}

export const TERRAIN_NAMES: Record<number, string> = {
  [T.DEEP_WATER]: 'deep water', [T.WATER]: 'water', [T.SHALLOW]: 'shallow water', [T.SAND]: 'sand',
  [T.GRASS]: 'grassland', [T.FOREST]: 'forest floor', [T.DIRT]: 'dirt', [T.ROCK]: 'rocky hills',
  [T.MOUNTAIN]: 'mountain cliffs', [T.ROAD]: 'old road', [T.FLOOR]: 'building floor', [T.FARMLAND]: 'farmland',
  [T.BRIDGE]: 'bridge', [T.RUIN_WALL]: 'ruined wall',
};

/** Movement cost multiplier; Infinity = impassable. */
export const TERRAIN_COST: Record<number, number> = {
  [T.DEEP_WATER]: Infinity, [T.WATER]: Infinity, [T.SHALLOW]: 2.6, [T.SAND]: 1.2, [T.GRASS]: 1,
  [T.FOREST]: 1.25, [T.DIRT]: 1, [T.ROCK]: 1.5, [T.MOUNTAIN]: Infinity, [T.ROAD]: 0.75,
  [T.FLOOR]: 1, [T.FARMLAND]: 1.1, [T.BRIDGE]: 0.8, [T.RUIN_WALL]: Infinity,
};

export function isWaterTile(t: number): boolean {
  return t === T.DEEP_WATER || t === T.WATER || t === T.SHALLOW;
}
export function isBuildableTile(t: number): boolean {
  return t === T.GRASS || t === T.FOREST || t === T.DIRT || t === T.SAND || t === T.FARMLAND || t === T.ROCK || t === T.ROAD || t === T.FLOOR;
}

// ---------------------------------------------------------------- items

export type ItemCategory = 'food' | 'drink' | 'material' | 'medical' | 'tool' | 'weapon' | 'ammo' | 'armor' | 'valuable' | 'seed';

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  weight: number;
  /** Nominal exchange value used only for wealth statistics, never shown to agents as a price. */
  value: number;
  satiety?: number;
  hydration?: number;
  /** Chance of food poisoning when eaten. */
  illnessChance?: number;
  heal?: number;
  stopsBleeding?: boolean;
  curesIllness?: boolean;
  damage?: number;
  range?: number;
  ammo?: string;
  armor?: number;
  toolFor?: string[];
  desc: string;
}

const I = (d: ItemDef) => d;
export const ITEMS: Record<string, ItemDef> = Object.fromEntries([
  I({ id: 'berries', name: 'Berries', category: 'food', weight: 0.2, value: 1, satiety: 8, desc: 'Wild berries. Light, quick to eat.' }),
  I({ id: 'raw_meat', name: 'Raw meat', category: 'food', weight: 1, value: 3, satiety: 14, illnessChance: 0.3, desc: 'Fresh game. Risky to eat uncooked.' }),
  I({ id: 'cooked_meat', name: 'Cooked meat', category: 'food', weight: 0.8, value: 6, satiety: 34, desc: 'Roasted over a fire. Filling.' }),
  I({ id: 'raw_fish', name: 'Raw fish', category: 'food', weight: 0.6, value: 2, satiety: 10, illnessChance: 0.2, desc: 'Freshly caught fish.' }),
  I({ id: 'cooked_fish', name: 'Cooked fish', category: 'food', weight: 0.5, value: 5, satiety: 26, desc: 'Grilled fish.' }),
  I({ id: 'wheat', name: 'Wheat', category: 'food', weight: 0.3, value: 1, satiety: 3, desc: 'Grain. Better baked into bread.' }),
  I({ id: 'bread', name: 'Bread', category: 'food', weight: 0.5, value: 6, satiety: 30, desc: 'Flatbread baked from wheat.' }),
  I({ id: 'vegetables', name: 'Vegetables', category: 'food', weight: 0.5, value: 3, satiety: 15, desc: 'Grown on a farm plot.' }),
  I({ id: 'stew', name: 'Stew', category: 'food', weight: 1, value: 10, satiety: 50, hydration: 15, desc: 'Vegetables and meat cooked together.' }),
  I({ id: 'canned_food', name: 'Canned food', category: 'food', weight: 0.6, value: 8, satiety: 38, desc: 'Pre-collapse tins. Never spoils.' }),
  I({ id: 'water', name: 'Water (canteen fill)', category: 'drink', weight: 0.5, value: 2, hydration: 35, desc: 'One drink of water carried in a canteen.' }),
  I({ id: 'wood', name: 'Wood', category: 'material', weight: 1, value: 1, desc: 'Logs and branches.' }),
  I({ id: 'stone', name: 'Stone', category: 'material', weight: 1.5, value: 1, desc: 'Building stone.' }),
  I({ id: 'metal', name: 'Metal', category: 'material', weight: 1.5, value: 5, desc: 'Smelted ore or salvaged scrap.' }),
  I({ id: 'scrap', name: 'Scrap', category: 'material', weight: 1, value: 2, desc: 'Salvage. A workshop turns it into metal.' }),
  I({ id: 'cloth', name: 'Cloth', category: 'material', weight: 0.3, value: 2, desc: 'Fabric for bandages, tents and clothing.' }),
  I({ id: 'leather', name: 'Leather', category: 'material', weight: 0.6, value: 3, desc: 'Hide from hunted animals.' }),
  I({ id: 'herbs', name: 'Medicinal herbs', category: 'medical', weight: 0.1, value: 2, heal: 2, desc: 'Can be prepared into medicine.' }),
  I({ id: 'seeds', name: 'Seeds', category: 'seed', weight: 0.1, value: 2, desc: 'Plant on a farm plot.' }),
  I({ id: 'bandage', name: 'Bandage', category: 'medical', weight: 0.1, value: 4, heal: 8, stopsBleeding: true, desc: 'Stops bleeding.' }),
  I({ id: 'medicine', name: 'Medicine', category: 'medical', weight: 0.1, value: 12, heal: 20, curesIllness: true, desc: 'Cures illness and speeds healing.' }),
  I({ id: 'canteen', name: 'Canteen', category: 'tool', weight: 0.4, value: 4, desc: 'Lets you carry up to 4 drinks of water.' }),
  I({ id: 'axe', name: 'Axe', category: 'tool', weight: 2, value: 8, damage: 10, range: 1.3, toolFor: ['wood'], desc: 'Doubles wood gathering. Usable as a weapon.' }),
  I({ id: 'pickaxe', name: 'Pickaxe', category: 'tool', weight: 2.5, value: 8, damage: 9, range: 1.3, toolFor: ['stone', 'metal'], desc: 'Needed to mine ore; doubles stone gathering.' }),
  I({ id: 'fishing_rod', name: 'Fishing rod', category: 'tool', weight: 1, value: 5, toolFor: ['fish'], desc: 'Greatly improves fishing.' }),
  I({ id: 'hammer', name: 'Hammer', category: 'tool', weight: 1.5, value: 6, damage: 7, range: 1.2, toolFor: ['build'], desc: 'Speeds up construction.' }),
  I({ id: 'hoe', name: 'Hoe', category: 'tool', weight: 1.5, value: 5, toolFor: ['farm'], desc: 'Improves harvests.' }),
  I({ id: 'knife', name: 'Knife', category: 'weapon', weight: 0.4, value: 6, damage: 8, range: 1.2, toolFor: ['hunt'], desc: 'Butchering and close combat.' }),
  I({ id: 'club', name: 'Club', category: 'weapon', weight: 1.5, value: 2, damage: 8, range: 1.3, desc: 'A heavy stick.' }),
  I({ id: 'spear', name: 'Spear', category: 'weapon', weight: 1.5, value: 5, damage: 12, range: 1.8, toolFor: ['hunt', 'fish'], desc: 'Reach weapon, also used for hunting.' }),
  I({ id: 'sword', name: 'Sword', category: 'weapon', weight: 2, value: 18, damage: 17, range: 1.4, desc: 'Forged metal blade.' }),
  I({ id: 'bow', name: 'Bow', category: 'weapon', weight: 1, value: 10, damage: 12, range: 7, ammo: 'arrows', toolFor: ['hunt'], desc: 'Ranged weapon. Needs arrows.' }),
  I({ id: 'arrows', name: 'Arrows', category: 'ammo', weight: 0.05, value: 1, desc: 'Ammunition for a bow.' }),
  I({ id: 'pistol', name: 'Pistol', category: 'weapon', weight: 1.2, value: 40, damage: 32, range: 9, ammo: 'bullets', desc: 'A rare pre-collapse firearm.' }),
  I({ id: 'bullets', name: 'Bullets', category: 'ammo', weight: 0.02, value: 4, desc: 'Pistol ammunition. Cannot be manufactured.' }),
  I({ id: 'leather_armor', name: 'Leather armour', category: 'armor', weight: 3, value: 12, armor: 0.2, desc: 'Reduces damage taken by 20%.' }),
  I({ id: 'riot_vest', name: 'Riot vest', category: 'armor', weight: 4, value: 30, armor: 0.35, desc: 'Reduces damage taken by 35%.' }),
  I({ id: 'old_coin', name: 'Old coin', category: 'valuable', weight: 0.01, value: 5, desc: 'Pre-collapse currency. Worth whatever people agree it is worth.' }),
  I({ id: 'jewelry', name: 'Jewellery', category: 'valuable', weight: 0.05, value: 15, desc: 'Gold and gems. No practical use.' }),
  I({ id: 'lock', name: 'Lock', category: 'tool', weight: 0.5, value: 10, desc: 'Fit to your storage or house (action "lock"). Others must break it to get in.' }),
  I({ id: 'satchel_charge', name: 'Satchel charge', category: 'weapon', weight: 2, value: 25, desc: 'Explosive (action "blast"). Wrecks walls, doors and storage; injures anyone close by.' }),
].map((d) => [d.id, d]));

export const ITEM_IDS = Object.keys(ITEMS);

/** Building tiers. Upgrading multiplies durability; locks get tougher with the tier. */
export const TIERS = [
  { id: 0, name: 'wood', hpMul: 1, lockHp: 60 },
  { id: 1, name: 'stone', hpMul: 2.5, lockHp: 140 },
  { id: 2, name: 'metal', hpMul: 5, lockHp: 300 },
] as const;
export const UPGRADABLE = new Set(['house', 'storehouse', 'storage_chest', 'wall', 'gate', 'watchtower', 'workshop', 'shelter', 'fence']);
export const LOCKABLE = new Set(['house', 'storehouse', 'storage_chest', 'gate']);
/** Materials to raise a structure to the given tier (scaled by footprint). */
export function upgradeCost(w: number, h: number, toTier: number): Record<string, number> {
  const area = w * h;
  return toTier === 1 ? { stone: 3 * area + 3 } : { metal: Math.ceil(1.5 * area) + 1, stone: area };
}

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
export function seasonAt(tick: number, lengthDays: number): { season: Season; dayOfSeason: number; daysLeft: number; index: number } {
  const day = Math.floor((tick + START_MINUTE) / MINUTES_PER_DAY);
  const idx = Math.floor(day / lengthDays);
  return { season: SEASONS[idx % 4], dayOfSeason: (day % lengthDays) + 1, daysLeft: lengthDays - (day % lengthDays), index: idx };
}

export interface Recipe {
  output: string;
  qty: number;
  inputs: Record<string, number>;
  station: 'none' | 'campfire' | 'workshop';
  minutes: number;
  skill: 'crafting' | 'cooking' | 'medicine';
}

export const RECIPES: Record<string, Recipe> = {
  cooked_meat: { output: 'cooked_meat', qty: 1, inputs: { raw_meat: 1 }, station: 'campfire', minutes: 8, skill: 'cooking' },
  cooked_fish: { output: 'cooked_fish', qty: 1, inputs: { raw_fish: 1 }, station: 'campfire', minutes: 6, skill: 'cooking' },
  bread: { output: 'bread', qty: 1, inputs: { wheat: 3 }, station: 'campfire', minutes: 12, skill: 'cooking' },
  stew: { output: 'stew', qty: 1, inputs: { vegetables: 2, raw_meat: 1 }, station: 'campfire', minutes: 20, skill: 'cooking' },
  medicine: { output: 'medicine', qty: 1, inputs: { herbs: 4 }, station: 'campfire', minutes: 20, skill: 'medicine' },
  bandage: { output: 'bandage', qty: 2, inputs: { cloth: 1 }, station: 'none', minutes: 5, skill: 'medicine' },
  club: { output: 'club', qty: 1, inputs: { wood: 2 }, station: 'none', minutes: 10, skill: 'crafting' },
  spear: { output: 'spear', qty: 1, inputs: { wood: 2, stone: 1 }, station: 'none', minutes: 20, skill: 'crafting' },
  axe: { output: 'axe', qty: 1, inputs: { wood: 2, stone: 2 }, station: 'none', minutes: 25, skill: 'crafting' },
  pickaxe: { output: 'pickaxe', qty: 1, inputs: { wood: 2, stone: 3 }, station: 'none', minutes: 30, skill: 'crafting' },
  fishing_rod: { output: 'fishing_rod', qty: 1, inputs: { wood: 2, cloth: 1 }, station: 'none', minutes: 15, skill: 'crafting' },
  bow: { output: 'bow', qty: 1, inputs: { wood: 3, cloth: 1 }, station: 'none', minutes: 40, skill: 'crafting' },
  arrows: { output: 'arrows', qty: 6, inputs: { wood: 1, stone: 1 }, station: 'none', minutes: 15, skill: 'crafting' },
  canteen: { output: 'canteen', qty: 1, inputs: { leather: 2 }, station: 'none', minutes: 20, skill: 'crafting' },
  leather_armor: { output: 'leather_armor', qty: 1, inputs: { leather: 5, cloth: 2 }, station: 'workshop', minutes: 90, skill: 'crafting' },
  hammer: { output: 'hammer', qty: 1, inputs: { wood: 1, metal: 1 }, station: 'workshop', minutes: 30, skill: 'crafting' },
  hoe: { output: 'hoe', qty: 1, inputs: { wood: 2, metal: 1 }, station: 'workshop', minutes: 30, skill: 'crafting' },
  knife: { output: 'knife', qty: 1, inputs: { metal: 1, wood: 1 }, station: 'workshop', minutes: 30, skill: 'crafting' },
  sword: { output: 'sword', qty: 1, inputs: { metal: 4, wood: 1, leather: 1 }, station: 'workshop', minutes: 120, skill: 'crafting' },
  metal: { output: 'metal', qty: 1, inputs: { scrap: 2 }, station: 'workshop', minutes: 20, skill: 'crafting' },
  cloth: { output: 'cloth', qty: 1, inputs: { leather: 1 }, station: 'workshop', minutes: 20, skill: 'crafting' },
  lock: { output: 'lock', qty: 1, inputs: { metal: 2 }, station: 'workshop', minutes: 25, skill: 'crafting' },
  satchel_charge: { output: 'satchel_charge', qty: 1, inputs: { scrap: 4, cloth: 2, metal: 1 }, station: 'workshop', minutes: 45, skill: 'crafting' },
};

// ---------------------------------------------------------------- structures

export interface StructureDef {
  id: string;
  name: string;
  w: number;
  h: number;
  blocks: boolean;
  materials: Record<string, number>;
  labor: number;
  hp: number;
  storage?: number;
  shelter?: number;
  desc: string;
}

const S = (d: StructureDef) => d;
export const STRUCTURES: Record<string, StructureDef> = Object.fromEntries([
  S({ id: 'campfire', name: 'Campfire', w: 1, h: 1, blocks: false, materials: { wood: 3, stone: 2 }, labor: 10, hp: 40, desc: 'Cooking, warmth and light at night. Burns for about a day; add wood to keep it lit.' }),
  S({ id: 'tent', name: 'Tent', w: 1, h: 1, blocks: false, materials: { wood: 3, cloth: 3 }, labor: 40, hp: 60, shelter: 1.3, desc: 'Sleep shelter for one. Protects from cold and rain.' }),
  S({ id: 'shelter', name: 'Lean-to shelter', w: 2, h: 1, blocks: false, materials: { wood: 8 }, labor: 50, hp: 80, shelter: 1.2, desc: 'Simple shelter for two.' }),
  S({ id: 'house', name: 'House', w: 3, h: 3, blocks: true, materials: { wood: 30, stone: 10 }, labor: 400, hp: 500, shelter: 1.6, storage: 40, desc: 'Sturdy home for up to four sleepers, with a small store.' }),
  S({ id: 'storage_chest', name: 'Storage chest', w: 1, h: 1, blocks: true, materials: { wood: 6 }, labor: 25, hp: 80, storage: 60, desc: 'Holds 60 weight of items.' }),
  S({ id: 'storehouse', name: 'Storehouse', w: 2, h: 2, blocks: true, materials: { wood: 20, stone: 6 }, labor: 200, hp: 350, storage: 300, desc: 'Holds 300 weight of items.' }),
  S({ id: 'farm_plot', name: 'Farm plot', w: 3, h: 3, blocks: false, materials: { wood: 2 }, labor: 60, hp: 30, desc: 'Plant seeds; vegetables grow over about two days. Harvest yields food and seeds.' }),
  S({ id: 'workshop', name: 'Workshop', w: 3, h: 2, blocks: true, materials: { wood: 20, stone: 10, metal: 4 }, labor: 300, hp: 400, desc: 'Required to craft metal goods, armour and to process scrap.' }),
  S({ id: 'well', name: 'Well', w: 1, h: 1, blocks: true, materials: { stone: 15, wood: 4 }, labor: 200, hp: 300, desc: 'A reliable water source anywhere.' }),
  S({ id: 'fence', name: 'Fence', w: 1, h: 1, blocks: true, materials: { wood: 2 }, labor: 8, hp: 60, desc: 'Cheap barrier segment.' }),
  S({ id: 'wall', name: 'Stone wall', w: 1, h: 1, blocks: true, materials: { stone: 4, wood: 1 }, labor: 25, hp: 260, desc: 'Strong barrier segment.' }),
  S({ id: 'gate', name: 'Gate', w: 1, h: 1, blocks: true, materials: { wood: 5, metal: 1 }, labor: 30, hp: 160, desc: 'Barrier that the owner, their group and allied groups can pass through.' }),
  S({ id: 'watchtower', name: 'Watchtower', w: 2, h: 2, blocks: true, materials: { wood: 16, stone: 4 }, labor: 150, hp: 300, desc: 'A guard posted here sees much further and shoots further.' }),
  S({ id: 'medical_tent', name: 'Medical tent', w: 2, h: 2, blocks: false, materials: { cloth: 6, wood: 6 }, labor: 80, hp: 80, shelter: 1.2, desc: 'Treatment here is twice as effective; resting here heals faster.' }),
  S({ id: 'meeting_area', name: 'Meeting circle', w: 3, h: 3, blocks: false, materials: { wood: 8, stone: 6 }, labor: 80, hp: 120, desc: 'A place to gather. Speech here carries to everyone in the circle.' }),
  S({ id: 'grave', name: 'Grave', w: 1, h: 1, blocks: false, materials: { stone: 2 }, labor: 15, hp: 60, desc: 'A marked grave or memorial with an inscription.' }),
  S({ id: 'banner', name: 'Banner', w: 1, h: 1, blocks: false, materials: { wood: 2, cloth: 1 }, labor: 10, hp: 40, desc: 'Marks a claim. Carries a label. Counts strongly toward territory.' }),
].map((d) => [d.id, d]));

// ---------------------------------------------------------------- resource nodes & animals

export type NodeKind = 'tree' | 'pine' | 'berry_bush' | 'herb' | 'rock' | 'ore' | 'wild_wheat' | 'scrap_heap';

export interface NodeDef {
  kind: NodeKind;
  yields: string;
  /** Gathered resource keyword agents use. */
  resource: string;
  blocks: boolean;
  /** Minutes of work per unit. */
  minutesPerUnit: number;
  needsTool?: string;
}

export const NODES: Record<NodeKind, NodeDef> = {
  tree: { kind: 'tree', yields: 'wood', resource: 'wood', blocks: true, minutesPerUnit: 6 },
  pine: { kind: 'pine', yields: 'wood', resource: 'wood', blocks: true, minutesPerUnit: 6 },
  berry_bush: { kind: 'berry_bush', yields: 'berries', resource: 'berries', blocks: false, minutesPerUnit: 2 },
  herb: { kind: 'herb', yields: 'herbs', resource: 'herbs', blocks: false, minutesPerUnit: 3 },
  rock: { kind: 'rock', yields: 'stone', resource: 'stone', blocks: true, minutesPerUnit: 7 },
  ore: { kind: 'ore', yields: 'metal', resource: 'metal', blocks: true, minutesPerUnit: 14, needsTool: 'pickaxe' },
  wild_wheat: { kind: 'wild_wheat', yields: 'wheat', resource: 'wheat', blocks: false, minutesPerUnit: 2 },
  scrap_heap: { kind: 'scrap_heap', yields: 'scrap', resource: 'scrap', blocks: true, minutesPerUnit: 5 },
};

export const GATHERABLE = ['wood', 'stone', 'metal', 'berries', 'herbs', 'wheat', 'scrap'] as const;

export type AnimalKind = 'rabbit' | 'deer' | 'boar' | 'wolf';
export interface AnimalDef {
  kind: AnimalKind; hp: number; speed: number; damage: number; aggressive: boolean;
  drops: Record<string, number>;
}
export const ANIMALS: Record<AnimalKind, AnimalDef> = {
  rabbit: { kind: 'rabbit', hp: 8, speed: 1.1, damage: 0, aggressive: false, drops: { raw_meat: 1 } },
  deer: { kind: 'deer', hp: 30, speed: 1.2, damage: 0, aggressive: false, drops: { raw_meat: 4, leather: 2 } },
  boar: { kind: 'boar', hp: 45, speed: 0.9, damage: 7, aggressive: false, drops: { raw_meat: 5, leather: 2 } },
  wolf: { kind: 'wolf', hp: 40, speed: 1.15, damage: 9, aggressive: true, drops: { raw_meat: 2, leather: 2 } },
};

export const PERSONALITY_TRAITS = [
  'aggression', 'empathy', 'ambition', 'courage', 'loyalty', 'sociability', 'curiosity',
  'patience', 'honesty', 'riskTolerance', 'generosity', 'paranoia', 'conscientiousness', 'authority',
] as const;
export type Trait = (typeof PERSONALITY_TRAITS)[number];

export const SKILLS = ['foraging', 'hunting', 'fishing', 'farming', 'building', 'crafting', 'cooking', 'medicine', 'combat', 'persuasion'] as const;
export type Skill = (typeof SKILLS)[number];

export function timeOfDay(tick: number): { day: number; hour: number; minute: number; isNight: boolean; label: string } {
  const total = tick + START_MINUTE;
  const day = Math.floor(total / MINUTES_PER_DAY) + 1;
  const m = total % MINUTES_PER_DAY;
  const hour = Math.floor(m / 60);
  const minute = m % 60;
  const isNight = hour >= 21 || hour < 5;
  return { day, hour, minute, isNight, label: `Day ${day}, ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` };
}

/** 0 = full daylight, 1 = darkest night. */
export function darkness(tick: number): number {
  const m = (tick + START_MINUTE) % MINUTES_PER_DAY;
  const h = m / 60;
  if (h >= 7 && h < 18.5) return 0;
  if (h >= 18.5 && h < 21.5) return (h - 18.5) / 3;
  if (h >= 4 && h < 7) return 1 - (h - 4) / 3;
  return 1;
}

export function itemWeight(inv: Record<string, number>): number {
  let w = 0;
  for (const [k, q] of Object.entries(inv)) w += (ITEMS[k]?.weight ?? 1) * q;
  return Math.round(w * 100) / 100;
}

export function itemValue(inv: Record<string, number>): number {
  let v = 0;
  for (const [k, q] of Object.entries(inv)) v += (ITEMS[k]?.value ?? 0) * q;
  return v;
}

export const CARRY_CAPACITY = 40;
