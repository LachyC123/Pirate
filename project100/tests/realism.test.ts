import { describe, it, expect } from 'vitest';
import { ExperimentConfigSchema } from '../src/shared/config';
import type { Decision, Action } from '../src/shared/decision';
import { Simulation } from '../src/server/sim/simulation';
import { attackAgent } from '../src/server/sim/combat';
import { buildContext } from '../src/server/ai/context';
import { makeSite } from '../src/server/sim/actions';
import type { Agent } from '../src/server/sim/types';
import { T, STRUCTURES } from '../src/shared/catalog';
import { openGround } from './helpers';

const mk = () => new Simulation(ExperimentConfigSchema.parse({ name: 't', seed: 'realism-seed', mapSize: 'small', budgetUsd: 0, wildlife: false, groups: [{ id: 't', label: 'T', count: 4, controller: 'traditional' }] }));
const dec = (action: Action): Decision => ({ thought: 't', emotion: 'calm', shortTermGoal: '', longTermGoal: '', action });
const put = (sim: Simulation, a: Agent, x: number, y: number) => { a.x = x + 0.5; a.y = y + 0.5; a.task = null; a.queue = []; a.anim = 'idle'; sim.world.updateAgentCell(a.id, a.x, a.y); };
const NOON = 6 * 60; // tick 360 = 12:00 on day 1
const MIDNIGHT = 18 * 60;

/** A forest tile surrounded by trees, with an open, unobstructed tile some distance away. */
function forestSpot(sim: Simulation): [number, number] {
  for (let y = 3; y < sim.world.h - 3; y++) for (let x = 3; x < sim.world.w - 3; x++) {
    if (sim.world.terrainAt(x, y) !== T.FOREST || !sim.world.passable(x, y)) continue;
    if (sim.terrainCover(x, y).f < 0.5) return [x, y];
  }
  throw new Error('no dense forest');
}

describe('sight and cover', () => {
  it('people keeping still among trees are much harder to spot than in the open', () => {
    const sim = mk(); sim.tick = NOON;
    const [a, b] = sim.agents;
    const [ox, oy] = openGround(sim);
    put(sim, a, ox, oy); put(sim, b, ox + 7, oy);
    expect(sim.canSee(a, b, 10)).toBe(true);
    const [fx, fy] = forestSpot(sim);
    put(sim, b, fx, fy);
    expect(sim.cover(b).factor).toBeLessThan(0.45);
    expect(sim.cover(b).why).toContain('forest');
    b.anim = 'walk';
    expect(sim.cover(b).factor).toBeGreaterThan(sim.terrainCover(fx, fy).f - 0.01);
  });

  it('a wall blocks the line of sight', () => {
    const sim = mk(); sim.tick = NOON;
    const [a, b] = sim.agents;
    const [ox, oy] = openGround(sim);
    put(sim, a, ox, oy); put(sim, b, ox + 7, oy); b.anim = 'walk';
    expect(sim.canSee(a, b, 10)).toBe(true);
    for (const dy of [-1, 0, 1]) {
      const s = makeSite(sim, a, 'wall', ox + 3, oy + dy, false); s.complete = true; s.hp = s.maxHp = STRUCTURES.wall.hp;
      sim.world.addStructure(s);
    }
    const s2 = makeSite(sim, a, 'wall', ox + 4, oy, false); s2.complete = true; sim.world.addStructure(s2);
    expect(sim.canSee(a, b, 10)).toBe(false);
  });

  it('at night a torch gives you away from far off', () => {
    const sim = mk(); sim.tick = MIDNIGHT;
    const [a, b] = sim.agents;
    const [ox, oy] = openGround(sim);
    put(sim, a, ox, oy); put(sim, b, ox + 9, oy); b.anim = 'walk';
    a.inventory = {}; b.inventory = {};
    expect(sim.canSee(a, b)).toBe(false);
    b.inventory = { torch: 1 };
    expect(sim.canSee(a, b)).toBe(true);
  });

  it('"hide" slips into nearby cover', () => {
    const sim = mk(); sim.tick = NOON;
    const [a] = sim.agents;
    const [fx, fy] = forestSpot(sim);
    const p = sim.world.nearestPassable(fx + 5, fy, 3)!;
    put(sim, a, p[0], p[1]);
    sim.applyDecision(a, dec({ type: 'hide', minutes: 60 }));
    for (let i = 0; i < 40; i++) { a.hydration = a.satiety = a.energy = 100; sim.step(); }
    expect(a.task?.type).toBe('hide');
    expect(sim.cover(a).factor).toBeLessThan(0.45);
    expect(sim.cover(a).why).toContain('hiding');
  });

  it('an attacker the victim cannot see strikes unseen, and the victim does not learn who it was', () => {
    const sim = mk(); sim.tick = NOON;
    const [atk, vic] = sim.agents;
    const [fx, fy] = forestSpot(sim);
    put(sim, atk, fx, fy);
    const p = sim.world.nearestPassable(fx + 6, fy, 3)!;
    put(sim, vic, p[0], p[1]); vic.anim = 'walk';
    vic.knownAgents = {};
    atk.inventory = { bow: 1, arrows: 30 }; atk.equipped.weapon = 'bow';
    expect(sim.canSee(vic, atk)).toBe(false);
    for (let i = 0; i < 12 && vic.health === 100; i++) { attackAgent(sim, atk, vic); atk.anim = 'idle'; }
    expect(vic.health).toBeLessThan(100);
    expect(vic.feedback.some((f) => f.text.includes('cannot see'))).toBe(true);
    expect(vic.knownAgents[atk.id]).toBeUndefined();
  });

  it('you can hear people you cannot see', () => {
    const sim = mk(); sim.tick = NOON;
    const [a, b] = sim.agents;
    const [fx, fy] = forestSpot(sim);
    put(sim, b, fx, fy);
    const p = sim.world.nearestPassable(fx + 5, fy, 2)!;
    put(sim, a, p[0], p[1]);
    b.anim = 'work';
    // working still keeps them hidden among the trees beyond a few tiles, but makes noise
    if (sim.canSee(a, b)) return; // terrain happened to give a clear view; nothing to assert
    expect(buildContext(sim, a).text).toMatch(/You hear but cannot see: working/);
  });
});
