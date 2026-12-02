import { describe, it, expect } from 'vitest';
import { ExperimentConfigSchema, type ExperimentConfig } from '../src/shared/config';
import type { Decision, Action } from '../src/shared/decision';
import { Simulation } from '../src/server/sim/simulation';
import { generateWorld } from '../src/server/sim/worldgen';
import { traditionalDecide } from '../src/server/ai/traditional';
import { systemPrompt } from '../src/server/ai/prompt';
import type { Agent, Monument } from '../src/server/sim/types';

function cfg(over: Partial<ExperimentConfig> = {}, n = 4): ExperimentConfig {
  return ExperimentConfigSchema.parse({ name: 't', seed: 'mon-seed', mapSize: 'small', budgetUsd: 0, wildlife: false, monuments: true, groups: [{ id: 't', label: 'T', count: n, controller: 'traditional' }], ...over });
}
const dec = (action: Action): Decision => ({ thought: 't', emotion: 'calm', shortTermGoal: '', longTermGoal: '', action });
const run = (sim: Simulation, n: number) => { for (let i = 0; i < n; i++) sim.step(); };
function place(sim: Simulation, a: Agent, x: number, y: number) {
  const p = sim.world.nearestPassable(Math.floor(x), Math.floor(y), 4)!;
  a.x = p[0] + 0.5; a.y = p[1] + 0.5; a.task = null; a.queue = []; a.path = null;
  sim.world.updateAgentCell(a.id, a.x, a.y);
  sim.perceive(a, false);
}
/** A mainland spot well away from every monument. */
function far(sim: Simulation): [number, number] {
  for (let y = 4; y < sim.world.h - 4; y += 3) for (let x = 4; x < sim.world.w - 4; x += 3) {
    if (!sim.world.mainland[sim.world.idx(x, y)] || !sim.world.passable(x, y)) continue;
    if (sim.world.monuments.every((m) => Math.hypot(m.cx - x, m.cy - y) > 30)) return [x, y];
  }
  throw new Error('no far spot');
}
const monOf = (sim: Simulation, kind: Monument['kind']) => sim.world.monuments.find((m) => m.kind === kind)!;

describe('monuments', () => {
  it('only worlds created with monuments get them, and other worlds are generated exactly as before', () => {
    const plain = generateWorld('mon-seed', 128, 96, 1, false);
    const off = generateWorld('mon-seed', 128, 96, 1, false, false);
    expect(off.monuments).toEqual([]);
    expect(Buffer.from(off.terrain).equals(Buffer.from(plain.terrain))).toBe(true);
    expect(off.nodes.length).toBe(plain.nodes.length);
    const old = new Simulation(cfg({ monuments: undefined }));
    expect(old.world.monuments).toEqual([]);
    expect([...old.world.structures.values()].some((s) => s.monumentId)).toBe(false);
  });

  it('places all three kinds with crates, a recycler, guard turrets and rumours', () => {
    const sim = new Simulation(cfg());
    const kinds = new Set(sim.world.monuments.map((m) => m.kind));
    expect(kinds).toEqual(new Set(['scrapyard', 'radio_station', 'military_outpost']));
    for (const m of sim.world.monuments) {
      expect(sim.world.containers.filter((c) => c.ruinId === m.id).length).toBeGreaterThanOrEqual(5);
      expect(sim.world.landmarks.some((l) => l.id === 'lm_' + m.id && l.kind === 'monument')).toBe(true);
    }
    const fixtures = [...sim.world.structures.values()].filter((s) => s.monumentId);
    expect(fixtures.filter((s) => s.type === 'recycler').length).toBe(sim.world.monuments.filter((m) => m.recycler).length);
    expect(fixtures.filter((s) => s.type === 'auto_turret').length).toBe(sim.world.monuments.reduce((n, m) => n + m.turrets.length, 0));
    expect(fixtures.every((s) => s.ownerId === null && s.complete)).toBe(true);
    for (const a of sim.agents) expect(Object.values(a.knownPlaces).some((p) => p.kind === 'monument' && p.source === 'rumour')).toBe(true);
  });

  it('the recycler turns scrap into components and high-grade metal', () => {
    const sim = new Simulation(cfg());
    const m = monOf(sim, 'scrapyard');
    const [a] = sim.agents;
    place(sim, a, m.recycler![0] - 1, m.recycler![1]);
    a.inventory = { scrap: 11 };
    const r = sim.applyDecision(a, dec({ type: 'craft', item: 'springs' }));
    expect(r.accepted).toBe(true);
    run(sim, 40);
    expect(a.inventory.springs).toBe(1);
    expect(a.inventory.scrap).toBe(5);
    expect(sim.applyDecision(a, dec({ type: 'craft', item: 'hq_metal' })).accepted).toBe(true);
    run(sim, 40);
    expect(a.inventory.hq_metal).toBe(1);
  });

  it('recyclers cannot be built', () => {
    const sim = new Simulation(cfg());
    const a = sim.agents[0];
    sim.applyDecision(a, dec({ type: 'build', structure: 'recycler' }));
    expect(a.feedback.some((f) => f.kind === 'failure' && /only found at monuments/.test(f.text))).toBe(true);
    expect([...sim.world.structures.values()].some((s) => s.type === 'recycler' && !s.monumentId)).toBe(false);
  });

  it('emptied crates refill after their delay, and the countdown survives a save', () => {
    const sim = new Simulation(cfg());
    const c = sim.world.containers.find((x) => x.ruinId.startsWith('mon_'))!;
    const [fx, fy] = far(sim);
    for (const a of sim.agents) place(sim, a, fx, fy); // nobody near the crate
    c.inventory = {};
    run(sim, 60);
    expect(c.emptiedTick).not.toBeNull();
    const restored = new Simulation(sim.config, JSON.parse(JSON.stringify(sim.serialize())));
    const c2 = restored.world.containers.find((x) => x.id === c.id)!;
    expect(c2.emptiedTick).toBe(c.emptiedTick);
    run(restored, c2.refillMinutes! - 90);
    expect(Object.keys(c2.inventory).length).toBe(0);
    run(restored, 150);
    expect(Object.keys(c2.inventory).length).toBeGreaterThan(0);
  });

  it('guard turrets only shoot people inside their compound', () => {
    const sim = new Simulation(cfg());
    const m = monOf(sim, 'military_outpost');
    const [inside, outside] = sim.agents;
    const [fx, fy] = far(sim);
    for (const a of sim.agents.slice(2)) place(sim, a, fx, fy);
    const [tx, ty] = m.turrets[0];
    place(sim, outside, tx, m.y + m.h + 2);
    run(sim, 60);
    expect(outside.health).toBe(100);
    place(sim, inside, tx + 1, ty);
    const before = inside.health;
    run(sim, 30);
    expect(inside.health).toBeLessThan(before);
  });

  it('a prepared raider plans a raid on a stranger’s store', () => {
    const sim = new Simulation(cfg({ monuments: false }));
    const [owner, raider] = sim.agents;
    owner.inventory = { wood: 6 };
    sim.applyDecision(owner, dec({ type: 'build', structure: 'storage_chest' }));
    run(sim, 120);
    const chest = [...sim.world.structures.values()].find((s) => s.type === 'storage_chest')!;
    expect(chest.complete).toBe(true);
    chest.locked = true;
    place(sim, raider, chest.x + 4, chest.y);
    sim.tick = 3 * 1440;
    Object.assign(raider.personality, { aggression: 80, honesty: 20, empathy: 20 });
    raider.inventory = { satchel_charge: 2, wood: 10, stone: 5, cloth: 3 };
    raider.health = 100; raider.satiety = 90; raider.hydration = 90; raider.energy = 90;
    for (const t of ['campfire', 'shelter']) {
      raider.inventory = { ...raider.inventory, wood: 20, stone: 5 };
      sim.applyDecision(raider, dec({ type: 'build', structure: t }));
      run(sim, 150);
    }
    raider.inventory.satchel_charge = 2;
    sim.perceive(raider, false);
    const d = traditionalDecide(sim, raider);
    expect(['blast', 'take']).toContain(d.action.type);
    if (d.action.type === 'blast') expect(d.action.target).toBe(chest.id);
  });

  it('the rules explain monuments only when the world has them', () => {
    expect(systemPrompt(128, 96, { monuments: true })).toContain('Monuments:');
    expect(systemPrompt(128, 96, {})).not.toContain('Monuments:');
    expect(systemPrompt(128, 96, {})).toContain('Raiding:');
  });
});
