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
  I({ id: 'axe', name: 'Stone axe', category: 'tool', weight: 2, value: 8, damage: 10, range: 1.3, toolFor: ['wood'], tier: 0, gatherMul: { wood: 2 }, desc: 'Doubles wood gathering. Usable as a weapon.' }),
  I({ id: 'pickaxe', name: 'Stone pickaxe', category: 'tool', weight: 2.5, value: 8, damage: 9, range: 1.3, toolFor: ['stone', 'metal_ore', 'sulfur_ore'], tier: 0, gatherMul: { stone: 2, metal_ore: 1, sulfur_ore: 1 }, desc: 'Needed to mine metal and sulfur ore; doubles stone gathering.' }),
  I({ id: 'fishing_rod', name: 'Fishing rod', category: 'tool', weight: 1, value: 5, toolFor: ['fish'], tier: 0, desc: 'Greatly improves fishing.' }),
  I({ id: 'hammer', name: 'Hammer', category: 'tool', weight: 1.5, value: 6, damage: 7, range: 1.2, toolFor: ['build'], tier: 1, desc: 'Speeds up construction.' }),
  I({ id: 'hoe', name: 'Hoe', category: 'tool', weight: 1.5, value: 5, toolFor: ['farm'], tier: 1, desc: 'Improves harvests.' }),
  I({ id: 'knife', name: 'Knife', category: 'weapon', weight: 0.4, value: 6, damage: 8, range: 1.2, toolFor: ['hunt'], tier: 1, desc: 'Butchering and close combat.' }),
  I({ id: 'club', name: 'Club', category: 'weapon', weight: 1.5, value: 2, damage: 8, range: 1.3, tier: 0, desc: 'A heavy stick.' }),
  I({ id: 'spear', name: 'Spear', category: 'weapon', weight: 1.5, value: 5, damage: 12, range: 1.8, toolFor: ['hunt', 'fish'], tier: 0, desc: 'Reach weapon, also used for hunting.' }),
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
  I({ id: 'metal_axe', name: 'Metal axe', category: 'tool', weight: 2.2, value: 14, damage: 13, range: 1.3, toolFor: ['wood'], tier: 1, gatherMul: { wood: 3 }, desc: 'Triples wood gathering.' }),
  I({ id: 'metal_pickaxe', name: 'Metal pickaxe', category: 'tool', weight: 2.8, value: 14, damage: 12, range: 1.3, toolFor: ['stone', 'metal_ore', 'sulfur_ore', 'hq_ore'], tier: 1, gatherMul: { stone: 3, metal_ore: 2, sulfur_ore: 2, hq_ore: 1 }, desc: 'Mines faster and can mine high-grade ore.' }),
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
  I({ id: 'war_hammer', name: 'War hammer', category: 'weapon', weight: 3.5, value: 22, damage: 24, range: 1.4, cooldown: 3, tier: 2, desc: 'Heavy and slow; crushes armour.' }),
  I({ id: 'compound_bow', name: 'Compound bow', category: 'weapon', weight: 1.5, value: 22, damage: 18, range: 10, ammo: 'arrows', cooldown: 3, tier: 2, desc: 'Strong, accurate bow. Uses arrows.' }),
  I({ id: 'revolver', name: 'Revolver', category: 'weapon', weight: 1.3, value: 30, damage: 25, range: 8, ammo: 'bullets', cooldown: 2, tier: 2, desc: 'Reliable six-shooter.' }),
  I({ id: 'double_barrel', name: 'Double-barrel shotgun', category: 'weapon', weight: 3, value: 32, damage: 48, range: 4, ammo: 'shells', cooldown: 3, tier: 2, desc: 'Two shells, huge damage at close range.' }),
  I({ id: 'hunting_rifle', name: 'Hunting rifle', category: 'weapon', weight: 3.5, value: 40, damage: 42, range: 13, ammo: 'rifle_rounds', cooldown: 4, tier: 2, desc: 'Long-range bolt rifle.' }),
  I({ id: 'pipe_grenade', name: 'Pipe grenade', category: 'weapon', weight: 0.8, value: 15, throwable: true, explosive: { agent: 50, structure: 60, radius: 2.5 }, tier: 2, desc: 'Thrown explosive (action "throw").' }),
  I({ id: 'plate_armor', name: 'Plate armour', category: 'armor', weight: 9, value: 60, armor: 0.5, slot: 'body', slow: 0.85, tier: 2, desc: 'High-grade metal plates. Halves damage; slows you down.' }),
  I({ id: 'heavy_helmet', name: 'Heavy helmet', category: 'armor', weight: 2.5, value: 35, armor: 0.28, slot: 'head', slow: 0.97, tier: 2, desc: 'Full-face high-grade helmet.' }),
  I({ id: 'riot_helmet', name: 'Riot helmet', category: 'armor', weight: 1.5, value: 25, armor: 0.2, slot: 'head', tier: 2, desc: 'Pre-collapse riot helmet. Found, not made.' }),
  I({ id: 'rifle_rounds', name: 'Rifle rounds', category: 'ammo', weight: 0.04, value: 5, desc: 'Ammunition for rifles.' }),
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
  I({ id: 'chainsaw', name: 'Chainsaw', category: 'tool', weight: 4, value: 60, damage: 16, range: 1.3, toolFor: ['wood'], tier: 3, gatherMul: { wood: 5 }, desc: 'Cuts wood five times faster.' }),
  I({ id: 'jackhammer', name: 'Jackhammer', category: 'tool', weight: 5, value: 60, damage: 12, range: 1.2, toolFor: ['stone', 'metal_ore', 'sulfur_ore', 'hq_ore'], tier: 3, gatherMul: { stone: 5, metal_ore: 4, sulfur_ore: 4, hq_ore: 3 }, desc: 'Mines five times faster.' }),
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

export type Station = 'none' | 'campfire' | 'furnace' | 'workshop' | 'advanced' | 'engineering';
/** Higher workbenches can also make everything lower benches can. */
export const STATION_RANK: Record<Station, number> = { none: 0, campfire: 0, furnace: 0, workshop: 1, advanced: 2, engineering: 3 };
export const STATION_STRUCTURE: Record<Station, string | null> = { none: null, campfire: 'campfire', furnace: 'furnace', workshop: 'workshop', advanced: 'advanced_workshop', engineering: 'engineering_bench' };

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
  S({ id: 'advanced_workshop', name: 'Advanced workshop', w: 3, h: 2, blocks: true, materials: { metal: 25, hq_metal: 4, wood: 20, stone: 10 }, labor: 350, hp: 500, desc: 'Tier 2 workbench: guns, grenades, plate armour, components. Also does everything a workshop does.' }),
  S({ id: 'engineering_bench', name: 'Engineering bench', w: 3, h: 2, blocks: true, materials: { hq_metal: 12, metal: 30, gears: 4, electronics: 1 }, labor: 500, hp: 600, desc: 'Tier 3 workbench: military weapons, rockets, demolition charges, power tools. Does everything lower benches do.' }),
  S({ id: 'rain_collector', name: 'Rain collector', w: 1, h: 1, blocks: true, materials: { wood: 10, cloth: 4 }, labor: 60, hp: 120, storage: 10, desc: 'Fills with drinkable water over time (more in rain); take "water" from it or drink beside it.' }),
  S({ id: 'spike_trap', name: 'Spike trap', w: 1, h: 1, blocks: false, materials: { wood: 6 }, labor: 20, hp: 50, desc: 'Hidden spikes: anyone outside your group who steps on it is badly hurt. Breaks after triggering.' }),
  S({ id: 'auto_turret', name: 'Auto-turret', w: 1, h: 1, blocks: true, materials: { hq_metal: 10, metal: 20, electronics: 2, gears: 2 }, labor: 250, hp: 400, storage: 12, desc: 'Shoots anyone within 8 tiles who is not you, your group or an ally. Load it with rifle rounds or pistol rounds using "store".' }),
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
