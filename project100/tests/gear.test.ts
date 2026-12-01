import { describe, it, expect } from 'vitest';
import { ExperimentConfigSchema, type ExperimentConfig } from '../src/shared/config';
import type { Decision, Action } from '../src/shared/decision';
import { Simulation } from '../src/server/sim/simulation';
import { makeSite } from '../src/server/sim/actions';
import { armorOf } from '../src/server/sim/gear';
import { lootFor } from '../src/server/sim/loot';
import { buildContext } from '../src/server/ai/context';
import { systemPrompt } from '../src/server/ai/prompt';
import type { Agent, Structure } from '../src/server/sim/types';
import { ITEMS, RECIPES, STRUCTURES, NODES, findRecipe } from '../src/shared/catalog';
import { Rng } from '../src/shared/rng';

function cfg(over: Partial<ExperimentConfig> = {}, n = 4): ExperimentConfig {
  return ExperimentConfigSchema.parse({ name: 't', seed: 'gear-seed', mapSize: 'small', budgetUsd: 0, wildlife: false, groups: [{ id: 't', label: 'T', count: n, controller: 'traditional' }], ...over });
}
const dec = (action: Action): Decision => ({ thought: 't', emotion: 'calm', shortTermGoal: '', longTermGoal: '', action });
const run = (sim: Simulation, n: number) => { for (let i = 0; i < n; i++) sim.step(); };
function place(sim: Simulation, b: Agent, x: number, y: number) { const p = sim.world.nearestPassable(x, y, 6)!; b.x = p[0] + 0.5; b.y = p[1] + 0.5; sim.world.updateAgentCell(b.id, b.x, b.y); }
/** A finished structure owned by `a`, placed near them. */
function built(sim: Simulation, a: Agent, type: string, dx = 2): Structure {
  const [x, y] = sim.world.findPlacement(type, Math.floor(a.x) + dx, Math.floor(a.y), 8)!;
  const s = makeSite(sim, a, type, x, y, false);
  s.complete = true; s.labor = STRUCTURES[type].labor; s.hp = s.maxHp = STRUCTURES[type].hp;
  sim.world.addStructure(s);
  for (const o of sim.agents) sim.perceive(o, false);
  return s;
}
const freeze = (sim: Simulation) => { for (const a of sim.agents) { a.hydration = 100; a.satiety = 100; a.energy = 100; a.cold = 0; } };

describe('catalogue consistency', () => {
  it('every recipe, ammo type, material, node yield and loot item refers to a real item', () => {
    for (const [id, r] of Object.entries(RECIPES)) {
      expect(ITEMS[r.output], `recipe ${id} output`).toBeDefined();
      for (const k of Object.keys(r.inputs)) expect(ITEMS[k], `recipe ${id} input ${k}`).toBeDefined();
    }
    for (const i of Object.values(ITEMS)) if (i.ammo) expect(ITEMS[i.ammo], `${i.id} ammo`).toBeDefined();
    for (const s of Object.values(STRUCTURES)) for (const k of Object.keys(s.materials)) expect(ITEMS[k], `${s.id} material ${k}`).toBeDefined();
    for (const n of Object.values(NODES)) expect(ITEMS[n.yields], `node ${n.kind}`).toBeDefined();
    const rng = new Rng('loot');
    for (const kind of ['supply_drop', 'house', 'hospital', 'warehouse', 'factory', 'police', 'farmstead', 'store']) for (let i = 0; i < 30; i++) for (const k of Object.keys(lootFor(kind, rng, 1.5))) expect(ITEMS[k], `${kind} loot ${k}`).toBeDefined();
  });

  it('spans four tiers of weapons, armour and tools, and the system prompt lists them by workbench', () => {
    for (const cat of ['weapon', 'armor', 'tool']) {
      const tiers = new Set(Object.values(ITEMS).filter((i) => i.category === cat && i.tier != null).map((i) => i.tier));
      expect(tiers.size, cat).toBeGreaterThanOrEqual(cat === 'armor' ? 3 : 4);
    }
    const p = systemPrompt(100, 100);
    for (const head of ['At a furnace', 'At a workshop', 'At an advanced_workshop', 'At an engineering_bench']) expect(p).toContain(head);
    for (const id of ['assault_rifle', 'rocket_launcher', 'plate_armor', 'jackhammer', 'gunpowder', 'throw {item']) expect(p).toContain(id);
    expect(findRecipe('metal', { scrap: 4 })!.id).toBe('metal_from_scrap');
    expect(findRecipe('metal', { metal_ore: 4, wood: 2 })!.id).toBe('metal');
  });
});

describe('resource chain', () => {
  it('ore is smelted at a furnace, and a better workbench also makes lower-tier items', () => {
    const sim = new Simulation(cfg());
    const [a] = sim.agents;
    a.inventory = { metal_ore: 4, wood: 2 };
    sim.applyDecision(a, dec({ type: 'craft', item: 'metal', quantity: 2 }));
    expect(a.feedback.some((f) => f.text.includes('furnace'))).toBe(true);
    built(sim, a, 'furnace');
    sim.applyDecision(a, dec({ type: 'craft', item: 'metal', quantity: 2 }));
    run(sim, 80);
    expect(a.inventory.metal).toBe(4);
    expect(a.inventory.metal_ore).toBeUndefined();
    // a workshop recipe made at an advanced workshop
    built(sim, a, 'advanced_workshop', -6);
    a.inventory = { metal: 2 };
    sim.applyDecision(a, dec({ type: 'craft', item: 'lock' }));
    run(sim, 60);
    expect(a.inventory.lock).toBe(1);
    // an engineering recipe is refused at an advanced workshop
    a.inventory = { hq_metal: 6, gun_frame: 1, springs: 3, wood: 4 };
    sim.applyDecision(a, dec({ type: 'craft', item: 'assault_rifle' }));
    expect(a.feedback.at(-1)!.text).toMatch(/engineering bench/);
  });

  it('high-grade ore needs a metal pickaxe, and better tools gather faster', () => {
    const sim = new Simulation(cfg());
    const [a, b] = sim.agents;
    const hq = sim.world.nodes.find((n) => n.kind === 'hq_ore') ?? sim.world.nodes.find((n) => n.kind === 'rock')!;
    hq.kind = 'hq_ore';
    sim.world.setNodeAmount(hq, 6);
    for (const x of [a, b]) { place(sim, x, hq.x + 1, hq.y); x.knownNodes[hq.id] = { k: 'hq_ore', x: hq.x, y: hq.y, seen: sim.tick, a: 6 }; }
    a.inventory = { pickaxe: 1 };
    sim.applyDecision(a, dec({ type: 'gather', resource: 'hq_ore', quantity: 2 }));
    expect(a.feedback.at(-1)!.text).toMatch(/metal pickaxe/);
    a.inventory = { metal_pickaxe: 1 };
    sim.applyDecision(a, dec({ type: 'gather', resource: 'hq_ore', quantity: 1 }));
    run(sim, 60);
    expect(a.inventory.hq_ore).toBe(1);
    // wood: a stone axe versus a chainsaw on the same kind of tree
    const trees = sim.world.nodes.filter((n) => n.kind === 'tree').slice(0, 2);
    const timeFor = (x: Agent, tool: string, tree: typeof trees[0]) => {
      tree.max = Math.max(tree.max, 20); sim.world.setNodeAmount(tree, 20); place(sim, x, tree.x + 1, tree.y);
      x.knownNodes = { [tree.id]: { k: 'tree', x: tree.x, y: tree.y, seen: sim.tick, a: 20 } };
      x.inventory = { [tool]: 1 };
      sim.applyDecision(x, dec({ type: 'gather', resource: 'wood', quantity: 16 }));
      let t = 0, start = -1; while ((x.inventory.wood ?? 0) < 16 && t < 400) { freeze(sim); sim.step(); t++; if (start < 0 && x.inventory.wood) start = t; }
      return t - start; // chopping time only, excluding the walk
    };
    const skill = a.skills.building;
    const slow = timeFor(a, 'axe', trees[0]);
    a.skills.building = skill;
    const fast = timeFor(a, 'chainsaw', trees[1]); // same person, same skill
    expect(fast).toBeLessThan(slow * 0.55);
  });
});

describe('armour and weapons', () => {
  it('body and head armour combine, and heavy armour slows movement', () => {
    const sim = new Simulation(cfg());
    const [a] = sim.agents;
    a.inventory = { plate_armor: 1, heavy_helmet: 1 };
    sim.applyDecision(a, dec({ type: 'equip', item: 'plate_armor' }));
    sim.applyDecision(a, dec({ type: 'equip', item: 'heavy_helmet' }));
    run(sim, 2);
    expect(a.equipped.armor).toBe('plate_armor');
    expect(a.equipped.head).toBe('heavy_helmet');
    expect(armorOf(a)).toBeCloseTo(1 - 0.5 * 0.72, 5);
    expect(buildContext(sim, a).text).toContain('head armour heavy_helmet');
  });

  it('a thrown molotov burns wooden structures but barely scratches stone, and a grenade hurts people', () => {
    const sim = new Simulation(cfg());
    const [a, b] = sim.agents;
    const wood = built(sim, b, 'storage_chest');
    const stone = built(sim, b, 'storage_chest');
    stone.tier = 1; stone.maxHp = stone.hp = Math.round(STRUCTURES.storage_chest.hp * 2.5);
    place(sim, a, wood.x + 4, wood.y);
    sim.perceive(a, false);
    a.inventory = { molotov: 2 };
    const w0 = wood.hp, s0 = stone.hp;
    sim.applyDecision(a, dec({ type: 'throw', item: 'molotov', target: wood.id }));
    run(sim, 30);
    sim.applyDecision(a, dec({ type: 'throw', item: 'molotov', target: stone.id }));
    run(sim, 30);
    expect(w0 - wood.hp).toBeGreaterThan(30);
    expect(s0 - stone.hp).toBeLessThan(10);
    place(sim, b, a.x + 4, a.y);
    sim.perceive(a, false);
    a.inventory = { pipe_grenade: 1 };
    const hp = b.health;
    sim.applyDecision(a, dec({ type: 'throw', item: 'pipe_grenade', target: b.id }));
    run(sim, 30);
    expect(b.health).toBeLessThan(hp - 10);
    expect(b.feedback.some((f) => f.text.includes('attacked'))).toBe(true);
  });

  it('a rocket launcher destroys a structure from range', () => {
    const sim = new Simulation(cfg());
    const [a, b] = sim.agents;
    const s = built(sim, b, 'storage_chest');
    place(sim, a, s.x + 7, s.y);
    sim.perceive(a, false);
    a.inventory = { rocket_launcher: 1, rockets: 2 }; a.equipped.weapon = 'rocket_launcher';
    sim.applyDecision(a, dec({ type: 'attack_structure', target: s.id }));
    run(sim, 40);
    expect(sim.world.structures.has(s.id)).toBe(false);
    expect(Math.hypot(a.x - s.x, a.y - s.y)).toBeGreaterThan(3);
    expect(sim.counters.explosions).toBeGreaterThan(0);
  });
});

describe('devices', () => {
  it('a hidden spike trap hurts an outsider but not its owner', () => {
    const sim = new Simulation(cfg());
    const [owner, stranger] = sim.agents;
    const trap = built(sim, owner, 'spike_trap');
    place(sim, stranger, trap.x + 6, trap.y);
    sim.perceive(stranger, false);
    expect(stranger.knownStructures[trap.id]).toBeUndefined();
    expect(buildContext(sim, stranger).text).not.toContain(trap.id);
    owner.x = trap.x + 0.5; owner.y = trap.y + 0.5; sim.world.updateAgentCell(owner.id, owner.x, owner.y);
    run(sim, 2);
    expect(sim.world.structures.has(trap.id)).toBe(true);
    place(sim, owner, trap.x + 3, trap.y + 3);
    stranger.x = trap.x + 0.5; stranger.y = trap.y + 0.5; sim.world.updateAgentCell(stranger.id, stranger.x, stranger.y);
    const hp = stranger.health;
    run(sim, 2);
    expect(stranger.health).toBeLessThan(hp - 15);
    expect(stranger.bleeding).toBeGreaterThan(0);
    expect(sim.world.structures.has(trap.id)).toBe(false);
  });

  it('an auto-turret with ammunition fires at outsiders and spares its owner', () => {
    const sim = new Simulation(cfg());
    const [owner, stranger] = sim.agents;
    const t = built(sim, owner, 'auto_turret');
    t.inventory = { rifle_rounds: 40 };
    place(sim, owner, t.x + 2, t.y);
    // a spot 3–5 tiles away with a clear line of sight to the turret
    let spot: [number, number] | null = null;
    for (let r = 3; r <= 5 && !spot; r++) for (let k = 0; k < 16 && !spot; k++) {
      const x = Math.floor(t.x + Math.cos(k * 0.39) * r), y = Math.floor(t.y + Math.sin(k * 0.39) * r);
      if (sim.world.passable(x, y) && sim.world.obstruction(t.x + 0.5 + (x - t.x) / r * 0.75, t.y + 0.5 + (y - t.y) / r * 0.75, x + 0.5, y + 0.5) === 0) spot = [x, y];
    }
    stranger.x = spot![0] + 0.5; stranger.y = spot![1] + 0.5; sim.world.updateAgentCell(stranger.id, stranger.x, stranger.y);
    const hp = stranger.health, ohp = owner.health;
    for (let i = 0; i < 20; i++) { freeze(sim); sim.step(); }
    expect(stranger.health).toBeLessThan(hp);
    expect(owner.health).toBe(ohp);
    expect(t.inventory.rifle_rounds).toBeLessThan(40);
  });

  it('a rain collector fills in the rain and people can drink from it', () => {
    const sim = new Simulation(cfg());
    const [a] = sim.agents;
    const rc = built(sim, a, 'rain_collector');
    sim.weather = { kind: 'rain', until: sim.tick + 2000 };
    for (let i = 0; i < 300; i++) { sim.weather.until = sim.tick + 100; sim.step(); }
    expect(rc.inventory.water ?? 0).toBeGreaterThanOrEqual(8);
    a.hydration = 20;
    a.knownPlaces = {};
    sim.applyDecision(a, dec({ type: 'drink' }));
    run(sim, 40);
    expect(a.hydration).toBeGreaterThan(70);
  });

  it('a winter coat keeps out most of the cold', () => {
    const sim = new Simulation(cfg());
    const [a, b] = sim.agents;
    a.inventory = { winter_coat: 1 }; a.equipped.armor = 'winter_coat';
    b.inventory = {};
    sim.tick = 1440 - 6 * 60 + 23 * 60; // late evening
    for (let i = 0; i < 120; i++) { for (const x of [a, b]) { x.hydration = 100; x.satiety = 100; x.energy = 100; x.task = null; x.queue = []; x.sleeping = false; } sim.step(); }
    expect(b.cold).toBeGreaterThan(0);
    expect(a.cold).toBeLessThan(b.cold * 0.4);
  });
});
