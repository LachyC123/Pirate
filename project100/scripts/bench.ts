/**
 * Scaling benchmark (Pass 9): 10, 25, 50 and 100 agents on a medium map, traditional + mock
 * controllers, no API calls. Reports simulation time per tick, decisions, heap usage.
 * Usage: npm run bench -- [ticks]
 */
import { ExperimentConfigSchema } from '../src/shared/config';
import { Simulation } from '../src/server/sim/simulation';
import { Cognition } from '../src/server/ai/cognition';
import { buildContext } from '../src/server/ai/context';

const ticks = Number(process.argv[2] ?? 1440);
const rows: Record<string, unknown>[] = [];
for (const n of [10, 25, 50, 100]) {
  const config = ExperimentConfigSchema.parse({ name: 'bench', seed: 'bench-1', mapSize: 'medium', budgetUsd: 0, groups: [{ id: 't', label: 'T', count: n, controller: 'traditional' }] });
  const sim = new Simulation(config);
  const cog = new Cognition(sim, config);
  const t0 = performance.now();
  let worst = 0;
  for (let i = 0; i < ticks; i++) {
    const s = performance.now();
    cog.pump(); sim.step();
    worst = Math.max(worst, performance.now() - s);
  }
  const elapsed = performance.now() - t0;
  const c0 = performance.now();
  let chars = 0;
  for (const a of sim.agents.filter((x) => x.alive)) chars += buildContext(sim, a).text.length;
  const ctxMs = (performance.now() - c0) / Math.max(1, sim.alive().length);
  rows.push({
    agents: n, ticks, 'ms/tick (avg)': (elapsed / ticks).toFixed(2), 'ms/tick (worst)': worst.toFixed(1),
    'ticks/s capacity': Math.round(ticks / (elapsed / 1000)), alive: sim.alive().length, decisions: cog.stats.traditionalDecisions,
    'context build ms': ctxMs.toFixed(2), 'avg context tokens≈': Math.round(chars / Math.max(1, sim.alive().length) / 3.6),
    'heap MB': Math.round(process.memoryUsage().heapUsed / 1e6),
  });
  cog.stop();
}
console.table(rows);
console.log('At 1× speed the default world needs 4 ticks/s; 32× needs 128 ticks/s.');
