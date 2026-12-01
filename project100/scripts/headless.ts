/**
 * Headless run with no rendering and no API calls: traditional + mock agents.
 * Usage: npm run headless -- [days] [agents] [mapSize]
 */
import { ExperimentConfigSchema } from '../src/shared/config';
import { Simulation } from '../src/server/sim/simulation';
import { Cognition } from '../src/server/ai/cognition';
import { timeOfDay } from '../src/shared/catalog';
import { metricsRow } from '../src/server/views';

const days = Number(process.argv[2] ?? 2);
const n = Number(process.argv[3] ?? 40);
const size = (process.argv[4] ?? 'medium') as 'small' | 'medium' | 'large';
const config = ExperimentConfigSchema.parse({
  name: 'headless', seed: process.env.SEED ?? 'headless-1', mapSize: size, timeMode: 'fair', budgetUsd: 0,
  groups: [
    { id: 'trad', label: 'Traditional', count: Math.ceil(n / 2), controller: 'traditional' },
    { id: 'mock', label: 'Mock', count: Math.floor(n / 2), controller: 'mock' },
  ],
});
process.env.MOCK_INVALID_RATE ??= '0.05';
const t0 = performance.now();
const sim = new Simulation(config);
console.log(`world ${sim.world.w}x${sim.world.h} built in ${Math.round(performance.now() - t0)}ms; ${sim.agents.length} agents`);
const cog = new Cognition(sim, config);
const trig: Record<string, number> = {};
const acts: Record<string, number> = {};
cog.onRecord = (r) => { for (const t of r.triggers.length ? r.triggers : ['(none)']) trig[t] = (trig[t] ?? 0) + 1; const ty = (r.parsed as any)?.action?.type; if (ty) acts[ty] = (acts[ty] ?? 0) + 1; };
let errors = 0;
const typeCounts: Record<string, number> = {};
sim.listeners.event = (e) => { typeCounts[e.type] = (typeCounts[e.type] ?? 0) + 1; if (e.importance >= 7) console.log(`  [${timeOfDay(e.tick).label}] ${e.text}`); };
const total = days * 1440;
let stepTime = 0;
(async () => {
  for (let i = 0; i < total; i++) {
    cog.pump();
    let waits = 0;
    while (sim.agents.some((a) => sim.blockedOnCognition(a)) && waits++ < 400) { await new Promise((r) => setTimeout(r, 2)); cog.pump(); }
    const s = performance.now();
    try { sim.step(); } catch (e) { errors++; console.error('STEP ERROR', e); if (errors > 3) process.exit(1); }
    stepTime += performance.now() - s;
    if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0));
    if (i % 2 === 0) await new Promise((r) => setImmediate(r));
    if (i % 480 === 0) {
      const m = metricsRow(sim, cog.stats);
      console.log(`${timeOfDay(sim.tick).label}: alive ${m.alive}, hp ${m.avgHealth.toFixed(0)}, sat ${m.avgSatiety.toFixed(0)}, hyd ${m.avgHydration.toFixed(0)}, structures ${m.structures}, groups ${m.factions}, convs ${m.conversations}, trades ${m.trades}, gifts ${m.gifts}, attacks ${m.attacks}, decisions trad=${cog.stats.traditionalDecisions} mock=${cog.stats.mockDecisions} invalid=${cog.stats.invalid}`);
    }
    if (sim.ended) break;
  }
  await new Promise((r) => setTimeout(r, 600));
  const m = metricsRow(sim, cog.stats);
  console.log('FINAL', JSON.stringify({ alive: m.alive, dead: m.dead, deaths: sim.counters.deathsByCause, structures: m.structures, factions: m.factions, failed: sim.counters.failedActions, completed: sim.counters.completedActions }));
  console.log('avg step ms', (stepTime / total).toFixed(3), 'events', JSON.stringify(typeCounts));
  const fails: Record<string, number> = {};
  for (const a of sim.agents) for (const f of a.feedback) if (f.kind === 'failure') { const k = f.text.replace(/agent_\d+|\(\d+,\d+\)|\d+/g, '#').slice(0, 90); fails[k] = (fails[k] ?? 0) + 1; }
  console.log('triggers', JSON.stringify(Object.entries(trig).sort((a, b) => b[1] - a[1])));
  console.log('actions', JSON.stringify(Object.entries(acts).sort((a, b) => b[1] - a[1])));
  const byGroup: Record<string, number> = {};
  for (const a of sim.agents) if (!a.alive) byGroup[a.modelGroupId] = (byGroup[a.modelGroupId] ?? 0) + 1;
  console.log('deaths by group', JSON.stringify(byGroup));
  console.log('failure samples', Object.entries(fails).sort((a, b) => b[1] - a[1]).slice(0, 15));
  cog.stop();
  process.exit(0);
})();
