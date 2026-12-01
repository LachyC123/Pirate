import type { Simulation } from '../src/server/sim/simulation';

/** A row of 8 open tiles (no forest, trees, bushes or obstacles) for sight tests. */
export function openGround(sim: Simulation): [number, number] {
  for (let y = 5; y < sim.world.h - 5; y++) for (let x = 5; x < sim.world.w - 14; x++) {
    let ok = true;
    for (let k = -1; k <= 9 && ok; k++) for (let dy = -1; dy <= 1 && ok; dy++) {
      const i = sim.world.idx(x + k, y + dy);
      if (!sim.world.passable(x + k, y + dy) || sim.world.nodeAt[i] >= 0 || sim.world.terrainAt(x + k, y + dy) === 5) ok = false;
    }
    if (ok) return [x, y];
  }
  throw new Error('no open ground');
}

