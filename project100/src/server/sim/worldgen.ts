import { Noise2D, Rng, hashString } from '../../shared/rng';
import { T, NODES, type NodeKind, type AnimalKind, ANIMALS } from '../../shared/catalog';
import { PathFinder } from './pathfinding';
import type { Animal, Container, Landmark, Monument, MonumentKind, ResourceNode, Ruin } from './types';
import { lootFor } from './loot';

export interface GenResult {
  w: number; h: number;
  terrain: Uint8Array;
  fresh: Uint8Array;
  region: Uint8Array;
  regions: { id: number; name: string; cx: number; cy: number }[];
  nodes: ResourceNode[];
  ruins: Ruin[];
  containers: Container[];
  landmarks: Landmark[];
  animals: Animal[];
  mainland: Uint8Array;
  monuments: Monument[];
}

const MONUMENT_NAMES: Record<MonumentKind, string[]> = {
  scrapyard: ['Rustwater Scrapyard', 'Breaker\'s Yard', 'Old Salvage Yard', 'Gravel Pit Junkyard'],
  radio_station: ['Hilltop Radio Station', 'Relay Station Nine', 'The Signal House', 'Broadcast Ridge'],
  military_outpost: ['Abandoned Army Outpost', 'Checkpoint Delta', 'Garrison Ruins', 'Red Gate Barracks'],
};
const MONUMENT_DESC: Record<MonumentKind, string> = {
  scrapyard: 'A fenced scrapyard: scrap heaps, barrels and toolboxes that refill every few hours, and a working recycler that turns scrap into metal, high-grade metal, springs, gears, pipes and electronics. Unguarded.',
  radio_station: 'A radio station: tech crates with electronics, batteries, lenses and gun parts that refill every few hours, and a recycler. One auto-turret guards the building and shoots anyone inside.',
  military_outpost: 'An abandoned military outpost: crates of guns, ammunition, armour and explosives that refill every few hours. Guarded by auto-turrets that shoot anyone on sight: bring armour, or destroy them first.',
};

const TOWN_PREFIX = ['Ash', 'Brook', 'Cold', 'Dun', 'Elm', 'Fair', 'Glen', 'Hollow', 'Iron', 'Kings', 'Lark', 'Mill', 'North', 'Oak', 'Pine', 'Red', 'Stone', 'Thorn', 'Wil', 'Wren', 'Har', 'Bram', 'Cran', 'Fen'];
const TOWN_SUFFIX = ['ford', 'field', 'wick', 'ton', 'by', 'stead', 'haven', 'moor', 'well', 'gate', 'ridge', 'mouth', 'bury', 'dale'];
const LAKE_NAMES = ['Mirror', 'Still', 'Heron', 'Silver', 'Glass', 'Reed', 'Willow', 'Blue', 'Otter', 'Moon'];
const FOREST_ADJ = ['Whispering', 'Old', 'Deep', 'Thorn', 'Shadow', 'Green', 'Tall', 'Mossy', 'Quiet', 'Black'];
const PEAK_NAMES = ['Grey Peaks', 'Iron Crags', 'Broken Teeth', 'High Fells', 'Cold Spines', 'Ember Ridge'];

export function generateWorld(seed: string, w: number, h: number, abundance: number, wildlife = true, withMonuments = false): GenResult {
  const rng = new Rng('world:' + seed);
  const sh = hashString(seed);
  const elevN = new Noise2D(sh ^ 0x1111);
  const moistN = new Noise2D(sh ^ 0x2222);
  const ridgeN = new Noise2D(sh ^ 0x3333);
  const detailN = new Noise2D(sh ^ 0x4444);
  const n = w * h;
  const terrain = new Uint8Array(n);
  const elev = new Float32Array(n);
  const moist = new Float32Array(n);
  const idx = (x: number, y: number) => y * w + x;
  const inb = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h;

  // ------------------------------------------------ elevation, island mask, biomes
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (x / w - 0.5) * 2, ny = (y / h - 0.5) * 2;
      const d = Math.pow(nx ** 4 + ny ** 4, 0.25);
      const base = elevN.fbm(x / 46, y / 46, 5);
      const ridge = 1 - Math.abs(2 * ridgeN.fbm(x / 38, y / 38, 4) - 1);
      let e = (base - 0.5) * 1.25 + 0.6 - Math.pow(d, 3) * 0.55;
      e += Math.max(0, ridge - 0.74) * 1.1 * Math.max(0, e - 0.45);
      elev[idx(x, y)] = e;
      moist[idx(x, y)] = moistN.fbm(x / 40, y / 40, 4);
    }
  }
  // rank-normalise elevation and moisture so terrain proportions are stable across seeds
  rankNormalise(elev);
  rankNormalise(moist);
  for (let i = 0; i < n; i++) {
    const e = elev[i], m = moist[i];
    const x = i % w, y = (i - x) / w;
    const det = detailN.value(x / 6, y / 6);
    if (e < 0.22) terrain[i] = T.DEEP_WATER;
    else if (e < 0.28) terrain[i] = T.WATER;
    else if (e < 0.305) terrain[i] = T.SAND;
    else if (e > 0.955) terrain[i] = T.MOUNTAIN;
    else if (e > 0.87) terrain[i] = T.ROCK;
    else if (m > 0.6) terrain[i] = T.FOREST;
    else if (m < 0.18 && det > 0.4) terrain[i] = T.DIRT;
    else terrain[i] = T.GRASS;
  }
  // shallow coastal rim
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = idx(x, y);
    if (terrain[i] !== T.WATER) continue;
    let nearLand = false;
    for (let dy = -1; dy <= 1 && !nearLand; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (inb(xx, yy)) { const t = terrain[idx(xx, yy)]; if (t !== T.WATER && t !== T.DEEP_WATER && t !== T.SHALLOW) { nearLand = true; break; } }
    }
    if (nearLand) terrain[i] = T.SHALLOW;
  }

  // ------------------------------------------------ lakes
  const lakes: { x: number; y: number; r: number }[] = [];
  const lakeCount = Math.round((w * h) / 5000) + 1;
  for (let tries = 0; tries < 400 && lakes.length < lakeCount; tries++) {
    const x = rng.int(15, w - 16), y = rng.int(15, h - 16);
    const e = elev[idx(x, y)];
    if (e < 0.4 || e > 0.8) continue;
    if (lakes.some((l) => Math.hypot(l.x - x, l.y - y) < 32)) continue;
    const r = rng.int(4, 8);
    lakes.push({ x, y, r });
    for (let dy = -r - 3; dy <= r + 3; dy++) for (let dx = -r - 3; dx <= r + 3; dx++) {
      const xx = x + dx, yy = y + dy;
      if (!inb(xx, yy)) continue;
      const dist = Math.hypot(dx, dy * 1.2) + (detailN.value(xx / 3, yy / 3) - 0.5) * 3.5;
      const i = idx(xx, yy);
      if (terrain[i] === T.MOUNTAIN) continue;
      if (dist < r - 1) terrain[i] = T.WATER;
      else if (dist < r) terrain[i] = T.SHALLOW;
      else if (dist < r + 1.3 && terrain[i] !== T.WATER && terrain[i] !== T.SHALLOW) terrain[i] = rng.chance(0.5) ? T.SAND : T.GRASS;
    }
  }

  // ------------------------------------------------ rivers (A* down valleys to the sea or a lake)
  const pf = new PathFinder(w, h);
  const riverCount = Math.max(3, Math.round((w * h) / 5500));
  const sources: [number, number][] = [];
  for (let tries = 0; tries < 2000 && sources.length < riverCount; tries++) {
    const x = rng.int(10, w - 11), y = rng.int(10, h - 11);
    const e = elev[idx(x, y)];
    if (e < 0.86 || e > 0.96) continue;
    if (sources.some(([sx, sy]) => Math.hypot(sx - x, sy - y) < 34)) continue;
    sources.push([x, y]);
  }
  const isSeaish = (t: number) => t === T.WATER || t === T.DEEP_WATER || t === T.SHALLOW;
  for (const [sx, sy] of sources) {
    // nearest water target by search radius
    let best: [number, number] | null = null, bestD = Infinity;
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
      if (!isSeaish(terrain[idx(x, y)])) continue;
      const d = Math.hypot(x - sx, y - sy);
      if (d < bestD && d > 12) { bestD = d; best = [x, y]; }
    }
    if (!best) continue;
    const path = pf.find(sx, sy, best[0], best[1], (x, y) => {
      const t = terrain[idx(x, y)];
      if (t === T.MOUNTAIN) return 30;
      return 1 + Math.max(0, elev[idx(x, y)] - 0.3) * 16 + detailN.value(x / 4, y / 4) * 2;
    }, 0, 200000);
    if (!path) continue;
    let steps = 0;
    let prevP: [number, number] | null = null;
    const riverPath: [number, number][] = [];
    for (const p of path) {
      if (prevP && prevP[0] !== p[0] && prevP[1] !== p[1]) riverPath.push([prevP[0], p[1]]);
      riverPath.push(p); prevP = p;
    }
    for (const [px, py] of riverPath) {
      steps++;
      const width = steps > riverPath.length * 0.55 ? 1 : 0;
      for (let dy = -width; dy <= width; dy++) for (let dx = -width; dx <= width; dx++) {
        const xx = px + dx, yy = py + dy;
        if (!inb(xx, yy)) continue;
        const i = idx(xx, yy);
        if (terrain[i] === T.DEEP_WATER) continue;
        terrain[i] = T.WATER;
      }
      // banks
      for (let dy = -width - 1; dy <= width + 1; dy++) for (let dx = -width - 1; dx <= width + 1; dx++) {
        const xx = px + dx, yy = py + dy;
        if (!inb(xx, yy)) continue;
        const i = idx(xx, yy);
        if (terrain[i] === T.MOUNTAIN || terrain[i] === T.ROCK) terrain[i] = T.DIRT;
      }
      if (isSeaish(terrain[idx(px, py)]) && steps > riverPath.length - 2) break;
    }
    // fords every ~30 tiles
    for (let k = 20; k < path.length - 5; k += rng.int(26, 40)) {
      const [fx, fy] = path[k];
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = fx + dx, yy = fy + dy;
        if (inb(xx, yy) && terrain[idx(xx, yy)] === T.WATER) terrain[idx(xx, yy)] = T.SHALLOW;
      }
    }
  }

  // ------------------------------------------------ fresh vs sea water: flood from map border
  const sea = new Uint8Array(n);
  {
    const stack: number[] = [];
    for (let x = 0; x < w; x++) { stack.push(idx(x, 0), idx(x, h - 1)); }
    for (let y = 0; y < h; y++) { stack.push(idx(0, y), idx(w - 1, y)); }
    while (stack.length) {
      const i = stack.pop()!;
      if (sea[i]) continue;
      const t = terrain[i];
      if (t !== T.DEEP_WATER && t !== T.WATER && t !== T.SHALLOW) continue;
      // rivers flow into the sea; stop sea flood where water becomes narrow (river mouth): use elevation
      if (elev[i] > 0.285 && t !== T.DEEP_WATER) continue;
      sea[i] = 1;
      const x = i % w, y = (i - x) / w;
      if (x > 0) stack.push(i - 1); if (x < w - 1) stack.push(i + 1);
      if (y > 0) stack.push(i - w); if (y < h - 1) stack.push(i + w);
    }
  }
  const fresh = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const t = terrain[i];
    if ((t === T.WATER || t === T.SHALLOW) && !sea[i]) fresh[i] = 1;
  }

  // ------------------------------------------------ regions (Voronoi over land)
  const regionSeeds: { x: number; y: number }[] = [];
  const regionCount = Math.max(5, Math.round((w * h) / 4000));
  for (let tries = 0; tries < 3000 && regionSeeds.length < regionCount; tries++) {
    const x = rng.int(8, w - 9), y = rng.int(8, h - 9);
    const t = terrain[idx(x, y)];
    if (t === T.DEEP_WATER || t === T.WATER) continue;
    if (regionSeeds.some((s) => Math.hypot(s.x - x, s.y - y) < Math.min(w, h) / 4)) continue;
    regionSeeds.push({ x, y });
  }
  const region = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let bi = 0, bd = Infinity;
    regionSeeds.forEach((s, i) => {
      const d = (s.x - x) ** 2 + (s.y - y) ** 2 + (detailN.value(x / 9, y / 9) - 0.5) * 300;
      if (d < bd) { bd = d; bi = i; }
    });
    region[idx(x, y)] = bi;
  }
  const regions = regionSeeds.map((s, i) => {
    const counts: Record<number, number> = {};
    for (let k = 0; k < n; k += 3) if (region[k] === i) counts[terrain[k]] = (counts[terrain[k]] ?? 0) + 1;
    const land = (counts[T.GRASS] ?? 0) + (counts[T.FOREST] ?? 0) + (counts[T.ROCK] ?? 0) + (counts[T.MOUNTAIN] ?? 0) + (counts[T.DIRT] ?? 0) + (counts[T.SAND] ?? 0);
    const share = (t: number) => (counts[t] ?? 0) / Math.max(1, land);
    let feature = 'Plains';
    if (share(T.MOUNTAIN) + share(T.ROCK) > 0.35) feature = 'Highlands';
    else if (share(T.FOREST) > 0.45) feature = 'Woods';
    else if ((counts[T.WATER] ?? 0) + (counts[T.SHALLOW] ?? 0) + (counts[T.DEEP_WATER] ?? 0) > land * 0.6) feature = 'Coast';
    else if (share(T.DIRT) > 0.2) feature = 'Barrens';
    const fx = s.x / w, fy = s.y / h;
    const ns = fy < 0.33 ? 'Northern' : fy > 0.66 ? 'Southern' : '';
    const ew = fx < 0.33 ? 'Western' : fx > 0.66 ? 'Eastern' : '';
    const dir = ns && ew ? `${ns.replace('ern', '')}${ew.toLowerCase().replace('ern', 'ern')}` : ns || ew || 'Central';
    return { id: i, name: `${dir} ${feature}`, cx: s.x, cy: s.y };
  });
  // dedupe names
  const seenNames: Record<string, number> = {};
  for (const r of regions) {
    seenNames[r.name] = (seenNames[r.name] ?? 0) + 1;
    if (seenNames[r.name] > 1) r.name = `${r.name} ${['II', 'III', 'IV', 'V'][seenNames[r.name] - 2] ?? seenNames[r.name]}`;
  }

  // ------------------------------------------------ towns, ruins, roads
  const ruins: Ruin[] = [];
  const containers: Container[] = [];
  const landmarks: Landmark[] = [];
  const reserved = new Uint8Array(n); // tiles where no nodes may spawn
  const towns: { id: string; name: string; x: number; y: number }[] = [];
  const townCount = Math.max(3, Math.round((w * h) / 6500));
  const usedTownNames = new Set<string>();
  const flatOk = (x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx, yy = y + dy;
      if (!inb(xx, yy)) return false;
      const t = terrain[idx(xx, yy)];
      if (t !== T.GRASS && t !== T.DIRT && t !== T.FOREST && t !== T.SAND) return false;
    }
    return true;
  };
  for (let tries = 0; tries < 4000 && towns.length < townCount; tries++) {
    const x = rng.int(18, w - 19), y = rng.int(18, h - 19);
    if (!flatOk(x, y, 7)) continue;
    if (towns.some((t) => Math.hypot(t.x - x, t.y - y) < Math.min(w, h) / 3.2)) continue;
    let name = '';
    for (let k = 0; k < 20; k++) { name = rng.pick(TOWN_PREFIX) + rng.pick(TOWN_SUFFIX); if (!usedTownNames.has(name)) break; }
    usedTownNames.add(name);
    towns.push({ id: 'town_' + towns.length, name, x, y });
  }

  const nearMountain = (x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy += 2) for (let dx = -r; dx <= r; dx += 2) {
      const xx = x + dx, yy = y + dy;
      if (inb(xx, yy) && (terrain[idx(xx, yy)] === T.MOUNTAIN || terrain[idx(xx, yy)] === T.ROCK)) return true;
    }
    return false;
  };

  const specialsPool: Ruin['kind'][] = ['hospital', 'warehouse', 'factory', 'police', 'store'];
  rng.shuffle(specialsPool);
  let specialCursor = 0;

  const placeBuilding = (kind: Ruin['kind'], bx: number, by: number, bw: number, bh: number, doorSide: 'n' | 's' | 'e' | 'w', town: { id: string; name: string }) => {
    for (let y = by - 1; y <= by + bh; y++) for (let x = bx - 1; x <= bx + bw; x++) {
      if (!inb(x, y)) return false;
      const t = terrain[idx(x, y)];
      if (t === T.WATER || t === T.DEEP_WATER || t === T.MOUNTAIN || t === T.SHALLOW || t === T.RUIN_WALL || t === T.FLOOR) return false;
      if (reserved[idx(x, y)] === 2) return false;
    }
    let door: [number, number];
    if (doorSide === 'n') door = [bx + Math.floor(bw / 2), by];
    else if (doorSide === 's') door = [bx + Math.floor(bw / 2), by + bh - 1];
    else if (doorSide === 'w') door = [bx, by + Math.floor(bh / 2)];
    else door = [bx + bw - 1, by + Math.floor(bh / 2)];
    for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++) {
      const edge = x === bx || y === by || x === bx + bw - 1 || y === by + bh - 1;
      const i = idx(x, y);
      terrain[i] = edge ? T.RUIN_WALL : T.FLOOR;
      reserved[i] = 2;
    }
    // ruined gaps in walls
    for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++) {
      const edge = x === bx || y === by || x === bx + bw - 1 || y === by + bh - 1;
      const corner = (x === bx || x === bx + bw - 1) && (y === by || y === by + bh - 1);
      if (edge && !corner && rng.chance(0.1)) terrain[idx(x, y)] = T.FLOOR;
    }
    terrain[idx(door[0], door[1])] = T.FLOOR;
    // clear a tile outside the door
    const out: [number, number] = doorSide === 'n' ? [door[0], door[1] - 1] : doorSide === 's' ? [door[0], door[1] + 1] : doorSide === 'w' ? [door[0] - 1, door[1]] : [door[0] + 1, door[1]];
    if (inb(out[0], out[1])) { reserved[idx(out[0], out[1])] = 1; if (terrain[idx(out[0], out[1])] === T.FOREST) terrain[idx(out[0], out[1])] = T.DIRT; }
    for (let y = by - 1; y <= by + bh; y++) for (let x = bx - 1; x <= bx + bw; x++) if (inb(x, y) && !reserved[idx(x, y)]) reserved[idx(x, y)] = 1;
    const id = 'ruin_' + ruins.length;
    const names: Record<string, string> = {
      house: 'Abandoned house', hospital: `${town.name} Hospital`, warehouse: `${town.name} Warehouse`, factory: `${town.name} Works`,
      police: `${town.name} Police Station`, farmstead: 'Farmstead', store: `${town.name} General Store`,
    };
    const ruin: Ruin = { id, kind, name: names[kind], townId: town.id, x: bx, y: by, w: bw, h: bh, door };
    ruins.push(ruin);
    // containers inside
    const nCont = kind === 'house' || kind === 'farmstead' ? rng.int(1, 2) : rng.int(3, 5);
    for (let c = 0; c < nCont; c++) {
      const cx = rng.int(bx + 1, bx + bw - 2), cy = rng.int(by + 1, by + bh - 2);
      const ckinds: Record<string, string[]> = {
        house: ['cupboard', 'wardrobe', 'crate'], hospital: ['medicine cabinet', 'supply locker', 'gurney'], warehouse: ['pallet', 'crate', 'shelf'],
        factory: ['tool locker', 'crate', 'workbench'], police: ['evidence locker', 'gun safe', 'desk'], farmstead: ['barrel', 'feed bin'], store: ['shelf', 'counter', 'stockroom crate'],
      };
      containers.push({ id: `cont_${containers.length}`, kind: rng.pick(ckinds[kind]), x: cx, y: cy, ruinId: id, inventory: lootFor(kind, rng, abundance), searchedBy: [], loot: kind, refillMinutes: 2880 });
    }
    if (kind !== 'house' && kind !== 'farmstead') {
      landmarks.push({ id: 'lm_' + id, name: ruin.name, kind: kind === 'store' ? 'warehouse' : (kind as Landmark['kind']), x: door[0], y: door[1], desc: describeRuin(kind) });
    }
    return true;
  };

  for (const town of towns) {
    // main streets
    const len = rng.int(9, 13);
    const roadTiles: [number, number][] = [];
    for (let k = -len; k <= len; k++) { roadTiles.push([town.x + k, town.y]); roadTiles.push([town.x, town.y + k]); }
    for (const [x, y] of roadTiles) if (inb(x, y) && terrain[idx(x, y)] !== T.WATER && terrain[idx(x, y)] !== T.DEEP_WATER) { terrain[idx(x, y)] = T.ROAD; reserved[idx(x, y)] = 1; }
    landmarks.push({ id: 'lm_' + town.id, name: `${town.name} (ruined town)`, kind: 'town', x: town.x, y: town.y, desc: 'Ruins of a pre-collapse town. Buildings may still hold supplies.' });
    const plan: Ruin['kind'][] = ['house', 'house', 'house', 'house', 'house', 'house', 'house'];
    const special = nearMountain(town.x, town.y, 22) && rng.chance(0.6) ? 'factory' : specialsPool[specialCursor++ % specialsPool.length];
    plan.unshift(special);
    if (rng.chance(0.65)) {
      let second = specialsPool[specialCursor++ % specialsPool.length];
      if (second === special) second = specialsPool[specialCursor++ % specialsPool.length];
      plan.unshift(second);
    }
    let placed = 0;
    for (const kind of plan) {
      const big = kind !== 'house';
      for (let tries = 0; tries < 40; tries++) {
        const bw = big ? rng.int(7, 9) : rng.int(4, 6), bh = big ? rng.int(5, 7) : rng.int(4, 5);
        const alongX = rng.chance(0.5);
        const side = rng.chance(0.5) ? 1 : -1;
        const off = rng.int(-len + 2, len - 2);
        let bx: number, by: number, door: 'n' | 's' | 'e' | 'w';
        if (alongX) { bx = town.x + off - Math.floor(bw / 2); by = side > 0 ? town.y + 2 : town.y - 1 - bh; door = side > 0 ? 'n' : 's'; }
        else { by = town.y + off - Math.floor(bh / 2); bx = side > 0 ? town.x + 2 : town.x - 1 - bw; door = side > 0 ? 'w' : 'e'; }
        if (placeBuilding(kind, bx, by, bw, bh, door, town)) { placed++; break; }
      }
    }
    // farmstead + fields on the outskirts
    for (let tries = 0; tries < 30; tries++) {
      const fx = town.x + rng.int(-24, 24), fy = town.y + rng.int(-24, 24);
      if (Math.hypot(fx - town.x, fy - town.y) < 15) continue;
      if (!flatOk(fx, fy, 6)) continue;
      if (!placeBuilding('farmstead', fx - 2, fy - 2, 5, 4, 's', town)) continue;
      const fw = rng.int(6, 9), fh = rng.int(4, 6);
      const ox = fx + (rng.chance(0.5) ? 4 : -4 - fw), oy = fy + rng.int(-2, 2);
      for (let y = oy; y < oy + fh; y++) for (let x = ox; x < ox + fw; x++) {
        if (!inb(x, y)) continue;
        const t = terrain[idx(x, y)];
        if (t === T.GRASS || t === T.DIRT || t === T.FOREST) { terrain[idx(x, y)] = T.FARMLAND; reserved[idx(x, y)] = 3; }
      }
      landmarks.push({ id: 'lm_farm_' + town.id, name: `${town.name} Farm`, kind: 'farm', x: fx, y: fy, desc: 'Overgrown fields where wild wheat still grows.' });
      break;
    }
  }

  // roads between towns: MST
  if (towns.length > 1) {
    const connected = new Set<number>([0]);
    const edges: [number, number][] = [];
    while (connected.size < towns.length) {
      let best: [number, number] | null = null, bd = Infinity;
      for (const a of connected) for (let b = 0; b < towns.length; b++) {
        if (connected.has(b)) continue;
        const d = Math.hypot(towns[a].x - towns[b].x, towns[a].y - towns[b].y);
        if (d < bd) { bd = d; best = [a, b]; }
      }
      if (!best) break;
      connected.add(best[1]); edges.push(best);
    }
    let bridgeCount = 0;
    for (const [a, b] of edges) {
      const A = towns[a], B = towns[b];
      const path = pf.find(A.x, A.y, B.x, B.y, (x, y) => {
        const t = terrain[idx(x, y)];
        if (t === T.MOUNTAIN || t === T.DEEP_WATER || t === T.RUIN_WALL) return Infinity;
        if (t === T.FLOOR) return 20;
        if (t === T.WATER || t === T.SHALLOW) return sea[idx(x, y)] ? Infinity : 9;
        if (t === T.ROAD) return 0.5;
        if (t === T.ROCK) return 3;
        if (t === T.FOREST) return 1.8;
        return 1;
      }, 0, 200000);
      if (!path) continue;
      let onBridge = false;
      const roadPath: [number, number][] = [];
      let prevR: [number, number] = [A.x, A.y];
      for (const p of path) {
        if (prevR[0] !== p[0] && prevR[1] !== p[1]) {
          const c1: [number, number] = [prevR[0], p[1]], c2: [number, number] = [p[0], prevR[1]];
          const ok = (c: [number, number]) => { const t = terrain[idx(c[0], c[1])]; return t !== T.MOUNTAIN && t !== T.RUIN_WALL && t !== T.FLOOR && t !== T.DEEP_WATER; };
          roadPath.push(ok(c1) ? c1 : c2);
        }
        roadPath.push(p); prevR = p;
      }
      for (const [x, y] of roadPath) {
        const i = idx(x, y);
        const t = terrain[i];
        if (t === T.WATER || t === T.SHALLOW) {
          terrain[i] = T.BRIDGE; reserved[i] = 2;
          if (!onBridge) {
            onBridge = true;
            landmarks.push({ id: `lm_bridge_${bridgeCount}`, name: `Old Bridge ${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][bridgeCount] ?? bridgeCount + 1}`, kind: 'bridge', x, y, desc: 'A crossing over the river.' });
            bridgeCount++;
          }
        } else {
          onBridge = false;
          if (t !== T.FLOOR && t !== T.RUIN_WALL && t !== T.FARMLAND) { terrain[i] = T.ROAD; reserved[i] = Math.max(reserved[i], 1); }
        }
      }
    }
  }

  // ------------------------------------------------ monuments (worlds created with them switched on)
  const monuments: Monument[] = [];
  const monumentScrap: [number, number][] = [];
  if (withMonuments) {
    // a separate random stream, so worlds without monuments are generated exactly as before
    const mrng = new Rng('monuments:' + seed);
    const count = Math.min(8, Math.max(3, Math.round((w * h) / 6000)));
    const order: MonumentKind[] = ['scrapyard', 'radio_station', 'military_outpost', 'scrapyard', 'radio_station', 'military_outpost', 'scrapyard', 'radio_station'];
    const SIZES: Record<MonumentKind, [number, number][]> = { scrapyard: [[14, 11]], radio_station: [[12, 12]], military_outpost: [[16, 13], [14, 12], [13, 11]] };
    const TIER: Record<MonumentKind, number> = { scrapyard: 1, radio_station: 2, military_outpost: 3 };
    const okGround = (t: number) => t === T.GRASS || t === T.DIRT || t === T.FOREST || t === T.SAND || t === T.ROCK;
    const fits = (x0: number, y0: number, mw: number, mh: number) => {
      for (let y = y0 - 2; y < y0 + mh + 2; y++) for (let x = x0 - 2; x < x0 + mw + 2; x++) {
        if (!inb(x, y) || x < 3 || y < 3 || x > w - 4 || y > h - 4) return false;
        if (!okGround(terrain[idx(x, y)]) || reserved[idx(x, y)]) return false;
      }
      return true;
    };
    const townDist = (x: number, y: number) => towns.reduce((m, t) => Math.min(m, Math.hypot(t.x - x, t.y - y)), Infinity);
    const usedNames = new Set<string>();
    for (let k = 0; k < count; k++) {
      const kind = order[k];
      // sample spots; easy monuments sit a walk from towns, hard ones as far out as possible
      let best: { x: number; y: number; score: number } | null = null;
      let mw = 0, mh = 0;
      for (const [sw, shh] of SIZES[kind]) {
        if (best) break;
        mw = sw; mh = shh;
        for (let tries = 0; tries < 2400 && !(best && tries >= 900); tries++) {
          // small maps are crowded: relax the spacing if nothing fits
          const relax = tries < 900 ? 1 : tries < 1600 ? 0.75 : 0.5;
          const x0 = mrng.int(3, w - mw - 4), y0 = mrng.int(3, h - mh - 4);
          const cx = x0 + mw / 2, cy = y0 + mh / 2;
          const td = townDist(cx, cy);
          if (td < 20 * relax) continue;
          if (monuments.some((m) => Math.hypot(m.cx - cx, m.cy - cy) < (Math.min(w, h) / 4.5) * relax)) continue;
          if (!fits(x0, y0, mw, mh)) continue;
          const score = TIER[kind] === 3 ? Math.min(td, 90) + mrng.next() * 10 : TIER[kind] === 1 ? -Math.abs(td - 32) + mrng.next() * 8 : -Math.abs(td - 45) + mrng.next() * 8;
          if (!best || score > best.score) best = { x: x0, y: y0, score };
        }
      }
      if (!best) continue;
      const x0 = best.x, y0 = best.y;
      const id = `mon_${monuments.length}`;
      let name = '';
      for (const n of mrng.shuffle([...MONUMENT_NAMES[kind]])) if (!usedNames.has(n)) { name = n; break; }
      usedNames.add(name);
      const set = (x: number, y: number, t: number) => { terrain[idx(x, y)] = t; reserved[idx(x, y)] = 2; };
      // yard and perimeter wall
      for (let y = y0; y < y0 + mh; y++) for (let x = x0; x < x0 + mw; x++) {
        const edge = x === x0 || y === y0 || x === x0 + mw - 1 || y === y0 + mh - 1;
        set(x, y, edge ? T.RUIN_WALL : kind === 'military_outpost' ? T.ROAD : T.DIRT);
      }
      for (let y = y0 - 1; y <= y0 + mh; y++) for (let x = x0 - 1; x <= x0 + mw; x++) if (inb(x, y) && !reserved[idx(x, y)]) { reserved[idx(x, y)] = 1; if (terrain[idx(x, y)] === T.FOREST) terrain[idx(x, y)] = T.DIRT; }
      const gap = (x: number, y: number) => set(x, y, kind === 'military_outpost' ? T.ROAD : T.DIRT);
      const midX = x0 + Math.floor(mw / 2), midY = y0 + Math.floor(mh / 2);
      gap(midX - 1, y0 + mh - 1); gap(midX, y0 + mh - 1);
      if (kind === 'scrapyard') { gap(x0, midY); gap(x0, midY - 1); gap(x0 + mw - 1, midY); gap(x0 + mw - 1, midY - 1); }
      const building = (bx: number, by: number, bw: number, bh: number, doorX: number) => {
        for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++) {
          const edge = x === bx || y === by || x === bx + bw - 1 || y === by + bh - 1;
          set(x, y, edge ? T.RUIN_WALL : T.FLOOR);
        }
        set(doorX, by + bh - 1, T.FLOOR);
      };
      const crates: [number, number, string, string][] = [];
      let recycler: [number, number] | null = null;
      const turrets: [number, number][] = [];
      if (kind === 'scrapyard') {
        building(x0 + 2, y0 + 2, 5, 4, x0 + 4);
        crates.push([x0 + 3, y0 + 3, 'toolbox', 'toolbox'], [x0 + 5, y0 + 3, 'toolbox', 'toolbox'],
          [x0 + 9, y0 + 2, 'barrel', 'barrel'], [x0 + 11, y0 + 2, 'barrel', 'barrel'], [x0 + 11, y0 + 8, 'barrel', 'barrel'], [x0 + 3, y0 + 8, 'barrel', 'barrel']);
        recycler = [x0 + 8, y0 + 4];
        const rc = recycler;
        let heaps = 0;
        for (let k2 = 0; k2 < 60 && heaps < 8; k2++) {
          const sx = mrng.int(x0 + 1, x0 + mw - 2), sy = mrng.int(y0 + 1, y0 + mh - 2);
          // keep the gates, the shed door and the walkway to the recycler clear
          if (terrain[idx(sx, sy)] !== T.DIRT || Math.abs(sy - midY) < 2 || Math.abs(sx - midX) < 2 && sy > y0 + mh - 3 || (sx === x0 + 4 && sy <= y0 + 7)) continue;
          if (crates.some((c) => Math.abs(c[0] - sx) + Math.abs(c[1] - sy) < 2) || Math.abs(sx - rc[0]) + Math.abs(sy - rc[1]) < 2) continue;
          if (monumentScrap.some((p) => p[0] === sx && p[1] === sy)) continue;
          monumentScrap.push([sx, sy]);
          heaps++;
        }
      } else if (kind === 'radio_station') {
        building(x0 + 3, y0 + 2, 6, 5, x0 + 5);
        crates.push([x0 + 4, y0 + 3, 'tech', 'tech crate'], [x0 + 7, y0 + 3, 'tech', 'tech crate'], [x0 + 7, y0 + 5, 'toolbox', 'toolbox'],
          [x0 + 2, y0 + 9, 'barrel', 'barrel'], [x0 + 9, y0 + 9, 'barrel', 'barrel']);
        recycler = [x0 + 9, y0 + 7];
        turrets.push([x0 + 6, y0 + 3]);
      } else {
        // barracks centred at the back; the layout scales with the compound's size
        const bx = x0 + Math.floor((mw - 8) / 2), lowY = y0 + mh - 4;
        building(bx, y0 + 2, 8, 5, bx + 3);
        crates.push([bx + 1, y0 + 3, 'military', 'military crate'], [bx + 6, y0 + 3, 'military', 'military crate'], [bx + 6, y0 + 5, 'tech', 'tech crate'],
          [x0 + mw - 2, y0 + 3, 'military', 'military crate'], [x0 + 2, lowY, 'tech', 'tech crate'], [x0 + mw - 3, lowY, 'barrel', 'barrel']);
        turrets.push([x0 + 4, lowY], [x0 + mw - 5, lowY], [bx + 4, y0 + 3]);
      }
      const refill = { scrapyard: 360, radio_station: 480, military_outpost: 600 }[kind];
      for (const [cx, cy, loot, label] of crates) {
        containers.push({ id: `cont_${containers.length}`, kind: label, x: cx, y: cy, ruinId: id, inventory: lootFor(loot, mrng, abundance), searchedBy: [], loot, refillMinutes: refill + mrng.int(0, 120) });
      }
      const mon: Monument = { id, kind, name, tier: TIER[kind], x: x0, y: y0, w: mw, h: mh, cx: x0 + mw / 2, cy: y0 + mh / 2, recycler, turrets };
      monuments.push(mon);
      landmarks.push({ id: 'lm_' + id, name, kind: 'monument', x: Math.round(mon.cx), y: y0 + mh, desc: MONUMENT_DESC[kind] });
    }
  }

  // ------------------------------------------------ resource nodes
  const nodes: ResourceNode[] = [];
  const occupied = new Uint8Array(n);
  const clearN = new Noise2D(sh ^ 0x5555);
  const addNode = (kind: NodeKind, x: number, y: number, amount: number, regen: number) => {
    const i = idx(x, y);
    if (occupied[i] || reserved[i] >= 1 && kind !== 'wild_wheat') return;
    occupied[i] = 1;
    nodes.push({ id: nodes.length, kind, x, y, amount, max: amount, regen });
  };
  const nearTerrain = (x: number, y: number, r: number, pred: (t: number, i: number) => boolean) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx, yy = y + dy;
      if (inb(xx, yy) && pred(terrain[idx(xx, yy)], idx(xx, yy))) return true;
    }
    return false;
  };
  const food = abundance;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = idx(x, y);
    const t = terrain[i];
    const clearing = clearN.value(x / 7, y / 7);
    if (reserved[i] === 3 && t === T.FARMLAND) { if (rng.chance(0.35 * Math.min(1.5, food))) addNode('wild_wheat', x, y, 4, 2); continue; }
    if (reserved[i]) continue;
    if (t === T.FOREST) {
      if (clearing > 0.3 && rng.chance(0.3)) addNode(elev[i] > 0.75 ? 'pine' : 'tree', x, y, 6, 0.6);
      else if (rng.chance(0.06 * food)) addNode('berry_bush', x, y, 6, 3);
      else if (rng.chance(0.02 * food)) addNode('herb', x, y, 3, 1);
    } else if (t === T.GRASS) {
      if (rng.chance(0.03)) addNode('tree', x, y, 6, 0.6);
      else if (rng.chance(0.022 * food)) addNode('berry_bush', x, y, 6, 3);
      else if (rng.chance(0.004)) addNode('rock', x, y, 8, 2);
      else if (rng.chance(0.012 * food) && nearTerrain(x, y, 3, (tt, ii) => fresh[ii] === 1)) addNode('herb', x, y, 3, 1);
    } else if (t === T.ROCK) {
      const nearM = nearTerrain(x, y, 3, (tt) => tt === T.MOUNTAIN);
      const r = rng.next();
      if (nearM && r < 0.012 && nearTerrain(x, y, 2, (tt) => tt === T.MOUNTAIN)) addNode('hq_ore', x, y, 6, 1);
      else if (nearM && r < 0.052) addNode('ore', x, y, 12, 2);
      else if (nearM && r < 0.082) addNode('sulfur_ore', x, y, 10, 2);
      else if (!nearM && r < 0.008) addNode('ore', x, y, 8, 2);
      else if (!nearM && r < 0.014) addNode('sulfur_ore', x, y, 8, 2);
      else if (rng.chance(0.09)) addNode('rock', x, y, 8, 2);
      else if (rng.chance(0.02)) addNode('pine', x, y, 6, 0.5);
    } else if (t === T.DIRT) {
      if (rng.chance(0.01)) addNode('rock', x, y, 8, 2);
      else if (rng.chance(0.004 * food)) addNode('berry_bush', x, y, 4, 2);
    } else if (t === T.SAND) {
      if (rng.chance(0.004)) addNode('rock', x, y, 6, 2);
    }
  }
  // scrap heaps inside scrapyards grow back
  for (const [x, y] of monumentScrap) {
    const i = idx(x, y);
    if (occupied[i]) continue;
    occupied[i] = 1;
    nodes.push({ id: nodes.length, kind: 'scrap_heap', x, y, amount: 6, max: 6, regen: 4 });
  }
  // scrap around factories
  for (const r of ruins) {
    if (r.kind !== 'factory' && r.kind !== 'warehouse') continue;
    for (let k = 0; k < (r.kind === 'factory' ? 10 : 4); k++) {
      const x = r.x + rng.int(-5, r.w + 5), y = r.y + rng.int(-5, r.h + 5);
      if (!inb(x, y)) continue;
      const i = idx(x, y);
      const t = terrain[i];
      if ((t === T.GRASS || t === T.DIRT || t === T.ROAD) && !occupied[i] && reserved[i] !== 2) {
        occupied[i] = 1;
        nodes.push({ id: nodes.length, kind: 'scrap_heap', x, y, amount: 6, max: 6, regen: 1 });
      }
    }
  }

  // ------------------------------------------------ natural landmarks
  lakes.forEach((l, k) => landmarks.push({ id: `lm_lake_${k}`, name: `${LAKE_NAMES[(k + sh) % LAKE_NAMES.length]} Lake`, kind: 'lake', x: l.x, y: l.y, desc: 'A freshwater lake. Drinkable water and fish.' }));
  {
    // highest mountain cluster
    let best = -1, bx = 0, by = 0;
    for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) if (elev[idx(x, y)] > best) { best = elev[idx(x, y)]; bx = x; by = y; }
    if (best > 0.95) landmarks.push({ id: 'lm_peaks', name: PEAK_NAMES[sh % PEAK_NAMES.length], kind: 'mountains', x: bx, y: by, desc: 'Impassable peaks. The rocky foothills hold stone and metal ore.' });
  }
  regions.forEach((r, k) => {
    if (r.name.includes('Woods')) landmarks.push({ id: `lm_forest_${k}`, name: `${FOREST_ADJ[(k + sh) % FOREST_ADJ.length]} Forest`, kind: 'forest', x: r.cx, y: r.cy, desc: 'Dense woodland: timber, berries, herbs and game.' });
    if (r.name.includes('Highlands')) landmarks.push({ id: `lm_hills_${k}`, name: `${r.name.split(' ')[0]} Foothills`, kind: 'hills', x: r.cx, y: r.cy, desc: 'Rocky ground with stone deposits; ore near the cliffs.' });
  });

  // ------------------------------------------------ mainland component (for spawning)
  const mainland = new Uint8Array(n);
  {
    const passable = (i: number) => {
      const t = terrain[i];
      return t !== T.DEEP_WATER && t !== T.WATER && t !== T.MOUNTAIN && t !== T.RUIN_WALL && !occupied[i];
    };
    const comp = new Int32Array(n).fill(-1);
    let bestComp = -1, bestSize = 0, cid = 0;
    for (let s = 0; s < n; s++) {
      if (comp[s] >= 0 || !passable(s)) continue;
      const stack = [s]; comp[s] = cid; let size = 0;
      while (stack.length) {
        const i = stack.pop()!; size++;
        const x = i % w, y = (i - x) / w;
        const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
        for (const j of nb) if (j >= 0 && comp[j] < 0 && passable(j)) { comp[j] = cid; stack.push(j); }
      }
      if (size > bestSize) { bestSize = size; bestComp = cid; }
      cid++;
    }
    for (let i = 0; i < n; i++) if (comp[i] === bestComp) mainland[i] = 1;
  }

  // ------------------------------------------------ wildlife
  const animals: Animal[] = [];
  if (wildlife) {
    const counts: Record<AnimalKind, number> = {
      rabbit: Math.round((w * h) / 700 * abundance),
      deer: Math.round((w * h) / 1300 * abundance),
      boar: Math.round((w * h) / 2600 * abundance),
      wolf: Math.round((w * h) / 7000),
    };
    for (const kind of Object.keys(counts) as AnimalKind[]) {
      for (let k = 0; k < counts[kind]; k++) {
        for (let tries = 0; tries < 50; tries++) {
          const x = rng.int(2, w - 3), y = rng.int(2, h - 3);
          const i = idx(x, y);
          if (!mainland[i] || reserved[i]) continue;
          const t = terrain[i];
          const ok = kind === 'rabbit' ? t === T.GRASS : kind === 'wolf' ? t === T.FOREST || t === T.ROCK : t === T.FOREST || t === T.GRASS;
          if (!ok) continue;
          animals.push({ id: `${kind}_${animals.length}`, kind, x: x + 0.5, y: y + 0.5, hp: ANIMALS[kind].hp, facing: 0, anim: 'idle', tx: x, ty: y, homeX: x, homeY: y, cooldown: 0 });
          break;
        }
      }
    }
  }

  void NODES;
  return { w, h, terrain, fresh, region, regions, nodes, ruins, containers, landmarks, animals, mainland, monuments };
}

function rankNormalise(a: Float32Array) {
  const order = Array.from(a.keys()).sort((i, j) => a[i] - a[j]);
  const n = a.length;
  for (let r = 0; r < n; r++) a[order[r]] = r / (n - 1);
}

function describeRuin(kind: string): string {
  switch (kind) {
    case 'hospital': return 'Abandoned hospital. Likely medical supplies.';
    case 'warehouse': return 'Old warehouse. Bulk supplies, cloth and tinned food.';
    case 'factory': return 'Industrial works. Scrap metal, tools and rarer equipment.';
    case 'police': return 'Police station. Weapons and protective gear may remain.';
    case 'store': return 'General store. Food, tools and odds and ends.';
    default: return 'Ruined building.';
  }
}
