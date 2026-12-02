import { T, TERRAIN_COST, STRUCTURES, NODES, isWaterTile, isBuildableTile } from '../../shared/catalog';
import type { GenResult } from './worldgen';
import type { Animal, Container, Corpse, GroundItem, Landmark, Monument, ResourceNode, Ruin, Structure } from './types';
import { PathFinder } from './pathfinding';

/**
 * Physical world state: terrain plus everything that occupies it.
 * Agents are owned by Simulation; World only tracks a spatial hash of their positions.
 */
export class World {
  w: number; h: number;
  terrain: Uint8Array;
  fresh: Uint8Array;
  region: Uint8Array;
  mainland: Uint8Array;
  regions: GenResult['regions'];
  landmarks: Landmark[];
  ruins: Ruin[];
  monuments: Monument[];
  nodes: ResourceNode[];
  containers: Container[];
  structures = new Map<string, Structure>();
  corpses = new Map<string, Corpse>();
  ground = new Map<string, GroundItem>();
  animals: Animal[];
  /** 0 free, 1 node blocks, 2 structure blocks, 3 gate (conditional) */
  blocked: Uint8Array;
  structAt: Int32Array; // index into structureIndex, -1 none
  private structureIndex: string[] = [];
  nodeAt: Int32Array;
  pf: PathFinder;
  private agentCells = new Map<number, Set<string>>();
  private agentCell = new Map<string, number>();
  static CELL = 8;

  constructor(g: GenResult) {
    this.w = g.w; this.h = g.h;
    this.terrain = g.terrain; this.fresh = g.fresh; this.region = g.region; this.mainland = g.mainland;
    this.regions = g.regions; this.landmarks = g.landmarks; this.ruins = g.ruins; this.monuments = g.monuments ?? [];
    this.nodes = g.nodes; this.containers = g.containers; this.animals = g.animals;
    const n = this.w * this.h;
    this.blocked = new Uint8Array(n);
    this.structAt = new Int32Array(n).fill(-1);
    this.nodeAt = new Int32Array(n).fill(-1);
    for (const nd of this.nodes) {
      this.nodeAt[nd.y * this.w + nd.x] = nd.id;
      if (NODES[nd.kind].blocks) this.blocked[nd.y * this.w + nd.x] = 1;
    }
    this.pf = new PathFinder(this.w, this.h);
  }

  idx(x: number, y: number) { return y * this.w + x; }
  inBounds(x: number, y: number) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  terrainAt(x: number, y: number): number { return this.inBounds(x, y) ? this.terrain[this.idx(Math.floor(x), Math.floor(y))] : T.DEEP_WATER; }
  regionName(x: number, y: number): string {
    if (!this.inBounds(Math.floor(x), Math.floor(y))) return 'the sea';
    return this.regions[this.region[this.idx(Math.floor(x), Math.floor(y))]]?.name ?? 'the wilds';
  }

  /** Movement cost for an agent (gate passage depends on membership). */
  cost(x: number, y: number, canPassGate?: (s: Structure) => boolean): number {
    const i = y * this.w + x;
    const c = TERRAIN_COST[this.terrain[i]];
    if (!isFinite(c)) return Infinity;
    const b = this.blocked[i];
    if (b === 1 || b === 2) return Infinity;
    if (b === 3) {
      const s = this.structureAt(x, y);
      if (!s || !canPassGate || !canPassGate(s)) return Infinity;
    }
    return c;
  }

  passable(x: number, y: number, canPassGate?: (s: Structure) => boolean): boolean {
    if (!this.inBounds(x, y)) return false;
    return isFinite(this.cost(x, y, canPassGate));
  }

  findPath(sx: number, sy: number, tx: number, ty: number, near: number, canPassGate?: (s: Structure) => boolean): [number, number][] | null {
    return this.pf.find(sx, sy, tx, ty, (x, y) => this.cost(x, y, canPassGate), near, 30000);
  }

  /** Nearest passable tile to (x,y) within radius r. */
  nearestPassable(x: number, y: number, r = 6): [number, number] | null {
    x = Math.floor(x); y = Math.floor(y);
    for (let d = 0; d <= r; d++) {
      for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
        if (this.passable(x + dx, y + dy)) return [x + dx, y + dy];
      }
    }
    return null;
  }

  isFreshWater(x: number, y: number): boolean { return this.inBounds(x, y) && this.fresh[this.idx(x, y)] === 1; }
  isWater(x: number, y: number): boolean { return this.inBounds(x, y) && isWaterTile(this.terrain[this.idx(x, y)]); }

  /** True if a fresh water tile or a well is within reach of (x,y). */
  drinkableNear(x: number, y: number, r = 1.6): boolean {
    const cx = Math.floor(x), cy = Math.floor(y);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = cx + dx, yy = cy + dy;
      if (Math.hypot(xx + 0.5 - x, yy + 0.5 - y) > r + 0.5) continue;
      if (this.isFreshWater(xx, yy)) return true;
      const s = this.structureAt(xx, yy);
      if (s && s.type === 'well' && s.complete) return true;
    }
    return false;
  }

  waterNear(x: number, y: number, r = 1.6): boolean {
    const cx = Math.floor(x), cy = Math.floor(y);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = cx + dx, yy = cy + dy;
      if (Math.hypot(xx + 0.5 - x, yy + 0.5 - y) > r + 0.5) continue;
      if (this.isWater(xx, yy)) return true;
    }
    return false;
  }

  // ------------------------------------------------------------ structures
  structureAt(x: number, y: number): Structure | undefined {
    if (!this.inBounds(x, y)) return undefined;
    const k = this.structAt[this.idx(x, y)];
    return k >= 0 ? this.structures.get(this.structureIndex[k]) : undefined;
  }

  canPlace(type: string, x: number, y: number): string | null {
    const def = STRUCTURES[type];
    if (!def) return `Unknown structure "${type}".`;
    for (let yy = y; yy < y + def.h; yy++) for (let xx = x; xx < x + def.w; xx++) {
      if (!this.inBounds(xx, yy)) return 'Location is outside the world.';
      const t = this.terrain[this.idx(xx, yy)];
      if (!isBuildableTile(t)) return `Cannot build on ${t === T.MOUNTAIN ? 'cliffs' : isWaterTile(t) ? 'water' : 'this ground'} at (${xx},${yy}).`;
      if (this.structAt[this.idx(xx, yy)] >= 0) return `Another structure already occupies (${xx},${yy}).`;
      if (this.nodeAt[this.idx(xx, yy)] >= 0 && NODES[this.nodes[this.nodeAt[this.idx(xx, yy)]].kind].blocks) return `A tree or rock is in the way at (${xx},${yy}).`;
    }
    return null;
  }

  addStructure(s: Structure) {
    this.structures.set(s.id, s);
    const k = this.structureIndex.length;
    this.structureIndex.push(s.id);
    const def = STRUCTURES[s.type];
    for (let yy = s.y; yy < s.y + s.h; yy++) for (let xx = s.x; xx < s.x + s.w; xx++) {
      const i = this.idx(xx, yy);
      this.structAt[i] = k;
      // berry bushes, herbs etc. under a non-blocking structure are cleared
      if (this.nodeAt[i] >= 0) { const nd = this.nodes[this.nodeAt[i]]; nd.amount = 0; nd.max = 0; this.nodeAt[i] = -1; }
    }
    this.refreshBlocking(s, def.blocks);
  }

  /** Construction sites do not block; completed blocking structures do. */
  refreshBlocking(s: Structure, blocks = STRUCTURES[s.type].blocks) {
    for (let yy = s.y; yy < s.y + s.h; yy++) for (let xx = s.x; xx < s.x + s.w; xx++) {
      const i = this.idx(xx, yy);
      if (!s.complete || !blocks) this.blocked[i] = this.blocked[i] === 1 ? 1 : 0;
      else this.blocked[i] = s.type === 'gate' ? 3 : 2;
    }
  }

  removeStructure(id: string) {
    const s = this.structures.get(id);
    if (!s) return;
    for (let yy = s.y; yy < s.y + s.h; yy++) for (let xx = s.x; xx < s.x + s.w; xx++) {
      const i = this.idx(xx, yy);
      this.structAt[i] = -1;
      if (this.blocked[i] >= 2) this.blocked[i] = 0;
    }
    this.structures.delete(id);
  }

  /** Rebuilds the structure index (used after loading a save). */
  rebuildIndex() {
    this.structAt.fill(-1);
    this.structureIndex = [];
    this.blocked.fill(0);
    this.nodeAt.fill(-1);
    for (const nd of this.nodes) {
      if (nd.max <= 0 && nd.amount <= 0) continue;
      this.nodeAt[nd.y * this.w + nd.x] = nd.id;
      if (NODES[nd.kind].blocks && nd.amount > 0) this.blocked[nd.y * this.w + nd.x] = 1;
    }
    const list = [...this.structures.values()];
    this.structures.clear();
    for (const s of list) this.addStructure(s);
  }

  setNodeAmount(nd: ResourceNode, amount: number) {
    const wasBlocking = this.blocked[this.idx(nd.x, nd.y)] === 1;
    nd.amount = Math.max(0, amount);
    const blocks = NODES[nd.kind].blocks && nd.amount > 0;
    if (blocks !== wasBlocking) this.blocked[this.idx(nd.x, nd.y)] = blocks ? 1 : 0;
  }

  /** Finds a free placement for a structure near (x,y). */
  findPlacement(type: string, x: number, y: number, maxR = 6): [number, number] | null {
    x = Math.floor(x); y = Math.floor(y);
    for (let d = 0; d <= maxR; d++) {
      for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
        if (!this.canPlace(type, x + dx, y + dy)) return [x + dx, y + dy];
      }
    }
    return null;
  }

  // ------------------------------------------------------------ spatial hash of agents
  updateAgentCell(id: string, x: number, y: number) {
    const c = Math.floor(y / World.CELL) * 10000 + Math.floor(x / World.CELL);
    const prev = this.agentCell.get(id);
    if (prev === c) return;
    if (prev !== undefined) this.agentCells.get(prev)?.delete(id);
    let set = this.agentCells.get(c);
    if (!set) { set = new Set(); this.agentCells.set(c, set); }
    set.add(id);
    this.agentCell.set(id, c);
  }
  removeAgentCell(id: string) {
    const prev = this.agentCell.get(id);
    if (prev !== undefined) this.agentCells.get(prev)?.delete(id);
    this.agentCell.delete(id);
  }
  agentsNear(x: number, y: number, r: number): string[] {
    const out: string[] = [];
    const c0x = Math.floor((x - r) / World.CELL), c1x = Math.floor((x + r) / World.CELL);
    const c0y = Math.floor((y - r) / World.CELL), c1y = Math.floor((y + r) / World.CELL);
    for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
      const set = this.agentCells.get(cy * 10000 + cx);
      if (set) for (const id of set) out.push(id);
    }
    return out;
  }

  /** Line of sight blockers between two points: returns number of obstructing tiles (trees, walls, rocks). */
  obstruction(x0: number, y0: number, x1: number, y1: number): number {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
    let blocks = 0;
    let last = -1;
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const x = Math.floor(x0 + (x1 - x0) * t), y = Math.floor(y0 + (y1 - y0) * t);
      const i = this.idx(x, y);
      if (i === last) continue;
      last = i;
      if (this.blocked[i] === 1 || this.blocked[i] === 2 || this.terrain[i] === T.RUIN_WALL || this.terrain[i] === T.MOUNTAIN) blocks++;
    }
    return blocks;
  }

  findLandmark(id: string): Landmark | undefined { return this.landmarks.find((l) => l.id === id); }
}
