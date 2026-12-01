import { describe, it, expect } from 'vitest';
import { ExperimentConfigSchema, type ExperimentConfig } from '../src/shared/config';
import type { Decision, Action } from '../src/shared/decision';
import { Simulation } from '../src/server/sim/simulation';
import { makeSite } from '../src/server/sim/actions';
import { weaponOf } from '../src/server/sim/combat';
import { armorOf, waterCapacity, illnessResistOf } from '../src/server/sim/gear';
import type { Agent, Structure } from '../src/server/sim/types';
import { ITEMS, STRUCTURES, CARRY_CAPACITY } from '../src/shared/catalog';
import { openGround } from './helpers';

function cfg(over: Partial<ExperimentConfig> = {}, n = 4): ExperimentConfig {
  return ExperimentConfigSchema.parse({ name: 't', seed: 'gear2-seed', mapSize: 'small', budgetUsd: 0, wildlife: false, groups: [{ id: 't', label: 'T', count: n, controller: 'traditional' }], ...over });
}
const dec = (action: Action): Decision => ({ thought: 't', emotion: 'calm', shortTermGoal: '', longTermGoal: '', action });
const run = (sim: Simulation, n: number) => { for (let i = 0; i < n; i++) sim.step(); };
function at(sim: Simulation, b: Agent, x: number, y: number) { const p = sim.world.nearestPassable(Math.floor(x), Math.floor(y), 6)!; b.x = p[0] + 0.5; b.y = p[1] + 0.5; sim.world.updateAgentCell(b.id, b.x, b.y); }
function built(sim: Simulation, a: Agent, type: string, dx = 2): Structure {
  const [x, y] = sim.world.findPlacement(type, Math.floor(a.x) + dx, Math.floor(a.y), 8)!;
  const s = makeSite(sim, a, type, x, y, false);
  s.complete = true; s.labor = STRUCTURES[type].labor; s.hp = s.maxHp = STRUCTURES[type].hp;
  sim.world.addStructure(s);
  for (const o of sim.agents) sim.perceive(o, false);
  return s;
}

describe('expansion II', () => {
  it('doubles the catalogue', () => {
    expect(Object.keys(ITEMS).length).toBeGreaterThanOrEqual(196);
  });

  it('fires the best ammunition of the weapon family, and attachments improve aim and range', () => {
    const sim = new Simulation(cfg());
    const [a] = sim.agents;
    a.inventory = { revolver: 1, bullets: 5, hv_pistol_rounds: 3 }; a.equipped.weapon = 'revolver';
    let w = weaponOf(sim, a);
    expect(w.round).toBe('hv_pistol_rounds');
    expect(w.pierce).toBeGreaterThan(0.2);
    expect(w.damage).toBeCloseTo(ITEMS.revolver.damage! * 1.1, 5);
    a.inventory = { bow: 1, fire_arrows: 2 }; a.equipped.weapon = 'bow';
    w = weaponOf(sim, a);
    expect(w.round).toBe('fire_arrows');
    expect(w.incendiary).toBe(true);
    a.inventory = { hunting_rifle: 1, rifle_rounds: 4, scope: 1, silencer: 1 }; a.equipped.weapon = 'hunting_rifle';
    w = weaponOf(sim, a);
    expect(w.range).toBeCloseTo(ITEMS.hunting_rifle.range! * 1.3, 5);
    expect(w.hit).toBeGreaterThan(0);
    expect(w.quiet).toBe(true);
  });

  it('shields add protection; backpacks add carrying capacity; water jugs hold more', () => {
    const sim = new Simulation(cfg());
    const [a] = sim.agents;
    a.inventory = {}; a.equipped = { weapon: null, armor: null, head: null };
    expect(armorOf(a)).toBe(0);
    a.inventory = { riot_shield: 1 };
    expect(armorOf(a)).toBeCloseTo(0.26, 5);
    a.inventory = { large_backpack: 1 };
    expect(sim.carryCap(a)).toBe(CARRY_CAPACITY + 28);
    a.inventory = { water_jug: 1, gourd: 1 };
    expect(waterCapacity(a)).toBe(10);
  });

  it('a lockpick opens a lock without alerting the owner', () => {
    const sim = new Simulation(cfg());
    const [owner, thief] = sim.agents;
    const s = built(sim, owner, 'storage_chest');
    s.locked = true; s.lockHp = s.lockMaxHp = 60;
    at(sim, owner, s.x + 6, s.y);
    at(sim, thief, s.x + 2, s.y);
    sim.perceive(thief, false);
    thief.inventory = { lockpick: 1 };
    sim.applyDecision(thief, dec({ type: 'force_open', target: s.id }));
    run(sim, 60);
    expect(s.locked).toBe(false);
    expect(owner.feedback.some((f) => f.text.includes('breaking into'))).toBe(false);
  });

  it('smoke hides people, camouflage shortens how far away you are noticed, night vision sees in the dark', () => {
    const sim = new Simulation(cfg());
    const [a, b] = sim.agents;
    const [ox, oy] = openGround(sim);
    a.x = ox + 0.5; a.y = oy + 0.5; b.x = ox + 6.5; b.y = oy + 0.5;
    b.anim = 'walk'; a.task = null; b.task = null;
    expect(sim.canSee(a, b, 10)).toBe(true);
    sim.zones.push({ kind: 'smoke', x: b.x, y: b.y, r: 3, until: sim.tick + 20, by: null });
    expect(sim.canSee(a, b, 10)).toBe(false);
    sim.zones = [];
    b.inventory = { ghillie_suit: 1 }; b.equipped.armor = 'ghillie_suit';
    expect(sim.canSee(a, b, 10)).toBe(false); // 6 tiles > 10 × 0.45
    b.x = a.x + 4;
    expect(sim.canSee(a, b, 10)).toBe(true); // 4 tiles < 10 × 0.45
    sim.tick = 1440 - 6 * 60 + 23 * 60; // late night
    a.inventory = {}; a.equipped.head = null;
    const plain = sim.visionRadius(a);
    a.inventory = { night_vision: 1 }; a.equipped.head = 'night_vision';
    expect(sim.visionRadius(a)).toBeGreaterThan(plain + 2);
  });

  it('a thrown smoke grenade creates a cloud that later disperses', () => {
    const sim = new Simulation(cfg());
    const [a] = sim.agents;
    a.inventory = { smoke_grenade: 1 };
    sim.applyDecision(a, dec({ type: 'throw', item: 'smoke_grenade', x: Math.floor(a.x) + 3, y: Math.floor(a.y) }));
    run(sim, 3);
    expect(sim.zones.length).toBe(1);
    run(sim, 25);
    expect(sim.zones.length).toBe(0);
  });

  it('a grenade launcher fires from range at a structure', () => {
    const sim = new Simulation(cfg());
    const [a, b] = sim.agents;
    const s = built(sim, b, 'storage_chest');
    at(sim, a, s.x + 7, s.y);
    sim.perceive(a, false);
    a.inventory = { grenade_launcher: 1, launcher_grenade: 4 }; a.equipped.weapon = 'grenade_launcher';
    sim.applyDecision(a, dec({ type: 'attack_structure', target: s.id }));
    run(sim, 60);
    expect(sim.world.structures.has(s.id)).toBe(false);
    expect(Math.hypot(a.x - s.x, a.y - s.y)).toBeGreaterThan(3);
  });

  it('hot drinks warm you, coffee restores energy, a sleeping bag shelters you outdoors, a gas mask resists illness', () => {
    const sim = new Simulation(cfg());
    const [a] = sim.agents;
    a.cold = 50; a.energy = 20;
    a.inventory = { herbal_tea: 1, coffee: 1 };
    sim.applyDecision(a, dec({ type: 'eat', item: 'herbal_tea' }));
    run(sim, 1);
    sim.applyDecision(a, dec({ type: 'eat', item: 'coffee' }));
    run(sim, 1);
    expect(a.cold).toBeLessThanOrEqual(21);
    expect(a.energy).toBeGreaterThan(50);
    a.inventory = { sleeping_bag: 1 };
    a.sleeping = true; a.sleepingIn = null;
    sim.weather = { kind: 'clear', until: sim.tick + 100 };
    expect(sim.isSheltered(a)).toBe(true);
    a.inventory = { gas_mask: 1, hazmat_suit: 1 }; a.equipped.head = 'gas_mask'; a.equipped.armor = 'hazmat_suit';
    expect(illnessResistOf(a)).toBeGreaterThan(0.95);
  });
});
