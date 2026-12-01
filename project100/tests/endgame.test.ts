import { describe, it, expect } from 'vitest';
import { ExperimentConfigSchema } from '../src/shared/config';
import { Simulation } from '../src/server/sim/simulation';
import { buildContext } from '../src/server/ai/context';
import { systemPrompt } from '../src/server/ai/prompt';
import { MINUTES_PER_DAY } from '../src/shared/catalog';

const mk = (over: object = {}) => new Simulation(ExperimentConfigSchema.parse({ name: 't', seed: 'endgame-seed', mapSize: 'small', budgetUsd: 0, wildlife: false, groups: [{ id: 't', label: 'T', count: 4, controller: 'traditional' }], ...over }));
const fed = (sim: Simulation) => { for (const a of sim.agents) if (a.alive) { a.hydration = a.satiety = a.energy = 100; a.cold = 0; } };

describe('endgame', () => {
  it('is announced a day ahead, then closes to its final size, hurting people outside', () => {
    const sim = mk({ endgame: true, endgameStartDay: 1, endgameDays: 0.5 });
    const z = sim.zone!;
    expect(z.startTick).toBe(MINUTES_PER_DAY);
    expect(sim.zoneActive()).toBe(false);
    const [a] = sim.agents;
    // nobody is hurt before it starts
    a.x = z.x + z.startR! - 1; a.y = z.y;
    for (let i = 0; i < 60; i++) { fed(sim); sim.step(); }
    expect(a.feedback.some((f) => f.text.includes('in about a day'))).toBe(true);
    expect(buildContext(sim, a).text).toContain('starts closing in about');
    while (sim.tick < z.startTick! + 10) { fed(sim); a.health = 100; sim.step(); }
    expect(sim.zoneActive()).toBe(true);
    while (sim.tick < z.endTick! + 2) { fed(sim); for (const o of sim.agents) o.health = 100; sim.step(); }
    expect(sim.zone!.r).toBeCloseTo(z.finalR!, 1);
    // someone far outside now takes damage
    const outside = sim.agents.find((o) => Math.hypot(o.x - z.x, o.y - z.y) > z.finalR! + 3) ?? a;
    outside.x = z.x + z.finalR! + 20; outside.y = z.y;
    const hp = outside.health;
    for (let i = 0; i < 30; i++) { fed(sim); sim.step(); }
    expect(outside.health).toBeLessThan(hp);
    expect(buildContext(sim, outside).text).toContain('OUTSIDE');
  });

  it('ends with the last person standing once the zone is closing', () => {
    const sim = mk({ endgame: true, endgameStartDay: 0.25, endgameDays: 0.25 });
    while (!sim.zoneActive()) { fed(sim); sim.step(); }
    for (const a of sim.agents.slice(1)) sim.kill(a, 'test', null);
    sim.step();
    expect(sim.ended).toContain('last survivor');
  });

  it('is only described to agents when enabled', () => {
    expect(systemPrompt(100, 100)).not.toContain('Endgame:');
    expect(systemPrompt(100, 100, { endgame: true, endgameStartDay: 8, endgameDays: 4 })).toContain('on day 8');
  });
});
