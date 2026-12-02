import { STRUCTURES } from '../../shared/catalog';
import type { Simulation } from './simulation';

const WEIGHT: Record<string, number> = {
  banner: 14, house: 8, storehouse: 7, workshop: 7, watchtower: 9, wall: 1.2, gate: 3, well: 6, farm_plot: 5, meeting_area: 7,
  medical_tent: 5, storage_chest: 3, tent: 2.5, shelter: 2.5, campfire: 2, fence: 0.5, grave: 1,
};

/**
 * Territory is derived from actual occupation: completed structures owned by a group (or its
 * members) and members' presence. Nothing is assigned arbitrarily.
 */
export function computeTerritory(sim: Simulation) {
  const cell = 8;
  const w = Math.ceil(sim.world.w / cell), h = Math.ceil(sim.world.h / cell);
  const scores = new Map<string, Float32Array>();
  const add = (gid: string, x: number, y: number, v: number, radius: number) => {
    let arr = scores.get(gid);
    if (!arr) { arr = new Float32Array(w * h); scores.set(gid, arr); }
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
      const xx = cx + dx, yy = cy + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const fall = 1 / (1 + dx * dx + dy * dy);
      arr[yy * w + xx] += v * fall;
    }
  };
  for (const s of sim.world.structures.values()) {
    if (!s.complete) continue;
    let gid = s.groupId;
    if (!gid && s.ownerId) gid = sim.agentById.get(s.ownerId)?.groupId ?? null;
    if (!gid) continue;
    const g = sim.groups.get(gid);
    if (!g || g.dissolved) continue;
    add(gid, s.x + s.w / 2, s.y + s.h / 2, WEIGHT[s.type] ?? 1, s.type === 'banner' || s.type === 'watchtower' ? 2 : 1);
  }
  for (const a of sim.agents) {
    if (!a.alive || !a.groupId) continue;
    add(a.groupId, a.x, a.y, 1.2, 0);
  }
  const owners: (string | null)[] = new Array(w * h).fill(null);
  for (let i = 0; i < w * h; i++) {
    let best: string | null = null, bv = 4, second = 0;
    for (const [gid, arr] of scores) {
      if (arr[i] > bv) { second = bv; bv = arr[i]; best = gid; }
      else if (arr[i] > second) second = arr[i];
    }
    if (best && bv > second * 1.25) owners[i] = best;
  }
  sim.territory = { cell, w, h, owners };
}

/** Clusters of completed structures become settlements; their name comes from banners or the owning group. */
export function detectSettlements(sim: Simulation) {
  const structs = [...sim.world.structures.values()].filter((s) => s.complete && !s.monumentId && !['fence', 'wall', 'gate', 'grave'].includes(s.type));
  const used = new Set<string>();
  const found: { ids: string[]; x: number; y: number }[] = [];
  for (const s of structs) {
    if (used.has(s.id)) continue;
    const cluster = [s];
    used.add(s.id);
    for (let k = 0; k < cluster.length; k++) {
      for (const o of structs) {
        if (used.has(o.id)) continue;
        if (Math.hypot(o.x - cluster[k].x, o.y - cluster[k].y) <= 9) { used.add(o.id); cluster.push(o); }
      }
    }
    const meaningful = cluster.filter((c) => STRUCTURES[c.type].shelter || ['storehouse', 'storage_chest', 'workshop', 'farm_plot', 'well', 'meeting_area', 'campfire'].includes(c.type));
    if (cluster.length >= 3 && meaningful.some((c) => STRUCTURES[c.type].shelter)) {
      found.push({ ids: cluster.map((c) => c.id), x: Math.round(cluster.reduce((a, c) => a + c.x, 0) / cluster.length), y: Math.round(cluster.reduce((a, c) => a + c.y, 0) / cluster.length) });
    }
  }
  const next = new Map<string, typeof sim.settlements extends Map<string, infer V> ? V : never>();
  for (const f of found) {
    // keep identity of an existing settlement if it shares structures
    let existing = [...sim.settlements.values()].find((s) => s.structureIds.some((id) => f.ids.includes(id)));
    const groupCounts: Record<string, number> = {};
    for (const id of f.ids) {
      const s = sim.world.structures.get(id)!;
      const gid = s.groupId ?? (s.ownerId ? sim.agentById.get(s.ownerId)?.groupId : null);
      if (gid) groupCounts[gid] = (groupCounts[gid] ?? 0) + 1;
    }
    const groupId = Object.entries(groupCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const banner = f.ids.map((id) => sim.world.structures.get(id)!).find((s) => s.type === 'banner' && s.label);
    const residents = sim.agents.filter((a) => a.alive && Math.hypot(a.x - f.x, a.y - f.y) < 14).length;
    if (!existing) {
      const owners = f.ids.map((id) => sim.world.structures.get(id)!.ownerId).filter(Boolean) as string[];
      const founder = owners[0] ? sim.agentById.get(owners[0])?.name : 'someone';
      const name = banner?.label ?? (groupId ? `${sim.groups.get(groupId)?.name} camp` : `${founder}'s camp`);
      existing = { id: sim.newId('settle'), name, x: f.x, y: f.y, structureIds: f.ids, groupId, foundedTick: sim.tick, residents };
      sim.emit({ type: 'settlement_founded', text: `A settlement took shape: ${name} at (${Math.round(f.x)},${Math.round(f.y)}) with ${f.ids.length} structures.`, importance: 7, actors: owners.slice(0, 4), x: f.x, y: f.y, radius: -1, data: { settlement: existing.id } });
    } else {
      existing = { ...existing, x: f.x, y: f.y, structureIds: f.ids, groupId, residents, name: banner?.label ?? existing.name };
    }
    next.set(existing.id, existing);
    sim.world.landmarks = sim.world.landmarks.filter((l) => l.id !== existing!.id);
  }
  for (const old of sim.settlements.values()) {
    if (!next.has(old.id)) sim.emit({ type: 'settlement_abandoned', text: `${old.name} no longer stands as a settlement.`, importance: 6, actors: [], x: old.x, y: old.y, radius: -1 });
  }
  sim.settlements = next;
}
