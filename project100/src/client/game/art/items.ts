/**
 * Item icons (16x16, outlined), held-item sprites (16x16 pointing up-right, grip near the
 * lower-left so the renderer can centre it on the hand) and container props.
 */
import { Spr, mix, lt } from './px';
import { WOOD, WOOD_DARK, METAL, RUST, STONE, GOLD, CLOTH, BARK, type Ramp3 } from './palette';
import { LEATHER, BLADE, DARKMETAL, shaft, GEAR_HELD, GEAR_ICONS, LONG_HELD } from './gear';
import { GEAR2_HELD, LONG_HELD2 } from './gear2';
import { ICONS2 } from './icons2';

// ------------------------------------------------------------------ tools & weapons

function hammer(s: Spr) {
  shaft(s, 3, 14, 8, WOOD);
  // compact claw-hammer head, square to the shaft
  s.r(9, 2, 5, 4, METAL.base);
  s.hl(9, 13, 2, METAL.hi); s.vl(9, 2, 5, METAL.hi); s.hl(10, 13, 5, METAL.sh); s.vl(13, 3, 5, METAL.sh);
  s.p(14, 3, METAL.base); s.p(14, 4, METAL.sh); s.p(15, 4, METAL.sh); // striking face
  s.p(8, 2, METAL.sh); s.p(7, 1, METAL.base); s.p(8, 1, METAL.hi); // claw
  s.p(10, 6, WOOD.sh);
}

function knife(s: Spr) {
  shaft(s, 3, 13, 3, WOOD_DARK);
  s.p(5, 10, METAL.sh); s.p(6, 11, METAL.sh); s.p(6, 9, METAL.hi); s.p(7, 10, METAL.base);
  for (let i = 0; i < 6; i++) { s.p(7 + i, 9 - i, BLADE.hi); s.p(8 + i, 9 - i, BLADE.base); s.p(8 + i, 10 - i, BLADE.sh); }
  s.p(13, 3, BLADE.hi); s.p(14, 3, BLADE.sh);
}

function club(s: Spr) {
  shaft(s, 2, 14, 4, WOOD);
  for (let i = 0; i < 6; i++) {
    const w = 2 + Math.floor(i / 2);
    for (let j = 0; j < w; j++) {
      const c = j === 0 ? WOOD.hi : j === w - 1 ? WOOD.sh : WOOD.base;
      s.p(6 + i + j, 10 - i, c);
      s.p(6 + i, 10 - i + j, j === 0 ? WOOD.hi : c);
    }
  }
  s.p(9, 7, WOOD.deep); s.p(11, 5, WOOD.deep); s.p(10, 9, WOOD.deep);
  s.p(12, 2, WOOD.hi); s.p(13, 2, WOOD.base); s.p(14, 3, WOOD.sh);
}

function spear(s: Spr) {
  shaft(s, 0, 15, 11, WOOD);
  s.p(10, 5, LEATHER.base); s.p(11, 5, LEATHER.sh); s.p(10, 4, LEATHER.hi);
  // leaf-shaped head
  s.p(12, 3, BLADE.base); s.p(13, 3, BLADE.sh); s.p(12, 2, BLADE.hi); s.p(13, 2, BLADE.base); s.p(14, 2, BLADE.sh);
  s.p(13, 1, BLADE.hi); s.p(14, 1, BLADE.base); s.p(15, 0, BLADE.hi); s.p(11, 3, BLADE.hi); s.p(14, 3, BLADE.deep);
}

function sword(s: Spr) {
  // grip + pommel
  s.p(2, 14, GOLD.base); s.p(3, 13, LEATHER.base); s.p(4, 12, LEATHER.hi); s.p(4, 13, LEATHER.sh); s.p(3, 14, LEATHER.sh);
  // cross-guard
  s.p(3, 10, GOLD.hi); s.p(4, 11, GOLD.base); s.p(5, 12, GOLD.base); s.p(6, 13, GOLD.sh); s.p(5, 11, GOLD.sh);
  // blade
  for (let i = 0; i < 9; i++) { s.p(5 + i, 10 - i, BLADE.hi); s.p(6 + i, 10 - i, BLADE.base); s.p(6 + i, 11 - i, BLADE.sh); }
  s.p(14, 1, BLADE.hi); s.p(15, 1, BLADE.sh);
}

function bow(s: Spr) {
  // limb: quadratic curve from (14,1) to (1,14) bulging to the upper-left
  const A = [14, 1], B = [1, 14], Cc = [2, 2];
  let px = -1, py = -1;
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const x = Math.round((1 - t) * (1 - t) * A[0] + 2 * (1 - t) * t * Cc[0] + t * t * B[0]);
    const y = Math.round((1 - t) * (1 - t) * A[1] + 2 * (1 - t) * t * Cc[1] + t * t * B[1]);
    if (x === px && y === py) continue;
    s.p(x, y, WOOD.base); s.p(x + 1, y + 1, WOOD.sh); s.p(x - 1, y, WOOD.hi);
    px = x; py = y;
  }
  // string
  s.line(14, 2, 2, 14, '#e8e0cc');
  // grip wrap at the middle of the limb
  s.p(5, 6, LEATHER.base); s.p(6, 5, LEATHER.base); s.p(5, 5, LEATHER.hi); s.p(6, 6, LEATHER.sh);
  s.p(14, 1, WOOD_DARK.sh); s.p(1, 14, WOOD_DARK.sh);
}

function pistol(s: Spr) {
  // slide + barrel pointing right
  s.r(3, 5, 11, 3, DARKMETAL.base); s.hl(3, 13, 5, DARKMETAL.hi); s.hl(3, 13, 7, DARKMETAL.sh);
  s.p(14, 6, DARKMETAL.sh); s.p(13, 6, DARKMETAL.deep);
  for (let x = 5; x < 9; x += 2) s.p(x, 6, DARKMETAL.deep);
  s.p(12, 4, DARKMETAL.base); s.p(4, 4, DARKMETAL.base);
  // frame + grip
  s.r(4, 8, 6, 1, DARKMETAL.sh);
  s.r(3, 8, 3, 6, LEATHER.sh); s.vl(3, 8, 13, LEATHER.base); s.p(4, 10, LEATHER.deep); s.p(4, 12, LEATHER.deep); s.hl(3, 5, 13, DARKMETAL.sh);
  // trigger guard
  s.p(7, 9, DARKMETAL.base); s.p(8, 10, DARKMETAL.base); s.p(7, 10, DARKMETAL.deep); s.p(6, 9, DARKMETAL.hi);
}

function fishingRod(s: Spr) {
  for (let i = 0; i < 13; i++) { s.p(1 + i, 14 - i, i < 4 ? WOOD_DARK.base : WOOD.base); if (i < 5) s.p(2 + i, 14 - i, WOOD_DARK.sh); }
  s.p(14, 1, WOOD.hi);
  // reel
  s.r(3, 10, 2, 2, METAL.base); s.p(3, 10, METAL.hi); s.p(5, 11, METAL.sh);
  // line + bobber
  s.vl(14, 2, 9, '#d8e0e4'); s.p(14, 10, '#e04a3a'); s.p(14, 11, '#f4f0e6'); s.p(13, 10, '#e04a3a');
}

function hoe(s: Spr) {
  shaft(s, 2, 14, 10, WOOD);
  s.p(12, 3, METAL.sh); s.p(13, 3, METAL.base);
  s.r(12, 4, 3, 1, METAL.base); s.r(12, 5, 4, 2, BLADE.base); s.hl(12, 15, 5, BLADE.hi); s.hl(12, 15, 7, BLADE.sh);
}

// 'axe' / 'pickaxe' are the stone tools; metal_axe / metal_pickaxe the forged ones (gear.ts).
export const HELD: Record<string, (s: Spr, held?: boolean) => void> = {
  hammer, knife, club, spear, sword, bow, pistol, fishing_rod: fishingRod, hoe,
  ...GEAR_HELD,
  ...GEAR2_HELD,
};
for (const id of LONG_HELD2) LONG_HELD.add(id);

/**
 * Held sprite. 16x16, or 20x20 for long guns (same centre-to-grip offset: the renderer centres the
 * canvas on the hand, so both sizes line up).
 */
export function drawHeldItem(item: string): HTMLCanvasElement | null {
  const f = HELD[item];
  if (!f) return null;
  const big = LONG_HELD.has(item);
  const s = new Spr(big ? 20 : 16, big ? 20 : 16);
  if (big) { s.ox = 2; s.oy = 2; }
  f(s, true);
  return s.outline(0.8).toCanvas();
}

// ------------------------------------------------------------------ icons

function circleish(s: Spr, cx: number, cy: number, r: number, R: Ramp3) {
  s.ell(cx, cy, r, r, R.base);
  s.p(Math.round(cx - r * 0.4), Math.round(cy - r * 0.4), R.hi);
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
    if (!Spr.inEll(x, y, cx, cy, r, r)) continue;
    if ((x - cx) + (y - cy) > r * 0.75) s.p(x, y, R.sh);
  }
}

export const ICONS: Record<string, (s: Spr) => void> = {
  ...GEAR_ICONS,
  ...ICONS2,
  berries(s) {
    s.p(7, 2, '#4a7a34'); s.p(8, 3, '#4a7a34'); s.hl(9, 11, 2, '#6aa048'); s.hl(10, 12, 3, '#4a7a34');
    const R: Ramp3 = { hi: '#ff9a9a', base: '#cc3344', sh: '#8a1e30', deep: '#5a1020' };
    const B: Ramp3 = { hi: '#a8b8f0', base: '#4a5aa8', sh: '#2e3a78', deep: '#1c2450' };
    circleish(s, 5.5, 8.5, 2.2, R); circleish(s, 10, 8, 2.2, B); circleish(s, 7.5, 12, 2.4, R); circleish(s, 11.5, 12, 2, R); circleish(s, 4, 12.5, 1.6, B);
  },
  raw_meat(s) {
    s.ell(8, 9, 6, 4.5, '#c8505a'); s.ell(7, 8, 4, 2.8, '#d86a70');
    s.line(3, 8, 12, 11, '#f0d0c8'); s.p(5, 11, '#f0d0c8'); s.p(10, 6, '#f0d0c8');
    s.r(12, 4, 3, 3, '#f2ead8'); s.p(14, 6, '#c8bca4');
    for (let x = 4; x < 14; x++) s.p(x, 13, '#8a2e38');
  },
  cooked_meat(s) {
    s.ell(7, 9, 5, 4.2, '#8a5028'); s.ell(6, 8, 3.4, 2.6, '#a86634'); s.p(5, 7, '#d0905a'); s.p(6, 7, '#d0905a');
    s.line(10, 6, 13, 3, '#f2ead8'); s.line(11, 7, 14, 4, '#c8bca4'); s.r(13, 2, 2, 2, '#f2ead8');
    for (let x = 3; x < 11; x++) s.p(x, 12, '#5a321a');
  },
  raw_fish(s) {
    s.ell(7, 8, 5.5, 3, '#8aa4b4'); s.hl(3, 11, 6, '#b8ccd6'); s.hl(3, 11, 10, '#5a7488');
    s.p(13, 6, '#6a8496'); s.p(13, 10, '#6a8496'); s.r(13, 7, 2, 3, '#7a94a6'); s.p(15, 6, '#5a7488'); s.p(15, 10, '#5a7488');
    s.p(4, 7, '#1e1a1c'); s.p(5, 9, '#e8eef0'); s.p(8, 5, '#6a8496');
  },
  cooked_fish(s) {
    s.ell(7, 8, 5.5, 3, '#b8783a'); s.hl(3, 11, 6, '#d8a060'); s.hl(3, 11, 10, '#7a4a22');
    s.r(13, 7, 2, 3, '#9a6030'); s.p(15, 6, '#7a4a22'); s.p(15, 10, '#7a4a22');
    for (const x of [5, 8, 11]) s.line(x, 6, x - 2, 10, '#5a3418');
    s.p(4, 7, '#2a1a14');
  },
  wheat(s) {
    for (const [x, top] of [[5, 2], [8, 1], [11, 2]] as [number, number][]) {
      s.vl(x, top + 5, 14, '#b8943e');
      for (let y = top; y < top + 5; y++) { s.p(x, y, (y & 1) ? '#e2bc5a' : '#f6dc8a'); if ((y - top) % 2 === 0) { s.p(x - 1, y + 1, '#d4ac4a'); s.p(x + 1, y + 1, '#b08a36'); } }
    }
    s.hl(4, 12, 10, '#8a5a32'); s.hl(4, 12, 11, '#6a4224');
  },
  bread(s) {
    s.ell(8, 9, 6.5, 4, '#b8763a'); s.ell(7, 8, 5, 2.6, '#d8984c'); s.hl(3, 13, 12, '#7a4a22');
    for (const x of [5, 8, 11]) { s.p(x, 7, '#f2d08a'); s.p(x + 1, 8, '#a8682e'); }
  },
  vegetables(s) {
    // carrot
    for (let i = 0; i < 7; i++) { s.p(3 + i, 13 - i, '#e07a2c'); s.p(4 + i, 13 - i, '#c05e1e'); s.p(4 + i, 12 - i, '#f09a48'); }
    s.p(11, 5, '#4a8a34'); s.p(12, 4, '#6aa848'); s.p(10, 4, '#6aa848'); s.p(11, 3, '#4a8a34');
    // tomato
    circleish(s, 11, 11, 2.6, { hi: '#ff9a7a', base: '#d8402e', sh: '#9a2a1e', deep: '#6a1a14' });
    s.p(11, 8, '#4a8a34'); s.p(10, 8, '#6aa848');
  },
  stew(s) {
    s.ell(8, 10, 6.5, 3.2, WOOD.base); s.ell(8, 8.5, 5.5, 1.8, '#8a5a2a'); s.p(6, 8, '#d0783a'); s.p(9, 9, '#6aa040'); s.p(10, 8, '#e8b860');
    s.hl(3, 13, 12, WOOD.sh); s.hl(4, 12, 13, WOOD.deep); s.hl(2, 14, 9, WOOD.hi);
    s.p(6, 4, '#e8eef0'); s.p(7, 3, '#c8d0d4'); s.p(10, 5, '#e8eef0'); s.p(9, 4, '#c8d0d4');
  },
  canned_food(s) {
    s.r(4, 3, 8, 11, METAL.base); s.vl(4, 3, 13, METAL.hi); s.vl(11, 3, 13, METAL.sh);
    s.ell(7.5, 3, 3.5, 1, METAL.hi); s.hl(4, 11, 13, METAL.deep);
    s.r(4, 6, 8, 5, '#b8403a'); s.hl(4, 11, 6, '#e06a58'); s.r(6, 7, 4, 3, '#f0e6cc'); s.p(7, 8, '#b8403a');
  },
  water(s) {
    for (let y = 2; y < 14; y++) {
      const t = (y - 2) / 11;
      const half = y < 6 ? (y - 2) * 0.9 : Math.sqrt(Math.max(0, 1 - ((y - 10) / 4) ** 2)) * 4.5;
      if (half < 0.2) { s.p(8, y, '#4a90c8'); continue; }
      for (let x = Math.round(8 - half); x <= Math.round(8 + half); x++) s.p(x, y, x < 8 - half * 0.3 && t > 0.3 ? '#8ac8f0' : x > 8 + half * 0.5 ? '#2a68a0' : '#4a90c8');
    }
    s.p(6, 9, '#e8f6ff'); s.p(6, 10, '#c8e8fa');
  },
  wood(s) {
    for (const [x, y] of [[2, 9], [5, 5]] as [number, number][]) {
      s.r(x, y, 10, 4, BARK.base); s.hl(x, x + 9, y, BARK.hi); s.hl(x, x + 9, y + 3, BARK.sh);
      s.ell(x, y + 1.5, 1.2, 1.6, WOOD.hi); s.p(x, y + 1, WOOD.base); s.p(x + 5, y + 1, BARK.deep);
    }
  },
  stone(s) {
    const R: Ramp3 = STONE;
    s.ell(6, 10, 4, 3, R.base); s.ell(5, 9, 2.4, 1.6, R.hi); s.hl(3, 9, 13, R.sh);
    s.ell(11, 8, 3, 2.6, R.sh); s.ell(10.5, 7.5, 2, 1.5, R.base); s.p(10, 6, R.hi);
    s.p(8, 4, R.base); s.p(9, 4, R.hi); s.p(9, 5, R.sh);
  },
  metal(s) {
    for (const [x, y] of [[2, 9], [6, 5]] as [number, number][]) {
      s.hl(x + 1, x + 7, y, METAL.hi); s.r(x, y + 1, 9, 2, METAL.base); s.hl(x, x + 8, y + 3, METAL.sh);
      s.p(x, y + 1, METAL.hi); s.p(x + 8, y + 2, METAL.deep);
    }
  },
  scrap(s) {
    s.line(2, 12, 8, 6, RUST.base); s.line(3, 12, 9, 6, RUST.sh); s.line(2, 11, 8, 5, RUST.hi);
    s.ell(10.5, 10.5, 3, 3, METAL.sh); s.ell(10.5, 10.5, 1.2, 1.2, '#3a3a3a');
    for (const [x, y] of [[10, 6], [14, 10], [10, 14], [6, 10]] as [number, number][]) s.p(x, y, METAL.base);
    s.p(9, 8, METAL.hi); s.r(3, 3, 3, 2, RUST.base); s.p(3, 3, RUST.hi);
  },
  cloth(s) {
    s.r(2, 5, 12, 8, CLOTH.base); s.hl(2, 13, 5, CLOTH.hi); s.hl(2, 13, 12, CLOTH.sh); s.vl(13, 5, 12, CLOTH.sh);
    s.hl(2, 13, 8, '#a8524a'); s.hl(2, 13, 9, '#c86a5a');
    s.r(3, 3, 9, 2, CLOTH.hi); s.p(11, 4, CLOTH.base);
  },
  leather(s) {
    const L = LEATHER;
    s.ell(8, 8, 5.5, 5, L.base); s.p(2, 3, L.base); s.p(3, 4, L.base); s.p(13, 3, L.base); s.p(12, 4, L.base); s.p(2, 13, L.base); s.p(13, 13, L.sh);
    s.ell(7, 7, 3, 2.5, L.hi); s.p(10, 11, L.sh); s.p(11, 10, L.sh);
  },
  herbs(s) {
    for (const [x, a] of [[5, -1], [8, 0], [11, 1]] as [number, number][]) {
      s.line(8, 14, x, 5, '#3f7434');
      s.p(x - 1, 5, '#76ac52'); s.p(x + 1, 6, '#55903e'); s.p(x, 4, '#94c266'); s.p(x - 1 + a, 8, '#76ac52'); s.p(x + 1 + a, 9, '#55903e');
    }
    s.p(5, 3, '#c9a2e6'); s.p(11, 3, '#c9a2e6'); s.hl(6, 9, 11, '#c8a060');
  },
  seeds(s) {
    s.ell(7, 9, 4.5, 4.5, '#b89a6a'); s.ell(6, 8, 2.5, 2.5, '#d4b88a'); s.hl(4, 9, 5, '#8a6a42'); s.p(7, 4, '#8a6a42'); s.p(8, 3, '#6a4a2a');
    for (const [x, y] of [[12, 12], [13, 10], [11, 14], [14, 13]] as [number, number][]) { s.p(x, y, '#e8d48a'); }
    s.hl(3, 11, 13, '#7a5a34');
  },
  bandage(s) {
    s.ell(7, 9, 4.5, 4.5, '#f2efe8'); s.ell(7, 9, 1.6, 1.6, '#c8c2b8'); s.p(7, 9, '#a8a298');
    for (let y = 5; y < 14; y++) s.p(11, y, '#c8c2b8');
    s.r(11, 10, 4, 3, '#f2efe8'); s.hl(11, 14, 12, '#c8c2b8');
    s.p(5, 6, '#ffffff');
  },
  medicine(s) {
    s.r(5, 5, 7, 9, '#7a4a2a'); s.vl(5, 5, 13, '#9a6a3a'); s.vl(11, 5, 13, '#5a321a');
    s.r(6, 2, 5, 3, '#e8e2d4'); s.hl(6, 10, 2, '#ffffff');
    s.r(6, 8, 5, 4, '#f2efe8'); s.vl(8, 8, 11, '#c8302c'); s.hl(7, 9, 9, '#c8302c'); s.hl(7, 9, 10, '#c8302c'); s.vl(8, 8, 11, '#c8302c');
  },
  canteen(s) {
    s.ell(8, 9, 5.5, 5, '#6a7a44'); s.ell(7, 8, 3.2, 3, '#8a9a5a'); s.hl(3, 13, 9, '#4a5630');
    s.r(7, 2, 3, 2, METAL.base); s.p(7, 2, METAL.hi);
    s.line(2, 9, 4, 3, LEATHER.sh); s.line(4, 3, 7, 3, LEATHER.sh);
  },
  arrows(s) {
    for (const o of [0, 3]) {
      for (let i = 0; i < 9; i++) s.p(3 + i + o, 13 - i, WOOD.base);
      s.p(12 + o, 4, BLADE.hi); s.p(13 + o, 3, BLADE.base); s.p(12 + o, 3, BLADE.base); s.p(13 + o, 4, BLADE.sh);
      s.p(3 + o, 12, '#e8e2d4'); s.p(2 + o, 13, '#c8402e'); s.p(4 + o, 13, '#c8402e'); s.p(3 + o, 14, '#e8e2d4');
    }
  },
  bullets(s) {
    for (const x of [3, 7, 11]) {
      s.r(x, 7, 3, 7, GOLD.base); s.vl(x, 7, 13, GOLD.hi); s.vl(x + 2, 7, 13, GOLD.sh); s.hl(x, x + 2, 13, GOLD.deep);
      s.r(x, 4, 3, 3, '#a8705a'); s.p(x + 1, 3, '#a8705a'); s.p(x, 4, '#d0987a');
    }
  },
  leather_armor(s) {
    const L = LEATHER;
    s.r(3, 3, 3, 11, L.base); s.r(10, 3, 3, 11, L.base); s.r(4, 6, 8, 8, L.base);
    s.vl(3, 3, 13, L.hi); s.vl(12, 3, 13, L.sh); s.hl(3, 12, 13, L.deep);
    s.vl(8, 6, 13, L.deep); s.hl(4, 11, 9, L.sh); s.p(7, 8, GOLD.base); s.p(7, 11, GOLD.base);
    s.p(1, 5, L.base); s.p(2, 4, L.base); s.p(14, 5, L.sh); s.p(13, 4, L.sh);
  },
  riot_vest(s) {
    const D: Ramp3 = { hi: '#5a6478', base: '#3a4252', sh: '#262c38', deep: '#181c24' };
    s.r(3, 3, 3, 11, D.base); s.r(10, 3, 3, 11, D.base); s.r(4, 6, 8, 8, D.base);
    s.vl(3, 3, 13, D.hi); s.vl(12, 3, 13, D.sh); s.hl(3, 12, 13, D.deep);
    s.r(5, 7, 6, 3, D.hi); s.hl(5, 10, 7, '#7a8498'); s.r(5, 11, 6, 2, D.sh);
    s.hl(5, 10, 9, '#d8d0a8');
  },
  old_coin(s) {
    circleish(s, 8, 8, 5, GOLD);
    s.ell(8, 8, 3.2, 3.2, GOLD.sh); s.ell(7.6, 7.6, 2.8, 2.8, GOLD.base); s.vl(8, 6, 10, GOLD.sh); s.p(7, 6, GOLD.hi); s.p(5, 5, GOLD.hi);
  },
  jewelry(s) {
    // ring with a gem
    for (let a = 0; a < 24; a++) {
      const t = (a / 24) * Math.PI * 2;
      const x = Math.round(8 + Math.cos(t) * 4.5), y = Math.round(10 + Math.sin(t) * 3.5);
      s.p(x, y, Math.sin(t) < -0.2 ? GOLD.hi : Math.cos(t) > 0.3 ? GOLD.sh : GOLD.base);
    }
    s.r(7, 4, 3, 3, '#3ab0c8'); s.p(7, 4, '#c8f4ff'); s.p(9, 6, '#1e6a80'); s.p(8, 3, '#7ad8ea');
  },
};

function unknownIcon(s: Spr) {
  // a tied sack
  s.ell(8, 10, 5, 4.5, CANVAS_SACK.base); s.ell(7, 9, 3, 2.5, CANVAS_SACK.hi); s.hl(4, 12, 14, CANVAS_SACK.sh);
  s.r(6, 3, 4, 3, CANVAS_SACK.base); s.hl(6, 9, 5, '#6a4a2a'); s.p(6, 3, CANVAS_SACK.hi);
}
const CANVAS_SACK: Ramp3 = { hi: '#d8c89a', base: '#b8a474', sh: '#8a7850', deep: '#5a4e34' };

export function drawItemIcon(item: string): HTMLCanvasElement {
  const s = new Spr(16, 16);
  const held = HELD[item];
  const ic = ICONS[item];
  if (ic) ic(s);
  else if (held) held(s, false);
  else unknownIcon(s);
  return s.outline(0.82).toCanvas();
}

// ------------------------------------------------------------------ containers

function metalCabinet(s: Spr, empty: boolean, safe: boolean) {
  const M: Ramp3 = safe ? DARKMETAL : { hi: '#a4b0a4', base: '#7a887c', sh: '#56625a', deep: '#3a443e' };
  const top = safe ? 5 : 1;
  s.r(2, top, 12, 15 - top, M.base);
  s.hl(2, 13, top, M.hi); s.vl(2, top, 15, M.hi); s.vl(13, top, 15, M.sh); s.hl(2, 13, 15, M.deep);
  if (empty) {
    s.r(3, top + 1, 7, 14 - top, '#1e1a1c');
    s.hl(3, 9, top + 6, M.sh); s.p(4, top + 8, '#5a4a3a');
    // door swung open toward the viewer
    s.r(10, top + 1, 4, 14 - top, M.hi); s.vl(13, top + 1, 15, M.base); s.p(11, top + 6, METAL.hi);
    return;
  }
  if (safe) {
    s.ell(7.5, 10, 2.5, 2.5, METAL.base); s.p(7, 9, METAL.hi); s.p(8, 11, M.deep); s.p(7, 10, M.deep);
    s.r(11, 9, 1, 3, METAL.hi);
    return;
  }
  s.vl(8, top + 1, 14, M.deep); // two doors
  for (let y = top + 2; y < top + 6; y += 2) { s.hl(4, 6, y, M.deep); s.hl(10, 12, y, M.deep); }
  s.r(6, 8, 1, 3, METAL.hi); s.r(9, 8, 1, 3, METAL.hi);
  s.p(4, 12, RUST.base); s.p(12, 3, RUST.sh);
}

function crate(s: Spr, empty: boolean) {
  const W = WOOD;
  // top face
  s.r(2, 3, 12, 4, empty ? '#2a2018' : W.hi);
  if (!empty) { s.hl(2, 13, 3, lt(W.hi, 0.25)); for (const x of [5, 9]) s.vl(x, 3, 6, W.base); }
  else { s.hl(2, 13, 3, W.base); s.vl(2, 3, 6, W.base); s.vl(13, 3, 6, W.sh); s.p(5, 6, '#4a3a2a'); s.p(10, 5, '#3a2a20'); }
  // front face
  s.r(2, 7, 12, 8, W.base);
  s.hl(2, 13, 7, W.deep); s.hl(2, 13, 15, W.deep);
  for (const y of [10, 13]) s.hl(3, 12, y, W.sh);
  s.vl(2, 7, 15, W.hi); s.vl(13, 7, 15, W.sh);
  s.line(3, 14, 12, 8, W.hi); s.line(3, 13, 12, 7, W.sh);
  if (empty) {
    // lid leaning on the side
    s.r(13, 1, 2, 12, W.hi); s.vl(14, 1, 12, W.base);
  }
}

function barrel(s: Spr, empty: boolean, bin: boolean) {
  const R: Ramp3 = bin ? { hi: '#8a9a8e', base: '#5e6c62', sh: '#424c46', deep: '#2c322e' } : WOOD;
  for (let y = 3; y <= 15; y++) {
    const bulge = bin ? 0 : (y > 5 && y < 13 ? 1 : 0);
    s.hl(3 - bulge, 12 + bulge, y, R.base);
    s.p(3 - bulge, y, R.hi); s.p(4 - bulge, y, mix(R.base, R.hi, 0.4)); s.p(12 + bulge, y, R.sh); s.p(11 + bulge, y, mix(R.base, R.sh, 0.5));
  }
  for (const y of bin ? [6, 12] : [5, 9, 13]) s.hl(3 - (bin ? 0 : (y > 5 && y < 13 ? 1 : 0)), 12 + (bin ? 0 : (y > 5 && y < 13 ? 1 : 0)), y, bin ? R.deep : METAL.sh);
  s.ell(7.5, 3, 4.5, 1.6, empty ? '#1e1a18' : (bin ? R.hi : WOOD.hi));
  if (!empty) { if (!bin) { s.hl(5, 10, 3, WOOD.base); s.p(7, 2, WOOD.sh); } else { s.hl(6, 9, 2, R.base); } }
  else s.hl(4, 11, 2, R.hi);
  s.hl(3, 12, 15, R.deep);
}

function furniture(s: Spr, empty: boolean, kind: string) {
  const W = WOOD_DARK;
  if (kind.includes('shelf')) {
    s.r(2, 1, 12, 15, W.base); s.vl(2, 1, 15, W.hi); s.vl(13, 1, 15, W.sh); s.hl(2, 13, 1, W.hi);
    s.r(3, 2, 10, 13, '#2a201a');
    for (const y of [5, 9, 13]) { s.hl(3, 12, y, W.hi); s.hl(3, 12, y + 1, W.sh); }
    if (!empty) {
      s.r(4, 3, 2, 2, '#c8b080'); s.r(7, 2, 1, 3, '#7a4a8a'); s.r(8, 3, 1, 2, '#3a6a8a'); s.r(10, 3, 2, 2, METAL.base);
      s.r(4, 7, 3, 2, '#a8402e'); s.r(9, 6, 2, 3, '#e8e0cc'); s.r(4, 11, 2, 2, '#6a8a3a'); s.r(8, 11, 4, 2, CLOTH.base);
    } else { s.p(5, 8, '#5a4a3a'); s.p(10, 12, '#5a4a3a'); }
    return;
  }
  // counter / desk / bench: table top with drawers
  s.r(1, 5, 14, 3, W.hi); s.hl(1, 14, 5, lt(W.hi, 0.25)); s.hl(1, 14, 7, W.base);
  s.r(2, 8, 12, 7, W.base); s.vl(2, 8, 14, W.hi); s.vl(13, 8, 14, W.sh); s.hl(2, 13, 15, W.deep);
  for (const y of [9, 12]) {
    if (empty && y === 9) { s.r(4, y, 8, 2, '#1e1814'); s.r(4, y + 2, 8, 1, W.hi); continue; }
    s.r(4, y, 8, 2, mix(W.base, W.hi, 0.3)); s.hl(4, 11, y + 1, W.sh); s.p(8, y, GOLD.sh);
  }
  if (!empty) { s.r(3, 3, 3, 2, '#e8e0cc'); s.p(3, 3, '#ffffff'); s.r(10, 3, 2, 2, '#7a4a2a'); s.p(11, 2, METAL.base); }
}

function toolbox(s: Spr, empty: boolean) {
  const R: Ramp3 = { hi: '#e86a5a', base: '#c03a2e', sh: '#8a2a20', deep: '#5a1a14' };
  s.r(2, 8, 12, 7, R.base); s.hl(2, 13, 8, R.hi); s.vl(2, 8, 14, R.hi); s.vl(13, 8, 14, R.sh); s.hl(2, 13, 15, R.deep);
  s.hl(3, 12, 11, R.sh); s.r(7, 11, 2, 1, METAL.hi);
  if (empty) { s.r(3, 6, 10, 2, '#1e1a18'); s.line(3, 6, 12, 2, R.hi); s.line(3, 7, 12, 3, R.sh); return; }
  s.r(2, 6, 12, 2, R.hi); s.hl(2, 13, 6, lt(R.hi, 0.2));
  s.hl(5, 10, 3, METAL.base); s.vl(5, 3, 5, METAL.base); s.vl(10, 3, 5, METAL.sh); // handle
}

function techCrate(s: Spr, empty: boolean) {
  const M: Ramp3 = { hi: '#b4c4d0', base: '#7c8e9c', sh: '#566672', deep: '#3a4650' };
  s.r(1, 5, 14, 10, M.base); s.hl(1, 14, 5, M.hi); s.vl(1, 5, 15, M.hi); s.vl(14, 5, 15, M.sh); s.hl(1, 14, 15, M.deep);
  s.hl(2, 13, 9, M.sh); s.r(2, 3, 12, 2, empty ? '#1a1e22' : M.hi);
  if (empty) { s.line(13, 1, 15, 6, M.hi); return; }
  // glowing panel and vents
  s.r(3, 11, 4, 2, '#1a2a3a'); s.hl(3, 6, 11, '#5ac8ff'); s.p(4, 12, '#2a7ab0');
  for (const x of [9, 11]) s.vl(x, 11, 13, M.deep);
  s.p(12, 7, '#6aff7a');
}

function militaryCrate(s: Spr, empty: boolean) {
  const O: Ramp3 = { hi: '#8e9862', base: '#666e42', sh: '#4a5030', deep: '#2f341d' };
  s.r(1, 6, 14, 9, O.base); s.hl(1, 14, 6, O.hi); s.vl(1, 6, 15, O.hi); s.vl(14, 6, 15, O.sh); s.hl(1, 14, 15, O.deep);
  // stencil band and latches
  s.hl(2, 13, 10, '#d8cc8a'); s.hl(2, 13, 11, O.sh);
  s.p(3, 8, '#d8cc8a'); s.p(4, 8, '#d8cc8a'); s.p(11, 8, '#d8cc8a');
  s.r(4, 12, 1, 2, METAL.base); s.r(11, 12, 1, 2, METAL.base);
  if (empty) { s.r(2, 4, 12, 2, '#1a1c12'); s.line(2, 4, 13, 1, O.hi); return; }
  s.r(1, 4, 14, 2, O.hi); s.hl(1, 14, 4, lt(O.hi, 0.2));
}

export function drawContainer(kind: string, empty: boolean): HTMLCanvasElement {
  const k = (kind || '').toLowerCase();
  const s = new Spr(16, 16);
  if (k.includes('toolbox')) toolbox(s, empty);
  else if (k.includes('tech')) techCrate(s, empty);
  else if (/military|ammo/.test(k)) militaryCrate(s, empty);
  else if (/locker|cabinet|safe|fridge|vault/.test(k)) metalCabinet(s, empty, k.includes('safe') || k.includes('vault'));
  else if (/barrel|bin|drum|can\b/.test(k)) barrel(s, empty, k.includes('bin') || k.includes('drum'));
  else if (/shelf|counter|desk|bench|table|dresser/.test(k)) furniture(s, empty, k);
  else crate(s, empty);
  return s.outline(0.8).toCanvas();
}

