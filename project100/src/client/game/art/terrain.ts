/**
 * Terrain renderer. Each chunk is painted straight into a Uint32 pixel buffer (16 px per tile),
 * then blitted once. Per-pixel colours are pure functions of world pixel position + seed, so
 * textures continue seamlessly across tiles and chunks, and soft terrains can dither into their
 * neighbours. Neighbouring tiles (clamped to the world) drive shorelines, cliff faces, wall faces,
 * bridge rails and cast shadows.
 */
import { T } from '../../../shared/catalog';
import { TILE } from './contract';
import { col, mixN, hash, Spr, canvas, ctx2d } from './px';

// ------------------------------------------------------------------ palette (packed)

const P = (...h: string[]) => h.map((c) => col(c));

const GRASS = P('#46702f', '#52803a', '#5e8d40', '#6a9946', '#77a44d', '#86b058', '#97bd66');
const GRASS_FLOWERS = P('#f2efe2', '#f4d35e', '#e88aa0', '#9ab8f0', '#f29a52');
const FOREST = P('#2c4426', '#344f2b', '#3c5a30', '#456535', '#4f703b', '#5a7b42');
const LITTER = P('#6b4c2a', '#8a6232', '#a7763a', '#7a3e24', '#5a6a2c');
const SAND = P('#b49866', '#c4aa78', '#d1b986', '#dcc594', '#e6d1a2', '#efdeb6');
const WETSAND = P('#a18860', '#ae9468');
const DIRT = P('#5e432e', '#6e5038', '#7e5e42', '#8c6b4c', '#9a7957', '#a98864');
const ROCKG = P('#56524b', '#625d55', '#6e695f', '#7b766b', '#888277', '#979185', '#a7a195');
const MTN = P('#5a524a', '#685f55', '#766c60', '#84796b', '#918676', '#a09382', '#b2a592');
const FACE = P('#1b1718', '#241f1f', '#2e2826', '#39312d', '#443a34', '#50443b');
const ROAD = P('#3a3835', '#42403c', '#4a4743', '#524f4a', '#5b5852', '#66625b');
const PAINT = col('#b9a86a');
const PLANK = P('#4a3524', '#5a422d', '#6a4f36', '#7a5d40', '#8a6b4a', '#9a7a56');
const FARM = P('#3e2a1b', '#4c3422', '#5b402a', '#6a4c33', '#7a593c', '#8a6847');
const DEEP = P('#1a3150', '#1e3858', '#223f61', '#27476a');
const WATER = P('#25557a', '#2a5f86', '#306a92', '#3a78a0', '#4f8db4', '#6ea6c8');
const SHALLOW = P('#3a849a', '#4392a4', '#4f9eae', '#5eabb6', '#79bcbf', '#9acfc8');
const FOAM = P('#d6ece6', '#b2dcda', '#f2faf4');
const BRIDGE = P('#3a2617', '#4e3420', '#62432a', '#765335', '#8a6440', '#9c754c');
const WALL_TOP = P('#6e675e', '#837b70', '#958d80', '#a69e90', '#b8b0a1', '#c8c0b0');
const BRICK = P('#4a332b', '#5c4034', '#6e4d3e', '#7e5a48', '#8c6a56');
const MORTAR = col('#3a2e2a');
const SHADE = col('#120c18');
const LEAF_G = P('#3e6a2e', '#5a8a3a', '#88b052');
const OUTL = col('#1f1a1c');
const PEBBLE = P('#5d5850', '#837d72', '#aaa496', '#c9c3b4');

// ------------------------------------------------------------------ helpers

const isWater = (t: number) => t === T.DEEP_WATER || t === T.WATER || t === T.SHALLOW;
/** Soft terrains blend by priority (higher invades lower). -1 = crisp. */
const PRIO: Record<number, number> = {
  [T.DEEP_WATER]: 0, [T.WATER]: 1, [T.SHALLOW]: 2,
  [T.SAND]: 10, [T.DIRT]: 11, [T.ROCK]: 12, [T.GRASS]: 13, [T.FOREST]: 14,
};
const soft = (t: number) => PRIO[t] !== undefined;
const sameGroup = (a: number, b: number) => isWater(a) === isWater(b);
const clampI = (v: number, n: number) => (v < 0 ? 0 : v >= n ? n - 1 : v);

/** Smooth value-noise field sampled on a lattice once per chunk, bilinear per pixel. */
class Field {
  private lat: Float32Array;
  private lw: number;
  constructor(private ox: number, private oy: number, w: number, h: number, private sc: number, seed: number) {
    const gx0 = Math.floor(ox / sc) - 1, gy0 = Math.floor(oy / sc) - 1;
    const lw = Math.ceil(w / sc) + 5, lh = Math.ceil(h / sc) + 5;
    this.lw = lw;
    this.lat = new Float32Array(lw * lh);
    for (let j = 0; j < lh; j++) for (let i = 0; i < lw; i++) this.lat[j * lw + i] = hash(gx0 + i, gy0 + j, seed);
    this.gx0 = gx0; this.gy0 = gy0;
  }
  private gx0 = 0;
  private gy0 = 0;
  /** world pixel coords */
  at(wx: number, wy: number): number {
    const fx = wx / this.sc - this.gx0, fy = wy / this.sc - this.gy0;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    let tx = fx - ix, ty = fy - iy;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const i = iy * this.lw + ix;
    const a = this.lat[i], b = this.lat[i + 1], c = this.lat[i + this.lw], d = this.lat[i + this.lw + 1];
    const top = a + (b - a) * tx;
    return top + (c + (d - c) * tx - top) * ty;
  }
}

interface Ctx {
  seed: number;
  nA: Field; nB: Field; nC: Field; nM: Field; nM2: Field;
}

/** Base colour of a soft / simple terrain at world pixel (wx, wy). Pure function. */
function baseColor(t: number, wx: number, wy: number, c: Ctx): number {
  const h = hash(wx, wy, c.seed);
  switch (t) {
    case T.GRASS: {
      const a = c.nA.at(wx, wy), b = c.nB.at(wx, wy);
      let i = 3 + (a > 0.64 ? 1 : a < 0.34 ? -1 : 0);
      if (b > 0.7) i++; else if (b < 0.28) i--;
      if (h < 0.06) i--; else if (h > 0.955) i++;
      // fine blade texture: short vertical darker strokes
      if (((wx * 5 + Math.floor(wy / 2) * 3) % 13) === 0 && h < 0.7) i--;
      return GRASS[clampI(i, GRASS.length)];
    }
    case T.FOREST: {
      const a = c.nA.at(wx, wy), b = c.nB.at(wx, wy);
      let i = 2 + (a > 0.62 ? 1 : a < 0.36 ? -1 : 0);
      if (b > 0.72) i++; else if (b < 0.3) i--;
      if (h < 0.08) i--; else if (h > 0.95) i++;
      if (h > 0.992) return LITTER[(wx + wy) % 3];
      return FOREST[clampI(i, FOREST.length)];
    }
    case T.SAND: {
      const a = c.nA.at(wx, wy), b = c.nB.at(wx, wy);
      let i = 3 + (a > 0.66 ? 1 : a < 0.34 ? -1 : 0);
      // wind ripples
      const r = (wy + Math.floor(b * 9) + Math.floor(wx / 7)) % 7;
      if (r === 0) i--; else if (r === 1 && h > 0.4) i++;
      if (h < 0.05) i -= 2; else if (h > 0.96) i++;
      return SAND[clampI(i, SAND.length)];
    }
    case T.DIRT: {
      const a = c.nA.at(wx, wy), b = c.nB.at(wx, wy);
      let i = 2 + (a > 0.62 ? 1 : a < 0.38 ? -1 : 0);
      if (b > 0.72) i++; else if (b < 0.25) i--;
      if (h < 0.07) i--; else if (h > 0.94) i++;
      return DIRT[clampI(i, DIRT.length)];
    }
    case T.ROCK: {
      const a = c.nB.at(wx, wy), b = c.nC.at(wx, wy);
      let i = 3 + (a > 0.6 ? 1 : a < 0.38 ? -1 : 0);
      if (b > 0.7) i++; else if (b < 0.3) i--;
      if (h < 0.08) i--; else if (h > 0.93) i++;
      // a little moss
      if (c.nA.at(wx, wy) > 0.68 && h > 0.6) return GRASS[1 + (h > 0.85 ? 1 : 0)];
      return ROCKG[clampI(i, ROCKG.length)];
    }
    case T.DEEP_WATER: {
      const a = c.nA.at(wx, wy), b = c.nB.at(wx, wy);
      let i = 1 + (a > 0.6 ? 1 : a < 0.35 ? -1 : 0);
      if (b > 0.75) i++;
      return DEEP[clampI(i, DEEP.length)];
    }
    case T.WATER: {
      const a = c.nA.at(wx, wy), b = c.nB.at(wx, wy);
      let i = 2 + (a > 0.62 ? 1 : a < 0.36 ? -1 : 0);
      if (b > 0.76) i++;
      return WATER[clampI(i, 5)];
    }
    case T.SHALLOW: {
      const a = c.nA.at(wx, wy), b = c.nB.at(wx, wy);
      let i = 2 + (a > 0.6 ? 1 : a < 0.38 ? -1 : 0);
      // sandy bottom showing through
      if (b > 0.62) i++;
      if (b > 0.74 && h > 0.5) i++;
      if (h > 0.97) i++;
      return SHALLOW[clampI(i, SHALLOW.length)];
    }
    case T.FARMLAND: {
      const r = ((wy % 16) + 16) % 16 % 4;
      let i = r === 0 ? 4 : r === 1 ? 3 : r === 2 ? 2 : 0;
      if (h < 0.1) i--; else if (h > 0.92) i++;
      if (r === 3 && h > 0.8) i = 1;
      return FARM[clampI(i, FARM.length)];
    }
    default:
      return DIRT[2];
  }
}

// ------------------------------------------------------------------ chunk renderer

const DIRS: [number, number][] = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];

/** Distance (px) from pixel (px,py) to the neighbour in direction k. */
function ndist(k: number, px: number, py: number): number {
  const ax = px + 0.5, ay = py + 0.5, bx = TILE - ax, by = TILE - ay;
  switch (k) {
    case 0: return ay;
    case 1: return by;
    case 2: return ax;
    case 3: return bx;
    case 4: return Math.hypot(ax, ay);
    case 5: return Math.hypot(bx, ay);
    case 6: return Math.hypot(ax, by);
    default: return Math.hypot(bx, by);
  }
}

export function renderTerrainChunk(
  ctx: CanvasRenderingContext2D, terrain: Uint8Array, worldW: number, worldH: number,
  tx0: number, ty0: number, tilesW: number, tilesH: number, seed: number,
): void {
  const W = tilesW * TILE, H = tilesH * TILE;
  const buf = new Uint32Array(W * H);
  const ox = tx0 * TILE, oy = ty0 * TILE;
  const s = seed | 0;
  const c: Ctx = {
    seed: s,
    nA: new Field(ox, oy, W, H, 40, s + 11),
    nB: new Field(ox, oy, W, H, 9, s + 23),
    nC: new Field(ox, oy, W, H, 4, s + 37),
    nM: new Field(ox, oy, W, H, 22, s + 41),
    nM2: new Field(ox, oy, W, H, 7, s + 53),
  };
  const tAt = (x: number, y: number) => terrain[clampI(y, worldH) * worldW + clampI(x, worldW)];
  /** effective terrain per pixel (for decoration masks) */
  const eff = new Uint8Array(W * H);
  const nb = new Array<number>(8);

  for (let ty = ty0; ty < ty0 + tilesH; ty++) {
    for (let tx = tx0; tx < tx0 + tilesW; tx++) {
      const t = tAt(tx, ty);
      for (let k = 0; k < 8; k++) nb[k] = tAt(tx + DIRS[k][0], ty + DIRS[k][1]);
      const bx = (tx - tx0) * TILE, by = (ty - ty0) * TILE;
      let nWater = false, nCliff = false, nWall = false;
      for (let k = 0; k < 8; k++) { const n = nb[k]; if (isWater(n)) nWater = true; else if (n === T.MOUNTAIN) nCliff = true; else if (n === T.RUIN_WALL) nWall = true; }
      const ctxT: TileCtx = { t, nb, tx, ty, bx, by, W, buf, eff, c, nWater, nCliff, nWall };
      switch (t) {
        case T.MOUNTAIN: paintMountain(ctxT); break;
        case T.RUIN_WALL: paintWall(ctxT); break;
        case T.BRIDGE: paintBridge(ctxT); break;
        case T.ROAD: paintRoad(ctxT); break;
        case T.FLOOR: paintFloor(ctxT); break;
        default: paintSoft(ctxT); break;
      }
      decorate(ctxT);
    }
  }

  const tmp = canvas(W, H);
  const tctx = ctx2d(tmp);
  const img = tctx.createImageData(W, H);
  new Uint32Array(img.data.buffer).set(buf);
  tctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tmp, 0, 0);
}

interface TileCtx {
  t: number; nb: number[]; tx: number; ty: number; bx: number; by: number; W: number;
  buf: Uint32Array; eff: Uint8Array; c: Ctx;
  /** any neighbour of these kinds (fast paths) */
  nWater: boolean; nCliff: boolean; nWall: boolean;
}

/** Shared post-effects for ground-level land pixels: beaches, cliff/wall shadows. */
function landEdges(k: TileCtx, px: number, py: number, wx: number, wy: number, v: number, own: number, skipWater = false): number {
  const { nb, c } = k;
  if (!k.nCliff && !k.nWall && (skipWater || !k.nWater)) return v;
  let dWater = 99, dCliff = 99;
  for (let d = 0; d < 8; d++) {
    const n = nb[d];
    if (isWater(n)) { if (!skipWater) { const q = ndist(d, px, py); if (q < dWater) dWater = q; } }
    else if (n === T.MOUNTAIN) { const q = ndist(d, px, py); if (q < dCliff) dCliff = q; }
  }
  if (dWater < 6) {
    const j = c.nC.at(wx, wy) * 2.2 + hash(wx, wy, c.seed + 5) * 0.8;
    if (dWater < 1.2 + j * 0.6) v = WETSAND[(wx + wy) & 1];
    else if (dWater < 2.6 + j) v = own === T.SAND ? SAND[2] : baseColor(T.SAND, wx, wy, c);
    else if (own !== T.SAND && dWater < 3.6 + j && hash(wx, wy, c.seed + 6) < 0.5) v = baseColor(T.SAND, wx, wy, c);
  }
  // ambient occlusion along cliffs
  if (dCliff < 3) v = mixN(v, SHADE, dCliff < 1 ? 0.42 : dCliff < 2 ? 0.26 : 0.12);
  // cast shadow below cliffs and ruined walls (light from the top-left)
  const n = nb[0];
  if (n === T.MOUNTAIN || n === T.RUIN_WALL) {
    const depth = n === T.MOUNTAIN ? 4 : 3;
    const lim = depth + Math.floor(c.nC.at(wx, wy) * 2);
    if (py < lim) v = mixN(v, SHADE, 0.3);
  }
  if (nb[2] === T.RUIN_WALL && px < 2) v = mixN(v, SHADE, 0.22);
  if (nb[4] === T.RUIN_WALL && nb[0] !== T.RUIN_WALL && px < 2 && py < 3) v = mixN(v, SHADE, 0.2);
  return v;
}

const waterish = (t: number) => isWater(t) || t === T.BRIDGE;

/**
 * Soft terrains: each pixel takes bilinear weights from the 2x2 nearest tile centres, so borders
 * become smooth, noisy curves instead of following the tile staircase. First decide water vs land
 * (with foam and a beach band around the 0.5 contour), then the dominant soft type of that group.
 */
function paintSoft(k: TileCtx) {
  const { t, nb, bx, by, W, buf, eff, c } = k;
  const wx0 = k.tx * TILE, wy0 = k.ty * TILE;
  const crisp = !soft(t);
  let mixed = false;
  for (let d = 0; d < 8; d++) if (nb[d] !== t) mixed = true;
  const tl = [t, 0, 0, 0];
  const wt = [0, 0, 0, 0];
  const cand = [0, 0, 0, 0];
  const cw = [0, 0, 0, 0];
  for (let py = 0; py < TILE; py++) {
    const fy = (py + 0.5) / TILE - 0.5, ay = Math.abs(fy);
    for (let px = 0; px < TILE; px++) {
      const wx = wx0 + px, wy = wy0 + py;
      let e = t;
      let v: number;
      let wq = waterish(t) ? 1 : 0;
      if (!crisp && mixed) {
        const fx = (px + 0.5) / TILE - 0.5, ax = Math.abs(fx);
        tl[1] = nb[fx < 0 ? 2 : 3];
        tl[2] = nb[fy < 0 ? 0 : 1];
        tl[3] = nb[fy < 0 ? (fx < 0 ? 4 : 5) : (fx < 0 ? 6 : 7)];
        wt[0] = (1 - ax) * (1 - ay); wt[1] = ax * (1 - ay); wt[2] = (1 - ax) * ay; wt[3] = ax * ay;
        let wv = 0;
        for (let i = 0; i < 4; i++) if (waterish(tl[i])) wv += wt[i];
        const n = c.nC.at(wx, wy), h = hash(wx, wy, c.seed + 3);
        wq = wv + (n - 0.5) * 0.3 + (h - 0.5) * 0.08;
        const wantWater = wq > 0.5;
        let nc = 0;
        for (let i = 0; i < 4; i++) {
          const ti = tl[i];
          if (!soft(ti) || isWater(ti) !== wantWater) continue;
          let j = 0;
          while (j < nc && cand[j] !== ti) j++;
          if (j === nc) { cand[nc] = ti; cw[nc] = 0; nc++; }
          cw[j] += wt[i];
        }
        if (nc === 0) e = wantWater ? T.SHALLOW : T.SAND;
        else if (nc === 1) e = cand[0];
        else {
          const n2 = c.nB.at(wx, wy);
          let bs = -9;
          for (let j = 0; j < nc; j++) {
            const r = PRIO[cand[j]] % 10;
            const sc = cw[j] + r * ((n2 - 0.5) * 0.28 + (h - 0.5) * 0.16 + 0.02);
            if (sc > bs) { bs = sc; e = cand[j]; }
          }
        }
      }
      v = baseColor(e, wx, wy, c);
      if (isWater(e)) {
        if (wq < 0.56) v = FOAM[hash(wx, wy, c.seed + 2) < 0.2 ? 2 : 0];
        else if (wq < 0.62) v = hash(wx, wy, c.seed + 7) < 0.5 ? FOAM[1] : SHALLOW[4];
        else if (wq < 0.72) v = mixN(v, SHALLOW[5], 0.3);
        if ((nb[0] === T.BRIDGE || nb[0] === T.MOUNTAIN || nb[0] === T.RUIN_WALL) && py < 3) v = mixN(v, SHADE, 0.35);
      } else {
        if (!crisp) {
          if (wq > 0.44) v = WETSAND[(wx + wy) & 1];
          else if (wq > 0.29) v = e === T.SAND ? v : baseColor(T.SAND, wx, wy, c);
          else if (wq > 0.22 && hash(wx, wy, c.seed + 6) < 0.45) v = baseColor(T.SAND, wx, wy, c);
        }
        if (t === T.FARMLAND) {
          // tilled plot border
          if ((nb[0] !== T.FARMLAND && py === 0) || (nb[1] !== T.FARMLAND && py === 15) || (nb[2] !== T.FARMLAND && px === 0) || (nb[3] !== T.FARMLAND && px === 15)) v = FARM[1];
          else if ((nb[2] !== T.FARMLAND && px === 1) || (nb[0] !== T.FARMLAND && py === 1)) v = FARM[5];
        }
        v = landEdges(k, px, py, wx, wy, v, e, !crisp);
      }
      const i = (by + py) * W + bx + px;
      buf[i] = v;
      eff[i] = e;
    }
  }
}

// ------------------------------------------------------------------ cliffs

/**
 * Mountains are a raised mass seen in 3/4 view: lumpy rock plateau on top, a tall dark cliff face
 * with lighter ledges wherever the tile to the south is open ground, narrow side faces east/west.
 */
function paintMountain(k: TileCtx) {
  const { nb, bx, by, W, buf, eff, c } = k;
  const wx0 = k.tx * TILE, wy0 = k.ty * TILE;
  const M = T.MOUNTAIN;
  const openS = nb[1] !== M, openN = nb[0] !== M, openW = nb[2] !== M, openE = nb[3] !== M;
  const openSW = nb[6] !== M, openSE = nb[7] !== M;
  for (let px = 0; px < TILE; px++) {
    const wx = wx0 + px;
    const jag = Math.floor((c.nC.at(wx, wy0) * 0.6 + hash(Math.floor(wx / 3), k.ty, c.seed + 80) * 0.4) * 3);
    let faceTop = openS ? 3 + jag : 99;
    // continue a neighbouring face around inner corners so faces join up
    if (!openS && ((openSW && px < 3) || (openSE && px > 12))) faceTop = 99;
    const ledge = 6 + Math.floor(hash(Math.floor(wx / 5), k.ty, c.seed + 81) * 3);
    for (let py = 0; py < TILE; py++) {
      const wy = wy0 + py;
      const h = hash(wx, wy, c.seed + 77);
      let v: number;
      if (py >= faceTop) {
        // tall cliff face with lighter ledges
        const f = py - faceTop;
        const streak = hash(wx, k.ty, c.seed + 78);
        if (f === 0) v = MTN[6];
        else if (f === 1) v = MTN[3];
        else if (f === 2) v = FACE[1];
        else if (py === ledge && f > 3) v = (h < 0.8 ? MTN[2] : MTN[3]);
        else if (py === ledge + 1 && f > 4) v = FACE[0];
        else {
          let i = 3 - Math.floor((f - 2) / 5) + (streak > 0.72 ? 1 : streak < 0.25 ? -1 : 0);
          if (h < 0.1) i--;
          if (((wx + Math.floor(wy / 4)) % 4) === 0) i--;
          if (openW && px < 3) i++;
          if (openE && px > 12) i -= 2;
          v = FACE[clampI(i, FACE.length)];
          if (hash(Math.floor(wx / 3), wy, c.seed + 79) < 0.07) v = FACE[0];
        }
        if (py === 15) v = mixN(v, SHADE, 0.5);
      } else {
        // lumpy rock relief, lit from the top-left
        const nb2 = c.nB.at(wx, wy), na = c.nM.at(wx, wy);
        let i = 3 + (na > 0.6 ? 1 : na < 0.38 ? -1 : 0) + (nb2 > 0.7 ? 1 : nb2 < 0.3 ? -1 : 0);
        if (h < 0.07) i--; else if (h > 0.95) i++;
        // sparse cracks: dark iso-line with a lit pixel above it
        const q = c.nM2.at(wx, wy), qu = c.nM2.at(wx, wy - 1);
        if (Math.abs(q - 0.5) < 0.028) i = 0;
        else if (Math.abs(qu - 0.5) < 0.028 && q > qu) i = 6;
        v = MTN[clampI(i, MTN.length)];
        if (c.nA.at(wx, wy) > 0.7 && h > 0.6 && i > 1 && i < 5) v = h > 0.85 ? GRASS[2] : GRASS[1];
        // side faces where the mass ends east / west
        if (openE && px >= 13) v = px === 13 ? MTN[1] : FACE[2 + (h < 0.3 ? -1 : 0)];
        if (openW && px <= 1) v = px === 1 ? MTN[6] : MTN[4];
        // darken plateau near the cliff lip for depth
        if (faceTop < 99 && py === faceTop - 1) v = MTN[5];
      }
      // rims
      if (openN && py === 0) v = OUTL;
      else if (openN && py === 1) v = MTN[6];
      if (openW && px === 0) v = OUTL;
      if (openE && px === 15) v = OUTL;
      const i = (by + py) * W + bx + px;
      buf[i] = v;
      eff[i] = py >= faceTop || px >= 13 && openE || px <= 1 && openW ? 255 : T.MOUNTAIN;
    }
  }
}

// ------------------------------------------------------------------ ruined walls

function paintWall(k: TileCtx) {
  const { nb, bx, by, W, buf, eff, c } = k;
  const wx0 = k.tx * TILE, wy0 = k.ty * TILE;
  const RW = T.RUIN_WALL;
  const openS = nb[1] !== RW, openN = nb[0] !== RW, openW = nb[2] !== RW, openE = nb[3] !== RW;
  const broken = hash(k.tx, k.ty, c.seed + 90);
  for (let px = 0; px < TILE; px++) {
    const wx = wx0 + px;
    // jagged broken top of the face
    const jag = broken < 0.45 ? Math.floor(hash(Math.floor(wx / 3), k.ty, c.seed + 91) * 3) : 0;
    const faceTop = openS ? 8 + jag : 99;
    for (let py = 0; py < TILE; py++) {
      const wy = wy0 + py;
      const h = hash(wx, wy, c.seed + 92);
      let v: number;
      if (py >= faceTop) {
        const f = py - faceTop;
        const row = Math.floor((wy - 1) / 3);
        const off = (row & 1) * 3;
        const bxk = Math.floor((wx + off) / 6);
        const inMortarH = ((wy - 1) % 3 + 3) % 3 === 0;
        const inMortarV = ((wx + off) % 6 + 6) % 6 === 0;
        const bh = hash(bxk, row, c.seed + 93);
        if (f === 0) v = WALL_TOP[1];
        else if (inMortarH || inMortarV) v = MORTAR;
        else {
          let i = 2 + (bh > 0.7 ? 1 : bh < 0.25 ? -1 : 0);
          if (((wx + off) % 6 + 6) % 6 === 1) i++;
          if (h < 0.08) i--;
          if (openW && px < 2) i++;
          if (openE && px > 13) i--;
          v = BRICK[clampI(i, BRICK.length)];
          if (bh > 0.92) v = WALL_TOP[0];
        }
        if (py === 15) v = mixN(v, SHADE, 0.45);
      } else {
        // concrete top slab
        let i = 3 + (c.nB.at(wx, wy) > 0.62 ? 1 : 0);
        if (h < 0.1) i--; else if (h > 0.93) i++;
        if (((wx * 3 + wy * 7) % 23) === 0) i = 1;
        v = WALL_TOP[clampI(i, WALL_TOP.length)];
        if (faceTop < 99 && py === faceTop - 1) v = WALL_TOP[5];
      }
      if (openN && py === 0) v = OUTL;
      else if (openN && py === 1 && py < faceTop) v = WALL_TOP[5];
      if (openW && px === 0) v = OUTL;
      if (openE && px === 15) v = OUTL;
      else if (openE && px === 14 && py < faceTop) v = WALL_TOP[1];
      const i = (by + py) * W + bx + px;
      buf[i] = v;
      eff[i] = 255;
    }
  }
}

// ------------------------------------------------------------------ bridges

function paintBridge(k: TileCtx) {
  const { nb, bx, by, W, buf, eff, c } = k;
  const wx0 = k.tx * TILE, wy0 = k.ty * TILE;
  const wN = isWater(nb[0]), wS = isWater(nb[1]), wW = isWater(nb[2]), wE = isWater(nb[3]);
  const lN = nb[0] === T.BRIDGE, lS = nb[1] === T.BRIDGE;
  // water above/below -> deck runs left-right (planks are vertical strips, rails top & bottom)
  const horizontal = (wN || wS) && !(wW && wE) ? true : (wW || wE) ? false : !(lN || lS);
  for (let py = 0; py < TILE; py++) for (let px = 0; px < TILE; px++) {
    const wx = wx0 + px, wy = wy0 + py;
    const along = horizontal ? wx : wy, across = horizontal ? py : px;
    const plank = Math.floor(along / 4);
    const ph = hash(plank, horizontal ? k.ty : k.tx, c.seed + 60);
    const inP = ((along % 4) + 4) % 4;
    let i = 3 + (ph > 0.7 ? 1 : ph < 0.3 ? -1 : 0);
    if (inP === 3) i = 1;
    else if (inP === 0) i++;
    const h = hash(wx, wy, c.seed + 61);
    if (h < 0.06) i--;
    if ((across === 4 || across === 11) && inP === 1) i = 0; // nails
    let v = BRIDGE[clampI(i, BRIDGE.length)];
    // rails on the water-facing sides
    const railA = horizontal ? !lN : nb[2] !== T.BRIDGE;
    const railB = horizontal ? !lS : nb[3] !== T.BRIDGE;
    if (railA && across <= 2) {
      const post = ((along % 6) + 6) % 6 < 2;
      v = across === 0 ? OUTL : across === 1 ? (post ? BRIDGE[5] : BRIDGE[4]) : (post ? BRIDGE[2] : BRIDGE[1]);
    }
    if (railB && across >= 13) {
      const post = ((along % 6) + 6) % 6 < 2;
      v = across === 15 ? OUTL : across === 14 ? (post ? BRIDGE[2] : BRIDGE[1]) : (post ? BRIDGE[5] : BRIDGE[4]);
    }
    const idx = (by + py) * W + bx + px;
    buf[idx] = v;
    eff[idx] = 255;
  }
}

// ------------------------------------------------------------------ roads & floors

function paintRoad(k: TileCtx) {
  const { nb, bx, by, W, buf, eff, c } = k;
  const wx0 = k.tx * TILE, wy0 = k.ty * TILE;
  for (let py = 0; py < TILE; py++) for (let px = 0; px < TILE; px++) {
    const wx = wx0 + px, wy = wy0 + py;
    const h = hash(wx, wy, c.seed + 30);
    const n1 = c.nB.at(wx, wy), n2 = c.nC.at(wx, wy);
    let i = 2 + (c.nA.at(wx, wy) > 0.6 ? 1 : 0) + (n1 > 0.72 ? 1 : n1 < 0.25 ? -1 : 0);
    if (h < 0.1) i--; else if (h > 0.9) i++;
    let v = ROAD[clampI(i, ROAD.length)];
    // cracks along noise iso-lines
    if (Math.abs(n2 - 0.5) < 0.035 && n1 > 0.4) v = ROAD[0];
    // worn dirt patches
    if (c.nA.at(wx, wy) > 0.72 && c.nB.at(wx, wy) > 0.55) v = baseColor(T.DIRT, wx, wy, c);
    // crumbling edges toward non-road neighbours
    let dE = 99, en = -1;
    for (let d = 0; d < 4; d++) {
      const n = nb[d];
      if (n === T.ROAD || n === T.BRIDGE) continue;
      const q = ndist(d, px, py);
      if (q < dE) { dE = q; en = n; }
    }
    let e = T.ROAD;
    if (en >= 0 && dE < 4) {
      const j = c.nC.at(wx, wy) * 2.2 + hash(wx, wy, c.seed + 31) * 0.9;
      if (dE < 0.6 + j * 0.6 && soft(en) && !isWater(en)) { v = baseColor(en, wx, wy, c); e = en; }
      else if (dE < 1.4 + j * 0.6) v = ROAD[0];
      else if (dE < 2.2 + j * 0.6) v = ROAD[4];
    }
    if (e === T.ROAD) v = landEdges(k, px, py, wx, wy, v, T.ROAD);
    const idx = (by + py) * W + bx + px;
    buf[idx] = v;
    eff[idx] = e;
  }
}

function paintFloor(k: TileCtx) {
  const { nb, bx, by, W, buf, eff, c } = k;
  const wx0 = k.tx * TILE, wy0 = k.ty * TILE;
  for (let py = 0; py < TILE; py++) for (let px = 0; px < TILE; px++) {
    const wx = wx0 + px, wy = wy0 + py;
    const row = Math.floor(wy / 4);
    const joint = Math.floor(hash(row, 0, c.seed + 40) * 16);
    const seg = Math.floor((wx + joint) / 16);
    const ph = hash(seg, row, c.seed + 41);
    const h = hash(wx, wy, c.seed + 42);
    let i = 3 + (ph > 0.72 ? 1 : ph < 0.28 ? -1 : 0);
    const inRow = ((wy % 4) + 4) % 4;
    if (inRow === 3) i = 1;
    else if (inRow === 0) i++;
    if ((((wx + joint) % 16) + 16) % 16 === 0) i = 1;
    if (h < 0.07) i--;
    // grain streaks
    if (inRow === 1 && hash(Math.floor(wx / 3), row, c.seed + 43) < 0.2) i--;
    let v = PLANK[clampI(i, PLANK.length)];
    // rotten / missing boards
    if (ph < 0.035) v = inRow === 3 ? OUTL : mixN(PLANK[0], SHADE, 0.45);
    // dust & grime
    if (c.nB.at(wx, wy) > 0.74) v = mixN(v, col('#8a8070'), 0.25);
    v = landEdges(k, px, py, wx, wy, v, T.FLOOR);
    // edge where the building floor ends without a wall
    for (let d = 0; d < 4; d++) {
      const n = nb[d];
      if (n === T.FLOOR || n === T.RUIN_WALL) continue;
      if (ndist(d, px, py) < 1) v = mixN(v, SHADE, 0.45);
    }
    const idx = (by + py) * W + bx + px;
    buf[idx] = v;
    eff[idx] = T.FLOOR;
  }
}

// ------------------------------------------------------------------ decorations

function decorate(k: TileCtx) {
  const { t, bx, by, W, buf, eff, c, tx, ty, nb } = k;
  const hT = (n: number) => hash(tx, ty, c.seed * 31 + n);
  const put = (x: number, y: number, v: number, own = t) => {
    if (x < 0 || y < 0 || x >= TILE || y >= TILE) return;
    const i = (by + y) * W + bx + x;
    if (eff[i] !== own) return;
    buf[i] = v;
  };
  const tuft = (x: number, y: number, dark: number, light: number, own = t) => {
    put(x, y, dark, own); put(x + 2, y, dark, own); put(x + 4, y, dark, own);
    put(x + 1, y - 1, dark, own); put(x + 3, y - 1, dark, own);
    put(x, y - 1, light, own); put(x + 2, y - 2, light, own); put(x + 4, y - 1, light, own);
  };
  const pebble = (x: number, y: number, big: boolean, own = t) => {
    if (big) {
      put(x, y, PEBBLE[2], own); put(x + 1, y, PEBBLE[3], own); put(x + 2, y, PEBBLE[2], own);
      put(x, y + 1, PEBBLE[1], own); put(x + 1, y + 1, PEBBLE[2], own); put(x + 2, y + 1, PEBBLE[1], own);
      put(x, y + 2, mixN(buf[(by + Math.min(15, y + 2)) * W + bx + x], SHADE, 0.4), own);
      put(x + 1, y + 2, mixN(buf[(by + Math.min(15, y + 2)) * W + bx + Math.min(15, x + 1)], SHADE, 0.4), own);
      put(x + 2, y + 2, mixN(buf[(by + Math.min(15, y + 2)) * W + bx + Math.min(15, x + 2)], SHADE, 0.4), own);
    } else {
      put(x, y, PEBBLE[2], own); put(x + 1, y, PEBBLE[1], own);
      put(x, y + 1, mixN(buf[(by + Math.min(15, y + 1)) * W + bx + x], SHADE, 0.35), own);
      put(x + 1, y + 1, mixN(buf[(by + Math.min(15, y + 1)) * W + bx + Math.min(15, x + 1)], SHADE, 0.35), own);
    }
  };
  const rx = (n: number, lo = 1, hi = 11) => lo + Math.floor(hT(n) * (hi - lo));
  const boulder = (x: number, y: number, own: number) => {
    const shape = [[1, 3], [0, 4], [0, 4], [1, 3]];
    shape.forEach(([a, b], r) => { for (let xx = a; xx <= b; xx++) put(x + xx, y + r, r === 0 || xx === a ? ROCKG[6] : r === 3 || xx === b ? ROCKG[2] : ROCKG[4], own); });
    for (let xx = 0; xx <= 4; xx++) put(x + xx, y + 4, mixN(ROCKG[1], SHADE, 0.35), own);
    put(x - 1, y + 1, OUTL, own); put(x - 1, y + 2, OUTL, own); put(x + 5, y + 1, OUTL, own); put(x + 5, y + 2, OUTL, own);
    for (let xx = 1; xx <= 3; xx++) put(x + xx, y - 1, OUTL, own);
  };
  switch (t) {
    case T.GRASS: {
      const n = Math.floor(hT(1) * 3.2);
      for (let i = 0; i < n; i++) tuft(rx(10 + i), rx(20 + i, 3, 15), GRASS[1], GRASS[6]);
      if (hT(2) < 0.13) {
        const fc = GRASS_FLOWERS[Math.floor(hT(3) * GRASS_FLOWERS.length)];
        const m = 1 + Math.floor(hT(4) * 3);
        const cx = rx(5, 2, 12), cy = rx(6, 2, 12);
        for (let i = 0; i < m; i++) {
          const fx = cx + Math.floor(hT(30 + i) * 5) - 2, fy = cy + Math.floor(hT(40 + i) * 5) - 2;
          put(fx, fy + 1, GRASS[1]);
          put(fx - 1, fy, fc); put(fx + 1, fy, fc); put(fx, fy - 1, fc); put(fx, fy, GRASS_FLOWERS[1] === fc ? GRASS_FLOWERS[4] : GRASS_FLOWERS[1]);
        }
      }
      if (hT(7) < 0.05) pebble(rx(8, 2, 12), rx(9, 2, 12), false);
      break;
    }
    case T.FOREST: {
      const n = 2 + Math.floor(hT(1) * 3);
      for (let i = 0; i < n; i++) {
        const x = rx(10 + i, 0, 14), y = rx(20 + i, 0, 14);
        const lc = LITTER[Math.floor(hT(50 + i) * LITTER.length)];
        put(x, y, lc); put(x + 1, y, mixN(lc, SHADE, 0.3)); put(x, y + 1, mixN(lc, SHADE, 0.2));
      }
      if (hT(2) < 0.3) { const x = rx(3, 2, 10), y = rx(4, 3, 13); for (let i = 0; i < 4; i++) put(x + i, y - (i >> 1), LITTER[0]); }
      if (hT(5) < 0.35) tuft(rx(6, 1, 10), rx(7, 4, 15), FOREST[0], LEAF_G[1]);
      if (hT(8) < 0.05) { const x = rx(9, 3, 12), y = rx(11, 4, 13); put(x, y + 1, col('#e8dcc8')); put(x - 1, y, col('#b8402e')); put(x, y, col('#d65a3e')); put(x + 1, y, col('#b8402e')); put(x, y - 1, col('#d65a3e')); }
      break;
    }
    case T.SAND: {
      if (hT(1) < 0.16) pebble(rx(2, 2, 13), rx(3, 2, 13), false);
      if (hT(4) < 0.07) tuft(rx(5, 1, 10), rx(6, 4, 15), col('#8a8a4a'), col('#b8b070'));
      if (hT(7) < 0.05) { const x = rx(8, 2, 13), y = rx(9, 2, 13); put(x, y, col('#f4ece0')); put(x + 1, y, col('#e6c8b8')); put(x, y + 1, col('#c8a898')); }
      break;
    }
    case T.DIRT: {
      const n = Math.floor(hT(1) * 2.5);
      for (let i = 0; i < n; i++) pebble(rx(10 + i, 1, 13), rx(20 + i, 1, 13), false);
      if (hT(2) < 0.2) { const x = rx(3, 2, 10), y = rx(4, 2, 13); for (let i = 0; i < 4; i++) put(x + i, y + (i === 2 ? 1 : 0), DIRT[0]); }
      if (hT(5) < 0.15) tuft(rx(6, 1, 10), rx(7, 4, 15), GRASS[0], GRASS[4]);
      break;
    }
    case T.ROCK: {
      const n = 1 + Math.floor(hT(1) * 2.5);
      for (let i = 0; i < n; i++) pebble(rx(10 + i, 1, 13), rx(20 + i, 1, 13), hT(30 + i) < 0.4);
      if (hT(2) < 0.22) {
        // small boulder
        boulder(rx(3, 2, 10), rx(4, 3, 10), T.ROCK);
      }
      if (hT(5) < 0.25) tuft(rx(6, 1, 10), rx(7, 4, 15), GRASS[0], GRASS[3]);
      break;
    }
    case T.MOUNTAIN: {
      if (hT(1) < 0.35) pebble(rx(2, 2, 12), rx(3, 2, 12), false, T.MOUNTAIN);
      if (hT(5) < 0.22) boulder(rx(6, 2, 10), rx(7, 2, 9), T.MOUNTAIN);
      break;
    }
    case T.ROAD: {
      if (hT(1) < 0.12) tuft(rx(2, 2, 10), rx(3, 4, 14), GRASS[0], GRASS[4]);
      if (hT(4) < 0.07) {
        const x = rx(5, 3, 10), y = rx(6, 3, 11);
        for (let yy = 0; yy < 3; yy++) for (let xx = 0; xx < 4; xx++) if (!((yy === 0 || yy === 2) && (xx === 0 || xx === 3))) put(x + xx, y + yy, yy === 0 ? OUTL : ROAD[1]);
      }
      // faded lane paint on long straight roads
      const horiz = nb[2] === T.ROAD && nb[3] === T.ROAD && (nb[0] !== T.ROAD || nb[1] !== T.ROAD);
      if (horiz && nb[0] !== T.ROAD && nb[1] === T.ROAD && (tx & 1) === 0) {
        for (let x = 3; x < 11; x++) if (hash(tx * 16 + x, ty, c.seed + 33) > 0.25) put(x, 15, PAINT);
      }
      break;
    }
    case T.FLOOR: {
      if (hT(1) < 0.3) pebble(rx(2, 1, 13), rx(3, 1, 13), hT(4) < 0.5);
      if (hT(5) < 0.12) { const x = rx(6, 2, 12), y = rx(7, 2, 12); put(x, y, LITTER[1]); put(x + 1, y + 1, LITTER[2]); put(x + 2, y, LITTER[0]); }
      // rubble spilled next to walls
      for (let d = 0; d < 4; d++) {
        if (nb[d] !== T.RUIN_WALL || hT(60 + d) < 0.4) continue;
        const along = rx(70 + d, 2, 12);
        const x = d === 2 ? 1 : d === 3 ? 12 : along, y = d === 0 ? 3 : d === 1 ? 12 : along;
        pebble(x, y, true);
      }
      break;
    }
    case T.WATER:
    case T.DEEP_WATER:
    case T.SHALLOW: {
      const light = t === T.DEEP_WATER ? DEEP[3] : t === T.WATER ? WATER[4] : SHALLOW[5];
      const lighter = t === T.DEEP_WATER ? WATER[2] : t === T.WATER ? WATER[5] : FOAM[1];
      const n = t === T.DEEP_WATER ? Math.floor(hT(1) * 2) : 1 + Math.floor(hT(1) * 2);
      for (let i = 0; i < n; i++) {
        const x = rx(10 + i, 1, 11), y = rx(20 + i, 2, 14);
        put(x, y, light); put(x + 1, y - 1, lighter); put(x + 2, y - 1, lighter); put(x + 3, y, light);
      }
      break;
    }
    case T.FARMLAND: {
      if (hT(1) < 0.3) { const x = rx(2, 1, 14), y = rx(3, 0, 3) * 4 + 1; put(x, y, FARM[5]); put(x + 1, y, FARM[4]); }
      break;
    }
  }
}

// ------------------------------------------------------------------ water glint

export function drawWaterGlint(frame: number): HTMLCanvasElement {
  const s = new Spr(8, 8);
  const f = ((frame % 4) + 4) % 4;
  const W1 = '#ffffff', C1 = '#bfeaf2', C2 = '#7cc4dc';
  if (f === 0) { s.p(4, 4, C1); }
  else if (f === 1) { s.p(4, 4, W1); s.p(3, 4, C2); s.p(5, 4, C2); s.p(4, 3, C2); s.p(4, 5, C2); }
  else if (f === 2) {
    s.p(4, 4, W1); s.hl(2, 6, 4, C1); s.vl(4, 2, 6, C1); s.p(4, 4, W1); s.p(1, 4, C2); s.p(7, 4, C2); s.p(4, 1, C2); s.p(4, 7, C2);
    s.p(3, 3, C2); s.p(5, 5, C2);
  } else { s.p(4, 4, C1); s.p(3, 4, C2); s.p(5, 4, C2); s.p(2, 6, C2); s.p(6, 2, C2); }
  return s.toCanvas();
}
