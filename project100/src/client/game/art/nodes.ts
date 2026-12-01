/**
 * Resource nodes (trees, bushes, rocks, ...). Anchored bottom-centre; width 16 or 32.
 */
import { Spr, shadow, hash, rng, mix } from './px';
import { BARK, WOOD, STONE, RUST, METAL, type Ramp3 } from './palette';

type State = 'full' | 'partial' | 'empty';

const LEAVES: string[][] = [
  ['#284724', '#365e2a', '#467634', '#5a8e3e', '#73a84a', '#93c05c'],
  ['#243f28', '#2f5432', '#3d6a3a', '#4e8244', '#66994f', '#82ae5e'],
  ['#344c22', '#465f28', '#5b7a2e', '#749536', '#8eac42', '#acc256'],
  ['#203a2a', '#2a4c32', '#365f3a', '#447244', '#55864e', '#6c9a5a'],
];
const PINES: string[][] = [
  ['#16302a', '#1e3e32', '#28503a', '#336244', '#43764e', '#58895a'],
  ['#142c2c', '#1a3a38', '#234c44', '#2e5e4e', '#3d725a', '#518466'],
  ['#1e3424', '#28442c', '#335636', '#406a40', '#52804a', '#68955a'],
  ['#1a3028', '#213e30', '#2b4f38', '#376242', '#47764c', '#5c8a58'],
];

/** One shaded foliage clump, lit from the top-left, with a leafy dither texture. */
function clump(s: Spr, cx: number, cy: number, r: number, ramp: string[], seed: number, rim = true) {
  for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) {
    for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
      const dx = x - cx, dy = y - cy;
      const rr = Math.hypot(dx, dy);
      // slightly bumpy edge
      const edgeR = r + (hash(Math.round(Math.atan2(dy, dx) * 3), seed, 9) - 0.5) * 1.4;
      if (rr > edgeR) continue;
      const d = (dx * 0.75 + dy) / (r * 1.25);
      let i = d < -0.62 ? 5 : d < -0.22 ? 4 : d < 0.22 ? 3 : d < 0.6 ? 2 : 1;
      const h = hash(x, y, seed);
      if (i === 3 && ((x * 3 + y * 5 + seed) % 7) === 0) i--;
      if (i === 4 && ((x * 5 + y * 3 + seed) % 9) === 0) i++;
      if (h > 0.9 && i < 5 && d < 0.3) i++;
      if (rim && rr > edgeR - 1.2 && d > 0.15) i = Math.max(0, i - 1);
      s.p(x, y, ramp[Math.max(0, Math.min(5, i))]);
    }
  }
}

function trunk(s: Spr, x0: number, w: number, y0: number, y1: number, B: Ramp3) {
  for (let y = y0; y <= y1; y++) {
    s.hl(x0, x0 + w - 1, y, B.base);
    s.p(x0, y, B.hi);
    s.p(x0 + w - 1, y, B.sh);
    if (w > 3 && (y * 7) % 5 === 0) s.p(x0 + 1 + (y % 2), y, B.sh);
  }
  // root flare
  s.hl(x0 - 1, x0 + w, y1, B.base); s.p(x0 - 1, y1, B.hi); s.p(x0 + w, y1, B.sh);
  s.p(x0 - 2, y1, B.sh); s.p(x0 + w + 1, y1, B.deep);
}

function finish(s: Spr, sh: [number, number, number, number] | null, outline = 0.8): HTMLCanvasElement {
  s.outline(outline);
  if (!sh) return s.toCanvas();
  const o = new Spr(s.w, s.h);
  shadow(o, sh[0], sh[1], sh[2], sh[3]);
  o.blit(s, 0, 0);
  return o.toCanvas();
}

function stump(big: boolean, v: number): HTMLCanvasElement {
  const s = new Spr(32, 16);
  const cx = 16, w = big ? 6 : 4, x0 = cx - w / 2;
  trunk(s, x0, w, 9, 13, BARK);
  // cut face with rings
  s.ell(cx - 0.5, 8.5, w / 2 + 0.5, 1.6, WOOD.hi);
  s.hl(x0, x0 + w - 1, 8, WOOD.base); s.p(cx - 1, 8, WOOD.sh); s.p(cx, 8, WOOD.sh);
  s.hl(x0, x0 + w - 1, 10, BARK.sh);
  // chips
  const r = rng(v + 5);
  for (let i = 0; i < 4; i++) s.p(Math.floor(9 + r() * 14), 13 + Math.floor(r() * 2), i % 2 ? WOOD.hi : WOOD.base);
  return finish(s, [cx - 0.5, 13.5, w / 2 + 3, 1.6]);
}

function tree(state: State, v: number): HTMLCanvasElement {
  if (state === 'empty') return stump(true, v);
  const s = new Spr(32, 40);
  const ramp = LEAVES[v & 3];
  const sc = [1, 0.92, 1.04, 0.96][v & 3] * (state === 'partial' ? 0.94 : 1);
  trunk(s, 14, 4, 26, 37, BARK);
  // canopy shadow on the upper trunk (the canopy is painted over the top of it)
  s.hl(14, 17, 30, BARK.deep); s.hl(14, 17, 31, BARK.deep); s.hl(15, 17, 32, BARK.sh);
  if (state === 'partial') { s.r(15, 31, 3, 2, WOOD.hi); s.p(17, 33, WOOD.base); s.p(15, 30, WOOD.sh); }
  const C: [number, number, number][] = [
    [0, -11, 7], [-7, -6, 6.5], [7, -6, 6.5],
    [-10, 1, 6], [10, 1, 6], [0, -3, 8.5],
    [-6, 6, 6], [6, 6, 6], [0, 6, 6.5],
  ];
  const cx = 16, cy = 19.5;
  C.forEach(([dx, dy, r], i) => clump(s, cx + dx * sc, cy + dy * sc, r * sc, ramp, v * 31 + i));
  // dapple highlights on the upper clumps
  const rr = rng(v * 7 + 1);
  for (let i = 0; i < 7; i++) {
    const x = Math.round(cx - 8 + rr() * 12), y = Math.round(cy - 13 * sc + rr() * 10);
    if (s.has(x, y) && s.has(x + 1, y)) { s.p(x, y, ramp[5]); s.p(x + 1, y, ramp[5]); s.p(x, y + 1, ramp[4]); }
  }
  // fruit/blossom accents on some variants
  if ((v & 3) === 2) for (let i = 0; i < 5; i++) {
    const x = Math.round(cx - 9 + rr() * 18), y = Math.round(cy - 8 + rr() * 14);
    if (s.has(x, y)) s.p(x, y, '#e8d27a');
  }
  return finish(s, [16, 37.5, 10, 2.4]);
}

function pine(state: State, v: number): HTMLCanvasElement {
  if (state === 'empty') return stump(false, v + 3);
  const s = new Spr(32, 44);
  const ramp = PINES[v & 3];
  const sc = [1, 0.94, 1.05, 0.97][v & 3] * (state === 'partial' ? 0.94 : 1);
  trunk(s, 15, 3, 34, 41, BARK);
  if (state === 'partial') { s.r(15, 37, 2, 2, WOOD.hi); s.p(15, 36, WOOD.sh); }
  const tiers = 5;
  const cx = 16;
  for (let k = 0; k < tiers; k++) {
    const top = Math.round(2 + (k * 6.2) * sc + (1 - sc) * 14);
    const bot = Math.round(top + 10 * sc);
    const wB = (3.6 + k * 2.6) * sc;
    for (let y = top; y <= bot; y++) {
      const t = (y - top) / (bot - top);
      const half = Math.max(0.6, wB * (0.25 + 0.75 * t));
      const x0 = Math.round(cx - 0.5 - half), x1 = Math.round(cx - 0.5 + half);
      for (let x = x0; x <= x1; x++) {
        // jagged drooping tips along the bottom edge
        if (y === bot && ((x + k) % 3) !== 0) continue;
        if (y === bot - 1 && (x === x0 || x === x1) && ((x + k) % 2) === 0) continue;
        const rel = (x - (cx - 0.5)) / (half + 0.01);
        let i = rel < -0.55 ? 4 : rel < -0.1 ? 3 : rel < 0.45 ? 2 : 1;
        if (t > 0.78) i--;
        if (t < 0.25 && rel < 0.2) i++;
        if (((x * 2 + y * 3 + k) % 5) === 0 && i > 0) i--;
        if (hash(x, y, v + 11) > 0.93) i++;
        s.p(x, y, ramp[Math.max(0, Math.min(5, i))]);
      }
    }
  }
  // tip highlight
  s.p(cx - 1, Math.round(2 + (1 - sc) * 14), ramp[5]);
  return finish(s, [16, 41.5, 8, 2]);
}

function bush(state: State, v: number): HTMLCanvasElement {
  const s = new Spr(16, 16);
  const ramp = LEAVES[(v + 1) & 3].map((c, i) => (i === 0 ? c : mix(c, '#3a6a3a', 0.15)));
  const C: [number, number, number][] = [[8, 6.5, 4], [4.5, 9, 3.6], [11.5, 9, 3.6], [8, 10, 4.2]];
  C.forEach(([x, y, r], i) => clump(s, x - 0.5, y, r, ramp, v * 13 + i));
  const n = state === 'full' ? 7 : state === 'partial' ? 3 : 0;
  const r = rng(v * 17 + 3);
  const spots: [number, number][] = [];
  for (let i = 0; i < 40 && spots.length < n; i++) {
    const x = 2 + Math.floor(r() * 11), y = 4 + Math.floor(r() * 8);
    if (!s.has(x, y) || !s.has(x + 1, y + 1) || spots.some(([a, b]) => Math.abs(a - x) < 3 && Math.abs(b - y) < 3)) continue;
    spots.push([x, y]);
  }
  for (const [x, y] of spots) {
    s.p(x, y, '#d84a4a'); s.p(x + 1, y, '#b02e3a'); s.p(x, y + 1, '#b02e3a'); s.p(x + 1, y + 1, '#7a1a2a');
    s.p(x, y, '#ff9a8a');
  }
  if (state === 'empty') { s.p(6, 3, BARK.sh); s.p(9, 2, BARK.sh); s.p(9, 3, BARK.base); }
  return finish(s, [7.5, 14, 6.5, 1.6]);
}

function herb(state: State, v: number): HTMLCanvasElement {
  const s = new Spr(16, 16);
  const G = ['#2e5a2a', '#3f7434', '#55903e', '#72aa50', '#94c266'];
  const flower = ['#c9a2e6', '#f2efe4', '#e8d05a', '#e89ab0'][v & 3];
  const leaf = (x: number, y: number, dir: number, len: number) => {
    for (let i = 0; i < len; i++) {
      const xx = x + dir * i, yy = y - Math.floor(i * 0.6);
      s.p(xx, yy, G[3]); s.p(xx, yy + 1, G[1]);
      if (i === 1) s.p(xx, yy - 1, G[4]);
    }
  };
  const tall = state === 'empty' ? 0 : 1;
  // stems
  if (tall) { s.vl(7, 5, 13, G[1]); s.vl(5, 7, 13, G[1]); s.vl(10, 6, 13, G[1]); }
  leaf(7, 12, -1, 4); leaf(8, 12, 1, 4); leaf(6, 10, -1, 3); leaf(9, 10, 1, 3);
  if (tall) { leaf(7, 8, -1, 2); leaf(8, 8, 1, 3); }
  s.hl(5, 10, 13, G[0]); s.hl(6, 9, 12, G[2]);
  if (state !== 'empty') {
    const fl: [number, number][] = state === 'full' ? [[7, 4], [5, 6], [10, 5], [12, 8]] : [[7, 4], [10, 5]];
    for (const [x, y] of fl) { s.p(x, y, flower); s.p(x - 1, y, mix(flower, '#000', 0.25)); s.p(x + 1, y, mix(flower, '#000', 0.25)); s.p(x, y - 1, flower); s.p(x, y + 1, '#e8d05a'); }
  }
  return finish(s, [7.5, 14, 5, 1.3]);
}

function boulder(s: Spr, cx: number, base: number, rx: number, ry: number, R: Ramp3, seed: number) {
  const cy = base - ry;
  for (let y = Math.floor(cy - ry - 2); y <= base; y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
    const dx = (x - cx) / rx, dy = (y - cy) / (y < cy ? ry * 1.15 : ry);
    const bump = (hash(Math.round(Math.atan2(dy, dx) * 2.5), seed, 4) - 0.5) * 0.22;
    if (dx * dx + dy * dy > 1 + bump) continue;
    const d = dx * 0.6 + dy * 0.9;
    let c = d < -0.75 ? R.hi : d < -0.1 ? mix(R.base, R.hi, 0.35) : d < 0.45 ? R.base : d < 0.85 ? R.sh : R.deep;
    if (y >= base - 1) c = R.deep;
    if (hash(x, y, seed) > 0.92) c = mix(c, R.deep, 0.35);
    s.p(x, y, c);
  }
  // facets / crack
  const r = rng(seed);
  let x = Math.round(cx - 1 + r() * 3), y = Math.round(cy - ry * 0.5);
  for (let i = 0; i < Math.round(ry * 1.2); i++) { if (s.has(x, y)) s.p(x, y, R.deep); if (s.has(x - 1, y)) s.p(x - 1, y, R.hi); y++; x += r() < 0.5 ? 1 : 0; }
}

type RockKind = 'rock' | 'ore' | 'sulfur_ore' | 'hq_ore';

/** Brownish grey host rock for metal ore. */
const ORE_STONE: Ramp3 = { hi: '#aca49a', base: '#7f776e', sh: '#5a544f', deep: '#3a3634' };
/** Warm, slightly yellowish rock for sulfur. */
const SULFUR_STONE: Ramp3 = { hi: '#b4aa92', base: '#887d64', sh: '#605744', deep: '#3e382c' };
/** Dark blue-black rock for high-grade ore. */
const HQ_STONE: Ramp3 = { hi: '#6c6e7c', base: '#464853', sh: '#30313a', deep: '#1d1e25' };
const SULFUR = { hi: '#fff8a8', base: '#f2d838', sh: '#c4a016', deep: '#8a6c0c' };
const VEIN = { white: '#f4feff', hi: '#bff0fa', base: '#7ccce4', sh: '#4a92b4' };

const HOST: Record<RockKind, Ramp3> = { rock: STONE, ore: ORE_STONE, sulfur_ore: SULFUR_STONE, hq_ore: HQ_STONE };

/** Little crystal cluster (sulfur) with its base at (x, y). */
function crystal(s: Spr, x: number, y: number, h: number) {
  for (let k = 0; k < h; k++) { s.p(x, y - k, k === h - 1 ? SULFUR.hi : SULFUR.base); s.p(x + 1, y - k, k === h - 1 ? SULFUR.base : SULFUR.sh); }
  s.p(x - 1, y, SULFUR.base); s.p(x + 2, y, SULFUR.deep); s.p(x - 1, y - 1, SULFUR.hi);
}

function rock(state: State, v: number, kind: RockKind): HTMLCanvasElement {
  const s = new Spr(16, 16);
  const R = HOST[kind];
  const r = rng(v * 23 + 5 + kind.length);
  if (state === 'empty') {
    const rr = rng(v + 40);
    for (let i = 0; i < 4; i++) {
      const x = 3 + Math.floor(rr() * 9), y = 10 + Math.floor(rr() * 4);
      s.r(x, y, 2, 2, R.base); s.p(x, y, R.hi); s.p(x + 1, y + 1, R.sh);
      if (i === 0 && kind === 'ore') { s.p(x + 1, y, RUST.hi); s.p(x, y + 1, RUST.base); }
      if (i === 0 && kind === 'sulfur_ore') { s.p(x + 1, y, SULFUR.base); s.p(x, y + 1, SULFUR.sh); }
      if (i === 0 && kind === 'hq_ore') { s.p(x + 1, y, VEIN.hi); s.p(x, y + 1, VEIN.sh); }
    }
    return finish(s, null);
  }
  const big = state === 'full';
  const rx = (big ? 6.4 : 4.8) + (v & 1) * 0.4, ry = (big ? 5.2 : 3.6) + ((v >> 1) & 1) * 0.5;
  boulder(s, 7.5, 14, rx, ry, R, v * 19 + (kind === 'rock' ? 0 : kind.length));
  if (big && (v & 1)) boulder(s, 12, 14.5, 2.8, 2.1, R, v + 99);
  if (big && !(v & 1)) boulder(s, 2.5, 14.5, 2.2, 1.6, R, v + 98);
  const top = Math.round(14 - ry * 2);
  if (kind === 'ore') {
    // rusty-orange iron flecks and streaks
    for (let i = 0; i < (big ? 6 : 3); i++) {
      let x = Math.round(3 + r() * 9), y = Math.round(top + 2 + r() * (ry * 1.6));
      const len = 1 + Math.floor(r() * 3);
      for (let j = 0; j < len; j++) {
        if (s.has(x, y) && s.has(x, y + 1)) { s.p(x, y, j === 0 ? RUST.hi : RUST.base); s.p(x, y + 1, RUST.sh); }
        x += 1; y += r() < 0.4 ? 1 : 0;
      }
    }
    for (let i = 0; i < (big ? 5 : 3); i++) {
      const x = Math.round(3 + r() * 10), y = Math.round(top + 2 + r() * ry * 1.5);
      if (s.has(x, y)) s.p(x, y, '#e8a058');
    }
  } else if (kind === 'sulfur_ore') {
    // yellow crystal deposits poking out of the rock
    const spots: [number, number][] = [];
    for (let i = 0; i < 40 && spots.length < (big ? 4 : 2); i++) {
      const x = Math.round(3 + r() * 9), y = Math.round(top + 3 + r() * ry * 1.4);
      if (!s.has(x - 1, y) || !s.has(x + 2, y) || !s.has(x, y + 1) || spots.some(([a, b]) => Math.abs(a - x) < 3 && Math.abs(b - y) < 3)) continue;
      spots.push([x, y]);
    }
    spots.forEach(([x, y], i) => crystal(s, x, y, 2 + ((i + v) % 2)));
    for (let i = 0; i < (big ? 6 : 3); i++) {
      const x = Math.round(3 + r() * 10), y = Math.round(top + 2 + r() * ry * 1.6);
      if (s.has(x, y)) s.p(x, y, SULFUR.sh);
    }
  } else if (kind === 'hq_ore') {
    // bright silver / cyan veins zig-zagging through dark rock, with glints
    for (let i = 0; i < (big ? 3 : 2); i++) {
      let x = Math.round(2 + r() * 4), y = Math.round(top + 2 + r() * ry * 1.4);
      const len = big ? 7 + Math.floor(r() * 4) : 5;
      for (let j = 0; j < len; j++) {
        if (s.has(x, y)) s.p(x, y, j % 3 === 1 ? VEIN.hi : VEIN.base);
        if (s.has(x, y + 1) && j % 2 === 0) s.p(x, y + 1, VEIN.sh);
        x += 1; y += r() < 0.5 ? (r() < 0.5 ? -1 : 1) : 0;
      }
    }
    for (let i = 0; i < (big ? 3 : 2); i++) {
      const x = Math.round(3 + r() * 9), y = Math.round(top + 2 + r() * ry * 1.3);
      if (s.has(x, y) && s.has(x + 1, y) && s.has(x - 1, y)) { s.p(x, y, VEIN.white); s.p(x - 1, y, VEIN.hi); s.p(x + 1, y, VEIN.hi); s.p(x, y - 1, VEIN.hi); }
    }
  } else if ((v & 3) === 3) {
    // moss cap
    for (let x = 3; x < 12; x++) for (let y = 4; y < 9; y++) if (s.has(x, y) && !s.has(x, y - 2) && hash(x, y, v) < 0.8) s.p(x, y, hash(x, y, 3) < 0.5 ? '#6a8a3e' : '#57773a');
  }
  return finish(s, [7.5, 14.5, rx + 1, 1.5]);
}

function wheat(state: State, v: number): HTMLCanvasElement {
  const s = new Spr(16, 20);
  const G = { stalk: '#b8943e', stalkS: '#8a6a2e', head: '#e2bc5a', headH: '#f8e09a', headS: '#a8822e', leaf: '#8a8a3e', leafS: '#66682e' };
  const r = rng(v * 11 + 2);
  if (state === 'empty') {
    for (let i = 0; i < 7; i++) { const x = 2 + i * 2 - (i & 1); s.vl(x, 16, 18, G.stalkS); s.p(x, 16, G.stalk); }
    return finish(s, null);
  }
  const n = state === 'full' ? 7 : 4;
  const xs: number[] = [];
  for (let i = 0; i < n; i++) xs.push(2 + Math.round(i * (11 / (n - 1)) + (r() - 0.5)));
  // back stalks first (taller, darker), front stalks last
  const order = xs.map((x, i) => ({ x, back: i % 2 === 1 })).sort((a, b) => Number(b.back) - Number(a.back));
  for (const { x: x0, back } of order) {
    const topY = (back ? 2 : 5) + Math.floor(r() * 3) + (Math.abs(x0 - 7.5) > 4.5 ? 2 : 0);
    const lean = x0 < 6 ? -1 : x0 > 9 ? 1 : 0;
    const st = back ? G.stalkS : G.stalk;
    for (let y = topY + 5; y <= 18; y++) s.p(x0 + (y < topY + 8 ? lean : 0), y, y > 15 ? G.stalkS : st);
    const hx = x0 + lean;
    // ear of wheat: centre column with alternating side grains
    for (let y = topY; y < topY + 5; y++) {
      s.p(hx, y, back ? G.headS : (y & 1 ? G.head : G.headH));
      if ((y - topY) % 2 === 0) { s.p(hx - 1, y + 1, back ? G.headS : G.head); s.p(hx + 1, y + 1, G.headS); }
    }
    s.p(hx, topY - 1, G.headH); s.p(hx, topY - 2, G.stalk);
  }
  s.p(5, 14, G.leaf); s.p(4, 13, G.leaf); s.p(3, 12, G.leafS); s.p(10, 14, G.leaf); s.p(11, 13, G.leaf); s.p(12, 12, G.leafS);
  return finish(s, [7.5, 18.3, 6, 1.3]);
}

function scrap(state: State, v: number): HTMLCanvasElement {
  const s = new Spr(16, 16);
  if (state === 'empty') {
    s.r(4, 13, 3, 1, RUST.base); s.p(4, 13, RUST.hi); s.r(9, 12, 3, 2, METAL.sh); s.p(9, 12, METAL.base);
    return finish(s, null);
  }
  const big = state === 'full';
  const top = big ? 3 : 7;
  // mound of rusty junk
  for (let y = top; y <= 14; y++) {
    const t = (y - top) / (14 - top);
    const half = 2.5 + t * (big ? 5 : 3.5);
    for (let x = Math.round(7.5 - half); x <= Math.round(7.5 + half); x++) {
      const h = hash(x, y, v + 3);
      let c = h < 0.33 ? RUST.base : h < 0.55 ? RUST.sh : h < 0.75 ? METAL.sh : h < 0.9 ? METAL.base : RUST.hi;
      if (x > 7.5 + half - 1.5 || y === 14) c = mix(c, '#1c1330', 0.35);
      s.p(x, y, c);
    }
  }
  // sheet of corrugated metal leaning on the pile
  for (let i = 0; i < 6; i++) { s.p(3 + i, top + 4 - Math.floor(i / 2), METAL.hi); s.p(3 + i, top + 5 - Math.floor(i / 2), i % 2 ? METAL.base : METAL.sh); }
  // tyre
  if (big) {
    s.ell(11.5, 11.5, 2.5, 2.2, '#2a2628'); s.ell(11.5, 11.5, 1, 0.8, '#5a5250'); s.p(10, 10, '#4a4446');
  }
  // pipe
  s.hl(2, 6, 12, METAL.base); s.hl(2, 6, 13, METAL.deep); s.p(2, 12, METAL.hi);
  // rusty barrel lid / plate
  s.r(7, top + 1, 3, 2, RUST.hi); s.p(9, top + 2, RUST.sh);
  return finish(s, [7.5, 14.5, 7, 1.5]);
}

export function drawNode(kind: string, state: 'full' | 'partial' | 'empty', variant: number): HTMLCanvasElement {
  const v = ((Math.floor(variant) % 4) + 4) % 4;
  switch (kind) {
    case 'tree': return tree(state, v);
    case 'pine': return pine(state, v);
    case 'berry_bush': return bush(state, v);
    case 'herb': return herb(state, v);
    case 'rock': return rock(state, v, 'rock');
    case 'ore': return rock(state, v, 'ore');
    case 'sulfur_ore': return rock(state, v, 'sulfur_ore');
    case 'hq_ore': return rock(state, v, 'hq_ore');
    case 'wild_wheat': return wheat(state, v);
    case 'scrap_heap': return scrap(state, v);
    default: return rock(state, v, 'rock');
  }
}
