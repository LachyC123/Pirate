import { Rng } from '../../shared/rng';
import { PERSONALITY_TRAITS, SKILLS, NODES, T, type Trait, type Skill } from '../../shared/catalog';
import type { ExperimentConfig, ModelGroup } from '../../shared/config';
import type { Agent, Relationship } from './types';
import type { World } from './world';

const FIRST_NAMES = [
  'Ava', 'Marcus', 'Elias', 'Noor', 'Tomas', 'Priya', 'Kofi', 'Mei', 'Rafael', 'Ingrid', 'Dmitri', 'Amara', 'Jonah', 'Leila', 'Mateo', 'Hana',
  'Oskar', 'Zainab', 'Felix', 'Sofia', 'Kwame', 'Yuki', 'Rowan', 'Esme', 'Tariq', 'Clara', 'Bao', 'Freya', 'Idris', 'Lucia', 'Arjun', 'Nadia',
  'Silas', 'Thandiwe', 'Hugo', 'Anya', 'Malik', 'Greta', 'Diego', 'Ines', 'Kenji', 'Maeve', 'Omar', 'Lena', 'Caleb', 'Aiko', 'Viktor', 'Zara',
  'Emeka', 'Rosa', 'Lars', 'Farah', 'Theo', 'Sana', 'Bruno', 'Ola', 'Nikolai', 'Imani', 'Jasper', 'Mira', 'Andile', 'Paloma', 'Cyrus', 'Elin',
  'Ravi', 'Talia', 'Gideon', 'Yara', 'Wen', 'Astrid', 'Kai', 'Nia', 'Matthias', 'Selin', 'Joaquin', 'Ruth', 'Hamid', 'Bianca', 'Soren', 'Adaeze',
  'Luca', 'Keiko', 'Abel', 'Marisol', 'Pavel', 'Chiara', 'Desmond', 'Fatima', 'Ezra', 'Linnea', 'Haruto', 'Wanjiru', 'Callum', 'Dalia', 'Ibrahim', 'Saoirse',
  'Tobias', 'Amaya', 'Rustam', 'Celeste', 'Nnamdi', 'Vera', 'Quentin', 'Leilani', 'Bjorn', 'Esperanza', 'Jun', 'Olamide', 'Ferdinand', 'Ayla', 'Santiago', 'Kalinda',
];

const BACKGROUNDS = [
  'nurse', 'mechanic', 'schoolteacher', 'farmhand', 'carpenter', 'accountant', 'army veteran', 'chef', 'student', 'shopkeeper',
  'hunter', 'fisher', 'electrician', 'social worker', 'truck driver', 'paramedic', 'librarian', 'construction worker', 'lawyer', 'gardener',
  'musician', 'priest', 'security guard', 'tailor', 'pharmacist', 'miner', 'baker', 'park ranger', 'office clerk', 'blacksmith hobbyist',
  'factory worker', 'translator', 'veterinarian', 'salesperson', 'boxer', 'engineer', 'nanny', 'bartender', 'scout leader', 'retired police officer',
];

const BACKGROUND_SKILLS: Record<string, Partial<Record<Skill, number>>> = {
  'nurse': { medicine: 45 }, paramedic: { medicine: 40, combat: 5 }, pharmacist: { medicine: 35 }, veterinarian: { medicine: 25, hunting: 10 },
  mechanic: { crafting: 35 }, engineer: { crafting: 25, building: 20 }, electrician: { crafting: 25 }, 'blacksmith hobbyist': { crafting: 40 },
  carpenter: { building: 40, crafting: 15 }, 'construction worker': { building: 40 }, 'factory worker': { crafting: 20, building: 10 },
  farmhand: { farming: 40, foraging: 15 }, gardener: { farming: 30, foraging: 20 }, chef: { cooking: 45 }, baker: { cooking: 35 }, bartender: { persuasion: 20, cooking: 10 },
  hunter: { hunting: 40, combat: 15 }, fisher: { fishing: 45 }, 'park ranger': { foraging: 25, hunting: 15 }, 'scout leader': { foraging: 25, building: 10 },
  'army veteran': { combat: 40 }, boxer: { combat: 35 }, 'security guard': { combat: 25 }, 'retired police officer': { combat: 25, persuasion: 15 },
  lawyer: { persuasion: 40 }, salesperson: { persuasion: 35 }, priest: { persuasion: 30, medicine: 5 }, 'social worker': { persuasion: 25 }, translator: { persuasion: 25 },
  tailor: { crafting: 25 }, miner: { building: 15, crafting: 10 }, schoolteacher: { persuasion: 20 }, librarian: { medicine: 10, crafting: 10 },
};

export function emptyRelationship(): Relationship {
  return { trust: 0, affinity: 0, fear: 0, respect: 0, loyalty: 0, suspicion: 0, gratitude: 0, resentment: 0, familiarity: 0, notes: [], lastInteractionTick: 0, interactions: 0 };
}

export function createAgents(config: ExperimentConfig, world: World): Agent[] {
  const rng = new Rng('agents:' + config.seed);
  const total = config.groups.reduce((s, g) => s + g.count, 0);
  const names = rng.shuffle([...FIRST_NAMES]).slice(0, total);
  const spawns = spawnPoints(config, world, total, rng);
  const assignments: ModelGroup[] = [];
  for (const g of config.groups) for (let i = 0; i < g.count; i++) assignments.push(g);
  // interleave groups spatially so no model group is advantaged by geography
  const spawnOrder = rng.shuffle(spawns.map((_, i) => i));

  const identical: Record<Trait, number> = Object.fromEntries(PERSONALITY_TRAITS.map((t) => [t, 50])) as Record<Trait, number>;
  const chunkW = Math.ceil(world.w / 8), chunkH = Math.ceil(world.h / 8);

  return assignments.map((g, i) => {
    const personality = config.personality === 'identical'
      ? { ...identical }
      : Object.fromEntries(PERSONALITY_TRAITS.map((t) => [t, clamp(Math.round(config.personality === 'moderate' ? rng.gauss(50, 12) : rng.gauss(50, 22)), 2, 98)])) as Record<Trait, number>;
    const background = config.personality === 'identical' ? 'ordinary citizen' : rng.pick(BACKGROUNDS);
    const skills = Object.fromEntries(SKILLS.map((s) => [s, config.personality === 'identical' ? 15 : rng.int(5, 25)])) as Record<Skill, number>;
    for (const [s, v] of Object.entries(BACKGROUND_SKILLS[background] ?? {})) skills[s as Skill] = Math.min(95, skills[s as Skill] + (v ?? 0));
    const [sx, sy] = spawns[spawnOrder[i]];
    const id = `agent_${String(i + 1).padStart(3, '0')}`;
    const inv: Record<string, number> = {};
    if (config.startingEquipment === 'basic') { inv.berries = 4; inv.canned_food = 1; inv.bandage = 1; }
    else if (config.startingEquipment === 'random') {
      inv.berries = rng.int(0, 6);
      const extra = rng.pick(['knife', 'canteen', 'axe', 'spear', 'fishing_rod', 'bandage', 'medicine', 'cloth', 'seeds', 'canned_food']);
      inv[extra] = (inv[extra] ?? 0) + (extra === 'seeds' || extra === 'cloth' ? 3 : 1);
      if (inv.canteen) inv.water = 2;
    }
    if (config.startingEquipment !== 'none') { inv.rock = 1; inv.torch = 1; } // everyone wakes with a rock and a torch
    for (const k of Object.keys(inv)) if (!inv[k]) delete inv[k];
    const a: Agent = {
      id, index: i, name: names[i], alive: true, bornTick: 0, deathTick: null, causeOfDeath: null,
      background,
      appearance: {
        skin: rng.int(0, 5), hair: rng.int(0, 7), hairStyle: rng.int(0, 5), shirt: rng.int(0, 11), pants: rng.int(0, 5), build: rng.int(0, 2), accessory: rng.chance(0.3) ? rng.int(1, 3) : 0,
      },
      personality, skills,
      modelGroupId: g.id, controller: g.controller, provider: g.controller === 'llm' ? (g.provider ?? 'anthropic') : null,
      model: g.controller === 'llm' ? (g.model ?? null) : g.controller === 'mock' ? 'mock-deterministic' : 'utility-ai',
      memoryProfile: g.memory, effort: g.effort, fallbackActive: false,
      x: sx + 0.5, y: sy + 0.5, facing: 0, anim: 'idle', path: null, pathIndex: 0, pathGoal: null,
      health: 100, satiety: rng.int(70, 85), hydration: rng.int(70, 85), energy: rng.int(80, 95), bleeding: 0, illness: 0, cold: 0,
      sleeping: false, sleepingIn: null, surrenderedTo: null, surrenderTick: 0,
      inventory: inv, equipped: { weapon: null, armor: null, head: null }, currency: {},
      thought: '', emotion: 'uncertain', shortTermGoal: '', longTermGoal: '', beliefs: [], selfImage: '',
      combatStance: 'flee', reconsiderWhen: [], task: null, queue: [], suspendedQueue: null, feedback: [], triggers: ['first_awakening'],
      pending: false, pendingSince: 0, lastDecisionTick: -9999, decisionCount: 0, invalidDecisions: 0, failedActions: 0, completedActions: 0,
      lastReflectionDay: 0, lastDecision: null, awaitingReplyFrom: null, lastAttackedBy: null, lastAttackedTick: -9999, combatTarget: null,
      explored: new Uint8Array(chunkW * chunkH), knownPlaces: {}, knownAgents: {}, knownNodes: {}, knownStructures: {}, relationships: {},
      groupId: null, conversationId: null,
      stats: { foodEaten: 0, gathered: {}, given: 0, received: 0, damageDealt: 0, kills: 0, treated: 0, built: 0, conversations: 0, stolen: 0, trades: 0, raids: 0, farmed: 0, searched: 0 },
    };
    for (const k of ['knife', 'axe', 'spear', 'rock'] as const) if (a.inventory[k] && !a.equipped.weapon) a.equipped.weapon = k;
    return a;
  });
}

function spawnPoints(config: ExperimentConfig, world: World, total: number, rng: Rng): [number, number][] {
  const { w, h } = world;
  const pts: [number, number][] = [];
  const ok = (x: number, y: number) => {
    if (!world.inBounds(x, y)) return false;
    const i = world.idx(x, y);
    if (!world.mainland[i] || !world.passable(x, y)) return false;
    // nobody wakes up inside (or right beside) a monument's walls
    if (world.monuments.some((m) => x >= m.x - 6 && x < m.x + m.w + 6 && y >= m.y - 6 && y < m.y + m.h + 6)) return false;
    const t = world.terrain[i];
    return t !== T.FLOOR && t !== T.SHALLOW && t !== T.BRIDGE;
  };
  // fairness: every spawn should have fresh water and food within reasonable reach
  const fair = (x: number, y: number) => {
    let water = false, food = false;
    for (let dy = -28; dy <= 28 && !(water && food); dy += 2) for (let dx = -28; dx <= 28; dx += 2) {
      const xx = x + dx, yy = y + dy;
      if (!world.inBounds(xx, yy)) continue;
      const i = world.idx(xx, yy);
      if (world.fresh[i]) water = true;
      const ni = world.nodeAt[i];
      if (ni >= 0 && Math.abs(dx) < 20 && Math.abs(dy) < 20) { const k = world.nodes[ni].kind; if (k === 'berry_bush' || k === 'wild_wheat') food = true; }
    }
    return water && food;
  };
  const minSep = config.spawn === 'clustered' ? 2 : Math.max(3, Math.sqrt((w * h * 0.5) / total) * 0.6);
  let centers: [number, number][] = [];
  if (config.spawn === 'clustered') {
    for (let tries = 0; tries < 2000 && centers.length < 5; tries++) {
      const x = rng.int(10, w - 11), y = rng.int(10, h - 11);
      if (ok(x, y) && fair(x, y) && centers.every(([cx, cy]) => Math.hypot(cx - x, cy - y) > Math.min(w, h) / 3.5)) centers.push([x, y]);
    }
  }
  for (let tries = 0; tries < 60000 && pts.length < total; tries++) {
    let x: number, y: number;
    if (config.spawn === 'clustered' && centers.length) {
      const [cx, cy] = centers[pts.length % centers.length];
      x = Math.round(cx + rng.gauss(0, 6)); y = Math.round(cy + rng.gauss(0, 6));
    } else if (config.spawn === 'center') {
      x = Math.round(w / 2 + rng.gauss(0, w / 9)); y = Math.round(h / 2 + rng.gauss(0, h / 9));
    } else if (config.spawn === 'coast') {
      x = rng.int(2, w - 3); y = rng.int(2, h - 3);
      let nearSand = false;
      for (let dy = -3; dy <= 3 && !nearSand; dy++) for (let dx = -3; dx <= 3; dx++) if (world.terrainAt(x + dx, y + dy) === T.SAND) { nearSand = true; break; }
      if (!nearSand) continue;
    } else {
      x = rng.int(3, w - 4); y = rng.int(3, h - 4);
    }
    if (!ok(x, y)) continue;
    const sep = tries > 40000 ? minSep / 3 : minSep;
    if (pts.some(([px, py]) => Math.hypot(px - x, py - y) < sep)) continue;
    if (tries < 50000 && config.spawn !== 'clustered' && !fair(x, y)) continue;
    pts.push([x, y]);
  }
  // final fallback: any mainland tile
  while (pts.length < total) {
    const x = rng.int(0, w - 1), y = rng.int(0, h - 1);
    if (ok(x, y)) pts.push([x, y]);
  }
  void NODES;
  return pts;
}

function clamp(v: number, a: number, b: number) { return Math.max(a, Math.min(b, v)); }

export function describePersonality(p: Record<Trait, number>): string {
  const words: Record<Trait, [string, string]> = {
    aggression: ['gentle and slow to anger', 'quick to anger and confrontational'],
    empathy: ['emotionally detached', 'deeply empathetic'],
    ambition: ['content with little', 'highly ambitious'],
    courage: ['cautious and easily frightened', 'brave'],
    loyalty: ['loyal mostly to yourself', 'intensely loyal to those you trust'],
    sociability: ['solitary and reserved', 'outgoing and sociable'],
    curiosity: ['set in your ways', 'curious and exploratory'],
    patience: ['impatient', 'very patient'],
    honesty: ['comfortable bending the truth', 'scrupulously honest'],
    riskTolerance: ['risk-averse', 'a risk-taker'],
    generosity: ['protective of what is yours', 'generous'],
    paranoia: ['trusting', 'suspicious of others'],
    conscientiousness: ['disorganised and spontaneous', 'disciplined and organised'],
    authority: ['uninterested in power', 'drawn to leading and controlling others'],
  };
  const parts: string[] = [];
  for (const t of PERSONALITY_TRAITS) {
    const v = p[t];
    if (v >= 68) parts.push(words[t][1]);
    else if (v <= 32) parts.push(words[t][0]);
  }
  return parts.length ? parts.join(', ') : 'fairly balanced in temperament';
}
