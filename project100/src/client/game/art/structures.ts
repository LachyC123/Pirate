/**
 * Structures. Canvas width = w * TILE; the footprint is the bottom h * TILE rows and tall parts
 * (roofs, towers, flags) extend above. Light comes from the top-left; group colours show up as
 * trim, flags, stripes or bands. Incomplete structures render as a construction site.
 */
import type { StructureArtOptions } from './contract';
import { TILE } from './contract';
import { Spr, shadow, hash, rng, mix, lt, dk } from './px';
import {
  WOOD, WOOD_DARK, BARK, STONE, STONE_WARM, METAL, RUST, CANVAS, WHITE_CLOTH, THATCH, ROOF, ROOF_SLATE,
  SOIL, FIRE, ASH, RED_CROSS, GOLD, CLOTH, BEDROLL, accent, type Ramp3,
} from './palette';

const DARK = '#1e1614';
const INTERIOR = '#2a2018';

/** Extra pixels above the footprint per type. */
const EXTRA: Record<string, number> = {
  campfire: 8, tent: 6, shelter: 8, house: 14, storage_chest: 2, storehouse: 14, farm_plot: 0,
  workshop: 12, well: 14, fence: 4, wall: 8, gate: 8, watchtower: 34, medical_tent: 8,
  meeting_area: 2, grave: 6, banner: 18,
  furnace: 14, advanced_workshop: 12, engineering_bench: 12, rain_collector: 10, spike_trap: 0, auto_turret: 8, recycler: 8,
};

// ------------------------------------------------------------------ helpers

function planksH(s: Spr, x0: number, y0: number, w: number, h: number, R: Ramp3, seed: number, ph = 3) {
  for (let y = y0; y < y0 + h; y++) {
    const row = Math.floor((y - y0) / ph);
    const inRow = (y - y0) % ph;
    const joint = x0 + 3 + Math.floor(hash(row, seed, 1) * (w - 6));
    for (let x = x0; x < x0 + w; x++) {
      const tone = hash(row, Math.floor((x - joint + 100) / 14), seed);
      let c = tone > 0.66 ? R.hi : tone < 0.25 ? mix(R.base, R.sh, 0.5) : R.base;
      if (inRow === ph - 1) c = R.sh;
      if (inRow === 0 && tone > 0.4) c = mix(c, R.hi, 0.4);
      if (x === joint) c = R.deep;
      if (hash(x, y, seed + 5) > 0.95) c = mix(c, R.deep, 0.4);
      s.p(x, y, c);
    }
  }
}

function planksV(s: Spr, x0: number, y0: number, w: number, h: number, R: Ramp3, seed: number, pw = 3) {
  for (let x = x0; x < x0 + w; x++) {
    const col = Math.floor((x - x0) / pw);
    const inC = (x - x0) % pw;
    const tone = hash(col, seed, 2);
    for (let y = y0; y < y0 + h; y++) {
      let c = tone > 0.66 ? mix(R.base, R.hi, 0.5) : tone < 0.3 ? mix(R.base, R.sh, 0.4) : R.base;
      if (inC === pw - 1) c = R.sh;
      if (inC === 0) c = mix(c, R.hi, 0.35);
      if (hash(x, y, seed + 7) > 0.95) c = mix(c, R.deep, 0.4);
      s.p(x, y, c);
    }
  }
}

function shingles(s: Spr, x0: number, y0: number, w: number, h: number, R: Ramp3, seed: number, rowH = 4) {
  for (let y = y0; y < y0 + h; y++) {
    const row = Math.floor((y - y0) / rowH);
    const inRow = (y - y0) % rowH;
    const off = (row & 1) * 3;
    for (let x = x0; x < x0 + w; x++) {
      const sx = Math.floor((x - x0 + off) / 6);
      const tone = hash(sx, row, seed);
      const lit = (x - x0) / w;
      let c = lit < 0.3 ? mix(R.base, R.hi, 0.4) : lit > 0.78 ? mix(R.base, R.sh, 0.35) : R.base;
      if (tone > 0.8) c = mix(c, R.hi, 0.35); else if (tone < 0.15) c = mix(c, R.sh, 0.5);
      if (inRow === rowH - 1) c = R.deep;
      else if (inRow === rowH - 2) c = mix(c, R.sh, 0.5);
      if ((x - x0 + off) % 6 === 0 && inRow < rowH - 1) c = R.sh;
      s.p(x, y, c);
    }
  }
}

function stoneBlocks(s: Spr, x0: number, y0: number, w: number, h: number, R: Ramp3, seed: number, bh = 4, bw = 6) {
  for (let y = y0; y < y0 + h; y++) {
    const row = Math.floor((y - y0) / bh);
    const inRow = (y - y0) % bh;
    const off = (row & 1) * Math.floor(bw / 2);
    for (let x = x0; x < x0 + w; x++) {
      const bx = Math.floor((x - x0 + off) / bw);
      const inB = (x - x0 + off) % bw;
      const tone = hash(bx, row, seed);
      let c = tone > 0.7 ? mix(R.base, R.hi, 0.45) : tone < 0.25 ? mix(R.base, R.sh, 0.45) : R.base;
      if (inRow === 0 || inB === 0) c = mix(c, R.hi, 0.35);
      if (inRow === bh - 1 || inB === bw - 1) c = R.deep;
      if (x === x0) c = mix(c, R.hi, 0.3);
      if (x === x0 + w - 1) c = mix(c, R.deep, 0.4);
      s.p(x, y, c);
    }
  }
}

function post(s: Spr, x: number, y0: number, y1: number, R: Ramp3 = WOOD, w = 2) {
  for (let y = y0; y <= y1; y++) {
    s.p(x, y, R.hi);
    for (let i = 1; i < w - 1; i++) s.p(x + i, y, R.base);
    s.p(x + w - 1, y, R.sh);
  }
  s.hl(x, x + w - 1, y0, R.hi);
}

function logH(s: Spr, x0: number, x1: number, y: number, R: Ramp3 = BARK) {
  s.hl(x0, x1, y, R.hi); s.hl(x0, x1, y + 1, R.base); s.hl(x0, x1, y + 2, R.sh);
  s.p(x0, y, WOOD.hi); s.p(x0, y + 1, WOOD.base); s.p(x0, y + 2, WOOD.sh);
  s.p(x1, y + 1, R.deep);
}

/** Small pennant on a pole; flag tip waves with frame. */
function pennant(s: Spr, x: number, y: number, A: Ramp3, frame: number, len = 5) {
  s.vl(x, y, y + 8, WOOD_DARK.base); s.p(x, y, GOLD.base);
  for (let i = 0; i < len; i++) {
    const wob = Math.round(Math.sin(i * 0.9 + frame * 1.57) * 0.6);
    const hgt = Math.max(1, 3 - Math.floor(i / 2));
    for (let j = 0; j < hgt; j++) s.p(x + 1 + i, y + 1 + j + wob, j === 0 ? A.hi : A.base);
  }
}

// ------------------------------------------------------------------ types

function campfire(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const cx = 7.5, cy = H - 6;
  const lit = !!o.lit;
  const f = (o.frame ?? 0) & 3;
  // ash bed
  s.ell(cx, cy, 4.6, 2.4, lit ? '#3a2420' : ASH.sh);
  if (!lit) { s.ell(cx, cy - 0.5, 3, 1.4, ASH.base); s.p(cx - 1, cy - 1, ASH.hi); s.p(cx + 1, cy, ASH.hi); }
  else { s.ell(cx, cy, 3.2, 1.5, FIRE.deep); s.hl(4, 11, cy, FIRE.red); s.p(5, cy - 1, FIRE.orange); s.p(10, cy + 1, FIRE.orange); }
  // logs
  const logC: Ramp3 = lit ? BARK : { hi: '#4a3a32', base: '#2e2420', sh: '#1e1816', deep: '#120e0c' };
  for (let i = 0; i < 6; i++) { s.p(3 + i, cy + 1 - Math.floor(i / 2), logC.base); s.p(3 + i, cy + 2 - Math.floor(i / 2), logC.sh); }
  for (let i = 0; i < 6; i++) { s.p(12 - i, cy + 1 - Math.floor(i / 2), logC.hi); s.p(12 - i, cy + 2 - Math.floor(i / 2), logC.sh); }
  s.p(3, cy + 1, lit ? WOOD.hi : '#5a4a40'); s.p(12, cy + 1, lit ? WOOD.hi : '#5a4a40');
  // stone ring
  const stones = 9;
  for (let i = 0; i < stones; i++) {
    const a = (i / stones) * Math.PI * 2 + 0.3;
    const x = Math.round(cx + Math.cos(a) * 6.2 - 1), y = Math.round(cy + Math.sin(a) * 3.4 - 0.5);
    const glow = lit && Math.sin(a) < 0;
    s.r(x, y, 3, 2, STONE.base); s.p(x, y, glow ? mix(STONE.hi, FIRE.orange, 0.35) : STONE.hi); s.p(x + 1, y, STONE.hi); s.p(x + 2, y + 1, STONE.deep); s.p(x, y + 1, STONE.sh);
  }
  if (!lit) {
    // thin smoke wisp
    s.p(8, cy - 4, '#9a948c'); s.p(7, cy - 6, '#aaa49c'); s.p(8, cy - 8, '#b8b2aa');
    return;
  }
  // flames
  const r = rng(f * 13 + 7);
  const base = cy - 1;
  const tongues: [number, number][] = [[cx - 2, 6 + Math.floor(r() * 3)], [cx, 9 + Math.floor(r() * 3)], [cx + 2, 6 + Math.floor(r() * 3)], [cx - 0.5 + (r() < 0.5 ? -1 : 1), 7]];
  for (const [tx, th] of tongues) {
    const sway = (f & 1) ? 1 : -1;
    for (let k = 0; k < th; k++) {
      const t = k / th;
      const half = Math.max(0, Math.round((1 - t) * 2.2));
      const xx = Math.round(tx + sway * Math.round(t * t * 1.5));
      for (let dx = -half; dx <= half; dx++) {
        const edge = Math.abs(dx) === half;
        const c = t > 0.75 ? FIRE.red : edge ? FIRE.orange : t > 0.5 ? FIRE.orange : t > 0.25 ? FIRE.yellow : FIRE.white;
        s.p(xx + dx, base - k, c);
      }
    }
  }
  s.hl(Math.round(cx) - 2, Math.round(cx) + 1, base, FIRE.yellow);
  // sparks
  s.p(Math.round(cx + (r() - 0.5) * 6), base - 11 - Math.floor(r() * 3), FIRE.yellow);
  s.p(Math.round(cx + (r() - 0.5) * 8), base - 13 - Math.floor(r() * 2), FIRE.orange);
}

function tent(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const C = CANVAS;
  const apexY = H - 18, baseY = H - 2;
  // roof back slope (gives depth): a sliver to the right of the front triangle
  for (let y = apexY - 2; y <= baseY - 1; y++) {
    const t = (y - (apexY - 2)) / (baseY - 1 - (apexY - 2));
    const xr = Math.round(9 + t * 6);
    s.hl(8, xr, y, C.sh);
  }
  // front triangle
  for (let y = apexY; y <= baseY; y++) {
    const t = (y - apexY) / (baseY - apexY);
    const half = t * 7.2;
    const x0 = Math.round(7 - half), x1 = Math.round(8 + half - 1);
    for (let x = x0; x <= x1; x++) {
      const c = x < 7 ? (x === x0 ? C.hi : mix(C.base, C.hi, 0.35)) : x === x1 ? C.sh : C.base;
      s.p(x, y, c);
    }
  }
  // seams
  for (let y = apexY + 3; y < baseY; y += 4) { const t = (y - apexY) / (baseY - apexY); s.p(Math.round(7 - t * 7.2) + 1, y, C.sh); }
  if (A) for (let y = apexY + 9; y <= apexY + 10; y++) {
    const t = (y - apexY) / (baseY - apexY); const half = t * 7.2;
    s.hl(Math.round(7 - half), Math.round(8 + half - 1), y, y === apexY + 9 ? A.base : A.sh);
  }
  // door: dark opening with tied-back flaps
  for (let y = apexY + 5; y <= baseY; y++) {
    const t = (y - (apexY + 5)) / (baseY - (apexY + 5));
    const half = 0.5 + t * 2.6;
    s.hl(Math.round(7.5 - half), Math.round(7.5 + half), y, INTERIOR);
    s.p(Math.round(7.5 - half) - 1, y, C.hi);
    s.p(Math.round(7.5 + half) + 1, y, C.sh);
  }
  s.p(5, baseY - 4, BEDROLL.base); s.p(6, baseY - 1, BEDROLL.sh);
  // pole tip + guy ropes + pegs
  s.vl(7, apexY - 3, apexY, WOOD.base); s.p(7, apexY - 3, WOOD.hi);
  s.line(0, baseY, 1, baseY - 2, '#6a5a44'); s.line(15, baseY, 14, baseY - 2, '#6a5a44');
  s.p(0, baseY, WOOD.sh); s.p(15, baseY, WOOD.sh);
  s.hl(1, 14, baseY, C.deep);
  if (A) { s.p(8, apexY - 3, A.base); s.p(9, apexY - 3, A.base); s.p(8, apexY - 2, A.sh); s.p(10, apexY - 3, A.sh); }
}

function shelter(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const top = H - 22, eave = H - 9;
  // interior shadow and bedding under the roof
  s.r(3, eave, 26, 7, INTERIOR);
  s.r(5, eave + 2, 9, 4, BEDROLL.base); s.hl(5, 13, eave + 2, BEDROLL.hi); s.hl(5, 13, eave + 5, BEDROLL.sh);
  s.r(16, eave + 3, 8, 3, CLOTH.sh); s.hl(16, 23, eave + 3, CLOTH.base);
  // posts at the front corners
  post(s, 2, eave, H - 2, BARK);
  post(s, 28, eave, H - 2, BARK);
  // sloping roof of branches + thatch (parallelogram leaning back)
  for (let y = top; y <= eave; y++) {
    const t = (y - top) / (eave - top);
    const x0 = Math.round(3 - t * 3), x1 = Math.round(28 + t * 3);
    for (let x = x0; x <= x1; x++) {
      const row = Math.floor((y - top) / 3);
      const k = hash(x, row, 7);
      let c = (y - top) % 3 === 2 ? THATCH.sh : k > 0.7 ? THATCH.hi : k < 0.2 ? THATCH.sh : THATCH.base;
      if (x < x0 + 3) c = mix(c, THATCH.hi, 0.35);
      if (x > x1 - 3) c = mix(c, THATCH.deep, 0.35);
      if ((x * 3 + row * 5) % 11 === 0) c = BARK.base;
      s.p(x, y, c);
    }
  }
  logH(s, 0, 31, eave, BARK);
  s.hl(3, 28, top, THATCH.hi);
  if (A) { for (let x = 6; x <= 26; x += 5) { s.vl(x, eave + 3, eave + 4, A.base); s.p(x + 1, eave + 3, A.sh); } }
}

function house(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const wallTop = H - 24, base = H - 1;
  // walls
  planksH(s, 2, wallTop, 44, 21, WOOD, 3, 3);
  stoneBlocks(s, 1, base - 3, 46, 4, STONE, 5, 2, 5);
  post(s, 1, wallTop, base - 4, WOOD_DARK, 3);
  post(s, 44, wallTop, base - 4, WOOD_DARK, 3);
  // door
  const dx = 19;
  s.r(dx - 1, wallTop + 6, 12, 1, WOOD_DARK.sh);
  s.r(dx, wallTop + 7, 10, base - 3 - (wallTop + 7), WOOD_DARK.sh);
  planksV(s, dx + 1, wallTop + 8, 8, base - 4 - (wallTop + 8), A ? { hi: A.hi, base: A.base, sh: A.sh, deep: A.deep } : WOOD_DARK, 9, 2);
  s.vl(dx, wallTop + 7, base - 4, WOOD_DARK.deep); s.vl(dx + 9, wallTop + 7, base - 4, WOOD_DARK.deep);
  s.p(dx + 7, wallTop + 15, GOLD.base); s.p(dx + 7, wallTop + 16, GOLD.sh);
  s.hl(dx - 1, dx + 10, base - 3, STONE.hi);
  // windows
  for (const wx of [6, 33]) {
    s.r(wx - 1, wallTop + 5, 10, 9, WOOD_DARK.deep);
    s.r(wx, wallTop + 6, 8, 7, '#2c3e4e');
    s.r(wx + 1, wallTop + 7, 2, 2, '#8eb4c8'); s.p(wx + 3, wallTop + 7, '#5a7a90'); s.p(wx + 1, wallTop + 9, '#5a7a90');
    s.vl(wx + 4, wallTop + 6, wallTop + 12, WOOD_DARK.base); s.hl(wx, wx + 7, wallTop + 9, WOOD_DARK.base);
    s.hl(wx - 1, wx + 8, wallTop + 14, WOOD.hi); s.hl(wx - 1, wx + 8, wallTop + 15, WOOD_DARK.sh);
    const SH = A ?? WOOD_DARK;
    s.r(wx - 3, wallTop + 5, 2, 9, SH.base); s.vl(wx - 3, wallTop + 5, wallTop + 13, SH.hi);
    s.r(wx + 9, wallTop + 5, 2, 9, SH.sh);
  }
  // eave shadow on the wall
  s.hl(2, 45, wallTop, dk(WOOD.sh, 0.4)); s.hl(2, 45, wallTop + 1, WOOD.sh);
  // roof (front slope), slightly trapezoid with gable edges
  const rTop = 3, rBot = wallTop - 1;
  shingles(s, 0, rTop, 48, rBot - rTop + 1, ROOF, 11, 4);
  for (let y = rTop; y <= rBot; y++) {
    const t = (y - rTop) / (rBot - rTop);
    const x0 = Math.round(3 - t * 3), x1 = Math.round(44 + t * 3);
    for (let x = 0; x < x0; x++) s.d[y * s.w + x] = 0;
    for (let x = x1 + 1; x < 48; x++) s.d[y * s.w + x] = 0;
    s.p(x0, y, ROOF.hi); s.p(x1, y, ROOF.deep);
  }
  // ridge cap
  s.hl(3, 44, rTop, lt(ROOF.hi, 0.2)); s.hl(3, 44, rTop + 1, ROOF.sh);
  for (let x = 4; x < 44; x += 4) s.p(x, rTop, ROOF.sh);
  // fascia trim along the eave (group colour)
  const T1 = A ?? WOOD;
  s.hl(0, 47, rBot, T1.hi); s.hl(0, 47, rBot + 1, T1.base); s.hl(0, 47, rBot + 2, T1.sh);
  // chimney
  stoneBlocks(s, 35, 0, 6, 12, STONE_WARM, 4, 3, 3);
  s.hl(34, 41, 0, STONE.hi); s.hl(34, 41, 1, STONE.sh); s.r(36, 0, 4, 1, DARK);
  s.hl(35, 40, 12, ROOF.deep);
}

function chest(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const top = H - 14, base = H - 2;
  // lid top face
  s.r(2, top, 12, 4, WOOD.hi); s.hl(2, 13, top, lt(WOOD.hi, 0.2)); s.vl(13, top, top + 3, WOOD.base);
  for (let x = 2; x < 14; x += 4) s.vl(x + 3, top + 1, top + 3, WOOD.base);
  // front face
  planksH(s, 2, top + 4, 12, base - top - 3, WOOD, 21, 3);
  s.hl(2, 13, top + 4, WOOD_DARK.deep);
  s.vl(2, top, base, WOOD.hi); s.vl(13, top + 4, base, WOOD.sh);
  // metal bands
  for (const x of [4, 11]) { s.vl(x, top, base, METAL.sh); s.p(x, top, METAL.hi); s.p(x, top + 5, METAL.hi); }
  if (A) { s.r(2, top + 1, 12, 2, A.base); s.hl(2, 13, top + 1, A.hi); }
  // lock
  s.r(7, top + 4, 2, 3, GOLD.base); s.p(7, top + 4, GOLD.hi); s.p(8, top + 6, GOLD.sh);
  s.hl(2, 13, base, WOOD_DARK.sh);
}

function storehouse(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const BARN: Ramp3 = { hi: '#b0705a', base: '#8c5444', sh: '#683c34', deep: '#442424' };
  const wallTop = H - 26, base = H - 1;
  // front wall (barn boards)
  planksV(s, 1, wallTop, 30, base - wallTop - 2, BARN, 31, 3);
  stoneBlocks(s, 0, base - 2, 32, 3, STONE, 5, 3, 5);
  // gable (pentagon) above the wall
  const apex = 2;
  for (let y = apex; y < wallTop; y++) {
    const t = (y - apex) / (wallTop - apex);
    const half = 3 + t * 13;
    const x0 = Math.round(15.5 - half), x1 = Math.round(15.5 + half);
    for (let x = x0; x <= x1; x++) {
      const k = (x - 1) % 3;
      let c = k === 2 ? BARN.sh : k === 0 ? mix(BARN.base, BARN.hi, 0.3) : BARN.base;
      if (x > 22) c = mix(c, BARN.deep, 0.25);
      s.p(x, y, c);
    }
  }
  // roof edges (barge boards) over the gable
  const TR = A ?? { hi: '#e8e0cc', base: '#cfc6b0', sh: '#9a927e', deep: '#6a6454' };
  for (let y = apex - 1; y <= wallTop + 1; y++) {
    const t = (y - apex) / (wallTop - apex);
    const half = 3 + t * 13;
    const x0 = Math.round(15.5 - half), x1 = Math.round(15.5 + half);
    s.p(x0 - 1, y, ROOF_SLATE.hi); s.p(x0 - 2, y, ROOF_SLATE.base); s.p(x0 - 3, y, ROOF_SLATE.sh);
    s.p(x1 + 1, y, ROOF_SLATE.sh); s.p(x1 + 2, y, ROOF_SLATE.base); s.p(x1 + 3, y, ROOF_SLATE.deep);
    s.p(x0, y, TR.base); s.p(x1, y, TR.sh);
  }
  s.hl(13, 18, apex - 1, ROOF_SLATE.hi); s.hl(12, 19, apex - 2, ROOF_SLATE.base);
  // hay loft door
  s.r(13, 8, 6, 6, BARN.deep); s.r(14, 9, 4, 5, INTERIOR); s.hl(14, 17, 13, THATCH.base); s.p(15, 12, THATCH.hi);
  // big double door with X braces
  const dx0 = 8, dx1 = 23, dy0 = wallTop + 6, dy1 = base - 3;
  s.r(dx0, dy0, dx1 - dx0 + 1, dy1 - dy0 + 1, BARN.sh);
  const frame = TR;
  s.hl(dx0, dx1, dy0, frame.base); s.hl(dx0, dx1, dy1, frame.sh);
  s.vl(dx0, dy0, dy1, frame.hi); s.vl(dx1, dy0, dy1, frame.sh); s.vl(15, dy0, dy1, frame.sh); s.vl(16, dy0, dy1, frame.base);
  s.line(dx0 + 1, dy0 + 1, 14, dy1 - 1, frame.base); s.line(14, dy0 + 1, dx0 + 1, dy1 - 1, frame.base);
  s.line(17, dy0 + 1, dx1 - 1, dy1 - 1, frame.sh); s.line(dx1 - 1, dy0 + 1, 17, dy1 - 1, frame.sh);
  // eave under gable
  s.hl(1, 30, wallTop, BARN.deep);
  s.hl(0, 31, wallTop + 1, mix(BARN.deep, BARN.sh, 0.5));
}

function cropPlant(s: Spr, x: number, y: number, g: number, kind: number) {
  const L = ['#2e5a26', '#3f7430', '#579040', '#76ac52', '#98c46a'];
  if (g < 0) return;
  if (g < 0.25) { s.p(x, y, L[2]); s.p(x - 1, y - 1, L[3]); s.p(x + 1, y - 1, L[3]); return; }
  if (g < 0.5) {
    s.vl(x, y - 2, y, L[1]); s.p(x - 1, y - 2, L[3]); s.p(x - 2, y - 3, L[3]); s.p(x + 1, y - 2, L[2]); s.p(x + 2, y - 3, L[3]); s.p(x, y - 3, L[4]);
    return;
  }
  const big = g >= 0.75;
  const r = big ? 4 : 3;
  // leafy rosette
  for (let dy = -r; dy <= 1; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + (dy + 1) * (dy + 1) * 1.6 > r * r + 1) continue;
    const d = dx * 0.6 + dy;
    s.p(x + dx, y + dy, d < -2 ? L[4] : d < 0 ? L[3] : d < 1.5 ? L[2] : L[1]);
  }
  s.p(x - 1, y - r + 1, L[4]); s.p(x + 2, y - 1, L[1]); s.p(x - 2, y, L[1]);
  if (g >= 1) {
    // ripe produce
    if (kind === 0) { s.ell(x, y - 1.5, 2, 1.7, '#b8d888'); s.p(x - 1, y - 2, '#e0f0b8'); s.p(x + 1, y - 1, '#8ab860'); }
    else if (kind === 1) { s.ell(x, y - 0.5, 2.2, 1.6, '#e0802c'); s.p(x - 1, y - 1, '#f8b060'); s.p(x + 1, y, '#b05a1c'); s.p(x, y - 2, '#5a7a2a'); }
    else { s.p(x - 2, y - 2, '#d8402e'); s.p(x + 1, y - 3, '#d8402e'); s.p(x + 2, y, '#d8402e'); s.p(x - 1, y, '#b02a22'); s.p(x - 2, y - 3, '#ff8a6a'); s.p(x + 1, y - 4, '#ff8a6a'); }
  } else if (big) {
    s.p(x, y - 1, '#a0c060');
  }
}

function farmPlot(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  // tilled soil
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const r = (y - 2) % 6;
    const h = hash(x, y, 3);
    let c = r === 0 ? SOIL.hi : r === 1 || r === 2 ? SOIL.base : r === 3 ? SOIL.sh : r === 4 ? SOIL.deep : SOIL.sh;
    if (h > 0.93) c = mix(c, SOIL.hi, 0.5); else if (h < 0.05) c = SOIL.deep;
    s.p(x, y, c);
  }
  // low plank border
  const B = WOOD;
  s.hl(0, W - 1, 0, B.hi); s.hl(0, W - 1, H - 1, B.sh); s.vl(0, 0, H - 1, B.hi); s.vl(W - 1, 0, H - 1, B.sh);
  s.hl(1, W - 2, 1, B.base); s.vl(1, 1, H - 2, B.base);
  for (const [x, y] of [[0, 0], [W - 2, 0], [0, H - 2], [W - 2, H - 2]]) { s.r(x, y, 2, 2, B.deep); s.p(x, y, B.base); }
  const crop = o.crop === undefined ? -1 : o.crop;
  if (crop >= 0) {
    const rows = [10, 22, 34, 45];
    rows.forEach((ry, ri) => {
      if (ry >= H - 1) return;
      for (let i = 0; i < 4; i++) cropPlant(s, 7 + i * 11 + (ri & 1) * 2, ry, crop, ri % 3);
    });
  }
  if (A) {
    s.vl(3, 1, 9, WOOD_DARK.base); s.p(3, 1, WOOD.hi);
    s.r(4, 2, 4, 3, A.base); s.hl(4, 7, 2, A.hi); s.p(7, 4, A.sh);
  }
}

function workshop(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const eave = 19, base = H - 1;
  // packed earth floor + back wall under the roof
  s.r(2, eave, 44, base - eave, '#6e5a44');
  for (let y = eave + 12; y < base; y++) for (let x = 2; x < 46; x++) if (hash(x, y, 4) > 0.85) s.p(x, y, '#5e4c3a');
  planksH(s, 3, eave, 42, 12, WOOD_DARK, 41, 3);
  s.hl(3, 44, eave, DARK); s.hl(3, 44, eave + 1, WOOD_DARK.deep);
  // tools hanging on the back wall
  s.vl(9, eave + 3, eave + 8, WOOD.base); s.r(7, eave + 3, 5, 2, METAL.sh); // hammer
  s.line(15, eave + 3, 15, eave + 9, WOOD.base); s.r(14, eave + 3, 3, 3, METAL.base); // axe
  s.r(20, eave + 4, 6, 3, METAL.base); s.hl(20, 25, eave + 7, METAL.sh); for (let x = 20; x < 26; x += 2) s.p(x, eave + 7, METAL.deep); s.r(26, eave + 4, 2, 2, WOOD.base); // saw
  s.vl(38, eave + 3, eave + 9, WOOD.base); s.hl(36, 40, eave + 3, METAL.base); // rake
  // workbench
  const by = base - 10;
  s.r(4, by, 18, 3, WOOD.hi); s.hl(4, 21, by, lt(WOOD.hi, 0.2)); s.hl(4, 21, by + 2, WOOD.sh);
  s.r(4, by + 3, 18, 4, WOOD.base); s.hl(4, 21, by + 3, WOOD_DARK.deep);
  post(s, 5, by + 3, base - 1, WOOD_DARK); post(s, 19, by + 3, base - 1, WOOD_DARK);
  s.r(7, by - 2, 3, 2, METAL.base); s.p(7, by - 2, METAL.hi); // vise
  s.r(13, by - 1, 4, 1, RUST.base); s.r(17, by - 2, 2, 2, WOOD.hi); // scraps
  // anvil on a stump
  const ax = 27;
  s.r(ax + 1, base - 6, 6, 6, BARK.base); s.vl(ax + 1, base - 6, base - 1, BARK.hi); s.vl(ax + 6, base - 6, base - 1, BARK.sh);
  s.hl(ax + 1, ax + 6, base - 6, WOOD.hi);
  s.r(ax, base - 10, 9, 2, METAL.base); s.hl(ax, ax + 8, base - 10, METAL.hi); s.r(ax + 2, base - 8, 4, 2, METAL.sh);
  s.hl(ax - 2, ax - 1, base - 9, METAL.base);
  // barrel
  const bx = 38;
  s.r(bx, base - 9, 6, 9, WOOD.base); s.vl(bx, base - 9, base - 1, WOOD.hi); s.vl(bx + 5, base - 9, base - 1, WOOD.sh);
  s.hl(bx, bx + 5, base - 7, METAL.sh); s.hl(bx, bx + 5, base - 3, METAL.sh); s.hl(bx, bx + 5, base - 9, WOOD_DARK.deep);
  // posts
  post(s, 1, eave, base, WOOD_DARK, 3); post(s, 44, eave, base, WOOD_DARK, 3);
  // corrugated metal roof sloping back
  for (let y = 0; y < eave; y++) for (let x = 0; x < 48; x++) {
    const k = x % 4;
    let c = k === 0 ? METAL.hi : k === 3 ? METAL.sh : METAL.base;
    const rust = hash(Math.floor(x / 4), Math.floor(y / 8), 8) * 0.7 + hash(x, Math.floor(y / 2), 9) * 0.3;
    if (rust > 0.66) c = k === 0 ? RUST.hi : k === 3 ? RUST.sh : RUST.base;
    if (y > eave - 3) c = mix(c, METAL.deep, 0.35);
    if (x > 40) c = mix(c, METAL.deep, 0.2);
    if (y % 8 === 7) c = mix(c, METAL.deep, 0.4);
    s.p(x, y, c);
  }
  s.hl(0, 47, 0, METAL.hi);
  s.hl(0, 47, eave - 1, WOOD_DARK.base); s.hl(0, 47, eave, WOOD_DARK.deep);
  if (A) {
    // canvas awning strip in the group colour
    for (let x = 0; x < 48; x++) { const st = Math.floor(x / 4) % 2 === 0; s.p(x, eave + 1, st ? A.base : CLOTH.base); s.p(x, eave + 2, st ? A.sh : CLOTH.sh); if (x % 4 === 1) s.p(x, eave + 3, st ? A.sh : CLOTH.sh); }
  }
}

function well(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const rimY = H - 13, base = H - 1;
  // cylinder front face
  stoneBlocks(s, 1, rimY + 3, 14, base - rimY - 3, STONE, 7, 3, 4);
  for (let y = rimY + 3; y <= base; y++) { s.p(1, y, STONE.hi); s.p(14, y, STONE.deep); }
  // rim (top) + water hole
  s.ell(7.5, rimY + 2, 6.8, 2.6, STONE.hi);
  s.ell(7.5, rimY + 2, 4.6, 1.5, '#1c2a36');
  s.p(6, rimY + 2, '#4a7a9a'); s.p(7, rimY + 2, '#6aa0be');
  for (let x = 1; x <= 14; x += 3) s.p(x, rimY + 1, STONE.base);
  s.hl(2, 13, rimY + 4, STONE.sh);
  // posts and crossbar with winch
  post(s, 1, rimY - 9, rimY + 2, WOOD_DARK); post(s, 13, rimY - 9, rimY + 2, WOOD_DARK);
  s.hl(1, 14, rimY - 7, WOOD.base); s.hl(1, 14, rimY - 6, WOOD.sh); s.p(15, rimY - 7, METAL.base); s.p(15, rimY - 6, METAL.sh); s.vl(15, rimY - 5, rimY - 4, METAL.base);
  s.vl(7, rimY - 5, rimY - 1, '#8a7a5a');
  s.r(6, rimY - 1, 3, 3, WOOD.base); s.p(6, rimY - 1, WOOD.hi); s.hl(6, 8, rimY, METAL.sh);
  // little roof
  const R = A ?? ROOF;
  for (let y = 0; y < 6; y++) {
    const half = 3 + y * 1.1;
    for (let x = Math.round(7.5 - half); x <= Math.round(7.5 + half); x++) {
      let c = x < 7 ? R.hi : R.base;
      if (y === 5) c = R.sh;
      if ((x + y) % 3 === 0 && y < 5) c = mix(c, R.sh, 0.5);
      s.p(x, y + rimY - 13, c);
    }
  }
  s.p(7, rimY - 14, R.hi); s.p(8, rimY - 14, R.base);
}

function fence(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const base = H - 2;
  // rails
  for (const ry of [base - 10, base - 5]) {
    s.hl(0, 15, ry, WOOD.hi); s.hl(0, 15, ry + 1, WOOD.base); s.hl(0, 15, ry + 2, WOOD.sh);
  }
  // posts with pointed tops
  for (const px of [1, 12]) {
    post(s, px, base - 14, base, WOOD, 3);
    s.p(px + 1, base - 15, WOOD.hi); s.p(px, base - 14, WOOD.base); s.p(px + 2, base - 14, WOOD.sh);
    s.hl(px, px + 2, base, WOOD.deep);
  }
  if (A) { s.r(13, base - 12, 1, 3, A.base); s.p(14, base - 12, A.sh); s.p(12, base - 12, A.hi); }
}

function wall(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const faceTop = H - 16;
  // top face
  for (let y = 0; y < faceTop; y++) for (let x = 0; x < 16; x++) {
    const bx = Math.floor((x + (y >= 4 ? 4 : 0)) / 8);
    let c = hash(bx, y >= 4 ? 1 : 0, 9) > 0.5 ? STONE.hi : mix(STONE.hi, STONE.base, 0.4);
    if (y === 3 || ((x + (y >= 4 ? 4 : 0)) % 8 === 0)) c = STONE.base;
    if (y === 0) c = lt(STONE.hi, 0.35);
    if (x === 0) c = lt(STONE.hi, 0.2);
    if (x === 15) c = STONE.sh;
    s.p(x, y, c);
  }
  // front face blocks
  stoneBlocks(s, 0, faceTop, 16, 16, STONE, 13, 4, 8);
  s.hl(0, 15, faceTop, STONE.deep);
  if (A) { s.hl(0, 15, faceTop + 1, A.base); s.hl(0, 15, faceTop + 2, A.sh); }
  // moss tufts at the base
  s.p(2, H - 1, '#55773a'); s.p(3, H - 2, '#6a8a3e'); s.p(12, H - 1, '#55773a');
}

function gate(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const base = H - 1;
  // gate leaf
  planksV(s, 3, base - 15, 10, 14, WOOD, 17, 2);
  for (let x = 3; x <= 12; x += 2) s.p(x, base - 16, WOOD.hi);
  s.hl(3, 12, base - 13, METAL.sh); s.hl(3, 12, base - 12, METAL.deep);
  s.hl(3, 12, base - 5, METAL.sh); s.hl(3, 12, base - 4, METAL.deep);
  s.line(4, base - 6, 11, base - 11, WOOD_DARK.base);
  for (const x of [4, 11]) { s.p(x, base - 13, METAL.hi); s.p(x, base - 5, METAL.hi); }
  if (A) { s.r(6, base - 10, 4, 3, A.base); s.hl(6, 9, base - 10, A.hi); s.p(9, base - 8, A.sh); }
  else { s.r(7, base - 9, 2, 2, METAL.base); s.p(7, base - 9, METAL.hi); }
  s.hl(3, 12, base, WOOD_DARK.deep);
  // stone posts with caps
  for (const px of [0, 13]) {
    stoneBlocks(s, px, base - 19, 3, 20, STONE, px + 3, 4, 3);
    s.hl(px, px + 2, base - 20, lt(STONE.hi, 0.3)); s.hl(px, px + 2, base - 19, STONE.hi);
    s.vl(px, base - 19, base, STONE.hi);
  }
}

function watchtower(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : accent('#c8b48a');
  const base = H - 1;
  const platTop = 18, platFront = 22, legTop = 26;
  // back legs (darker)
  post(s, 7, legTop, base - 8, WOOD_DARK, 2); post(s, 23, legTop, base - 8, WOOD_DARK, 2);
  // cross bracing between front legs
  for (const [y0, y1] of [[legTop + 2, legTop + 17], [legTop + 17, base - 2]] as [number, number][]) {
    s.line(5, y0, 26, y1, WOOD.sh); s.line(26, y0, 5, y1, WOOD.sh);
    s.line(5, y0 + 1, 26, y1 + 1, WOOD_DARK.base); s.line(26, y0 + 1, 5, y1 + 1, WOOD_DARK.base);
    s.hl(5, 26, y1, WOOD.base); s.hl(5, 26, y1 + 1, WOOD.sh);
  }
  // ladder
  s.vl(13, platFront, base, WOOD.hi); s.vl(18, platFront, base, WOOD.sh);
  for (let y = platFront + 3; y < base; y += 4) { s.hl(14, 17, y, WOOD.base); s.hl(14, 17, y + 1, WOOD_DARK.sh); }
  // front legs
  post(s, 3, legTop, base, WOOD, 3); post(s, 26, legTop, base, WOOD, 3);
  s.hl(2, 6, base, STONE.base); s.hl(25, 29, base, STONE.base);
  // platform: top face + front beam
  planksH(s, 1, platTop, 30, platFront - platTop, WOOD, 61, 2);
  s.r(0, platFront, 32, 4, WOOD_DARK.base); s.hl(0, 31, platFront, WOOD.hi); s.hl(0, 31, platFront + 3, WOOD_DARK.deep);
  for (let x = 2; x < 32; x += 6) s.p(x, platFront + 1, METAL.sh);
  // railing
  for (let x = 1; x <= 29; x += 7) post(s, x, platTop - 7, platTop + 1, WOOD, 2);
  s.hl(0, 31, platTop - 6, WOOD.hi); s.hl(0, 31, platTop - 5, WOOD.sh);
  s.hl(0, 31, platTop - 2, WOOD.base); s.hl(0, 31, platTop - 1, WOOD.sh);
  // roof posts and roof
  post(s, 2, 9, platTop - 7, WOOD_DARK, 2); post(s, 28, 9, platTop - 7, WOOD_DARK, 2);
  const rTop = 3;
  for (let y = rTop; y <= 10; y++) {
    const t = (y - rTop) / 7;
    const half = 3 + t * 13;
    for (let x = Math.round(15.5 - half); x <= Math.round(15.5 + half); x++) {
      let c = x < 13 ? THATCH.hi : x > 20 ? THATCH.sh : THATCH.base;
      if ((y - rTop) % 3 === 2) c = mix(c, THATCH.deep, 0.5);
      if (hash(x, y, 3) > 0.85) c = mix(c, THATCH.hi, 0.4);
      s.p(x, y, c);
    }
  }
  s.hl(0, 31, 10, THATCH.deep);
  // flag on the apex
  s.vl(15, 0, rTop, WOOD_DARK.base);
  pennant(s, 15, 0, A, o.frame ?? 0, 6);
}

function medicalTent(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const C = WHITE_CLOTH;
  const apex = 3, eave = H - 15, base = H - 1;
  // side walls
  for (let y = eave; y <= base; y++) for (let x = 1; x <= 30; x++) {
    let c = x < 4 ? C.hi : x > 26 ? C.sh : C.base;
    if ((x - 1) % 7 === 0) c = C.sh;
    if (y === base) c = C.deep;
    s.p(x, y, c);
  }
  // door with open flaps
  s.r(12, eave + 2, 8, base - eave - 2, INTERIOR);
  s.r(13, base - 4, 6, 3, BEDROLL.sh); s.hl(13, 18, base - 4, CLOTH.base);
  for (let y = eave + 2; y < base; y++) { const t = (y - eave) / (base - eave); s.p(11 - Math.round(t * 2), y, C.hi); s.p(20 + Math.round(t * 2), y, C.sh); }
  // gable roof face
  for (let y = apex; y <= eave; y++) {
    const t = (y - apex) / (eave - apex);
    const half = 1.5 + t * 15.5;
    for (let x = Math.round(15.5 - half); x <= Math.round(15.5 + half); x++) {
      let c = x < 15 ? mix(C.base, C.hi, 0.5) : C.base;
      if (x > 15.5 + half - 2) c = C.sh;
      if ((y - apex) % 5 === 4) c = mix(c, C.sh, 0.4);
      s.p(x, y, c);
    }
  }
  s.hl(0, 31, eave, C.sh); s.hl(0, 31, eave + 1, mix(C.sh, C.deep, 0.5));
  // red cross
  const cx = 15, cy = Math.round((apex + eave) / 2) + 2;
  s.r(cx - 1, cy - 4, 3, 9, RED_CROSS); s.r(cx - 4, cy - 1, 9, 3, RED_CROSS);
  s.vl(cx - 1, cy - 4, cy - 2, '#e86058'); s.hl(cx - 4, cx - 2, cy - 1, '#e86058');
  // valance stripe in group colour
  if (A) { s.hl(1, 30, eave + 2, A.base); s.hl(1, 30, eave + 3, A.sh); }
  // ropes + pegs
  s.line(0, base, 2, eave + 1, '#8a7a5a'); s.line(31, base, 29, eave + 1, '#8a7a5a');
  s.p(15, apex - 1, WOOD.base); s.p(15, apex - 2, WOOD.hi);
}

function meetingArea(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const cx = 23.5, cy = H - 24;
  // packed earth circle with a ring of stones
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (x - cx) / 22, dy = (y - cy) / 21;
    const d = dx * dx + dy * dy;
    if (d > 1) continue;
    const h = hash(x, y, 21);
    let c = h > 0.9 ? '#9a7c58' : h < 0.1 ? '#6e553c' : '#856a4c';
    if (d > 0.82) c = h > 0.5 ? '#76603f' : '#6a5438';
    s.p(x, y, c);
  }
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(a) * 21.5 - 1), y = Math.round(cy + Math.sin(a) * 20.5 - 0.5);
    s.r(x, y, 2, 2, STONE.base); s.p(x, y, STONE.hi); s.p(x + 1, y + 1, STONE.sh);
  }
  // central fire pit
  s.ell(cx, cy, 4.5, 3, ASH.sh); s.ell(cx, cy, 3, 1.8, ASH.base); s.p(cx - 1, cy - 1, '#d4502a'); s.p(cx + 1, cy, '#f59a32');
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; s.r(Math.round(cx + Math.cos(a) * 5 - 1), Math.round(cy + Math.sin(a) * 3.4 - 0.5), 2, 2, STONE.hi); }
  // log benches around it
  logH(s, 15, 32, cy - 13);
  logH(s, 15, 32, cy + 11);
  for (const bx of [6, 39]) {
    for (let y = cy - 6; y <= cy + 5; y++) { s.p(bx, y, BARK.hi); s.p(bx + 1, y, BARK.base); s.p(bx + 2, y, BARK.sh); }
    s.hl(bx, bx + 2, cy - 6, WOOD.hi); s.hl(bx, bx + 2, cy + 5, BARK.deep);
  }
  // stumps as extra seats
  for (const [x, y] of [[9, cy - 12], [36, cy - 12], [9, cy + 10], [36, cy + 10]] as [number, number][]) {
    s.r(x, y, 4, 3, BARK.base); s.hl(x, x + 3, y, WOOD.hi); s.vl(x + 3, y + 1, y + 2, BARK.sh);
  }
  if (A) pennant(s, 23, 0, A, o.frame ?? 0, 6);
}

function grave(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const base = H - 2;
  // mound
  s.ell(7.5, base - 2, 6, 2.6, SOIL.base);
  s.ell(6.5, base - 3, 4, 1.4, SOIL.hi);
  s.hl(3, 12, base, SOIL.sh);
  s.p(4, base - 2, '#55773a'); s.p(11, base - 1, '#55773a');
  // wooden cross
  post(s, 7, base - 17, base - 3, WOOD_DARK, 2);
  s.hl(4, 11, base - 14, WOOD.hi); s.hl(4, 11, base - 13, WOOD_DARK.base); s.hl(4, 11, base - 12, WOOD_DARK.sh);
  if (A) { s.p(8, base - 12, A.base); s.p(9, base - 11, A.base); s.p(9, base - 10, A.sh); s.p(7, base - 11, A.hi); }
  // flowers
  s.p(5, base - 4, '#f2efe2'); s.p(6, base - 5, '#e8d05a'); s.p(10, base - 4, '#e88aa0');
}

function banner(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : accent('#c8b48a');
  const f = (o.frame ?? 0) & 3;
  const base = H - 2;
  // base stones
  s.r(1, base - 2, 6, 3, STONE.base); s.hl(1, 6, base - 2, STONE.hi); s.hl(1, 6, base, STONE.deep); s.p(6, base - 1, STONE.sh);
  // pole
  post(s, 3, 2, base - 2, WOOD_DARK, 2);
  s.r(3, 0, 2, 2, GOLD.base); s.p(3, 0, GOLD.hi);
  // flag with waving edge
  const fx0 = 5, fy0 = 3, fw = 10, fh = 12;
  for (let i = 0; i < fw; i++) {
    const ph = i * 0.75 - f * Math.PI / 2;
    const wob = Math.round(Math.sin(ph) * (i / fw) * 1.6);
    const shade = Math.cos(ph);
    const len = fh - (i === fw - 1 ? 2 : 0);
    for (let j = 0; j < len; j++) {
      let c = shade > 0.45 ? A.hi : shade < -0.45 ? A.sh : A.base;
      if (j === len - 1) c = A.deep;
      if (i === fw - 1 && (j % 3) === 2) continue;
      s.p(fx0 + i, fy0 + j + wob, c);
    }
  }
  // emblem: a pale ring
  const ex = fx0 + 4, ey = fy0 + 5 + Math.round(Math.sin(4 * 0.75 - f * Math.PI / 2) * 0.6);
  const E = lt(A.hi, 0.55);
  s.hl(ex, ex + 1, ey - 1, E); s.hl(ex, ex + 1, ey + 2, E); s.vl(ex - 1, ey, ey + 1, E); s.vl(ex + 2, ey, ey + 1, E);
  // cross-bar at top
  s.hl(3, 14, 2, WOOD_DARK.base);
}

// ------------------------------------------------------------------ industry & defences

const STEEL_W: Ramp3 = { hi: '#dfe6ec', base: '#a6b0ba', sh: '#727c88', deep: '#4a525c' };
const GUNMETAL: Ramp3 = { hi: '#6a7078', base: '#43474e', sh: '#2e3136', deep: '#1c1e22' };
const CONCRETE: Ramp3 = { hi: '#a4a29a', base: '#86847c', sh: '#68665f', deep: '#4c4a45' };
const TOOLRED: Ramp3 = { hi: '#e06a52', base: '#b83c2e', sh: '#862a22', deep: '#561a16' };
const HAZARD_Y = '#e8b62a';

function furnace(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const lit = !!o.lit;
  const f = (o.frame ?? 0) & 3;
  const base = H - 1;
  const bodyTop = H - 20;
  const R = STONE_WARM;
  // kiln body: front face of fitted blocks, shoulders tapering into the chimney
  stoneBlocks(s, 1, bodyTop, 14, base - bodyTop + 1, R, 17, 3, 5);
  for (let y = bodyTop - 7; y < bodyTop; y++) {
    const t = (y - (bodyTop - 7)) / 7;
    const x0 = Math.round(4 - t * 3), x1 = Math.round(11 + t * 3);
    for (let x = x0; x <= x1; x++) {
      let c = x < x0 + 2 ? R.hi : x > x1 - 2 ? R.sh : mix(R.base, R.hi, 0.3);
      if ((y - bodyTop) % 3 === 0) c = mix(c, R.deep, 0.35);
      if (hash(x, y, 4) > 0.85) c = mix(c, R.deep, 0.3);
      s.p(x, y, c);
    }
  }
  // chimney with a cap and a dark flue
  stoneBlocks(s, 5, 3, 6, bodyTop - 9, STONE, 19, 3, 3);
  s.hl(4, 11, 1, STONE.hi); s.hl(4, 11, 2, STONE.sh); s.p(4, 1, lt(STONE.hi, 0.3));
  s.r(6, 0, 4, 1, DARK);
  if (A) { s.hl(5, 10, 9, A.base); s.hl(5, 10, 10, A.sh); s.p(5, 9, A.hi); }
  // iron band around the body
  s.hl(1, 14, bodyTop + 2, METAL.sh); s.hl(1, 14, bodyTop + 3, METAL.deep); s.p(2, bodyTop + 2, METAL.hi); s.p(13, bodyTop + 2, METAL.hi);
  // arched mouth
  const mx0 = 4, mx1 = 11, my0 = base - 11, my1 = base - 3;
  const inMouth = (x: number, y: number) => y >= my0 && y <= my1 && x >= mx0 && x <= mx1 &&
    !(y === my0 && (x < mx0 + 2 || x > mx1 - 2)) && !(y === my0 + 1 && (x === mx0 || x === mx1));
  // voussoir stones around the arch
  for (let y = my0 - 1; y <= my1; y++) for (let x = mx0 - 1; x <= mx1 + 1; x++) {
    if (inMouth(x, y)) continue;
    if (inMouth(x + 1, y) || inMouth(x - 1, y) || inMouth(x, y + 1)) s.p(x, y, lit ? mix(STONE.hi, FIRE.orange, 0.45) : STONE.hi);
  }
  const r = rng(f * 31 + 3);
  for (let y = my0; y <= my1; y++) for (let x = mx0; x <= mx1; x++) {
    if (!inMouth(x, y)) continue;
    if (!lit) {
      let c: string = y > my1 - 2 ? ASH.sh : DARK;
      if (y === my1 - 2 && (x === 6 || x === 9)) c = '#3a2c26';
      s.p(x, y, c);
      continue;
    }
    // glowing interior: hot centre, flickering tongues
    const dx = Math.abs(x - 7.5) / 4, dy = (my1 - y) / (my1 - my0);
    const heat = 1 - dx * 0.7 - dy * 0.55 + (r() - 0.5) * 0.35;
    s.p(x, y, heat > 0.75 ? FIRE.white : heat > 0.5 ? FIRE.yellow : heat > 0.25 ? FIRE.orange : heat > 0.05 ? FIRE.red : FIRE.deep);
  }
  if (lit) {
    // embers on the grate, glow spilling onto the sill and stones
    for (let x = mx0; x <= mx1; x++) s.p(x, my1, (x + f) % 3 === 0 ? FIRE.yellow : FIRE.red);
    s.hl(mx0 - 1, mx1 + 1, my1 + 1, mix(STONE.hi, FIRE.orange, 0.55));
    for (let y = bodyTop + 4; y < my0 - 1; y++) for (let x = 3; x <= 12; x++) if (hash(x, y, 9) > 0.55 && Math.abs(x - 7.5) < 4) s.pa(x, y, FIRE.orange, 0.18);
    // sparks and smoke above the flue
    s.p(7 + (f & 1), 0, FIRE.yellow);
    s.p(6 + ((f >> 1) & 1) * 3, -1 + 1, FIRE.orange);
  } else {
    s.p(7, 0, '#6a6460');
  }
  s.hl(mx0 - 1, mx1 + 1, my1 + 1, lit ? mix(STONE.hi, FIRE.orange, 0.55) : STONE.hi);
  s.hl(1, 14, base, R.deep);
}

/** Corrugated sheet steel (clean) over a rectangle. */
function corrugated(s: Spr, x0: number, y0: number, w: number, h: number, R: Ramp3, seed: number) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
    const k = (x - x0) % 3;
    let c = k === 0 ? R.hi : k === 2 ? R.sh : R.base;
    if ((x - x0) % 15 === 14) c = R.deep;
    if (hash(x, y, seed) > 0.97) c = mix(c, R.deep, 0.3);
    s.p(x, y, c);
  }
}

function advancedWorkshop(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const base = H - 1, wallTop = 3, floorY = 28;
  const WALL: Ramp3 = { hi: '#b8c4cc', base: '#8e9aa4', sh: '#6a7680', deep: '#4a545e' };
  // concrete slab
  for (let y = floorY; y <= base; y++) for (let x = 1; x < W - 1; x++) {
    const h = hash(x, y, 31);
    s.p(x, y, h > 0.93 ? CONCRETE.sh : h < 0.05 ? CONCRETE.hi : (x + y * 3) % 17 === 0 ? '#5e5a52' : CONCRETE.base);
  }
  s.hl(1, W - 2, base, CONCRETE.deep);
  // back wall of clean corrugated steel with an I-beam top
  corrugated(s, 2, wallTop + 2, W - 4, floorY - wallTop - 2, WALL, 33);
  s.hl(1, W - 2, wallTop, STEEL_W.hi); s.hl(1, W - 2, wallTop + 1, STEEL_W.sh);
  post(s, 1, wallTop, floorY + 2, GUNMETAL, 2); post(s, W - 3, wallTop, floorY + 2, GUNMETAL, 2);
  // hanging work lamp
  s.vl(26, wallTop + 2, wallTop + 4, GUNMETAL.base); s.hl(24, 28, wallTop + 5, GUNMETAL.hi); s.hl(25, 27, wallTop + 6, '#fff2b0');
  // pegboard with tools
  const pb = { x: 5, y: 8, w: 18, h: 12 };
  s.r(pb.x, pb.y, pb.w, pb.h, '#c6a676'); s.hl(pb.x, pb.x + pb.w - 1, pb.y, '#e0c494'); s.vl(pb.x + pb.w - 1, pb.y, pb.y + pb.h - 1, '#9a7e54');
  s.hl(pb.x, pb.x + pb.w - 1, pb.y + pb.h - 1, '#8a6e48');
  for (let y = pb.y + 1; y < pb.y + pb.h - 1; y += 2) for (let x = pb.x + 1; x < pb.x + pb.w - 1; x += 2) s.p(x, y, '#9a7e54');
  // wrench, hammer, saw, screwdriver, pliers
  s.vl(7, 10, 17, STEEL_W.base); s.r(6, 9, 3, 2, STEEL_W.base); s.p(7, 9, '#c6a676'); s.p(6, 17, STEEL_W.sh);
  s.vl(11, 11, 18, WOOD.base); s.r(9, 10, 5, 2, GUNMETAL.base); s.p(9, 10, GUNMETAL.hi);
  s.r(15, 10, 5, 3, STEEL_W.base); s.hl(15, 19, 13, STEEL_W.sh); for (let x = 15; x < 20; x += 2) s.p(x, 13, STEEL_W.deep); s.r(19, 9, 2, 3, TOOLRED.base);
  s.vl(16, 15, 18, STEEL_W.hi); s.r(15, 15, 3, 1, TOOLRED.base);
  s.line(19, 15, 20, 18, TOOLRED.sh); s.line(21, 15, 20, 18, TOOLRED.base); s.p(20, 15, STEEL_W.base);
  // gas cylinder for welding
  s.r(W - 8, 12, 4, 17, '#3e7a54'); s.vl(W - 8, 12, 28, '#5e9e72'); s.vl(W - 5, 12, 28, '#285238');
  s.hl(W - 7, W - 6, 11, '#285238'); s.r(W - 7, 9, 2, 2, STEEL_W.base); s.p(W - 7, 9, STEEL_W.hi);
  // red rolling tool chest
  const tx = 31, tw = 8, ty = 14;
  s.r(tx, ty, tw, floorY + 6 - ty, TOOLRED.base); s.vl(tx, ty, floorY + 5, TOOLRED.hi); s.vl(tx + tw - 1, ty, floorY + 5, TOOLRED.sh);
  s.hl(tx, tx + tw - 1, ty, lt(TOOLRED.hi, 0.2));
  for (let y = ty + 3; y < floorY + 5; y += 3) { s.hl(tx + 1, tx + tw - 2, y, TOOLRED.deep); s.hl(tx + 3, tx + tw - 4, y + 1, STEEL_W.hi); }
  if (A) { s.r(tx + 1, ty + 1, tw - 2, 1, A.base); s.p(tx + 1, ty + 1, A.hi); s.hl(3, W - 4, wallTop + 2, A.base); s.hl(3, W - 4, wallTop + 3, A.sh); }
  s.p(tx + 1, floorY + 6, GUNMETAL.deep); s.p(tx + tw - 2, floorY + 6, GUNMETAL.deep);
  // long steel workbench with drawers
  const bx0 = 3, bx1 = 29, by = 25;
  s.r(bx0, by, bx1 - bx0 + 1, 2, STEEL_W.base); s.hl(bx0, bx1, by, lt(STEEL_W.hi, 0.3)); s.hl(bx0, bx1, by + 1, STEEL_W.sh);
  s.r(bx0, by + 2, bx1 - bx0 + 1, 3, GUNMETAL.base); s.hl(bx0, bx1, by + 2, GUNMETAL.deep);
  for (let x = bx0; x <= bx1; x++) s.p(x, by + 4, Math.floor(x / 2) % 2 ? HAZARD_Y : '#22201e'); // hazard stripe
  s.r(bx0 + 1, by + 5, 9, 9, STEEL_W.sh); s.vl(bx0 + 1, by + 5, by + 13, STEEL_W.base);
  for (const y of [by + 7, by + 10]) { s.hl(bx0 + 2, bx0 + 9, y, STEEL_W.deep); s.hl(bx0 + 4, bx0 + 7, y + 1, STEEL_W.hi); }
  post(s, bx1 - 2, by + 5, base - 2, GUNMETAL, 2); post(s, 14, by + 5, base - 2, GUNMETAL, 2);
  // heavy bench vice + bench grinder + parts
  s.r(4, by - 4, 6, 4, '#4a6a8a'); s.hl(4, 9, by - 4, '#7a9aba'); s.r(10, by - 3, 1, 2, '#4a6a8a');
  s.hl(3, 10, by - 5, STEEL_W.hi); s.vl(6, by - 7, by - 4, STEEL_W.base); s.hl(5, 7, by - 7, STEEL_W.hi);
  s.r(19, by - 4, 6, 3, GUNMETAL.base); s.hl(19, 24, by - 4, GUNMETAL.hi);
  s.ell(18, by - 3, 1.4, 1.4, STEEL_W.base); s.ell(25.5, by - 3, 1.4, 1.4, STEEL_W.base); s.p(18, by - 4, STEEL_W.hi);
  s.r(12, by - 1, 4, 1, STEEL_W.hi); s.r(13, by - 2, 2, 1, RUST.base);
}

function engineeringBench(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const f = (o.frame ?? 0) & 3;
  const base = H - 1, wallTop = 3, floorY = 28;
  const PANEL: Ramp3 = { hi: '#5a6270', base: '#3a404a', sh: '#2a2e36', deep: '#181b20' };
  const CYAN = '#5ae8ff', CYAN_D = '#2a8aa8', GREEN = '#6aff8a';
  // dark diamond-plate floor
  for (let y = floorY; y <= base; y++) for (let x = 1; x < W - 1; x++) {
    let c = ((x + y) % 4 === 0 || (x - y + 64) % 4 === 0) ? PANEL.base : PANEL.sh;
    if ((x + y * 2) % 9 === 0) c = PANEL.hi;
    s.p(x, y, c);
  }
  s.hl(1, W - 2, floorY, PANEL.hi); s.hl(1, W - 2, base, PANEL.deep);
  // back wall: dark steel panels with seams and rivets
  for (let y = wallTop; y < floorY; y++) for (let x = 2; x < W - 2; x++) {
    let c = PANEL.base;
    if ((x - 2) % 11 === 0) c = PANEL.deep; else if ((x - 2) % 11 === 1) c = PANEL.hi;
    if (y === wallTop || y === wallTop + 12) c = PANEL.hi;
    if ((y === wallTop + 2 || y === floorY - 2) && (x - 2) % 11 === 3) c = STEEL_W.sh;
    s.p(x, y, c);
  }
  s.hl(1, W - 2, wallTop - 1, GUNMETAL.hi);
  post(s, 1, wallTop - 1, floorY + 2, GUNMETAL, 2); post(s, W - 3, wallTop - 1, floorY + 2, GUNMETAL, 2);
  // monitor showing a blueprint
  const mx = 6, my = 6, mw = 14, mh = 10;
  s.r(mx - 1, my - 1, mw + 2, mh + 2, '#101216');
  s.r(mx, my, mw, mh, '#0c2a36');
  for (let x = mx; x < mx + mw; x += 3) s.vl(x, my, my + mh - 1, '#123a4a');
  for (let y = my; y < my + mh; y += 3) s.hl(mx, mx + mw - 1, y, '#123a4a');
  s.hl(mx + 2, mx + 10, my + 4, CYAN); s.hl(mx + 2, mx + 5, my + 5, CYAN_D); s.r(mx + 6, my + 5, 2, 2, CYAN_D); s.p(mx + 11, my + 4, CYAN_D); s.p(mx + 2, my + 3, CYAN_D);
  s.hl(mx + 1, mx + 4 + f, my + 8, GREEN); s.p(mx + 12, my + 1, GREEN);
  s.vl(mx + mw / 2, my + mh + 1, my + mh + 3, GUNMETAL.base);
  // indicator light strip + cables
  const leds = ['#ff4a3a', '#6aff8a', '#ffc84a', '#6aff8a', CYAN];
  leds.forEach((c, i) => { const on = (i + f) % 4 !== 0; s.p(24 + i * 2, 7, on ? c : mix(c, '#000000', 0.6)); s.p(24 + i * 2, 8, PANEL.deep); });
  s.line(23, 10, 30, 16, '#2a2a30'); s.line(24, 10, 33, 15, '#8a2a2a'); s.line(25, 10, 31, 19, '#2a4a8a');
  // equipment rack with blinking lights
  const rx = 35, rw = 9;
  s.r(rx, 5, rw, floorY + 6 - 5, GUNMETAL.base); s.vl(rx, 5, floorY + 5, GUNMETAL.hi); s.vl(rx + rw - 1, 5, floorY + 5, GUNMETAL.deep); s.hl(rx, rx + rw - 1, 5, GUNMETAL.hi);
  for (let y = 7; y < floorY + 4; y += 3) {
    s.hl(rx + 1, rx + rw - 2, y, PANEL.deep); s.hl(rx + 1, rx + rw - 2, y + 1, GUNMETAL.sh);
    s.p(rx + 2, y + 1, ((y + f) % 4) < 2 ? GREEN : '#2a5a32'); s.p(rx + 4, y + 1, ((y * 3 + f) % 5) < 2 ? '#ffc84a' : '#5a4a20');
    for (let x = rx + 5; x < rx + rw - 1; x++) s.p(x, y + 1, (x & 1) ? PANEL.deep : GUNMETAL.sh);
  }
  if (A) { s.vl(rx + 1, 6, floorY + 4, A.base); s.vl(rx + 2, 6, floorY + 4, A.sh); }
  // the bench: dark top with a glowing trim line, closed front
  const bx0 = 3, bx1 = 32, by = 25;
  s.r(bx0, by, bx1 - bx0 + 1, 2, GUNMETAL.base); s.hl(bx0, bx1, by, GUNMETAL.hi); s.hl(bx0, bx1, by + 1, CYAN_D);
  s.r(bx0, by + 2, bx1 - bx0 + 1, 9, PANEL.sh); s.hl(bx0, bx1, by + 2, PANEL.deep); s.vl(bx0, by + 2, by + 10, PANEL.base);
  s.hl(bx0, bx1, by + 10, PANEL.deep);
  for (const x of [bx0 + 4, bx0 + 14, bx0 + 24]) { s.r(x, by + 4, 6, 4, PANEL.base); s.hl(x, x + 5, by + 4, PANEL.hi); s.hl(x + 2, x + 3, by + 6, STEEL_W.sh); }
  s.p(bx1 - 2, by + 4, ((f & 1) ? GREEN : '#ff4a3a'));
  post(s, bx0 + 1, by + 11, base - 2, GUNMETAL, 2); post(s, bx1 - 2, by + 11, base - 2, GUNMETAL, 2);
  // gun parts laid out on the bench: receiver, barrel, magazine, scope
  s.hl(5, 16, by - 1, '#1c1e22'); s.r(8, by - 3, 5, 2, '#2e3136'); s.hl(8, 12, by - 3, '#6a7078');
  s.hl(13, 18, by - 2, STEEL_W.sh); s.p(5, by - 2, '#303237'); s.p(6, by - 2, '#303237');
  s.r(20, by - 3, 2, 3, '#303237'); s.p(20, by - 3, '#4c4f55');
  s.hl(24, 28, by - 2, '#222428'); s.p(28, by - 2, CYAN); s.hl(24, 28, by - 3, '#4c4f55');
  // magnifier lamp on an articulated arm
  s.line(30, by - 1, 30, by - 6, GUNMETAL.hi); s.line(30, by - 6, 26, by - 9, GUNMETAL.hi);
  s.r(24, by - 10, 4, 2, GUNMETAL.base); s.hl(24, 27, by - 8, '#fff2b0');
}

function rainCollector(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const base = H - 1;
  const TARP: Ramp3 = { hi: '#6a9ac8', base: '#3f6e9e', sh: '#2c5078', deep: '#1c3452' };
  // posts
  post(s, 1, 2, base - 1, WOOD, 2); post(s, 13, 2, base - 1, WOOD, 2);
  s.hl(1, 14, base - 7, WOOD_DARK.base); s.hl(1, 14, base - 6, WOOD_DARK.sh); // cross brace
  // barrel
  const bx0 = 4, bx1 = 11, by0 = base - 9;
  for (let y = by0; y <= base; y++) {
    const bulge = y > by0 + 1 && y < base - 1 ? 1 : 0;
    s.hl(bx0 - bulge, bx1 + bulge, y, WOOD.base);
    s.p(bx0 - bulge, y, WOOD.hi); s.p(bx1 + bulge, y, WOOD.sh); s.p(bx1 + bulge - 1, y, mix(WOOD.base, WOOD.sh, 0.5));
  }
  for (const y of [by0 + 2, base - 2]) s.hl(bx0 - 1, bx1 + 1, y, METAL.sh);
  s.ell(7.5, by0, 3.6, 1.1, '#2a4a62'); s.hl(6, 9, by0, '#6aa8d0');
  // spout from the funnel into the barrel
  s.vl(7, 10, by0 - 1, TARP.sh); s.vl(8, 10, by0 - 1, TARP.deep);
  // tarp funnel stretched between the post tops, pooled water in the middle
  for (let y = 2; y <= 10; y++) {
    const t = (y - 2) / 8;
    const half = 6.6 - t * 5.4;
    const x0 = Math.round(7.5 - half), x1 = Math.round(7.5 + half);
    for (let x = x0; x <= x1; x++) {
      let c = x < 7 ? TARP.base : TARP.sh;
      if (x === x0) c = TARP.hi;
      if (x === x1) c = TARP.deep;
      if (y === 2) c = TARP.hi;
      if (y >= 4 && y <= 7 && Math.abs(x - 7.5) < half - 1.5) c = y === 4 ? '#a8dcf4' : '#5aa0cc';
      s.p(x, y, c);
    }
  }
  s.p(6, 5, '#e8f8ff');
  // ropes to the posts
  s.p(1, 2, CLOTH.sh); s.p(14, 2, CLOTH.sh);
  if (A) { s.r(13, 6, 2, 2, A.base); s.p(13, 6, A.hi); s.p(12, 7, A.sh); }
}

function spikeTrap(s: Spr, W: number, H: number, o: StructureArtOptions) {
  void o;
  // loose dirt + leaf litter, semi-transparent so the terrain shows through
  for (let y = 4; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const dx = (x - 7.5) / 6, dy = (y - 9) / 5;
    if (dx * dx + dy * dy > 1) continue;
    const h = hash(x, y, 77);
    if (h < 0.45) continue;
    s.pa(x, y, h > 0.85 ? '#7a6a3a' : h > 0.7 ? '#5a6a32' : '#6c5434', 0.55);
  }
  // a few crossed twigs covering the pit
  s.line(3, 11, 7, 9, '#6a4a2e'); s.line(9, 6, 12, 8, '#6a4a2e'); s.line(5, 6, 6, 7, '#5a3e26');
  // sharpened stake tips barely poking out
  for (const [x, y] of [[4, 8], [8, 7], [11, 10], [7, 11], [10, 6]] as [number, number][]) {
    s.p(x, y - 1, WOOD.hi); s.p(x, y, WOOD.base); s.p(x + 1, y, '#3a2a1c');
  }
}

/** Monument recycler: a yellow industrial machine with an intake hopper, output chute and status lights. */
function recycler(s: Spr, W: number, H: number) {
  void W;
  const base = H - 1;
  const Y: Ramp3 = { hi: '#f2d26a', base: '#d4a82e', sh: '#9c7a1e', deep: '#6a5214' };
  const G = GUNMETAL;
  // body
  s.r(1, base - 15, 14, 16, Y.base);
  s.hl(1, 14, base - 15, Y.hi); s.vl(1, base - 15, base, Y.hi); s.vl(14, base - 15, base, Y.sh); s.hl(1, 14, base, Y.deep);
  // hazard stripes along the foot
  for (let x = 2; x < 14; x++) { s.p(x, base - 2, (x >> 1) & 1 ? '#1e1a14' : Y.hi); s.p(x, base - 3, ((x + 1) >> 1) & 1 ? '#1e1a14' : Y.hi); }
  // intake hopper on top
  s.r(3, base - 21, 10, 6, G.base); s.hl(3, 12, base - 21, G.hi); s.hl(4, 11, base - 20, '#141518'); s.hl(4, 11, base - 19, '#2a2a2e'); s.vl(12, base - 21, base - 16, G.sh);
  s.p(5, base - 20, '#8a6a4a'); s.p(8, base - 20, METAL.base); s.p(10, base - 20, RUST.base);
  // output chute with a little pile of parts
  s.r(3, base - 12, 6, 5, '#2a2a2e'); s.hl(3, 8, base - 12, G.sh); s.hl(4, 7, base - 8, METAL.hi); s.p(5, base - 9, RUST.base); s.p(6, base - 9, '#c8c8c8');
  // control panel: green running light, red stop
  s.r(10, base - 12, 3, 5, G.deep); s.p(11, base - 11, '#6aff7a'); s.p(11, base - 9, '#e8342a');
  // drive wheel
  s.ell(11.5, base - 5, 1.8, 1.8, G.base); s.p(11, base - 5, G.deep); s.p(12, base - 6, G.hi);
}

function autoTurret(s: Spr, W: number, H: number, o: StructureArtOptions) {
  const A = o.color ? accent(o.color) : null;
  const f = (o.frame ?? 0) & 3;
  const base = H - 1;
  const HQ: Ramp3 = { hi: '#e8f4fc', base: '#a4c4da', sh: '#6a8ca8', deep: '#40607c' };
  // tripod legs + feet
  s.line(7, base - 7, 2, base - 1, GUNMETAL.base); s.line(8, base - 7, 3, base - 1, GUNMETAL.sh);
  s.line(8, base - 7, 13, base - 1, GUNMETAL.sh); s.line(9, base - 7, 14, base - 1, GUNMETAL.deep);
  s.vl(8, base - 7, base - 3, GUNMETAL.hi); s.vl(9, base - 7, base - 3, GUNMETAL.sh);
  s.hl(1, 3, base, GUNMETAL.deep); s.hl(13, 15, base, GUNMETAL.deep); s.hl(7, 10, base - 2, GUNMETAL.deep);
  // pivot
  s.r(6, base - 9, 5, 2, GUNMETAL.base); s.hl(6, 10, base - 9, GUNMETAL.hi);
  // housing: armoured box with high-grade plates
  const hx0 = 3, hx1 = 12, hy0 = base - 17, hy1 = base - 10;
  s.r(hx0, hy0, hx1 - hx0 + 1, hy1 - hy0 + 1, HQ.base);
  s.hl(hx0, hx1, hy0, HQ.hi); s.vl(hx0, hy0, hy1, HQ.hi); s.hl(hx0, hx1, hy1, HQ.deep); s.vl(hx1, hy0, hy1, HQ.sh);
  s.hl(hx0 + 1, hx1 - 1, hy0 + 3, HQ.sh);
  for (const [x, y] of [[hx0 + 1, hy0 + 1], [hx1 - 1, hy0 + 1], [hx0 + 1, hy1 - 1], [hx1 - 1, hy1 - 1]] as [number, number][]) s.p(x, y, HQ.deep);
  if (A) { s.hl(hx0 + 1, hx1 - 1, hy0 + 5, A.base); s.hl(hx0 + 1, hx1 - 1, hy0 + 6, A.sh); }
  // ammo box on the side
  s.r(hx1 + 1, hy0 + 3, 3, 4, '#666e42'); s.hl(hx1 + 1, hx1 + 3, hy0 + 3, '#8e9862'); s.p(hx1 + 3, hy0 + 6, '#2f341d');
  // sensor eye + barrel to the left, muzzle toward the viewer
  s.r(hx0 + 2, hy0 + 1, 3, 2, '#141518'); s.p(hx0 + 3, hy0 + 1, f === 2 ? '#ff8a6a' : '#e8342a');
  s.hl(0, hx0, hy0 + 4, GUNMETAL.hi); s.hl(0, hx0, hy0 + 5, GUNMETAL.base); s.hl(0, hx0, hy0 + 6, GUNMETAL.deep);
  s.vl(0, hy0 + 3, hy0 + 7, GUNMETAL.sh); s.p(0, hy0 + 5, '#101012');
  // status light on top: pulses with the frame
  const led = ['#ff3a2a', '#c8281e', '#ff7a5a', '#8a1c16'][f];
  s.p(hx1 - 2, hy0 - 1, led); s.p(hx1 - 3, hy0 - 1, GUNMETAL.base); s.p(hx1 - 1, hy0 - 1, GUNMETAL.base);
  s.vl(hx1 - 5, hy0 - 3, hy0 - 1, GUNMETAL.base); s.p(hx1 - 5, hy0 - 4, GUNMETAL.hi); // antenna
}

// ------------------------------------------------------------------ construction

function construction(full: Spr, W: number, H: number, fpH: number, progress: number, color: string | undefined): Spr {
  const out = new Spr(W, H);
  const bb = full.bbox();
  const top = Math.max(0, bb.y0);
  const p = Math.max(0, Math.min(1, progress));
  const cut = Math.round(H - (H - top) * p);
  // stakes + string marking the footprint
  const fy0 = H - fpH;
  const rope = '#c8b48a';
  out.hl(1, W - 2, fy0 + 1, rope); out.hl(1, W - 2, H - 2, rope); out.vl(1, fy0 + 1, H - 2, rope); out.vl(W - 2, fy0 + 1, H - 2, rope);
  for (const [x, y] of [[0, fy0], [W - 2, fy0], [0, H - 3], [W - 2, H - 3]]) { out.r(x, y, 2, 3, WOOD.base); out.p(x, y, WOOD.hi); }
  // faint blueprint of the unbuilt part: its silhouette edge only
  const isEdge = (x: number, y: number) => (full.g(x, y) >>> 24) !== 0 && (
    (full.g(x - 1, y) >>> 24) === 0 || (full.g(x + 1, y) >>> 24) === 0 || (full.g(x, y - 1) >>> 24) === 0 || (full.g(x, y + 1) >>> 24) === 0);
  for (let y = top; y < cut; y++) for (let x = 0; x < W; x++) if (isEdge(x, y) && ((x + y) & 1) === 0) out.pa(x, y, '#f4ecd8', 0.45);
  // built part, from the bottom up
  for (let y = cut; y < H; y++) for (let x = 0; x < W; x++) {
    const v = full.g(x, y);
    if (v >>> 24) out.d[y * W + x] = v;
  }
  // fresh timber line on the building edge
  if (p > 0 && p < 1) for (let x = 0; x < W; x++) if (full.g(x, cut) >>> 24) out.p(x, cut, '#d8b47a');
  // scaffold: poles up to the work level, a plank to stand on just below it
  const work = Math.max(top + 1, cut - 4);
  const poles = W >= 48 ? [1, W - 3] : W >= 32 ? [1, W - 3] : [0, W - 2];
  if (H - work > 6) {
    for (const x of poles) { out.vl(x, work, H - 1, WOOD.base); out.vl(x + 1, work, H - 1, WOOD.sh); out.p(x, work, WOOD.hi); out.p(x + 1, work, WOOD.hi); }
    const plank = Math.min(H - 4, cut + 2);
    out.hl(poles[0], poles[1] + 1, plank, WOOD.hi); out.hl(poles[0], poles[1] + 1, plank + 1, WOOD.sh);
    if (H - plank > 10) out.line(poles[0] + 1, H - 2, poles[1], plank + 2, WOOD_DARK.base);
  }
  // material pile: logs + stones in the corner
  const px = W - 9, py = H - 5;
  out.r(px, py, 7, 2, BARK.base); out.hl(px, px + 6, py, BARK.hi); out.p(px, py, WOOD.hi); out.p(px, py + 1, WOOD.base);
  out.r(px + 1, py - 2, 5, 2, BARK.base); out.hl(px + 1, px + 5, py - 2, BARK.hi); out.p(px + 1, py - 2, WOOD.hi);
  out.r(px - 3, py + 1, 3, 2, STONE.base); out.p(px - 3, py + 1, STONE.hi); out.p(px - 1, py + 2, STONE.sh);
  // a little group flag on the scaffold
  if (color) {
    const A = accent(color);
    const fy = Math.max(0, work - 4);
    out.vl(poles[0], fy, work, WOOD_DARK.base);
    out.r(poles[0] + 1, fy, 4, 3, A.base); out.hl(poles[0] + 1, poles[0] + 4, fy, A.hi); out.p(poles[0] + 4, fy + 2, A.sh);
  }
  return out;
}

// ------------------------------------------------------------------ entry

const PAINT: Record<string, (s: Spr, W: number, H: number, o: StructureArtOptions) => void> = {
  campfire, tent, shelter, house, storage_chest: chest, storehouse, farm_plot: farmPlot, workshop, well,
  fence, wall, gate, watchtower, medical_tent: medicalTent, meeting_area: meetingArea, grave, banner,
  furnace, advanced_workshop: advancedWorkshop, engineering_bench: engineeringBench, rain_collector: rainCollector,
  spike_trap: spikeTrap, auto_turret: autoTurret, recycler,
};

const NO_SHADOW = new Set(['farm_plot', 'meeting_area', 'campfire', 'grave', 'spike_trap']);

export function drawStructure(type: string, w: number, h: number, o: StructureArtOptions): HTMLCanvasElement {
  const tw = Math.max(1, Math.round(w) || 1), th = Math.max(1, Math.round(h) || 1);
  const W = tw * TILE, fpH = th * TILE;
  const H = fpH + (EXTRA[type] ?? 8);
  const paint = PAINT[type];
  const art = new Spr(W, H);
  if (paint) paint(art, W, H, o);
  else {
    // unknown type: a generic crate-like block
    stoneBlocks(art, 1, H - fpH + 2, W - 2, fpH - 3, WOOD, 3, 4, 8);
  }
  const flat = type === 'farm_plot' || type === 'meeting_area' || type === 'spike_trap';
  // spike traps stay unoutlined so they blend into the ground
  if (!flat) art.outline(0.8);
  else if (type !== 'spike_trap') art.outline(0.55);
  let body = art;
  if (!o.complete) {
    body = construction(art, W, H, fpH, o.progress, o.color);
    body.outline(0.8);
  }
  const outS = new Spr(W, H);
  if (!NO_SHADOW.has(type) && !flat) shadow(outS, W / 2 + 1, H - 1.5, W / 2 - 1, 2.2, 0.24);
  outS.blit(body, 0, 0);
  return outS.toCanvas();
}

