import { describe, it, expect } from 'vitest';
import { ExperimentConfigSchema, type ExperimentConfig } from '../src/shared/config';
import type { Decision, Action } from '../src/shared/decision';
import { Simulation } from '../src/server/sim/simulation';
import { buildContext } from '../src/server/ai/context';
import { systemPrompt } from '../src/server/ai/prompt';
import type { Agent, Structure } from '../src/server/sim/types';
import { seasonAt } from '../src/shared/catalog';

function cfg(over: Partial<ExperimentConfig> = {}, n = 4): ExperimentConfig {
  return ExperimentConfigSchema.parse({ name: 't', seed: 'raid-seed', mapSize: 'small', budgetUsd: 0, wildlife: false, groups: [{ id: 't', label: 'T', count: n, controller: 'traditional' }], ...over });
}
const dec = (action: Action): Decision => ({ thought: 't', emotion: 'calm', shortTermGoal: '', longTermGoal: '', action });
const run = (sim: Simulation, n: number) => { for (let i = 0; i < n; i++) sim.step(); };
function near(sim: Simulation, a: Agent, b: Agent) {
  const p = sim.world.nearestPassable(a.x + 2, a.y, 5)!;
  b.x = p[0] + 0.5; b.y = p[1] + 0.5; sim.world.updateAgentCell(b.id, b.x, b.y);
}
/** Builds a finished storage chest owned by `a`. */
function chest(sim: Simulation, a: Agent): Structure {
  a.inventory = { wood: 6 };
  sim.applyDecision(a, dec({ type: 'build', structure: 'storage_chest' }));
  run(sim, 120);
  const s = [...sim.world.structures.values()].find((x) => x.type === 'storage_chest')!;
  expect(s.complete).toBe(true);
  s.inventory = { canned_food: 5 };
  for (const o of sim.agents) sim.perceive(o, false);
  return s;
}

describe('locks and raiding', () => {
  it('a lock keeps outsiders out until it is forced', () => {
    const sim = new Simulation(cfg());
    const [owner, raider] = sim.agents;
    const s = chest(sim, owner);
    owner.inventory = { lock: 1 };
    sim.applyDecision(owner, dec({ type: 'lock', target: s.id }));
    run(sim, 15);
    expect(s.locked).toBe(true);
    near(sim, owner, raider);
    sim.perceive(raider, false);
    raider.inventory = { axe: 1 }; raider.equipped.weapon = 'axe';
    sim.applyDecision(raider, dec({ type: 'take', target: s.id, item: 'canned_food', quantity: 5 }));
    run(sim, 40);
    expect(raider.inventory.canned_food).toBeUndefined();
    expect(raider.feedback.some((f) => f.text.includes('locked'))).toBe(true);
    sim.applyDecision(raider, dec({ type: 'force_open', target: s.id }));
    run(sim, 120);
    expect(s.locked).toBe(false);
    expect(sim.counters.raids).toBe(1);
    sim.applyDecision(raider, dec({ type: 'take', target: s.id, item: 'canned_food', quantity: 5 }));
    run(sim, 10);
    expect(raider.inventory.canned_food).toBe(5);
    expect(sim.counters.thefts).toBe(1);
  });

  it('upgrading multiplies durability', () => {
    const sim = new Simulation(cfg());
    const [owner] = sim.agents;
    const s = chest(sim, owner);
    const base = s.maxHp;
    owner.inventory = { stone: 10 };
    sim.applyDecision(owner, dec({ type: 'upgrade', target: s.id }));
    run(sim, 80);
    expect(s.tier).toBe(1);
    expect(s.maxHp).toBe(Math.round(base * 2.5));
    expect(owner.inventory.stone).toBe(4); // a 1x1 chest costs 6 stone to reach stone tier
  });

  it('a satchel charge destroys a chest, spills its contents and hurts people nearby', () => {
    const sim = new Simulation(cfg());
    const [owner, raider, bystander] = sim.agents;
    const s = chest(sim, owner);
    near(sim, owner, raider);
    sim.perceive(raider, false);
    raider.inventory = { satchel_charge: 1 };
    sim.applyDecision(raider, dec({ type: 'blast', target: s.id }));
    for (let i = 0; i < 200 && !sim.explosions.length; i++) sim.step();
    expect(sim.explosions.length).toBe(1);
    bystander.x = s.x + 0.5; bystander.y = s.y + 1.5; sim.world.updateAgentCell(bystander.id, bystander.x, bystander.y);
    const hp = bystander.health;
    run(sim, 20);
    expect(sim.world.structures.has(s.id)).toBe(false);
    expect([...sim.world.ground.values()].some((g) => g.inventory.canned_food === 5)).toBe(true);
    expect(sim.counters.explosions).toBe(1);
    expect(bystander.health).toBeLessThan(hp);
  });
});

describe('world events', () => {
  it('supply drops appear and nearby agents notice the smoke', () => {
    const sim = new Simulation(cfg({ supplyDrops: 'frequent' }, 30));
    run(sim, 1440 * 1.5);
    const drops = sim.world.containers.filter((c) => c.ruinId === 'drop');
    expect(drops.length).toBeGreaterThan(0);
    expect(sim.agents.some((a) => Object.values(a.knownPlaces).some((p) => p.kind === 'supply_drop'))).toBe(true);
  });

  it('winter stops plants regrowing and is announced to everyone', () => {
    const sim = new Simulation(cfg({ seasons: true, seasonLengthDays: 1 }));
    for (const nd of sim.world.nodes) if (nd.kind === 'berry_bush') sim.world.setNodeAmount(nd, 0);
    // no minds are attached in this test, so keep bodies fed and watered while time passes
    const keepAlive = () => { for (const a of sim.agents) { a.hydration = 100; a.satiety = 100; a.energy = 100; a.cold = 0; } };
    for (let i = 0; i < 6000 && seasonAt(sim.tick, 1).season !== 'winter'; i++) { keepAlive(); sim.step(); }
    expect(seasonAt(sim.tick, 1).season).toBe('winter');
    const before = sim.world.nodes.filter((n) => n.kind === 'berry_bush').reduce((s, n) => s + n.amount, 0);
    for (let i = 0; i < 600; i++) { keepAlive(); sim.step(); }
    const after = sim.world.nodes.filter((n) => n.kind === 'berry_bush').reduce((s, n) => s + n.amount, 0);
    expect(after).toBe(before);
    expect(sim.agents[0].feedback.some((f) => f.text.includes('Winter has arrived')) || sim.memory.all(sim.agents[0].id).some((m) => m.text.includes('Winter has arrived'))).toBe(true);
    expect(buildContext(sim, sim.agents[0]).text).toContain('winter');
  });

  it('seasons and supply drops are only described to agents when enabled', () => {
    expect(systemPrompt(100, 100)).not.toContain('Supply drops');
    expect(systemPrompt(100, 100)).not.toContain('Seasons:');
    const p = systemPrompt(100, 100, { seasons: true, seasonLengthDays: 4, supplyDrops: 'frequent' });
    expect(p).toContain('Supply drops');
    expect(p).toContain('each last 4 days');
    expect(p).toContain('force_open');
  });
});
