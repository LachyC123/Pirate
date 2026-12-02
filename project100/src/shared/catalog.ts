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

export type ItemCategory = 'food' | 'drink' | 'material' | 'medical' | 'tool' | 'weapon' | 'ammo' | 'armor' | 'valuable' | 'seed' | 'attachment';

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
  /** Technology tier 0 (primitive) – 3 (military). */
  tier?: number;
  /** Ticks between attacks (defaults: melee 2, ranged 3). */
  cooldown?: number;
  /** Armour slot. */
  slot?: 'body' | 'head';
  /** 0..1 protection from cold. */
  warmth?: number;
  /** Movement multiplier while worn (heavy armour < 1). */
  slow?: number;
  /** Gathering speed multiplier by resource. */
  gatherMul?: Record<string, number>;
  /** Explosive effect when it detonates (thrown, fired or planted). */
  explosive?: { agent: number; structure: number; radius: number; fire?: boolean };
  /** Can be thrown with the "throw" action. */
  throwable?: boolean;
  /** Extra vision in tiles while carried (binoculars) */
  vision?: number;
  /** Gives light at night while carried. */
  light?: boolean;
  /** Ammunition: which weapon ammo family it loads (defaults to its own id), damage multiplier, armour piercing 0..1, multiplier against structures, sets wood alight. */
  ammoFamily?: string;
  ammoMul?: number;
  pierce?: number;
  structMul?: number;
  incendiary?: boolean;
  /** Multiplier when breaking locks or structures with this in the pack. */
  breakMul?: number;
  /** Picks locks: multiplier on lock-breaking speed, and owners are not alerted. */
  lockMul?: number;
  /** Shield carried in the off hand: fraction of damage blocked. */
  guard?: number;
  /** Extra carrying capacity while carried (backpacks). */
  carryBonus?: number;
  /** Drinks of water it can hold. */
  waterCap?: number;
  /** Lets you sleep outdoors with some shelter (0..1 of a tent). */
  bedroll?: number;
  /** Fishing catch-rate multiplier. */
  fishMul?: number;
  /** Others see the wearer only at this fraction of their normal sight range. */
  stealth?: number;
  /** Removes most of the night's sight penalty. */
  nightVision?: boolean;
  /** Weapon attachment: applies to the equipped firearm/bow while carried. */
  mod?: { range?: number; hit?: number; quiet?: boolean };
  /** Restores energy when consumed. */
  energy?: number;
  /** Reduces cold when consumed (hot food and drink). */
  warms?: number;
  /** 0..1 protection against catching illness. */
  illnessResist?: number;
  /** Thrown effect area instead of an explosion. */
  zone?: { kind: 'smoke' | 'flare'; radius: number; minutes: number };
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
  I({ id: 'scrap', name: 'Scrap', category: 'material', weight: 1, value: 2, desc: 'Salvage. Recyclers at monuments turn it into metal, high-grade metal and components; a workshop turns it into metal.' }),
  I({ id: 'cloth', name: 'Cloth', category: 'material', weight: 0.3, value: 2, desc: 'Fabric for bandages, tents and clothing.' }),
  I({ id: 'leather', name: 'Leather', category: 'material', weight: 0.6, value: 3, desc: 'Hide from hunted animals.' }),
  I({ id: 'herbs', name: 'Medicinal herbs', category: 'medical', weight: 0.1, value: 2, heal: 2, desc: 'Can be prepared into medicine.' }),
  I({ id: 'seeds', name: 'Seeds', category: 'seed', weight: 0.1, value: 2, desc: 'Plant on a farm plot.' }),
  I({ id: 'bandage', name: 'Bandage', category: 'medical', weight: 0.1, value: 4, heal: 8, stopsBleeding: true, desc: 'Stops bleeding.' }),
  I({ id: 'medicine', name: 'Medicine', category: 'medical', weight: 0.1, value: 12, heal: 20, curesIllness: true, desc: 'Cures illness and speeds healing.' }),
  I({ id: 'canteen', name: 'Canteen', category: 'tool', weight: 0.4, value: 4, waterCap: 4, desc: 'Lets you carry up to 4 drinks of water.' }),
  I({ id: 'axe', name: 'Stone axe', category: 'tool', weight: 2, value: 8, damage: 10, range: 1.3, toolFor: ['wood'], tier: 0, gatherMul: { wood: 2 }, breakMul: 2, desc: 'Doubles wood gathering. Usable as a weapon.' }),
  I({ id: 'pickaxe', name: 'Stone pickaxe', category: 'tool', weight: 2.5, value: 8, damage: 9, range: 1.3, toolFor: ['stone', 'metal_ore', 'sulfur_ore'], tier: 0, gatherMul: { stone: 2, metal_ore: 1, sulfur_ore: 1 }, breakMul: 2, desc: 'Needed to mine metal and sulfur ore; doubles stone gathering.' }),
  I({ id: 'fishing_rod', name: 'Fishing rod', category: 'tool', weight: 1, value: 5, toolFor: ['fish'], tier: 0, fishMul: 5, desc: 'Greatly improves fishing.' }),
  I({ id: 'hammer', name: 'Hammer', category: 'tool', weight: 1.5, value: 6, damage: 7, range: 1.2, toolFor: ['build'], tier: 1, breakMul: 2, desc: 'Speeds up construction.' }),
  I({ id: 'hoe', name: 'Hoe', category: 'tool', weight: 1.5, value: 5, toolFor: ['farm'], tier: 1, desc: 'Improves harvests.' }),
  I({ id: 'knife', name: 'Knife', category: 'weapon', weight: 0.4, value: 6, damage: 8, range: 1.2, toolFor: ['hunt'], tier: 1, desc: 'Butchering and close combat.' }),
  I({ id: 'club', name: 'Club', category: 'weapon', weight: 1.5, value: 2, damage: 8, range: 1.3, tier: 0, desc: 'A heavy stick.' }),
  I({ id: 'spear', name: 'Spear', category: 'weapon', weight: 1.5, value: 5, damage: 12, range: 1.8, toolFor: ['hunt', 'fish'], tier: 0, fishMul: 2.5, desc: 'Reach weapon, also used for hunting.' }),
  I({ id: 'sword', name: 'Sword', category: 'weapon', weight: 2, value: 18, damage: 17, range: 1.4, tier: 2, desc: 'Forged metal blade.' }),
  I({ id: 'bow', name: 'Bow', category: 'weapon', weight: 1, value: 10, damage: 12, range: 7, ammo: 'arrows', toolFor: ['hunt'], cooldown: 3, tier: 0, desc: 'Ranged weapon. Needs arrows.' }),
  I({ id: 'arrows', name: 'Arrows', category: 'ammo', weight: 0.05, value: 1, desc: 'Ammunition for bows and crossbows.' }),
  I({ id: 'pistol', name: 'Semi-auto pistol', category: 'weapon', weight: 1.2, value: 40, damage: 26, range: 9, ammo: 'bullets', cooldown: 2, tier: 2, desc: 'A pre-collapse firearm. Fast and accurate.' }),
  I({ id: 'bullets', name: 'Pistol rounds', category: 'ammo', weight: 0.02, value: 3, desc: 'Ammunition for pistols, revolvers and SMGs.' }),
  I({ id: 'leather_armor', name: 'Leather armour', category: 'armor', weight: 3, value: 12, armor: 0.2, slot: 'body', warmth: 0.25, tier: 1, desc: 'Reduces damage taken by 20%.' }),
  I({ id: 'riot_vest', name: 'Riot vest', category: 'armor', weight: 4, value: 30, armor: 0.35, slot: 'body', tier: 2, desc: 'Reduces damage taken by 35%. Found, not made.' }),
  I({ id: 'old_coin', name: 'Old coin', category: 'valuable', weight: 0.01, value: 5, desc: 'Pre-collapse currency. Worth whatever people agree it is worth.' }),
  I({ id: 'jewelry', name: 'Jewellery', category: 'valuable', weight: 0.05, value: 15, desc: 'Gold and gems. No practical use.' }),
  // ---------------------------------------------------------------- resources & refining
  I({ id: 'metal_ore', name: 'Metal ore', category: 'material', weight: 2, value: 1, desc: 'Smelt at a furnace into metal.' }),
  I({ id: 'sulfur_ore', name: 'Sulfur ore', category: 'material', weight: 2, value: 1, desc: 'Smelt at a furnace into sulfur.' }),
  I({ id: 'hq_ore', name: 'High-grade ore', category: 'material', weight: 2.5, value: 4, desc: 'Rare dense ore found near the cliffs. Smelts into high-grade metal; needs a metal pickaxe or jackhammer.' }),
  I({ id: 'sulfur', name: 'Sulfur', category: 'material', weight: 0.5, value: 2, desc: 'For gunpowder and explosives.' }),
  I({ id: 'charcoal', name: 'Charcoal', category: 'material', weight: 0.3, value: 1, desc: 'Made from wood in a furnace. For gunpowder.' }),
  I({ id: 'hq_metal', name: 'High-grade metal', category: 'material', weight: 1.5, value: 12, desc: 'Strong refined metal for top-tier gear and buildings.' }),
  I({ id: 'bone', name: 'Bone', category: 'material', weight: 0.4, value: 1, desc: 'From hunted animals. Primitive tools and weapons.' }),
  I({ id: 'animal_fat', name: 'Animal fat', category: 'material', weight: 0.3, value: 1, desc: 'From hunted animals. Makes fuel.' }),
  I({ id: 'low_grade_fuel', name: 'Low-grade fuel', category: 'material', weight: 0.3, value: 3, desc: 'Burns. For molotovs, torches and explosives.' }),
  I({ id: 'gunpowder', name: 'Gunpowder', category: 'material', weight: 0.2, value: 4, desc: 'For ammunition and explosives.' }),
  I({ id: 'explosive_compound', name: 'Explosive compound', category: 'material', weight: 0.5, value: 15, desc: 'Powerful explosive filler.' }),
  // ---------------------------------------------------------------- components (mostly salvaged)
  I({ id: 'gears', name: 'Gears', category: 'material', weight: 0.5, value: 10, desc: 'Machine component. Found in ruins; can be made at an advanced workshop.' }),
  I({ id: 'springs', name: 'Springs', category: 'material', weight: 0.3, value: 10, desc: 'Weapon component. Found in ruins; can be made at an advanced workshop.' }),
  I({ id: 'pipes', name: 'Metal pipes', category: 'material', weight: 0.8, value: 8, desc: 'Barrels for crude guns and launchers.' }),
  I({ id: 'gun_frame', name: 'Gun frame', category: 'material', weight: 1, value: 25, desc: 'Receiver for military rifles and SMGs.' }),
  I({ id: 'electronics', name: 'Electronics', category: 'material', weight: 0.3, value: 30, desc: 'Circuitry for turrets and advanced devices. Very rare.' }),
  // ---------------------------------------------------------------- primitive (tier 0)
  I({ id: 'rock', name: 'Rock', category: 'tool', weight: 1, value: 0, damage: 5, range: 1.2, tier: 0, gatherMul: { wood: 1.25, stone: 1.25 }, desc: 'A fist-sized rock. Better than bare hands for chopping, mining and fighting.' }),
  I({ id: 'bone_club', name: 'Bone club', category: 'weapon', weight: 1.2, value: 3, damage: 9, range: 1.3, tier: 0, desc: 'Heavy bone club.' }),
  I({ id: 'bone_knife', name: 'Bone knife', category: 'weapon', weight: 0.3, value: 3, damage: 7, range: 1.2, toolFor: ['hunt'], tier: 0, desc: 'Sharpened bone. Good for butchering.' }),
  I({ id: 'torch', name: 'Torch', category: 'tool', weight: 0.6, value: 2, damage: 6, range: 1.2, light: true, tier: 0, desc: 'Lights the dark around you and keeps wolves wary.' }),
  I({ id: 'cloth_wraps', name: 'Cloth wraps', category: 'armor', weight: 1, value: 3, armor: 0.08, slot: 'body', warmth: 0.2, tier: 0, desc: 'Layered cloth. A little protection and warmth.' }),
  I({ id: 'hide_hood', name: 'Hide hood', category: 'armor', weight: 0.5, value: 3, armor: 0.05, slot: 'head', warmth: 0.15, tier: 0, desc: 'Leather hood.' }),
  // ---------------------------------------------------------------- salvage (tier 1)
  I({ id: 'metal_axe', name: 'Metal axe', category: 'tool', weight: 2.2, value: 14, damage: 13, range: 1.3, toolFor: ['wood'], tier: 1, gatherMul: { wood: 3 }, breakMul: 2, desc: 'Triples wood gathering.' }),
  I({ id: 'metal_pickaxe', name: 'Metal pickaxe', category: 'tool', weight: 2.8, value: 14, damage: 12, range: 1.3, toolFor: ['stone', 'metal_ore', 'sulfur_ore', 'hq_ore'], tier: 1, gatherMul: { stone: 3, metal_ore: 2, sulfur_ore: 2, hq_ore: 1 }, breakMul: 2, desc: 'Mines faster and can mine high-grade ore.' }),
  I({ id: 'machete', name: 'Machete', category: 'weapon', weight: 1, value: 10, damage: 13, range: 1.3, tier: 1, desc: 'Long salvaged blade.' }),
  I({ id: 'crossbow', name: 'Crossbow', category: 'weapon', weight: 2.5, value: 18, damage: 20, range: 8, ammo: 'arrows', cooldown: 5, tier: 1, desc: 'Powerful but slow to reload. Uses arrows.' }),
  I({ id: 'pipe_pistol', name: 'Pipe pistol', category: 'weapon', weight: 1.5, value: 15, damage: 18, range: 6, ammo: 'bullets', cooldown: 3, tier: 1, desc: 'Crude homemade pistol.' }),
  I({ id: 'pipe_shotgun', name: 'Pipe shotgun', category: 'weapon', weight: 2.5, value: 18, damage: 38, range: 3.5, ammo: 'shells', cooldown: 4, tier: 1, desc: 'Single-shot. Devastating up close, useless at range.' }),
  I({ id: 'molotov', name: 'Molotov', category: 'weapon', weight: 0.6, value: 6, throwable: true, explosive: { agent: 25, structure: 40, radius: 2, fire: true }, tier: 1, desc: 'Thrown fire bomb (action "throw"). Burns people and wooden structures.' }),
  I({ id: 'wooden_armor', name: 'Wooden armour', category: 'armor', weight: 6, value: 8, armor: 0.28, slot: 'body', slow: 0.9, tier: 1, desc: 'Planks strapped on. Protective but heavy.' }),
  I({ id: 'scrap_armor', name: 'Scrap armour', category: 'armor', weight: 6, value: 20, armor: 0.36, slot: 'body', slow: 0.92, tier: 1, desc: 'Hammered metal sheets.' }),
  I({ id: 'metal_helmet', name: 'Metal helmet', category: 'armor', weight: 1.2, value: 12, armor: 0.15, slot: 'head', tier: 1, desc: 'Protects the head.' }),
  I({ id: 'winter_coat', name: 'Winter coat', category: 'armor', weight: 2, value: 14, armor: 0.1, slot: 'body', warmth: 0.75, tier: 1, desc: 'Fur-lined coat. Keeps out most of the winter cold.' }),
  I({ id: 'shells', name: 'Shotgun shells', category: 'ammo', weight: 0.05, value: 3, desc: 'Ammunition for shotguns.' }),
  I({ id: 'medkit', name: 'Medkit', category: 'medical', weight: 0.5, value: 25, heal: 50, stopsBleeding: true, curesIllness: true, tier: 1, desc: 'Full treatment: stops bleeding, cures illness, heals a lot.' }),
  I({ id: 'dried_meat', name: 'Dried meat', category: 'food', weight: 0.3, value: 8, satiety: 30, desc: 'Light, filling and keeps forever.' }),
  // ---------------------------------------------------------------- gunsmith (tier 2)
  I({ id: 'war_hammer', name: 'War hammer', category: 'weapon', weight: 3.5, value: 22, damage: 24, range: 1.4, cooldown: 3, tier: 2, pierce: 0.4, breakMul: 3, desc: 'Heavy and slow; crushes armour.' }),
  I({ id: 'compound_bow', name: 'Compound bow', category: 'weapon', weight: 1.5, value: 22, damage: 18, range: 10, ammo: 'arrows', cooldown: 3, tier: 2, desc: 'Strong, accurate bow. Uses arrows.' }),
  I({ id: 'revolver', name: 'Revolver', category: 'weapon', weight: 1.3, value: 30, damage: 25, range: 8, ammo: 'bullets', cooldown: 2, tier: 2, desc: 'Reliable six-shooter.' }),
  I({ id: 'double_barrel', name: 'Double-barrel shotgun', category: 'weapon', weight: 3, value: 32, damage: 48, range: 4, ammo: 'shells', cooldown: 3, tier: 2, desc: 'Two shells, huge damage at close range.' }),
  I({ id: 'hunting_rifle', name: 'Hunting rifle', category: 'weapon', weight: 3.5, value: 40, damage: 42, range: 13, ammo: 'rifle_rounds', cooldown: 4, tier: 2, desc: 'Long-range bolt rifle.' }),
  I({ id: 'pipe_grenade', name: 'Pipe grenade', category: 'weapon', weight: 0.8, value: 15, throwable: true, explosive: { agent: 50, structure: 60, radius: 2.5 }, tier: 2, desc: 'Thrown explosive (action "throw").' }),
  I({ id: 'plate_armor', name: 'Plate armour', category: 'armor', weight: 9, value: 60, armor: 0.5, slot: 'body', slow: 0.85, tier: 2, desc: 'High-grade metal plates. Halves damage; slows you down.' }),
  I({ id: 'heavy_helmet', name: 'Heavy helmet', category: 'armor', weight: 2.5, value: 35, armor: 0.28, slot: 'head', slow: 0.97, tier: 2, desc: 'Full-face high-grade helmet.' }),
  I({ id: 'riot_helmet', name: 'Riot helmet', category: 'armor', weight: 1.5, value: 25, armor: 0.2, slot: 'head', tier: 2, desc: 'Pre-collapse riot helmet. Found, not made.' }),
  I({ id: 'rifle_rounds', name: 'Rifle rounds', category: 'ammo', weight: 0.04, value: 5, pierce: 0.2, desc: 'Ammunition for rifles.' }),
  I({ id: 'syringe', name: 'Medical syringe', category: 'medical', weight: 0.1, value: 20, heal: 35, stopsBleeding: true, tier: 2, desc: 'Fast emergency healing.' }),
  I({ id: 'binoculars', name: 'Binoculars', category: 'tool', weight: 0.6, value: 25, vision: 6, tier: 2, desc: 'See much further while carried.' }),
  // ---------------------------------------------------------------- military (tier 3)
  I({ id: 'smg', name: 'Submachine gun', category: 'weapon', weight: 3, value: 80, damage: 18, range: 8, ammo: 'bullets', cooldown: 1, tier: 3, desc: 'Rapid fire. Uses pistol rounds.' }),
  I({ id: 'assault_rifle', name: 'Assault rifle', category: 'weapon', weight: 4, value: 120, damage: 27, range: 11, ammo: 'rifle_rounds', cooldown: 1, tier: 3, desc: 'The deadliest all-round weapon.' }),
  I({ id: 'pump_shotgun', name: 'Pump shotgun', category: 'weapon', weight: 3.5, value: 70, damage: 55, range: 5, ammo: 'shells', cooldown: 2, tier: 3, desc: 'Fast, brutal close-range shotgun.' }),
  I({ id: 'bolt_rifle', name: 'Bolt-action sniper rifle', category: 'weapon', weight: 4.5, value: 110, damage: 80, range: 16, ammo: 'rifle_rounds', cooldown: 5, tier: 3, desc: 'Extreme range and damage; slow.' }),
  I({ id: 'rocket_launcher', name: 'Rocket launcher', category: 'weapon', weight: 6, value: 150, damage: 0, range: 10, ammo: 'rockets', cooldown: 6, explosive: { agent: 80, structure: 300, radius: 2.5 }, tier: 3, desc: 'Fires rockets that devastate structures and anyone near the blast.' }),
  I({ id: 'rockets', name: 'Rocket', category: 'ammo', weight: 1.5, value: 30, desc: 'Ammunition for the rocket launcher.' }),
  I({ id: 'demolition_charge', name: 'Demolition charge', category: 'weapon', weight: 3, value: 90, explosive: { agent: 70, structure: 900, radius: 3 }, tier: 3, desc: 'Planted with "blast". Levels almost any structure.' }),
  I({ id: 'chainsaw', name: 'Chainsaw', category: 'tool', weight: 4, value: 60, damage: 16, range: 1.3, toolFor: ['wood'], tier: 3, gatherMul: { wood: 5 }, breakMul: 4, desc: 'Cuts wood five times faster.' }),
  I({ id: 'jackhammer', name: 'Jackhammer', category: 'tool', weight: 5, value: 60, damage: 12, range: 1.2, toolFor: ['stone', 'metal_ore', 'sulfur_ore', 'hq_ore'], tier: 3, gatherMul: { stone: 5, metal_ore: 4, sulfur_ore: 4, hq_ore: 3 }, breakMul: 4, desc: 'Mines five times faster.' }),
  // ================================================================ expansion II
  // ---------------------------------------------------------------- materials & components
  I({ id: 'rope', name: 'Rope', category: 'material', weight: 0.4, value: 3, desc: 'Braided cloth. Bows, traps, gear.' }),
  I({ id: 'tarp', name: 'Tarp', category: 'material', weight: 1, value: 5, desc: 'Waterproof sheet. Backpacks, bedrolls, collectors.' }),
  I({ id: 'nails', name: 'Nails', category: 'ammo', weight: 0.02, value: 1, desc: 'Building fasteners; also nail-gun ammunition.' }),
  I({ id: 'resin', name: 'Pine resin', category: 'material', weight: 0.2, value: 2, desc: 'Sticky sap, sometimes found while cutting pines. Glue and torches.' }),
  I({ id: 'sheet_metal', name: 'Sheet metal', category: 'material', weight: 2, value: 8, desc: 'Hammered plates for armour and shields.' }),
  I({ id: 'metal_blade', name: 'Metal blade', category: 'material', weight: 0.6, value: 6, desc: 'Forged blade blank for knives, cleavers and swords.' }),
  I({ id: 'rifle_barrel', name: 'Rifle barrel', category: 'material', weight: 1.2, value: 25, desc: 'Precision barrel for rifles.' }),
  I({ id: 'lens', name: 'Glass lens', category: 'material', weight: 0.1, value: 12, desc: 'Optics for scopes, spyglasses and lamps. Salvaged.' }),
  I({ id: 'battery', name: 'Battery', category: 'material', weight: 0.4, value: 15, desc: 'Stored power for lights, optics and turrets.' }),
  I({ id: 'sewing_kit', name: 'Sewing kit', category: 'material', weight: 0.2, value: 6, desc: 'Needles and thread for clothing and sutures.' }),
  I({ id: 'propane_tank', name: 'Propane tank', category: 'material', weight: 3, value: 20, desc: 'Pressurised fuel. Salvaged; flamethrowers and bombs.' }),
  I({ id: 'duct_tape', name: 'Duct tape', category: 'material', weight: 0.2, value: 5, desc: 'Holds salvage together. Found in ruins.' }),
  // ---------------------------------------------------------------- valuables
  I({ id: 'pocket_watch', name: 'Pocket watch', category: 'valuable', weight: 0.1, value: 25, desc: 'A pre-collapse heirloom. Worth trading.' }),
  I({ id: 'silver_ring', name: 'Silver ring', category: 'valuable', weight: 0.02, value: 20, desc: 'Small and valuable.' }),
  I({ id: 'gold_bar', name: 'Gold bar', category: 'valuable', weight: 1, value: 120, desc: 'Heavy, rare and precious.' }),
  // ---------------------------------------------------------------- ammunition variants
  I({ id: 'bone_arrows', name: 'Bone arrows', category: 'ammo', weight: 0.05, value: 1, ammoFamily: 'arrows', ammoMul: 0.85, desc: 'Cheap arrows tipped with bone.' }),
  I({ id: 'fire_arrows', name: 'Fire arrows', category: 'ammo', weight: 0.06, value: 3, ammoFamily: 'arrows', ammoMul: 1.1, incendiary: true, structMul: 6, desc: 'Burning arrows. Set wooden buildings alight.' }),
  I({ id: 'hv_arrows', name: 'High-velocity arrows', category: 'ammo', weight: 0.04, value: 3, ammoFamily: 'arrows', ammoMul: 1.15, pierce: 0.2, desc: 'Metal-tipped, lighter and harder-hitting.' }),
  I({ id: 'handmade_shells', name: 'Handmade shells', category: 'ammo', weight: 0.05, value: 1, ammoFamily: 'shells', ammoMul: 0.7, desc: 'Cheap shells packed with stone shot.' }),
  I({ id: 'slug_shells', name: 'Slug shells', category: 'ammo', weight: 0.06, value: 5, ammoFamily: 'shells', ammoMul: 1.0, pierce: 0.25, desc: 'Single heavy slug: keeps its power at range.' }),
  I({ id: 'hv_pistol_rounds', name: 'High-velocity pistol rounds', category: 'ammo', weight: 0.02, value: 4, ammoFamily: 'bullets', ammoMul: 1.1, pierce: 0.25, desc: 'Armour-piercing pistol ammunition.' }),
  I({ id: 'incendiary_pistol_rounds', name: 'Incendiary pistol rounds', category: 'ammo', weight: 0.02, value: 4, ammoFamily: 'bullets', ammoMul: 1.0, incendiary: true, structMul: 4, desc: 'Burning rounds. Cause bleeding and set wood alight.' }),
  I({ id: 'incendiary_rifle_rounds', name: 'Incendiary rifle rounds', category: 'ammo', weight: 0.04, value: 6, ammoFamily: 'rifle_rounds', ammoMul: 1.0, pierce: 0.2, incendiary: true, structMul: 5, desc: 'Burning rifle rounds.' }),
  I({ id: 'explosive_rifle_rounds', name: 'Explosive rifle rounds', category: 'ammo', weight: 0.05, value: 10, ammoFamily: 'rifle_rounds', ammoMul: 1.1, pierce: 0.2, structMul: 15, desc: 'Tiny charges: chew through walls and doors.' }),
  I({ id: 'launcher_grenade', name: 'Launcher grenade', category: 'ammo', weight: 0.4, value: 12, desc: 'Ammunition for the grenade launcher.' }),
  // ---------------------------------------------------------------- weapons
  I({ id: 'sling', name: 'Sling', category: 'weapon', weight: 0.2, value: 2, damage: 7, range: 6, ammo: 'stone', cooldown: 3, tier: 0, desc: 'Hurls stones. Uses stone as ammunition.' }),
  I({ id: 'stone_knife', name: 'Stone knife', category: 'weapon', weight: 0.3, value: 2, damage: 6, range: 1.2, toolFor: ['hunt'], cooldown: 1, tier: 0, desc: 'Knapped flint blade. Quick strikes.' }),
  I({ id: 'bone_spear', name: 'Bone spear', category: 'weapon', weight: 1.4, value: 4, damage: 14, range: 1.8, toolFor: ['hunt', 'fish'], fishMul: 2.5, tier: 0, desc: 'Spear tipped with sharpened bone.' }),
  I({ id: 'pitchfork', name: 'Pitchfork', category: 'weapon', weight: 2, value: 5, damage: 13, range: 1.9, tier: 0, gatherMul: { wheat: 1.5 }, desc: 'Farm tool with reach.' }),
  I({ id: 'stone_mace', name: 'Stone mace', category: 'weapon', weight: 2.5, value: 5, damage: 13, range: 1.3, cooldown: 3, pierce: 0.2, breakMul: 2, tier: 0, desc: 'A heavy stone on a haft.' }),
  I({ id: 'longbow', name: 'Longbow', category: 'weapon', weight: 1.4, value: 14, damage: 16, range: 9, ammo: 'arrows', cooldown: 4, tier: 1, desc: 'Tall bow: range and power, slow to draw.' }),
  I({ id: 'cleaver', name: 'Cleaver', category: 'weapon', weight: 1, value: 9, damage: 12, range: 1.2, cooldown: 2, toolFor: ['hunt'], tier: 1, desc: 'Heavy chopping blade.' }),
  I({ id: 'spiked_club', name: 'Spiked club', category: 'weapon', weight: 2, value: 7, damage: 14, range: 1.3, tier: 1, desc: 'A club bristling with nails.' }),
  I({ id: 'nailgun', name: 'Nail gun', category: 'weapon', weight: 2, value: 18, damage: 11, range: 5, ammo: 'nails', cooldown: 1, tier: 1, desc: 'Salvaged tool turned weapon. Fast, short range.' }),
  I({ id: 'hand_cannon', name: 'Hand cannon', category: 'weapon', weight: 3, value: 16, damage: 34, range: 4, ammo: 'shells', cooldown: 6, tier: 1, desc: 'Crude black-powder tube. Devastating, slow to reload.' }),
  I({ id: 'musket', name: 'Musket', category: 'weapon', weight: 4, value: 20, damage: 30, range: 9, ammo: 'bullets', cooldown: 6, tier: 1, desc: 'Muzzle-loader. Long reload.' }),
  I({ id: 'tin_bomb', name: 'Tin-can bomb', category: 'weapon', weight: 0.5, value: 5, throwable: true, explosive: { agent: 30, structure: 45, radius: 2 }, tier: 1, desc: 'Gunpowder in a tin. Thrown (action "throw"); short fuse.' }),
  I({ id: 'flare', name: 'Flare', category: 'weapon', weight: 0.3, value: 4, throwable: true, zone: { kind: 'flare', radius: 7, minutes: 30 }, light: true, tier: 1, desc: 'Thrown: lights a wide area for half an hour; everyone there can be seen.' }),
  I({ id: 'combat_knife', name: 'Combat knife', category: 'weapon', weight: 0.4, value: 14, damage: 13, range: 1.2, cooldown: 1, toolFor: ['hunt'], tier: 2, desc: 'Balanced steel knife. Very fast.' }),
  I({ id: 'longsword', name: 'Longsword', category: 'weapon', weight: 2.5, value: 30, damage: 22, range: 1.6, cooldown: 2, tier: 2, desc: 'Two-handed steel sword.' }),
  I({ id: 'battle_axe', name: 'Battle axe', category: 'weapon', weight: 3, value: 26, damage: 24, range: 1.4, cooldown: 3, gatherMul: { wood: 2.5 }, breakMul: 3, tier: 2, desc: 'Brutal war axe; also chops wood.' }),
  I({ id: 'mace', name: 'Flanged mace', category: 'weapon', weight: 3, value: 24, damage: 20, range: 1.3, cooldown: 2, pierce: 0.45, breakMul: 3, tier: 2, desc: 'High-grade flanges that crush armour.' }),
  I({ id: 'repeating_crossbow', name: 'Repeating crossbow', category: 'weapon', weight: 3, value: 30, damage: 15, range: 8, ammo: 'arrows', cooldown: 2, tier: 2, desc: 'Magazine-fed crossbow.' }),
  I({ id: 'lever_rifle', name: 'Lever-action rifle', category: 'weapon', weight: 3.5, value: 45, damage: 34, range: 11, ammo: 'rifle_rounds', cooldown: 3, tier: 2, desc: 'Quick-cycling hunting rifle.' }),
  I({ id: 'semi_auto_rifle', name: 'Semi-automatic rifle', category: 'weapon', weight: 4, value: 60, damage: 30, range: 12, ammo: 'rifle_rounds', cooldown: 2, tier: 2, desc: 'Reliable self-loading rifle.' }),
  I({ id: 'smoke_grenade', name: 'Smoke grenade', category: 'weapon', weight: 0.5, value: 10, throwable: true, zone: { kind: 'smoke', radius: 4, minutes: 20 }, tier: 2, desc: 'Thrown: a thick cloud that blocks sight and spoils aim for twenty minutes.' }),
  I({ id: 'incendiary_grenade', name: 'Incendiary grenade', category: 'weapon', weight: 0.7, value: 16, throwable: true, explosive: { agent: 35, structure: 120, radius: 2.5, fire: true }, tier: 2, desc: 'Thrown fire grenade. Burns wood buildings hard.' }),
  I({ id: 'breaching_charge', name: 'Breaching charge', category: 'weapon', weight: 1.5, value: 40, explosive: { agent: 30, structure: 520, radius: 1.5 }, tier: 2, desc: 'Shaped charge planted with "blast": wrecks one target with little splash.' }),
  I({ id: 'frag_grenade', name: 'Frag grenade', category: 'weapon', weight: 0.6, value: 30, throwable: true, explosive: { agent: 75, structure: 80, radius: 3 }, tier: 3, desc: 'Military fragmentation grenade.' }),
  I({ id: 'marksman_rifle', name: 'Marksman rifle', category: 'weapon', weight: 4, value: 100, damage: 48, range: 14, ammo: 'rifle_rounds', cooldown: 3, tier: 3, desc: 'Precise semi-automatic long rifle.' }),
  I({ id: 'light_machine_gun', name: 'Light machine gun', category: 'weapon', weight: 8, value: 140, damage: 25, range: 11, ammo: 'rifle_rounds', cooldown: 1, slow: 0.9, tier: 3, desc: 'Sustained automatic fire. Heavy.' }),
  I({ id: 'flamethrower', name: 'Flamethrower', category: 'weapon', weight: 7, value: 90, damage: 16, range: 3.5, ammo: 'low_grade_fuel', cooldown: 1, incendiary: true, structMul: 12, slow: 0.92, tier: 3, desc: 'Sprays burning fuel: horrific at close range, burns wooden buildings.' }),
  I({ id: 'grenade_launcher', name: 'Grenade launcher', category: 'weapon', weight: 5, value: 130, damage: 0, range: 9, ammo: 'launcher_grenade', cooldown: 4, explosive: { agent: 55, structure: 110, radius: 2.5 }, tier: 3, desc: 'Lobs explosive grenades.' }),
  // ---------------------------------------------------------------- armour & clothing
  I({ id: 'bone_armor', name: 'Bone armour', category: 'armor', weight: 4, value: 6, armor: 0.18, slot: 'body', slow: 0.96, tier: 0, desc: 'Ribs and plates of bone lashed together.' }),
  I({ id: 'bone_helmet', name: 'Bone helmet', category: 'armor', weight: 1, value: 4, armor: 0.1, slot: 'head', tier: 0, desc: 'A skull cap of bone.' }),
  I({ id: 'fur_cloak', name: 'Fur cloak', category: 'armor', weight: 2, value: 8, armor: 0.06, slot: 'body', warmth: 0.5, tier: 0, desc: 'Heavy hide with the fur on. Warm.' }),
  I({ id: 'padded_jacket', name: 'Padded jacket', category: 'armor', weight: 2, value: 10, armor: 0.15, slot: 'body', warmth: 0.4, tier: 1, desc: 'Quilted cloth: some protection, good warmth.' }),
  I({ id: 'bucket_helmet', name: 'Bucket helmet', category: 'armor', weight: 1, value: 5, armor: 0.12, slot: 'head', tier: 1, desc: 'A dented bucket with eye holes.' }),
  I({ id: 'road_sign_vest', name: 'Road-sign vest', category: 'armor', weight: 5, value: 22, armor: 0.32, slot: 'body', slow: 0.95, tier: 1, desc: 'Old road signs bolted into a vest.' }),
  I({ id: 'ghillie_suit', name: 'Ghillie suit', category: 'armor', weight: 2, value: 25, armor: 0.04, slot: 'body', stealth: 0.45, warmth: 0.15, tier: 1, desc: 'Camouflage of cloth and leaves: others notice you only at less than half their normal range.' }),
  I({ id: 'chainmail', name: 'Chainmail', category: 'armor', weight: 7, value: 40, armor: 0.4, slot: 'body', slow: 0.93, tier: 2, desc: 'Riveted metal rings.' }),
  I({ id: 'gas_mask', name: 'Gas mask', category: 'armor', weight: 0.8, value: 20, armor: 0.04, slot: 'head', illnessResist: 0.75, tier: 2, desc: 'Filters the air: protects against catching illness.' }),
  I({ id: 'hazmat_suit', name: 'Hazmat suit', category: 'armor', weight: 3, value: 35, armor: 0.18, slot: 'body', warmth: 0.35, illnessResist: 0.85, tier: 2, desc: 'Sealed protective suit.' }),
  I({ id: 'tactical_vest', name: 'Tactical vest', category: 'armor', weight: 4, value: 90, armor: 0.45, slot: 'body', tier: 3, desc: 'Military plate carrier. Light for its protection. Found, not made.' }),
  I({ id: 'kevlar_helmet', name: 'Combat helmet', category: 'armor', weight: 1.5, value: 60, armor: 0.3, slot: 'head', tier: 3, desc: 'Military ballistic helmet. Found, not made.' }),
  I({ id: 'juggernaut_armor', name: 'Heavy plate suit', category: 'armor', weight: 14, value: 150, armor: 0.62, slot: 'body', slow: 0.72, tier: 3, desc: 'Head-to-toe high-grade plate. Nearly bulletproof, painfully slow.' }),
  I({ id: 'night_vision', name: 'Night-vision goggles', category: 'armor', weight: 0.8, value: 80, armor: 0.02, slot: 'head', nightVision: true, tier: 3, desc: 'See in the dark almost as by day. Needs no torch.' }),
  // ---------------------------------------------------------------- shields (carried)
  I({ id: 'wooden_shield', name: 'Wooden shield', category: 'tool', weight: 3, value: 5, guard: 0.12, slow: 0.97, tier: 0, desc: 'Carried: blocks some blows and arrows.' }),
  I({ id: 'scrap_shield', name: 'Scrap shield', category: 'tool', weight: 4.5, value: 14, guard: 0.18, slow: 0.95, tier: 1, desc: 'Carried: hammered sheet-metal shield.' }),
  I({ id: 'riot_shield', name: 'Riot shield', category: 'tool', weight: 4, value: 40, guard: 0.26, slow: 0.95, tier: 2, desc: 'Carried: transparent ballistic shield.' }),
  // ---------------------------------------------------------------- tools
  I({ id: 'bone_sickle', name: 'Bone sickle', category: 'tool', weight: 0.5, value: 3, gatherMul: { berries: 1.5, herbs: 1.5, wheat: 2 }, tier: 0, desc: 'Faster foraging and harvesting.' }),
  I({ id: 'gourd', name: 'Water gourd', category: 'tool', weight: 0.3, value: 2, waterCap: 2, tier: 0, desc: 'Holds two drinks of water.' }),
  I({ id: 'metal_sickle', name: 'Metal sickle', category: 'tool', weight: 0.7, value: 8, damage: 8, range: 1.2, gatherMul: { berries: 2.5, herbs: 2.5, wheat: 3 }, tier: 1, desc: 'Much faster foraging and harvesting.' }),
  I({ id: 'shovel', name: 'Shovel', category: 'tool', weight: 2, value: 7, damage: 9, range: 1.4, gatherMul: { stone: 1.5, scrap: 1.5 }, tier: 1, desc: 'Digging: faster stone and scrap.' }),
  I({ id: 'sledgehammer', name: 'Sledgehammer', category: 'tool', weight: 4.5, value: 15, damage: 18, range: 1.3, cooldown: 3, breakMul: 3.5, tier: 1, desc: 'Smashes locks, doors and walls.' }),
  I({ id: 'crowbar', name: 'Crowbar', category: 'tool', weight: 1.5, value: 9, damage: 10, range: 1.3, breakMul: 2, lockMul: 2, tier: 1, desc: 'Pries open locks faster.' }),
  I({ id: 'fishing_net', name: 'Fishing net', category: 'tool', weight: 1.5, value: 10, fishMul: 9, tier: 1, desc: 'Catches far more fish than a rod.' }),
  I({ id: 'lantern', name: 'Lantern', category: 'tool', weight: 1, value: 10, light: true, vision: 1, tier: 1, desc: 'Steady light; deters wolves.' }),
  I({ id: 'water_jug', name: 'Water jug', category: 'tool', weight: 0.8, value: 8, waterCap: 8, tier: 1, desc: 'Holds eight drinks of water.' }),
  I({ id: 'sleeping_bag', name: 'Sleeping bag', category: 'tool', weight: 1.5, value: 12, bedroll: 0.7, tier: 1, desc: 'Sleep outdoors almost as well as in a tent, safe from the cold.' }),
  I({ id: 'backpack', name: 'Backpack', category: 'tool', weight: 1.5, value: 15, carryBonus: 15, tier: 1, desc: 'Carry 15 more weight.' }),
  I({ id: 'spyglass', name: 'Spyglass', category: 'tool', weight: 0.5, value: 15, vision: 4, tier: 1, desc: 'See further while carried.' }),
  I({ id: 'lockpick', name: 'Lockpick set', category: 'tool', weight: 0.1, value: 20, lockMul: 4, tier: 2, desc: 'Opens locks quickly and silently: owners are not alerted.' }),
  I({ id: 'flashlight', name: 'Flashlight', category: 'tool', weight: 0.4, value: 18, light: true, vision: 2, tier: 2, desc: 'Bright beam at night; deters wolves.' }),
  I({ id: 'large_backpack', name: 'Large backpack', category: 'tool', weight: 2.5, value: 35, carryBonus: 28, tier: 2, desc: 'Carry 28 more weight.' }),
  // ---------------------------------------------------------------- attachments
  I({ id: 'scope', name: 'Scope', category: 'attachment', weight: 0.4, value: 30, mod: { range: 1.3, hit: 0.08 }, tier: 2, desc: 'Fits your firearm or bow: +30% range and steadier aim at distance.' }),
  I({ id: 'laser_sight', name: 'Laser sight', category: 'attachment', weight: 0.2, value: 35, mod: { hit: 0.12 }, tier: 3, desc: 'Fits your firearm: much better accuracy.' }),
  I({ id: 'silencer', name: 'Silencer', category: 'attachment', weight: 0.4, value: 40, mod: { quiet: true }, tier: 2, desc: 'Fits your firearm: shots are only heard close by.' }),
  // ---------------------------------------------------------------- food & drink
  I({ id: 'flatbread', name: 'Flatbread', category: 'food', weight: 0.3, value: 3, satiety: 18, desc: 'Quick bread from little wheat.' }),
  I({ id: 'porridge', name: 'Porridge', category: 'food', weight: 0.6, value: 5, satiety: 28, hydration: 10, warms: 15, desc: 'Hot wheat porridge.' }),
  I({ id: 'fish_soup', name: 'Fish soup', category: 'food', weight: 0.8, value: 8, satiety: 40, hydration: 20, warms: 25, desc: 'Hearty and warming.' }),
  I({ id: 'vegetable_soup', name: 'Vegetable soup', category: 'food', weight: 0.8, value: 8, satiety: 35, hydration: 20, warms: 25, desc: 'Warming soup from garden vegetables.' }),
  I({ id: 'meat_pie', name: 'Meat pie', category: 'food', weight: 0.6, value: 12, satiety: 60, desc: 'Very filling.' }),
  I({ id: 'pemmican', name: 'Pemmican', category: 'food', weight: 0.3, value: 12, satiety: 55, energy: 10, desc: 'Fat, meat and berries pounded together. Light and filling.' }),
  I({ id: 'smoked_fish', name: 'Smoked fish', category: 'food', weight: 0.3, value: 6, satiety: 24, desc: 'Light, keeps well.' }),
  I({ id: 'berry_tea', name: 'Berry tea', category: 'drink', weight: 0.5, value: 3, hydration: 30, satiety: 4, warms: 25, desc: 'Hot and sweet; warms you through.' }),
  I({ id: 'herbal_tea', name: 'Herbal tea', category: 'drink', weight: 0.5, value: 4, hydration: 25, heal: 5, warms: 30, desc: 'Soothing and warming; eases sickness a little.' }),
  I({ id: 'coffee', name: 'Coffee', category: 'drink', weight: 0.3, value: 8, hydration: 10, energy: 35, desc: 'Found tins. Restores energy.' }),
  I({ id: 'soda', name: 'Soda', category: 'drink', weight: 0.4, value: 4, hydration: 25, satiety: 6, energy: 5, desc: 'A sealed can of fizzy drink.' }),
  I({ id: 'chocolate', name: 'Chocolate bar', category: 'food', weight: 0.1, value: 5, satiety: 15, energy: 10, desc: 'Sweet, light energy.' }),
  I({ id: 'energy_bar', name: 'Energy bar', category: 'food', weight: 0.1, value: 6, satiety: 20, energy: 15, desc: 'Compact ration.' }),
  I({ id: 'crackers', name: 'Crackers', category: 'food', weight: 0.2, value: 3, satiety: 18, desc: 'Dry but edible forever.' }),
  I({ id: 'canned_beans', name: 'Canned beans', category: 'food', weight: 0.6, value: 7, satiety: 35, desc: 'Pre-collapse tin.' }),
  I({ id: 'canned_fish', name: 'Canned fish', category: 'food', weight: 0.5, value: 7, satiety: 30, hydration: 5, desc: 'Pre-collapse tin.' }),
  I({ id: 'mre', name: 'Military ration', category: 'food', weight: 0.6, value: 20, satiety: 60, hydration: 10, energy: 15, desc: 'A complete sealed meal.' }),
  // ---------------------------------------------------------------- medical
  I({ id: 'herbal_poultice', name: 'Herbal poultice', category: 'medical', weight: 0.1, value: 3, heal: 6, stopsBleeding: true, tier: 0, desc: 'Herbs bound in cloth over a wound.' }),
  I({ id: 'suture_kit', name: 'Suture kit', category: 'medical', weight: 0.2, value: 12, heal: 20, stopsBleeding: true, tier: 1, desc: 'Closes deep wounds properly.' }),
  I({ id: 'painkillers', name: 'Painkillers', category: 'medical', weight: 0.05, value: 10, heal: 15, energy: 10, tier: 1, desc: 'Dulls pain; keeps you on your feet.' }),
  I({ id: 'antibiotics', name: 'Antibiotics', category: 'medical', weight: 0.05, value: 25, heal: 10, curesIllness: true, tier: 2, desc: 'Cures illness reliably.' }),
  I({ id: 'adrenaline_shot', name: 'Adrenaline shot', category: 'medical', weight: 0.1, value: 30, heal: 20, energy: 60, stopsBleeding: true, tier: 3, desc: 'Emergency boost of strength and alertness.' }),
  I({ id: 'blood_bag', name: 'Blood bag', category: 'medical', weight: 0.5, value: 35, heal: 70, tier: 3, desc: 'Transfusion: restores a great deal of health.' }),
  I({ id: 'lock', name: 'Lock', category: 'tool', weight: 0.5, value: 10, desc: 'Fit to your storage or house (action "lock"). Others must break it to get in.' }),
  I({ id: 'satchel_charge', name: 'Satchel charge', category: 'weapon', weight: 2, value: 25, explosive: { agent: 45, structure: 260, radius: 3 }, tier: 1, desc: 'Explosive (action "blast"). Wrecks walls, doors and storage; injures anyone close by.' }),
].map((d) => [d.id, d]));

export const ITEM_IDS = Object.keys(ITEMS);

/** Building tiers. Upgrading multiplies durability; locks get tougher with the tier. */
export const TIERS = [
  { id: 0, name: 'wood', hpMul: 1, lockHp: 60 },
  { id: 1, name: 'stone', hpMul: 2.5, lockHp: 140 },
  { id: 2, name: 'metal', hpMul: 5, lockHp: 300 },
] as const;
export const UPGRADABLE = new Set(['house', 'storehouse', 'storage_chest', 'wall', 'gate', 'watchtower', 'workshop', 'shelter', 'fence', 'furnace', 'advanced_workshop', 'engineering_bench', 'auto_turret']);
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

export type Station = 'none' | 'campfire' | 'furnace' | 'workshop' | 'advanced' | 'engineering' | 'recycler';
/** Higher workbenches can also make everything lower benches can. */
export const STATION_RANK: Record<Station, number> = { none: 0, campfire: 0, furnace: 0, workshop: 1, advanced: 2, engineering: 3, recycler: 0 };
export const STATION_STRUCTURE: Record<Station, string | null> = { none: null, campfire: 'campfire', furnace: 'furnace', workshop: 'workshop', advanced: 'advanced_workshop', engineering: 'engineering_bench', recycler: 'recycler' };

export interface Recipe {
  output: string;
  qty: number;
  inputs: Record<string, number>;
  station: Station;
  minutes: number;
  skill: 'crafting' | 'cooking' | 'medicine';
}

const R = (output: string, qty: number, inputs: Record<string, number>, station: Station, minutes: number, skill: Recipe['skill'] = 'crafting'): Recipe => ({ output, qty, inputs, station, minutes, skill });

/** Keyed by recipe id (usually the output item; alternatives get their own id). */
export const RECIPES: Record<string, Recipe> = {
  // food & medicine
  cooked_meat: R('cooked_meat', 1, { raw_meat: 1 }, 'campfire', 8, 'cooking'),
  cooked_fish: R('cooked_fish', 1, { raw_fish: 1 }, 'campfire', 6, 'cooking'),
  bread: R('bread', 1, { wheat: 3 }, 'campfire', 12, 'cooking'),
  stew: R('stew', 1, { vegetables: 2, raw_meat: 1 }, 'campfire', 20, 'cooking'),
  dried_meat: R('dried_meat', 2, { cooked_meat: 2 }, 'campfire', 30, 'cooking'),
  medicine: R('medicine', 1, { herbs: 4 }, 'campfire', 20, 'medicine'),
  bandage: R('bandage', 2, { cloth: 1 }, 'none', 5, 'medicine'),
  medkit: R('medkit', 1, { medicine: 2, bandage: 2, cloth: 1 }, 'workshop', 25, 'medicine'),
  syringe: R('syringe', 1, { medicine: 2, metal: 1, low_grade_fuel: 1 }, 'advanced', 25, 'medicine'),
  // refining
  metal: R('metal', 2, { metal_ore: 2, wood: 1 }, 'furnace', 8),
  sulfur: R('sulfur', 2, { sulfur_ore: 2, wood: 1 }, 'furnace', 8),
  hq_metal: R('hq_metal', 1, { hq_ore: 1, wood: 2 }, 'furnace', 15),
  charcoal: R('charcoal', 2, { wood: 3 }, 'furnace', 6),
  metal_from_scrap: R('metal', 1, { scrap: 2 }, 'workshop', 20),
  cloth: R('cloth', 1, { leather: 1 }, 'workshop', 20),
  low_grade_fuel: R('low_grade_fuel', 4, { animal_fat: 3, cloth: 1 }, 'campfire', 10),
  gunpowder: R('gunpowder', 2, { charcoal: 3, sulfur: 2 }, 'workshop', 10),
  explosive_compound: R('explosive_compound', 1, { gunpowder: 5, sulfur: 3, low_grade_fuel: 2 }, 'advanced', 20),
  gears: R('gears', 1, { metal: 6, scrap: 4 }, 'advanced', 30),
  springs: R('springs', 1, { metal: 4, hq_metal: 1 }, 'advanced', 30),
  pipes: R('pipes', 1, { metal: 6 }, 'workshop', 20),
  gun_frame: R('gun_frame', 1, { hq_metal: 3, metal: 10, springs: 1 }, 'engineering', 60),
  // tier 0
  rock: R('rock', 1, { stone: 2 }, 'none', 2),
  club: R('club', 1, { wood: 2 }, 'none', 10),
  bone_club: R('bone_club', 1, { bone: 4 }, 'none', 10),
  bone_knife: R('bone_knife', 1, { bone: 3 }, 'none', 10),
  spear: R('spear', 1, { wood: 2, stone: 1 }, 'none', 20),
  axe: R('axe', 1, { wood: 2, stone: 2 }, 'none', 25),
  pickaxe: R('pickaxe', 1, { wood: 2, stone: 3 }, 'none', 30),
  fishing_rod: R('fishing_rod', 1, { wood: 2, cloth: 1 }, 'none', 15),
  bow: R('bow', 1, { wood: 3, cloth: 1 }, 'none', 40),
  arrows: R('arrows', 6, { wood: 1, stone: 1 }, 'none', 15),
  canteen: R('canteen', 1, { leather: 2 }, 'none', 20),
  torch: R('torch', 1, { wood: 1, cloth: 1, animal_fat: 1 }, 'none', 5),
  cloth_wraps: R('cloth_wraps', 1, { cloth: 5 }, 'none', 20),
  hide_hood: R('hide_hood', 1, { leather: 3 }, 'none', 20),
  // tier 1 (workshop)
  hammer: R('hammer', 1, { wood: 1, metal: 1 }, 'workshop', 30),
  hoe: R('hoe', 1, { wood: 2, metal: 1 }, 'workshop', 30),
  knife: R('knife', 1, { metal: 1, wood: 1 }, 'workshop', 30),
  metal_axe: R('metal_axe', 1, { metal: 5, wood: 3 }, 'workshop', 40),
  metal_pickaxe: R('metal_pickaxe', 1, { metal: 6, wood: 3 }, 'workshop', 40),
  machete: R('machete', 1, { metal: 4, wood: 1 }, 'workshop', 35),
  crossbow: R('crossbow', 1, { wood: 6, metal: 4, cloth: 2 }, 'workshop', 50),
  pipe_pistol: R('pipe_pistol', 1, { metal: 6, pipes: 1, wood: 2 }, 'workshop', 45),
  pipe_shotgun: R('pipe_shotgun', 1, { metal: 6, pipes: 2, wood: 3 }, 'workshop', 50),
  molotov: R('molotov', 1, { low_grade_fuel: 2, cloth: 1 }, 'workshop', 10),
  bullets: R('bullets', 4, { gunpowder: 1, metal: 1 }, 'workshop', 10),
  shells: R('shells', 3, { gunpowder: 1, metal: 1 }, 'workshop', 10),
  leather_armor: R('leather_armor', 1, { leather: 5, cloth: 2 }, 'workshop', 90),
  wooden_armor: R('wooden_armor', 1, { wood: 18, cloth: 3 }, 'workshop', 60),
  scrap_armor: R('scrap_armor', 1, { metal: 10, scrap: 8, cloth: 2 }, 'workshop', 90),
  metal_helmet: R('metal_helmet', 1, { metal: 8, cloth: 1 }, 'workshop', 45),
  winter_coat: R('winter_coat', 1, { leather: 6, cloth: 6 }, 'workshop', 60),
  lock: R('lock', 1, { metal: 2 }, 'workshop', 25),
  satchel_charge: R('satchel_charge', 1, { gunpowder: 4, cloth: 2, metal: 2 }, 'workshop', 45),
  // tier 2 (advanced workshop)
  sword: R('sword', 1, { metal: 6, wood: 1, leather: 1 }, 'advanced', 90),
  war_hammer: R('war_hammer', 1, { metal: 8, hq_metal: 1, wood: 2 }, 'advanced', 90),
  compound_bow: R('compound_bow', 1, { wood: 6, metal: 4, springs: 1 }, 'advanced', 60),
  revolver: R('revolver', 1, { metal: 10, springs: 1, pipes: 1 }, 'advanced', 60),
  double_barrel: R('double_barrel', 1, { metal: 10, pipes: 2, springs: 1, wood: 4 }, 'advanced', 70),
  hunting_rifle: R('hunting_rifle', 1, { metal: 12, wood: 6, springs: 1, pipes: 1 }, 'advanced', 90),
  pipe_grenade: R('pipe_grenade', 1, { gunpowder: 4, metal: 2, pipes: 1 }, 'advanced', 20),
  rifle_rounds: R('rifle_rounds', 3, { gunpowder: 2, metal: 1 }, 'advanced', 12),
  plate_armor: R('plate_armor', 1, { hq_metal: 8, metal: 12, leather: 4 }, 'advanced', 120),
  heavy_helmet: R('heavy_helmet', 1, { hq_metal: 4, metal: 6, cloth: 2 }, 'advanced', 80),
  binoculars: R('binoculars', 1, { metal: 4, springs: 1, scrap: 4 }, 'advanced', 45),
  // tier 3 (engineering bench)
  smg: R('smg', 1, { hq_metal: 4, gun_frame: 1, springs: 2 }, 'engineering', 120),
  assault_rifle: R('assault_rifle', 1, { hq_metal: 6, gun_frame: 1, springs: 3, wood: 4 }, 'engineering', 150),
  pump_shotgun: R('pump_shotgun', 1, { hq_metal: 4, pipes: 2, springs: 2 }, 'engineering', 120),
  bolt_rifle: R('bolt_rifle', 1, { hq_metal: 6, gun_frame: 1, springs: 2, pipes: 1 }, 'engineering', 150),
  rocket_launcher: R('rocket_launcher', 1, { hq_metal: 8, pipes: 4, electronics: 1 }, 'engineering', 180),
  rockets: R('rockets', 1, { gunpowder: 10, explosive_compound: 1, pipes: 1, metal: 2 }, 'engineering', 30),
  demolition_charge: R('demolition_charge', 1, { explosive_compound: 4, electronics: 1, cloth: 2 }, 'engineering', 60),
  chainsaw: R('chainsaw', 1, { hq_metal: 4, gears: 2, low_grade_fuel: 2 }, 'engineering', 90),
  jackhammer: R('jackhammer', 1, { hq_metal: 4, gears: 2, springs: 1 }, 'engineering', 90),
  // ================================================================ expansion II
  // materials
  rope: R('rope', 1, { cloth: 2 }, 'none', 8),
  tarp: R('tarp', 1, { cloth: 4, animal_fat: 1 }, 'campfire', 15),
  nails: R('nails', 20, { metal: 1 }, 'workshop', 6),
  sheet_metal: R('sheet_metal', 1, { metal: 4 }, 'workshop', 15),
  metal_blade: R('metal_blade', 1, { metal: 3 }, 'workshop', 15),
  rifle_barrel: R('rifle_barrel', 1, { hq_metal: 2, metal: 4 }, 'advanced', 40),
  battery: R('battery', 1, { scrap: 4, sulfur: 2, metal: 1 }, 'advanced', 30),
  sewing_kit: R('sewing_kit', 1, { bone: 2, cloth: 1 }, 'none', 10),
  // ammunition
  bone_arrows: R('bone_arrows', 6, { wood: 1, bone: 1 }, 'none', 12),
  fire_arrows: R('fire_arrows', 4, { arrows: 4, low_grade_fuel: 1, cloth: 1 }, 'none', 10),
  hv_arrows: R('hv_arrows', 4, { wood: 1, metal: 1 }, 'workshop', 12),
  handmade_shells: R('handmade_shells', 3, { gunpowder: 1, stone: 2 }, 'workshop', 10),
  slug_shells: R('slug_shells', 2, { gunpowder: 1, metal: 2 }, 'advanced', 10),
  hv_pistol_rounds: R('hv_pistol_rounds', 4, { gunpowder: 1, metal: 1, hq_metal: 1 }, 'advanced', 12),
  incendiary_pistol_rounds: R('incendiary_pistol_rounds', 4, { gunpowder: 1, metal: 1, sulfur: 1 }, 'advanced', 12),
  incendiary_rifle_rounds: R('incendiary_rifle_rounds', 3, { gunpowder: 2, metal: 1, sulfur: 2 }, 'advanced', 14),
  explosive_rifle_rounds: R('explosive_rifle_rounds', 3, { gunpowder: 2, metal: 1, explosive_compound: 1 }, 'engineering', 16),
  launcher_grenade: R('launcher_grenade', 2, { gunpowder: 4, metal: 2, explosive_compound: 1 }, 'engineering', 20),
  // weapons
  sling: R('sling', 1, { cloth: 2, leather: 1 }, 'none', 10),
  stone_knife: R('stone_knife', 1, { stone: 2, wood: 1 }, 'none', 8),
  bone_spear: R('bone_spear', 1, { wood: 2, bone: 2 }, 'none', 20),
  pitchfork: R('pitchfork', 1, { wood: 4, bone: 2 }, 'none', 20),
  stone_mace: R('stone_mace', 1, { wood: 2, stone: 4, rope: 1 }, 'none', 20),
  longbow: R('longbow', 1, { wood: 5, rope: 1, resin: 1 }, 'workshop', 45),
  cleaver: R('cleaver', 1, { metal_blade: 1, wood: 1 }, 'workshop', 25),
  spiked_club: R('spiked_club', 1, { wood: 3, nails: 20 }, 'workshop', 15),
  nailgun: R('nailgun', 1, { metal: 8, pipes: 1, springs: 1 }, 'workshop', 50),
  hand_cannon: R('hand_cannon', 1, { pipes: 2, metal: 4, wood: 2 }, 'workshop', 40),
  musket: R('musket', 1, { pipes: 1, metal: 5, wood: 5 }, 'workshop', 60),
  tin_bomb: R('tin_bomb', 1, { gunpowder: 3, metal: 1, cloth: 1 }, 'workshop', 10),
  flare: R('flare', 2, { gunpowder: 1, sulfur: 1, cloth: 1 }, 'workshop', 10),
  combat_knife: R('combat_knife', 1, { metal_blade: 1, hq_metal: 1, leather: 1 }, 'advanced', 40),
  longsword: R('longsword', 1, { metal_blade: 2, hq_metal: 2, leather: 1 }, 'advanced', 90),
  battle_axe: R('battle_axe', 1, { metal_blade: 2, hq_metal: 1, wood: 3 }, 'advanced', 80),
  mace: R('mace', 1, { hq_metal: 3, metal: 4, wood: 2 }, 'advanced', 80),
  repeating_crossbow: R('repeating_crossbow', 1, { wood: 6, metal: 6, springs: 2, rope: 1 }, 'advanced', 70),
  lever_rifle: R('lever_rifle', 1, { rifle_barrel: 1, metal: 8, wood: 4, springs: 1 }, 'advanced', 90),
  semi_auto_rifle: R('semi_auto_rifle', 1, { rifle_barrel: 1, metal: 10, springs: 2, gears: 1 }, 'advanced', 100),
  smoke_grenade: R('smoke_grenade', 1, { sulfur: 3, charcoal: 3, metal: 1 }, 'advanced', 15),
  incendiary_grenade: R('incendiary_grenade', 1, { low_grade_fuel: 4, gunpowder: 2, metal: 2 }, 'advanced', 20),
  breaching_charge: R('breaching_charge', 1, { explosive_compound: 2, gunpowder: 4, sheet_metal: 1 }, 'advanced', 40),
  frag_grenade: R('frag_grenade', 1, { explosive_compound: 1, gunpowder: 3, metal: 3 }, 'engineering', 20),
  marksman_rifle: R('marksman_rifle', 1, { rifle_barrel: 1, gun_frame: 1, hq_metal: 4, springs: 2 }, 'engineering', 150),
  light_machine_gun: R('light_machine_gun', 1, { rifle_barrel: 2, gun_frame: 1, hq_metal: 8, gears: 2, springs: 3 }, 'engineering', 180),
  flamethrower: R('flamethrower', 1, { propane_tank: 1, pipes: 3, hq_metal: 4, springs: 1 }, 'engineering', 120),
  grenade_launcher: R('grenade_launcher', 1, { pipes: 2, gun_frame: 1, hq_metal: 6, springs: 2 }, 'engineering', 150),
  // armour & shields
  bone_armor: R('bone_armor', 1, { bone: 12, rope: 2 }, 'none', 40),
  bone_helmet: R('bone_helmet', 1, { bone: 5, leather: 1 }, 'none', 20),
  fur_cloak: R('fur_cloak', 1, { leather: 6, sewing_kit: 1 }, 'none', 40),
  padded_jacket: R('padded_jacket', 1, { cloth: 10, sewing_kit: 1 }, 'workshop', 50),
  bucket_helmet: R('bucket_helmet', 1, { metal: 4 }, 'workshop', 20),
  road_sign_vest: R('road_sign_vest', 1, { sheet_metal: 2, scrap: 6, rope: 2 }, 'workshop', 60),
  ghillie_suit: R('ghillie_suit', 1, { cloth: 8, rope: 4, sewing_kit: 1 }, 'workshop', 60),
  chainmail: R('chainmail', 1, { metal: 20, hq_metal: 2 }, 'advanced', 120),
  gas_mask: R('gas_mask', 1, { lens: 1, leather: 2, charcoal: 4 }, 'advanced', 45),
  hazmat_suit: R('hazmat_suit', 1, { tarp: 3, cloth: 6, sewing_kit: 1, lens: 1 }, 'advanced', 90),
  juggernaut_armor: R('juggernaut_armor', 1, { hq_metal: 20, sheet_metal: 6, leather: 8 }, 'engineering', 200),
  night_vision: R('night_vision', 1, { lens: 2, electronics: 1, battery: 2 }, 'engineering', 90),
  wooden_shield: R('wooden_shield', 1, { wood: 8, rope: 1 }, 'none', 20),
  scrap_shield: R('scrap_shield', 1, { sheet_metal: 2, wood: 2 }, 'workshop', 35),
  riot_shield: R('riot_shield', 1, { hq_metal: 3, lens: 2, leather: 2 }, 'advanced', 60),
  // tools & attachments
  bone_sickle: R('bone_sickle', 1, { bone: 3, wood: 1 }, 'none', 12),
  gourd: R('gourd', 1, { wood: 2, resin: 1 }, 'none', 10),
  metal_sickle: R('metal_sickle', 1, { metal_blade: 1, wood: 1 }, 'workshop', 25),
  shovel: R('shovel', 1, { sheet_metal: 1, wood: 3 }, 'workshop', 25),
  sledgehammer: R('sledgehammer', 1, { metal: 10, wood: 3 }, 'workshop', 40),
  crowbar: R('crowbar', 1, { metal: 4 }, 'workshop', 25),
  fishing_net: R('fishing_net', 1, { rope: 6 }, 'none', 40),
  lantern: R('lantern', 1, { metal: 3, lens: 1, low_grade_fuel: 2 }, 'workshop', 25),
  water_jug: R('water_jug', 1, { metal: 3, resin: 1 }, 'workshop', 20),
  sleeping_bag: R('sleeping_bag', 1, { cloth: 6, tarp: 1, sewing_kit: 1 }, 'workshop', 40),
  backpack: R('backpack', 1, { leather: 4, cloth: 4, rope: 2, sewing_kit: 1 }, 'workshop', 50),
  spyglass: R('spyglass', 1, { lens: 2, metal: 2 }, 'workshop', 30),
  lockpick: R('lockpick', 1, { hq_metal: 1, springs: 1 }, 'advanced', 30),
  flashlight: R('flashlight', 1, { lens: 1, battery: 1, metal: 2 }, 'advanced', 30),
  large_backpack: R('large_backpack', 1, { leather: 6, tarp: 2, rope: 4, sewing_kit: 1 }, 'advanced', 70),
  scope: R('scope', 1, { lens: 2, metal: 3, hq_metal: 1 }, 'advanced', 45),
  silencer: R('silencer', 1, { pipes: 1, metal: 4, cloth: 2 }, 'advanced', 40),
  laser_sight: R('laser_sight', 1, { lens: 1, battery: 1, electronics: 1 }, 'engineering', 45),
  // food & medical
  flatbread: R('flatbread', 1, { wheat: 2 }, 'campfire', 8, 'cooking'),
  porridge: R('porridge', 1, { wheat: 2, water: 1 }, 'campfire', 10, 'cooking'),
  fish_soup: R('fish_soup', 1, { raw_fish: 2, water: 1 }, 'campfire', 20, 'cooking'),
  vegetable_soup: R('vegetable_soup', 1, { vegetables: 2, water: 1 }, 'campfire', 20, 'cooking'),
  meat_pie: R('meat_pie', 1, { bread: 1, cooked_meat: 1, animal_fat: 1 }, 'campfire', 25, 'cooking'),
  pemmican: R('pemmican', 2, { dried_meat: 1, berries: 4, animal_fat: 1 }, 'none', 15, 'cooking'),
  smoked_fish: R('smoked_fish', 2, { cooked_fish: 2 }, 'campfire', 30, 'cooking'),
  berry_tea: R('berry_tea', 1, { berries: 3, water: 1 }, 'campfire', 6, 'cooking'),
  herbal_tea: R('herbal_tea', 1, { herbs: 2, water: 1 }, 'campfire', 6, 'cooking'),
  herbal_poultice: R('herbal_poultice', 2, { herbs: 3, cloth: 1 }, 'none', 8, 'medicine'),
  suture_kit: R('suture_kit', 1, { sewing_kit: 1, medicine: 1, cloth: 1 }, 'workshop', 20, 'medicine'),
  painkillers: R('painkillers', 2, { herbs: 4, medicine: 1 }, 'campfire', 20, 'medicine'),
  antibiotics: R('antibiotics', 1, { medicine: 3, sulfur: 1 }, 'advanced', 30, 'medicine'),
  adrenaline_shot: R('adrenaline_shot', 1, { syringe: 1, medicine: 2, battery: 1 }, 'engineering', 30, 'medicine'),
  blood_bag: R('blood_bag', 1, { medicine: 3, tarp: 1, syringe: 1 }, 'engineering', 40, 'medicine'),
  // recycling at monuments: scrap becomes the components better gear needs
  recycle_metal: R('metal', 3, { scrap: 3 }, 'recycler', 4),
  recycle_springs: R('springs', 1, { scrap: 6 }, 'recycler', 6),
  recycle_gears: R('gears', 1, { scrap: 6 }, 'recycler', 6),
  recycle_pipes: R('pipes', 1, { scrap: 5 }, 'recycler', 5),
  recycle_sheet_metal: R('sheet_metal', 1, { scrap: 4 }, 'recycler', 4),
  recycle_electronics: R('electronics', 1, { scrap: 15 }, 'recycler', 10),
  recycle_hq_metal: R('hq_metal', 1, { scrap: 5 }, 'recycler', 8),
};

/** Finds the recipe for an item or recipe id, preferring one whose inputs the inventory already covers. */
export function findRecipe(nameOrId: string, inv: Record<string, number> = {}): { id: string; recipe: Recipe } | null {
  if (RECIPES[nameOrId] && RECIPES[nameOrId].output === nameOrId) {
    const alts = Object.entries(RECIPES).filter(([, r]) => r.output === nameOrId);
    const ok = alts.find(([, r]) => Object.entries(r.inputs).every(([k, q]) => (inv[k] ?? 0) >= q));
    const pick = ok ?? alts[0];
    return { id: pick[0], recipe: pick[1] };
  }
  if (RECIPES[nameOrId]) return { id: nameOrId, recipe: RECIPES[nameOrId] };
  const alts = Object.entries(RECIPES).filter(([, r]) => r.output === nameOrId);
  if (!alts.length) return null;
  const ok = alts.find(([, r]) => Object.entries(r.inputs).every(([k, q]) => (inv[k] ?? 0) >= q));
  const pick = ok ?? alts[0];
  return { id: pick[0], recipe: pick[1] };
}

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
  /** Found in the world (monuments), never built by agents. */
  unbuildable?: boolean;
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
  S({ id: 'furnace', name: 'Furnace', w: 1, h: 2, blocks: true, materials: { stone: 20, wood: 10 }, labor: 80, hp: 250, desc: 'Smelts ore into metal, sulfur and high-grade metal, and wood into charcoal.' }),
  S({ id: 'advanced_workshop', name: 'Advanced workshop', w: 3, h: 2, blocks: true, materials: { metal: 20, hq_metal: 4, wood: 20, stone: 10 }, labor: 350, hp: 500, desc: 'Tier 2 workbench: guns, grenades, plate armour, components. Also does everything a workshop does.' }),
  S({ id: 'engineering_bench', name: 'Engineering bench', w: 3, h: 2, blocks: true, materials: { hq_metal: 12, metal: 30, gears: 4, electronics: 1 }, labor: 500, hp: 600, desc: 'Tier 3 workbench: military weapons, rockets, demolition charges, power tools. Does everything lower benches do.' }),
  S({ id: 'rain_collector', name: 'Rain collector', w: 1, h: 1, blocks: true, materials: { wood: 10, cloth: 4 }, labor: 60, hp: 120, storage: 10, desc: 'Fills with drinkable water over time (more in rain); take "water" from it or drink beside it.' }),
  S({ id: 'spike_trap', name: 'Spike trap', w: 1, h: 1, blocks: false, materials: { wood: 6 }, labor: 20, hp: 50, desc: 'Hidden spikes: anyone outside your group who steps on it is badly hurt. Breaks after triggering.' }),
  S({ id: 'auto_turret', name: 'Auto-turret', w: 1, h: 1, blocks: true, materials: { hq_metal: 10, metal: 20, electronics: 2, gears: 2 }, labor: 250, hp: 400, storage: 12, desc: 'Shoots anyone within 8 tiles who is not you, your group or an ally. Load it with rifle rounds or pistol rounds using "store".' }),
  S({ id: 'recycler', name: 'Recycler', w: 1, h: 1, blocks: true, materials: {}, labor: 0, hp: 5000, unbuildable: true, desc: 'An old machine at monuments that turns scrap into metal, high-grade metal, springs, gears, pipes, sheet metal and electronics (craft them while standing next to it).' }),
  S({ id: 'banner', name: 'Banner', w: 1, h: 1, blocks: false, materials: { wood: 2, cloth: 1 }, labor: 10, hp: 40, desc: 'Marks a claim. Carries a label. Counts strongly toward territory.' }),
].map((d) => [d.id, d]));

// ---------------------------------------------------------------- resource nodes & animals

export type NodeKind = 'tree' | 'pine' | 'berry_bush' | 'herb' | 'rock' | 'ore' | 'sulfur_ore' | 'hq_ore' | 'wild_wheat' | 'scrap_heap';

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
  ore: { kind: 'ore', yields: 'metal_ore', resource: 'metal_ore', blocks: true, minutesPerUnit: 10, needsTool: 'pickaxe' },
  sulfur_ore: { kind: 'sulfur_ore', yields: 'sulfur_ore', resource: 'sulfur_ore', blocks: true, minutesPerUnit: 10, needsTool: 'pickaxe' },
  hq_ore: { kind: 'hq_ore', yields: 'hq_ore', resource: 'hq_ore', blocks: true, minutesPerUnit: 20, needsTool: 'metal_pickaxe' },
  wild_wheat: { kind: 'wild_wheat', yields: 'wheat', resource: 'wheat', blocks: false, minutesPerUnit: 2 },
  scrap_heap: { kind: 'scrap_heap', yields: 'scrap', resource: 'scrap', blocks: true, minutesPerUnit: 5 },
};

export const GATHERABLE = ['wood', 'stone', 'metal_ore', 'sulfur_ore', 'hq_ore', 'berries', 'herbs', 'wheat', 'scrap'] as const;

export type AnimalKind = 'rabbit' | 'deer' | 'boar' | 'wolf';
export interface AnimalDef {
  kind: AnimalKind; hp: number; speed: number; damage: number; aggressive: boolean;
  drops: Record<string, number>;
}
export const ANIMALS: Record<AnimalKind, AnimalDef> = {
  rabbit: { kind: 'rabbit', hp: 8, speed: 1.1, damage: 0, aggressive: false, drops: { raw_meat: 1, animal_fat: 1 } },
  deer: { kind: 'deer', hp: 30, speed: 1.2, damage: 0, aggressive: false, drops: { raw_meat: 4, leather: 2, bone: 2, animal_fat: 2 } },
  boar: { kind: 'boar', hp: 45, speed: 0.9, damage: 7, aggressive: false, drops: { raw_meat: 5, leather: 2, bone: 3, animal_fat: 3 } },
  wolf: { kind: 'wolf', hp: 40, speed: 1.15, damage: 9, aggressive: true, drops: { raw_meat: 2, leather: 2, bone: 2, animal_fat: 1 } },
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
