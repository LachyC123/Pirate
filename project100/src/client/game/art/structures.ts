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
};

const NO_SHADOW = new Set(['farm_plot', 'meeting_area', 'campfire', 'grave']);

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
  const flat = type === 'farm_plot' || type === 'meeting_area';
  if (!flat) art.outline(0.8);
  else art.outline(0.55);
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

