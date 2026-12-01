/**
 * Expansion II inventory icons (16x16) for items that are never held: materials, valuables,
 * ammunition variants, armour, containers and packs, attachments, food, drink and medicine.
 * Merged into the icon table in items.ts.
 *
 * Ammunition variants are drawn as variants of their base icon (items.ts / gear.ts): same layout,
 * only the head / tip / hull changes, so a stack of fire arrows still reads as arrows.
 */
import { Spr } from './px';
import { WOOD, WOOD_DARK, METAL, RUST, STONE, GOLD, CLOTH, FIRE, LEAF, type Ramp3 } from './palette';
import {
  LEATHER, BLADE, BONE, CORD, CORD_SH, SCRAPM, TAPE, STEEL, BLUED, GUNMETAL, POLY, OLIVE, HQ, GLASS, BRASS,
  COPPER, lump, vest, helmetDome,
} from './gear';
import { IRON } from './gear2';

type Icon = (s: Spr) => void;

const RED: Ramp3 = { hi: '#f07a62', base: '#c8382c', sh: '#8e2420', deep: '#5a1614' };
const SILVER: Ramp3 = { hi: '#ffffff', base: '#d4dae0', sh: '#9aa2ac', deep: '#666e7a' };
const CERAMIC: Ramp3 = { hi: '#fbf6ea', base: '#e2d8c2', sh: '#b4a88e', deep: '#82765e' };
const CLAY: Ramp3 = { hi: '#d88a5a', base: '#b0643a', sh: '#844626', deep: '#5a2e18' };
const FUR: Ramp3 = { hi: '#c8a47a', base: '#9a7650', sh: '#6e5236', deep: '#4a3624' };

function circleish(s: Spr, cx: number, cy: number, r: number, R: Ramp3) {
  s.ell(cx, cy, r, r, R.base);
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
    if (!Spr.inEll(x, y, cx, cy, r, r)) continue;
    const d = (x - cx) + (y - cy);
    if (d > r * 0.75) s.p(x, y, R.sh);
    else if (d < -r * 0.9) s.p(x, y, R.hi);
  }
}

function steam(s: Spr, x: number, y: number) {
  s.p(x, y, '#e8eef0'); s.p(x + 1, y - 1, '#c8d0d4'); s.p(x, y - 2, '#e8eef0');
  s.p(x + 3, y + 1, '#c8d0d4'); s.p(x + 4, y, '#e8eef0'); s.p(x + 3, y - 1, '#c8d0d4');
}

/** Ceramic bowl filled with `soup`, rim highlight, optional steam. */
function bowl(s: Spr, R: Ramp3, soup: Ramp3, hot: boolean) {
  for (let y = 9; y <= 13; y++) {
    const half = 6 - (y - 9) * 0.9;
    for (let x = Math.round(8 - half); x <= Math.round(7.5 + half); x++) s.p(x, y, x < 8 - half * 0.5 ? R.hi : x > 8 + half * 0.4 ? R.sh : R.base);
  }
  s.hl(5, 10, 14, R.deep);
  s.ell(7.5, 8.5, 5.5, 1.4, soup.base); s.hl(4, 11, 8, soup.hi); s.hl(3, 12, 9, R.hi);
  s.p(2, 9, R.base); s.p(13, 9, R.sh);
  if (hot) steam(s, 5, 5);
}

function mug(s: Spr, R: Ramp3, drink: string, drinkHi: string) {
  s.r(3, 6, 8, 8, R.base); s.vl(3, 6, 13, R.hi); s.vl(10, 6, 13, R.sh); s.hl(3, 10, 13, R.deep);
  s.hl(4, 9, 6, drink); s.p(4, 6, drinkHi); s.hl(3, 10, 5, R.hi);
  // handle
  s.vl(12, 8, 11, R.sh); s.p(11, 7, R.base); s.p(11, 12, R.sh); s.p(12, 7, R.sh); s.p(12, 12, R.deep);
  steam(s, 5, 3);
}

function tin(s: Spr, top: number, bottom: number, label: Ramp3) {
  s.r(4, top, 8, bottom - top + 1, METAL.base); s.vl(4, top, bottom, METAL.hi); s.vl(11, top, bottom, METAL.sh);
  s.ell(7.5, top, 3.5, 1, METAL.hi); s.hl(5, 10, top, METAL.base); s.hl(4, 11, bottom, METAL.deep);
  s.r(4, top + 2, 8, bottom - top - 3, label.base); s.hl(4, 11, top + 2, label.hi); s.hl(4, 11, bottom - 2, label.sh);
}

function arrowsVariant(s: Spr, head: (s: Spr, x: number, y: number) => void, fletch: [string, string], shaft: string = WOOD.base) {
  for (const o of [0, 3]) {
    for (let i = 0; i < 9; i++) s.p(3 + i + o, 13 - i, shaft);
    head(s, 12 + o, 4);
    s.p(3 + o, 12, fletch[0]); s.p(2 + o, 13, fletch[1]); s.p(4 + o, 13, fletch[1]); s.p(3 + o, 14, fletch[0]);
  }
}

function roundsVariant(s: Spr, tip: [string, string, string], band?: string) {
  // rifle_rounds layout (gear.ts) with a recoloured tip and an optional band
  for (const x of [3, 7, 11]) {
    s.r(x, 6, 3, 8, BRASS.base); s.vl(x, 6, 13, BRASS.hi); s.vl(x + 2, 6, 13, BRASS.sh); s.hl(x, x + 2, 13, BRASS.deep); s.hl(x, x + 2, 11, BRASS.sh);
    s.r(x, 3, 3, 3, tip[1]); s.p(x, 3, tip[0]); s.p(x + 1, 1, tip[1]); s.p(x + 1, 2, tip[1]); s.p(x + 2, 4, tip[2]); s.p(x, 2, tip[0]);
    if (band) { s.hl(x, x + 2, 4, band); s.p(x + 2, 4, band); }
  }
}

function bulletsVariant(s: Spr, tip: [string, string]) {
  // bullets layout (items.ts) with a recoloured tip
  for (const x of [3, 7, 11]) {
    s.r(x, 7, 3, 7, GOLD.base); s.vl(x, 7, 13, GOLD.hi); s.vl(x + 2, 7, 13, GOLD.sh); s.hl(x, x + 2, 13, GOLD.deep);
    s.r(x, 4, 3, 3, tip[1]); s.p(x + 1, 3, tip[1]); s.p(x, 4, tip[0]);
  }
}

function shellsVariant(s: Spr, hull: Ramp3, top: (s: Spr, x: number) => void, heights = [3, 3, 3]) {
  // shells layout (gear.ts): hull + brass head
  [3, 7, 11].forEach((x, i) => {
    const t = heights[i];
    s.r(x, t, 3, 11 - t, hull.base); s.vl(x, t, 10, hull.hi); s.vl(x + 2, t, 10, hull.sh); s.hl(x, x + 2, t, hull.hi);
    s.r(x, 11, 3, 3, BRASS.base); s.vl(x, 11, 13, BRASS.hi); s.hl(x, x + 2, 13, BRASS.deep); s.p(x + 2, 12, BRASS.sh);
    top(s, x);
  });
}

function pack(s: Spr, R: Ramp3, big: boolean) {
  const top = big ? 4 : 5;
  s.r(3, top, 10, 15 - top - 1, R.base); s.vl(3, top, 13, R.hi); s.vl(12, top, 13, R.sh); s.hl(3, 12, 13, R.deep);
  s.hl(4, 11, top - 1, R.base); s.p(4, top - 1, R.hi);
  // flap with a buckle
  s.r(3, top, 10, 4, R.hi); s.hl(3, 12, top + 3, R.sh); s.r(7, top + 3, 2, 2, LEATHER.sh); s.p(7, top + 3, GOLD.base);
  // front pocket
  s.r(5, top + 6, 6, 3, R.sh); s.hl(5, 10, top + 6, R.base);
  // carry loop
  s.p(7, top - 2, LEATHER.sh); s.p(8, top - 2, LEATHER.sh); s.p(6, top - 1, LEATHER.sh); s.p(9, top - 1, LEATHER.sh);
  if (big) {
    // bedroll strapped on top and a frame bar
    s.r(2, 1, 12, 3, '#8a4a3a'); s.hl(2, 13, 1, '#b06a56'); s.hl(2, 13, 3, '#5e3026'); s.vl(2, 1, 3, '#b06a56');
    s.p(5, 2, LEATHER.deep); s.p(10, 2, LEATHER.deep);
    s.vl(1, 5, 14, GUNMETAL.base); s.vl(14, 5, 14, GUNMETAL.sh);
    s.r(4, 13, 8, 1, R.deep); s.r(5, 14, 6, 1, R.sh);
  }
}

export const ICONS2: Record<string, Icon> = {
  // ================================================================ materials
  rope(s) {
    // coil of braided rope with a loose end
    for (let y = 3; y <= 13; y++) for (let x = 2; x <= 13; x++) {
      const o = Spr.inEll(x, y, 7.5, 8, 5.5, 5), i = Spr.inEll(x, y, 7.5, 8, 2.6, 2.2);
      if (!o || i) continue;
      const k = (x * 2 + y) % 3;
      s.p(x, y, k === 0 ? CORD_SH : (x - 7.5) + (y - 8) < -2 ? '#e6cc94' : CORD);
    }
    s.ell(7.5, 8, 2.6, 2.2, '#5a4632'); s.ell(7.5, 8, 1.4, 1, '#3a2c20');
    s.line(12, 11, 14, 14, CORD); s.p(13, 13, CORD_SH); s.p(14, 15, '#e6cc94');
  },
  tarp(s) {
    // folded blue tarp with grommets
    const B: Ramp3 = { hi: '#6aa0d8', base: '#3a72b0', sh: '#285488', deep: '#1a3a62' };
    s.r(2, 5, 12, 8, B.base); s.hl(2, 13, 5, B.hi); s.vl(2, 5, 12, B.hi); s.hl(2, 13, 12, B.deep); s.vl(13, 5, 12, B.sh);
    s.hl(2, 13, 8, B.sh); s.hl(2, 13, 9, B.hi); // fold
    s.r(4, 3, 9, 2, B.hi); s.p(12, 4, B.base); s.p(4, 3, '#a8c8ee');
    for (const x of [4, 8, 12]) s.p(x, 6, METAL.hi);
    s.p(3, 10, '#d8e0e8'); s.p(4, 11, B.sh);
  },
  resin(s) {
    // amber drops on a bark chip
    s.r(2, 11, 12, 3, WOOD_DARK.base); s.hl(2, 13, 11, WOOD_DARK.hi); s.hl(2, 13, 13, WOOD_DARK.deep);
    const A: Ramp3 = { hi: '#ffe08a', base: '#e8a030', sh: '#b06a18', deep: '#7a4410' };
    lump(s, 7, 8, 3.4, 2.8, A, 1); lump(s, 11.5, 9.5, 1.8, 1.6, A, 2); lump(s, 4, 10, 1.4, 1.2, A, 3);
    s.p(6, 7, '#fffbe0'); s.p(5, 7, '#ffefb0'); s.p(11, 9, '#fffbe0'); s.p(7, 12, A.base); s.p(7, 13, A.sh);
  },
  sheet_metal(s) {
    // stacked flat plates in perspective with bolt holes
    for (const [y, R] of [[10, SCRAPM], [7, METAL], [4, SCRAPM]] as [number, Ramp3][]) {
      for (let r = 0; r < 3; r++) s.hl(2 + r, 13 - (2 - r), y + r, r === 0 ? R.hi : R.base);
      s.hl(2, 11, y + 3, R.sh); s.p(12, y + 2, R.sh); s.p(4, y + 1, '#2a2628'); s.p(11, y + 1, '#2a2628');
    }
    s.p(8, 11, RUST.base); s.p(9, 12, RUST.sh); s.p(6, 5, RUST.base);
  },
  metal_blade(s) {
    // unhandled blade blank with a bare tang
    s.p(2, 14, IRON.sh); s.p(3, 13, IRON.base); s.p(4, 12, IRON.base); s.p(3, 14, IRON.deep); s.p(4, 13, IRON.sh); // tang
    s.p(5, 11, STEEL.sh); s.p(4, 10, STEEL.base); s.p(6, 12, STEEL.sh);
    for (let i = 0; i < 8; i++) { s.p(5 + i, 10 - i, BLADE.hi); s.p(6 + i, 10 - i, BLADE.base); s.p(6 + i, 11 - i, BLADE.sh); }
    s.p(13, 2, BLADE.hi); s.p(14, 2, BLADE.sh); s.p(8, 8, '#ffffff');
  },
  rifle_barrel(s) {
    // long blued tube with a crowned muzzle and threaded chamber end
    for (let i = 0; i < 11; i++) {
      const x = 2 + i, y = 13 - i;
      s.p(x, y, BLUED.hi); s.p(x + 1, y, BLUED.base); s.p(x + 1, y + 1, BLUED.sh); s.p(x + 2, y + 1, BLUED.deep);
    }
    s.p(13, 2, '#121418'); s.p(14, 2, BLUED.base); s.p(13, 1, BLUED.hi); s.p(14, 3, BLUED.sh);
    for (const i of [0, 1]) { s.p(1 + i, 13 - i, STEEL.hi); s.p(2 + i, 14 - i, STEEL.sh); }
    s.p(1, 15, STEEL.sh); s.p(7, 8, STEEL.hi);
  },
  lens(s) {
    // round glass lens in a brass ring
    s.ell(8, 8, 5.6, 5.6, BRASS.sh); s.ell(8, 8, 5, 5, BRASS.base);
    for (let y = 3; y <= 13; y++) for (let x = 3; x <= 13; x++) if (Spr.inEll(x, y, 8, 8, 4, 4)) s.p(x, y, (x - 8) + (y - 8) < -2 ? '#c8f0fa' : (x - 8) + (y - 8) > 3 ? '#3a8aa8' : GLASS);
    s.p(6, 5, '#ffffff'); s.p(5, 6, '#ffffff'); s.p(6, 6, '#e8fbff'); s.p(10, 11, '#2a6a88');
    s.p(4, 4, BRASS.hi); s.p(3, 6, BRASS.hi); s.p(12, 12, BRASS.deep);
  },
  battery(s) {
    // chunky cell: black body, copper top band, + terminal
    s.r(4, 4, 8, 10, POLY.base); s.vl(4, 4, 13, POLY.hi); s.vl(11, 4, 13, POLY.sh); s.hl(4, 11, 13, POLY.deep);
    s.r(4, 4, 8, 3, COPPER); s.hl(4, 11, 4, '#e8946a'); s.vl(11, 4, 6, '#8a4626');
    s.r(7, 2, 2, 2, METAL.base); s.p(7, 2, METAL.hi);
    s.hl(6, 9, 9, '#e8e0cc'); s.vl(7, 8, 10, '#e8e0cc'); s.p(8, 9, '#e8e0cc'); // plus
    s.hl(6, 9, 12, '#5a5e66');
  },
  sewing_kit(s) {
    // spool of red thread with a needle crossing it
    s.r(4, 4, 8, 2, WOOD.base); s.hl(4, 11, 4, WOOD.hi); s.r(4, 12, 8, 2, WOOD.base); s.hl(4, 11, 13, WOOD.sh);
    s.r(5, 6, 6, 6, '#c8302c'); s.vl(5, 6, 11, '#e8605a'); s.vl(10, 6, 11, '#8a1e1a');
    for (let y = 7; y <= 11; y += 2) s.hl(6, 9, y, '#a82824');
    s.line(2, 14, 13, 2, METAL.hi); s.p(13, 2, METAL.base); s.p(14, 1, '#ffffff'); s.p(3, 13, METAL.sh);
    s.line(13, 3, 14, 6, '#e8605a'); s.p(14, 7, '#c8302c');
  },
  propane_tank(s) {
    // pale cylinder with rounded shoulders, collar ring and brass valve
    const P: Ramp3 = { hi: '#ffffff', base: '#dfe6ec', sh: '#a8b4c0', deep: '#6e7a88' };
    for (let y = 5; y <= 14; y++) {
      const half = y === 5 ? 3 : y === 6 ? 4 : y === 14 ? 4 : 4.5;
      for (let x = Math.round(8 - half); x <= Math.round(7.5 + half); x++) s.p(x, y, x < 6 ? P.hi : x > 10 ? P.sh : P.base);
    }
    s.hl(4, 11, 14, P.deep); s.hl(3, 12, 9, '#c8302c'); s.hl(3, 12, 10, '#8e2420'); s.p(3, 9, '#e86058');
    s.r(6, 3, 4, 2, P.sh); s.hl(6, 9, 2, P.sh); s.p(6, 3, P.base); // collar
    s.r(7, 1, 2, 3, BRASS.base); s.p(7, 1, BRASS.hi); s.p(9, 2, BRASS.sh);
  },
  duct_tape(s) {
    // grey roll, cardboard core, a strip peeling off
    s.ell(7, 8, 5, 4.6, TAPE.base); s.ell(6, 7, 3.4, 3, TAPE.hi);
    s.ell(7, 8, 2.4, 2.1, '#c8a878'); s.ell(7, 8, 1.6, 1.3, '#2a2420');
    for (let y = 9; y <= 13; y++) s.p(11 + ((y - 9) >> 1), y, TAPE.sh);
    s.r(11, 10, 3, 4, TAPE.base); s.vl(13, 10, 13, TAPE.sh); s.p(12, 14, TAPE.sh); s.p(13, 14, TAPE.base); s.p(11, 10, TAPE.hi);
    s.hl(3, 8, 12, TAPE.sh);
  },

  // ================================================================ valuables
  pocket_watch(s) {
    // gold case, white face with hands, crown and a bit of chain
    s.ell(8, 9, 5, 5, GOLD.sh); s.ell(7.6, 8.6, 4.6, 4.6, GOLD.base); s.p(5, 5, GOLD.hi); s.p(4, 6, GOLD.hi);
    s.ell(8, 9, 3.4, 3.4, '#f6f0e0'); s.p(6, 7, '#ffffff');
    s.vl(8, 6, 9, '#2a2024'); s.hl(8, 10, 9, '#2a2024'); s.p(8, 9, '#c8302c');
    for (const [x, y] of [[8, 6], [11, 9], [8, 12], [5, 9]] as [number, number][]) s.p(x, y, '#8a8070');
    s.r(7, 2, 2, 2, GOLD.base); s.p(7, 2, GOLD.hi);
    s.p(9, 1, GOLD.sh); s.p(10, 1, GOLD.base); s.p(11, 2, GOLD.sh); s.p(12, 2, GOLD.base); s.p(13, 3, GOLD.sh); s.p(14, 3, GOLD.base);
  },
  silver_ring(s) {
    for (let a = 0; a < 28; a++) {
      const t = (a / 28) * Math.PI * 2;
      const x = Math.round(8 + Math.cos(t) * 4.5), y = Math.round(9.5 + Math.sin(t) * 3.5);
      s.p(x, y, Math.sin(t) < -0.2 ? SILVER.hi : Math.cos(t) > 0.3 ? SILVER.sh : SILVER.base);
      const x2 = Math.round(8 + Math.cos(t) * 3.6), y2 = Math.round(9.5 + Math.sin(t) * 2.7);
      if (Math.sin(t) > 0.1) s.p(x2, y2, SILVER.sh);
    }
    s.r(7, 4, 2, 2, '#c84a6a'); s.p(7, 4, '#ffb0c8'); s.p(8, 5, '#8a2a44');
    s.p(12, 4, '#ffffff'); s.p(12, 3, '#e8f0ff'); s.p(13, 4, '#e8f0ff'); s.p(11, 4, '#e8f0ff'); // sparkle
  },
  gold_bar(s) {
    // trapezoid ingot with a stamped face and a bright edge
    for (let r = 0; r < 3; r++) s.hl(4 - r, 12 + r, 6 + r, r === 0 ? GOLD.hi : GOLD.base);
    s.r(1, 9, 15, 4, GOLD.sh); s.hl(1, 15, 9, GOLD.base); s.hl(1, 15, 12, GOLD.deep);
    s.r(6, 7, 5, 1, GOLD.sh); s.p(7, 10, GOLD.deep); s.p(9, 10, GOLD.deep); s.p(8, 11, GOLD.deep);
    s.p(5, 6, '#ffffff'); s.p(6, 6, '#fff8d8'); s.p(2, 9, GOLD.hi);
    s.p(13, 4, '#ffffff'); s.p(13, 3, '#fff8d8'); s.p(12, 4, '#fff8d8'); s.p(14, 4, '#fff8d8');
  },

  // ================================================================ ammunition
  nails(s) {
    // three loose nails: flat head, bright shank, point
    for (const [x, y, n] of [[2, 4, 10], [4, 8, 9], [1, 12, 11]] as [number, number, number][]) {
      s.vl(x, y - 1, y + 1, SCRAPM.base); s.p(x, y - 1, SCRAPM.hi); s.p(x, y + 1, SCRAPM.sh);
      s.hl(x + 1, x + n - 1, y, METAL.hi); s.hl(x + 2, x + n - 2, y + 1, METAL.sh);
      s.p(x + n, y, METAL.base);
    }
  },
  bone_arrows(s) {
    arrowsVariant(s, (s, x, y) => {
      s.p(x, y, BONE.base); s.p(x + 1, y - 1, BONE.hi); s.p(x, y - 1, BONE.hi); s.p(x + 1, y, BONE.sh); s.p(x - 1, y, BONE.hi); s.p(x, y + 1, BONE.sh);
      s.p(x - 1, y + 1, CORD);
    }, ['#d8c8a0', '#a8946a']);
  },
  fire_arrows(s) {
    arrowsVariant(s, (s, x, y) => {
      s.p(x - 1, y + 1, CLOTH.sh); s.p(x, y, '#5a4632');
      s.p(x, y - 1, FIRE.yellow); s.p(x + 1, y - 1, FIRE.white); s.p(x + 1, y, FIRE.yellow); s.p(x + 1, y - 2, FIRE.orange); s.p(x + 2, y - 1, FIRE.orange);
      s.p(x, y - 2, FIRE.red); s.p(x + 2, y - 2, FIRE.red); s.p(x + 2, y, FIRE.red); s.p(x + 1, y - 3, FIRE.red);
    }, ['#e8e2d4', '#c8402e']);
  },
  hv_arrows(s) {
    arrowsVariant(s, (s, x, y) => {
      s.p(x - 1, y + 1, STEEL.sh); s.p(x, y, STEEL.base); s.p(x + 1, y - 1, STEEL.hi); s.p(x + 2, y - 2, '#ffffff');
      s.p(x, y - 1, STEEL.hi); s.p(x + 1, y, STEEL.sh);
    }, ['#2a2c31', '#e8c040'], GUNMETAL.base);
  },
  handmade_shells(s) {
    const H: Ramp3 = { hi: '#c8a878', base: '#a07e52', sh: '#76583a', deep: '#4e3a26' };
    shellsVariant(s, H, (s, x) => { s.hl(x, x + 2, 6, CORD_SH); s.hl(x, x + 2, 9, CORD_SH); }, [4, 3, 5]);
    for (const x of [3, 7, 11]) { s.p(x + 1, 11, '#8a7e6e'); }
  },
  slug_shells(s) {
    const H: Ramp3 = { hi: '#6aa87a', base: '#3a7a4c', sh: '#285634', deep: '#183822' };
    shellsVariant(s, H, (s, x) => {
      // rounded lead slug poking out of the crimp
      s.p(x + 1, 1, '#c8ccd0'); s.p(x, 2, '#a8adb4'); s.p(x + 1, 2, '#e0e4e8'); s.p(x + 2, 2, '#7a8088');
      s.hl(x, x + 2, 3, '#7a8088');
    }, [4, 4, 4]);
  },
  hv_pistol_rounds(s) { bulletsVariant(s, ['#ffffff', '#c4ccd6']); },
  incendiary_pistol_rounds(s) { bulletsVariant(s, ['#f07a62', '#c8302c']); },
  incendiary_rifle_rounds(s) { roundsVariant(s, ['#f07a62', '#c8302c', '#8e2420']); },
  explosive_rifle_rounds(s) {
    roundsVariant(s, ['#8a8e94', '#5a5e66', '#3a3e44']);
    for (const x of [3, 7, 11]) { s.hl(x, x + 2, 5, '#f2d838'); s.p(x + 2, 5, '#c4a016'); s.hl(x, x + 2, 6, '#f2d838'); s.p(x, 6, '#fff8a8'); }
  },
  launcher_grenade(s) {
    // two fat 40 mm rounds: brass case, olive rounded head with a yellow band
    for (const x of [2, 9]) {
      s.r(x, 9, 5, 5, BRASS.base); s.vl(x, 9, 13, BRASS.hi); s.vl(x + 4, 9, 13, BRASS.sh); s.hl(x, x + 4, 13, BRASS.deep);
      s.r(x, 5, 5, 4, OLIVE.base); s.vl(x, 5, 8, OLIVE.hi); s.vl(x + 4, 5, 8, OLIVE.sh);
      s.hl(x + 1, x + 3, 3, OLIVE.base); s.hl(x, x + 4, 4, OLIVE.base); s.p(x + 1, 3, OLIVE.hi); s.p(x, 4, OLIVE.hi); s.p(x + 4, 4, OLIVE.sh);
      s.hl(x, x + 4, 7, '#e8c838'); s.p(x + 4, 7, '#b09820');
    }
  },

  // ================================================================ armour
  bone_armor(s) {
    // rib bones lashed across a hide backing
    vest(s, (x, y) => (y === 3 || y === 4 ? FUR.hi : (x + y) % 3 === 0 ? FUR.sh : FUR.base));
    for (const y of [6, 8, 10, 12]) {
      for (let x = 3; x <= 12; x++) if (s.has(x, y)) s.p(x, y, x < 6 ? BONE.hi : x > 10 ? BONE.sh : BONE.base);
    }
    s.vl(7, 5, 13, CORD_SH); s.vl(8, 5, 13, CORD);
    s.ell(2.5, 4, 1.5, 1.2, BONE.base); s.ell(12.5, 4, 1.5, 1.2, BONE.sh); s.p(2, 3, BONE.hi);
  },
  bone_helmet(s) {
    // the top of a big skull worn as a cap: dome, deep eye sockets, nasal hole, a row of teeth
    helmetDome(s, BONE, 2, 11);
    s.hl(2, 13, 11, BONE.sh);
    for (const x0 of [3, 9]) { s.r(x0, 7, 4, 3, '#3a2c20'); s.hl(x0, x0 + 3, 6, BONE.sh); s.p(x0, 9, BONE.sh); s.p(x0 + 3, 9, BONE.sh); }
    s.p(4, 8, '#5a4632');
    s.p(7, 9, '#3a2c20'); s.p(8, 9, '#3a2c20'); s.p(7, 10, BONE.deep);
    for (let x = 3; x <= 12; x++) s.p(x, 12, (x & 1) ? BONE.hi : BONE.deep);
    s.vl(7, 2, 5, BONE.sh); s.p(8, 4, BONE.deep); // suture
    s.p(4, 4, '#ffffff'); s.p(5, 3, '#ffffff');
  },
  fur_cloak(s) {
    // shaggy hide cloak seen from the front: rounded shoulders, open front with a dark lining,
    // pale fur collar and a bone clasp, ragged hem
    for (let y = 3; y <= 14; y++) {
      const half = y === 3 ? 4 : y === 4 ? 5.5 : 6 + (y - 5) * 0.12;
      for (let x = Math.round(8 - half); x <= Math.round(7 + half); x++) {
        if (y === 14 && (x * 7) % 3 === 0) continue;
        const shag = (x * 5 + y * 3) % 5 === 0;
        s.p(x, y, shag ? FUR.sh : x < 8 - half * 0.5 ? FUR.hi : x > 7 + half * 0.55 ? FUR.sh : FUR.base);
      }
    }
    for (let y = 6; y <= 14; y++) {
      const w = Math.min(2, (y - 5) >> 2);
      for (let x = 7 - w; x <= 8 + w; x++) s.p(x, y, y === 14 && (x & 1) ? FUR.deep : '#3a2a20');
    }
    for (let x = 3; x <= 12; x++) { s.p(x, 3, (x & 1) ? '#f0e6d0' : '#d0c0a0'); s.p(x, 4, (x & 1) ? '#d0c0a0' : '#b8a888'); }
    s.p(5, 2, '#f0e6d0'); s.p(8, 2, '#d0c0a0'); s.p(10, 2, '#f0e6d0');
    s.p(7, 5, BONE.base); s.p(8, 5, BONE.sh); s.p(7, 4, BONE.hi);
  },
  padded_jacket(s) {
    // puffy quilted jacket: body and sleeves in horizontal baffles, armpit seams, collar, zip
    const J = PUFF;
    const baffle = (x: number, y: number, side: number) => {
      const k = (y - 4) % 3;
      const l = side < 0 ? 0 : side > 0 ? 2 : 1;
      const R = [J.hi, J.base, J.sh, J.deep];
      return R[Math.min(3, l + (k === 0 ? -1 : k === 2 ? 1 : 0) + 1) - (l === 0 && k === 0 ? 1 : 0)] ?? J.base;
    };
    for (let y = 4; y <= 13; y++) for (let x = 4; x <= 11; x++) s.p(x, y, baffle(x, y, x === 4 ? -1 : x === 11 ? 1 : 0));
    for (let y = 6; y <= 12; y++) { for (const x of [1, 2]) s.p(x, y, baffle(x, y, x === 1 ? -1 : 0)); for (const x of [13, 14]) s.p(x, y, baffle(x, y, 1)); }
    s.p(2, 5, J.hi); s.p(3, 5, J.base); s.p(13, 5, J.sh); s.p(12, 5, J.sh); s.vl(3, 6, 8, J.sh); s.vl(12, 6, 8, J.deep); // shoulders
    s.hl(1, 2, 13, J.deep); s.hl(13, 14, 13, J.deep); // cuffs
    s.hl(5, 10, 3, J.hi); s.p(6, 4, J.deep); s.p(9, 4, J.deep); s.p(7, 4, J.sh); s.p(8, 4, J.sh); // collar
    s.vl(8, 5, 13, '#9aa1a8'); s.p(8, 6, '#d6dade'); s.hl(4, 11, 13, J.deep);
  },
  bucket_helmet(s) {
    // dented galvanised bucket worn upside down, eye slit cut out, the handle hanging
    for (let y = 2; y <= 13; y++) {
      const half = 4.2 + (y - 2) * 0.12;
      for (let x = Math.round(8 - half); x <= Math.round(7.5 + half); x++) s.p(x, y, x < 6 ? METAL.hi : x > 10 ? METAL.sh : METAL.base);
    }
    s.hl(4, 11, 2, METAL.sh); s.hl(2, 13, 13, METAL.deep); s.hl(3, 12, 12, METAL.sh);
    for (const y of [4, 10]) s.hl(4, 11, y, METAL.sh);
    s.hl(5, 10, 7, '#141216'); s.hl(5, 10, 8, '#2a2628'); s.p(7, 7, '#2a2628');
    s.p(9, 5, METAL.sh); s.p(10, 6, METAL.sh); s.p(10, 11, RUST.base); // dent + rust
    s.p(2, 9, METAL.sh); s.p(1, 10, METAL.sh); s.p(1, 11, METAL.base); s.p(2, 12, METAL.sh); // handle
  },
  road_sign_vest(s) {
    // vest of bolted road signs: a yellow diamond on the chest, red/white panels
    vest(s, (x, y) => {
      if (x <= 5) return y % 4 === 0 ? '#e8e4dc' : '#c8302c';
      if (x >= 10) return y % 4 === 0 ? '#a8a49c' : '#8e2420';
      return '#a6aaac';
    });
    for (let y = 6; y <= 12; y++) {
      const half = 3 - Math.abs(y - 9);
      for (let x = 8 - half - 1; x <= 7 + half + 1; x++) if (x >= 5 && x <= 10) s.p(x, y, Math.abs(x - 7.5) + Math.abs(y - 9) > 3.2 ? '#2a2620' : '#f2c838');
    }
    s.vl(7, 8, 10, '#2a2620');
    for (const [x, y] of [[4, 4], [11, 4], [4, 12], [11, 12]] as [number, number][]) s.p(x, y, METAL.hi);
  },
  ghillie_suit(s) {
    // shaggy strips of green and brown cloth and leaves on a hooded form
    const cols = ['#55803a', '#365a2c', '#7aa648', '#6a5a36', '#4c3c24', '#8a7a4a'];
    for (let y = 1; y <= 15; y++) {
      const half = y < 6 ? 2 + y * 0.7 : 6;
      for (let x = Math.round(8 - half); x <= Math.round(7 + half); x++) {
        const h = (x * 7 + y * 13 + x * y) % 11;
        if ((y === 15 || x === Math.round(8 - half) || x === Math.round(7 + half)) && h % 3 === 0) continue;
        s.p(x, y, cols[h % cols.length]);
      }
    }
    s.r(6, 5, 4, 2, '#1c2018'); // face opening shadow
    for (const [x, y] of [[3, 12], [12, 10], [5, 3], [11, 6]] as [number, number][]) s.p(x, y, LEAF.hi);
  },
  chainmail(s) {
    // riveted rings: alternating light/dark pixels on a steel shirt, leather collar
    const M: Ramp3 = { hi: '#e2e8ee', base: '#a8b2bc', sh: '#6c7680', deep: '#444c56' };
    vest(s, (x, y) => ((x + y) % 2 === 0 ? (x < 6 ? M.hi : x > 9 ? M.base : M.base) : (x > 9 ? M.deep : M.sh)));
    s.hl(3, 12, 13, M.deep); s.hl(6, 9, 5, LEATHER.sh); s.p(2, 3, M.hi); s.p(13, 3, M.sh);
  },
  gas_mask(s) {
    // rubber face piece, two round dark lenses, filter canister below
    const R = POLY;
    for (let y = 2; y <= 12; y++) {
      const half = y < 4 ? 3 + (y - 2) : y > 9 ? 5 - (y - 9) : 5;
      for (let x = Math.round(8 - half); x <= Math.round(7 + half); x++) s.p(x, y, x < 6 ? R.hi : x > 10 ? R.sh : R.base);
    }
    for (const cx of [5.5, 10]) { s.ell(cx, 6, 1.7, 1.6, '#1c2a30'); s.p(Math.round(cx - 1), 5, '#6a9aa8'); s.ell(cx, 6, 2.2, 2.1, null); }
    for (const cx of [5.5, 10]) for (let y = 3; y <= 9; y++) for (let x = 2; x <= 13; x++) {
      if (Spr.inEll(x, y, cx, 6, 2.3, 2.2) && !Spr.inEll(x, y, cx, 6, 1.6, 1.5)) s.p(x, y, GUNMETAL.base);
    }
    s.ell(5.5, 6, 1.5, 1.4, '#1c2a30'); s.ell(10, 6, 1.5, 1.4, '#1c2a30'); s.p(5, 5, '#8ac0d0'); s.p(9, 5, '#8ac0d0');
    // filter
    s.r(6, 11, 4, 4, OLIVE.base); s.vl(6, 11, 14, OLIVE.hi); s.vl(9, 11, 14, OLIVE.sh); s.hl(6, 9, 14, OLIVE.deep);
    s.hl(6, 9, 12, OLIVE.deep); s.p(7, 13, '#1c1c1c'); s.p(8, 13, '#1c1c1c');
    s.p(2, 7, R.sh); s.p(13, 7, R.sh); s.p(1, 6, R.deep); s.p(14, 6, R.deep); // straps
  },
  hazmat_suit(s) {
    // yellow sealed suit with a hood and clear visor
    const Y: Ramp3 = { hi: '#ffe88a', base: '#f0c830', sh: '#c09a18', deep: '#806410' };
    s.r(4, 6, 8, 9, Y.base); s.vl(4, 6, 14, Y.hi); s.vl(11, 6, 14, Y.sh); s.hl(4, 11, 14, Y.deep);
    s.r(1, 7, 3, 7, Y.base); s.vl(1, 7, 13, Y.hi); s.r(12, 7, 3, 7, Y.sh); s.vl(14, 7, 13, Y.deep);
    s.hl(1, 3, 13, POLY.base); s.hl(12, 14, 13, POLY.base); // gloves
    s.ell(7.5, 3.5, 3.5, 3, Y.base); s.p(5, 1, Y.hi); s.p(5, 2, Y.hi);
    s.r(5, 3, 6, 3, '#9ad6f0'); s.p(5, 3, '#e8f8ff'); s.p(6, 3, '#e8f8ff'); s.hl(5, 10, 5, '#5a8aa8');
    s.vl(8, 7, 13, Y.sh); s.hl(4, 11, 9, '#2a2a2a'); // zip seal + band
  },
  tactical_vest(s) {
    // olive plate carrier with mag pouches, shoulder straps and a velcro panel
    vest(s, (x, y) => (x === 3 || y === 3 ? OLIVE.hi : x === 12 || y === 13 ? OLIVE.deep : OLIVE.base));
    s.r(5, 9, 6, 4, OLIVE.sh);
    for (const x of [5, 7, 9]) { s.r(x, 9, 2, 3, OLIVE.base); s.hl(x, x + 1, 9, OLIVE.hi); s.p(x + 1, 11, OLIVE.deep); }
    s.r(6, 6, 4, 2, OLIVE.deep); s.hl(6, 9, 6, '#5a6038');
    s.vl(4, 4, 12, OLIVE.sh); s.vl(11, 4, 12, OLIVE.deep);
  },
  kevlar_helmet(s) {
    // olive ballistic helmet: low dome, flared rim, NVG mount and strap
    helmetDome(s, OLIVE, 3, 10);
    s.hl(1, 14, 10, OLIVE.sh); s.hl(2, 13, 11, OLIVE.deep);
    s.r(6, 7, 4, 2, POLY.base); s.p(6, 7, POLY.hi); // mount plate
    s.p(4, 5, OLIVE.hi); s.p(5, 4, OLIVE.hi);
    s.vl(2, 11, 13, '#3a3822'); s.vl(13, 11, 13, '#3a3822'); s.hl(3, 12, 14, '#3a3822');
    for (const x of [3, 12]) s.p(x, 8, OLIVE.deep);
  },
  juggernaut_armor(s) {
    // bulky dark plate: rounded breastplate in overlapping bands, faulds, huge domed pauldrons
    const D: Ramp3 = { hi: '#a2aab4', base: '#5a616a', sh: '#3c4048', deep: '#202226' };
    for (let y = 4; y <= 11; y++) {
      const inset = y >= 10 ? y - 9 : 0;
      for (let x = 3 + inset; x <= 12 - inset; x++) {
        if (y === 4 && x >= 6 && x <= 9) continue;
        const d = (x - 7.5) / 5;
        s.p(x, y, d < -0.55 ? D.hi : d < 0.05 ? D.base : d < 0.6 ? D.sh : D.deep);
      }
    }
    s.hl(6, 9, 5, D.deep); s.hl(6, 9, 3, D.sh); s.hl(6, 9, 2, D.base); // high gorget
    s.vl(7, 6, 10, D.hi); s.vl(8, 6, 10, D.sh); s.hl(4, 11, 8, D.deep);
    for (const y of [12, 13, 14]) { s.hl(4, 11, y, y === 12 ? D.base : y === 13 ? D.sh : D.deep); s.p(4, y, D.hi); }
    s.hl(4, 11, 11, D.deep);
    s.ell(2.5, 4.5, 2.6, 2.4, D.base); s.p(1, 3, D.hi); s.p(2, 2, D.hi); s.p(0, 4, D.hi); s.hl(0, 4, 7, D.sh);
    s.ell(12.5, 4.5, 2.6, 2.4, D.sh); s.p(12, 2, D.base); s.p(13, 2, D.base); s.hl(11, 15, 7, D.deep); s.p(15, 5, D.deep);
    for (const [x, y] of [[5, 6], [10, 6], [2, 5], [13, 5], [6, 13], [9, 13]] as [number, number][]) s.p(x, y, '#d8e0e8');
  },
  night_vision(s) {
    // twin-tube goggles with green lenses on a head strap
    s.hl(1, 14, 8, '#2a2c22'); s.hl(1, 14, 9, '#1c1e16'); // strap
    s.r(3, 5, 10, 5, POLY.base); s.hl(3, 12, 5, POLY.hi); s.hl(3, 12, 9, POLY.sh);
    for (const x of [3, 9]) {
      s.r(x, 6, 4, 4, GUNMETAL.base); s.hl(x, x + 3, 6, GUNMETAL.hi);
      s.r(x + 1, 7, 2, 2, '#38e070'); s.p(x + 1, 7, '#b8ffc8'); s.p(x + 2, 8, '#1a8a3a');
    }
    s.r(7, 3, 2, 3, POLY.sh); s.p(7, 3, POLY.hi); s.r(6, 2, 4, 1, GUNMETAL.base); // mount arm
  },

  // ================================================================ carried tools (no held sprite)
  gourd(s) {
    // bottle gourd with a wooden stopper and a cord strap
    const G: Ramp3 = { hi: '#e8c878', base: '#c89a48', sh: '#9a7030', deep: '#6a4a1e' };
    circleish(s, 8, 11, 3.8, G); circleish(s, 8, 6, 2.2, G);
    s.r(7, 2, 2, 2, WOOD_DARK.base); s.p(7, 2, WOOD.hi);
    s.hl(5, 11, 8, G.sh); s.line(4, 8, 6, 4, CORD); s.line(10, 4, 12, 8, CORD_SH); s.hl(6, 10, 4, CORD);
  },
  water_jug(s) {
    // blue plastic jerrycan with a handle and screw cap
    const B: Ramp3 = { hi: '#7ab8e8', base: '#3a84c8', sh: '#28609a', deep: '#1a406a' };
    s.r(3, 5, 10, 9, B.base); s.vl(3, 5, 13, B.hi); s.vl(12, 5, 13, B.sh); s.hl(3, 12, 13, B.deep);
    s.r(4, 2, 5, 3, B.base); s.r(5, 3, 3, 1, '#1a2a3a'); s.hl(4, 8, 2, B.hi); // handle
    s.r(10, 3, 2, 2, '#e8e0cc'); s.p(10, 3, '#ffffff'); // cap
    s.line(4, 7, 11, 12, B.sh); s.line(4, 12, 11, 7, B.sh); // embossed X
    s.hl(4, 11, 9, '#9ad0f4');
  },
  sleeping_bag(s) {
    // rolled bag with two straps and a spiral end
    const B: Ramp3 = { hi: '#8aa0c8', base: '#5a6e9a', sh: '#3e4e72', deep: '#283450' };
    s.r(4, 4, 10, 8, B.base); s.hl(4, 13, 4, B.hi); s.hl(4, 13, 11, B.deep); s.hl(4, 13, 5, B.hi);
    s.ell(3.5, 8, 2.6, 4, B.sh); s.ell(3.5, 8, 1.6, 2.8, B.base); s.ell(3.5, 8, 0.8, 1.4, '#e8d8a8');
    for (const x of [7, 11]) { s.vl(x, 3, 12, LEATHER.sh); s.p(x, 7, GOLD.base); }
    s.vl(13, 5, 10, B.sh);
  },
  backpack(s) { pack(s, { hi: '#a89870', base: '#7a6b46', sh: '#56492e', deep: '#3a311e' }, false); },
  large_backpack(s) { pack(s, OLIVE, true); },
  lockpick(s) {
    // open leather roll with three picks and a tension wrench
    s.r(2, 8, 12, 6, LEATHER.base); s.hl(2, 13, 8, LEATHER.hi); s.hl(2, 13, 13, LEATHER.deep); s.vl(13, 8, 13, LEATHER.sh);
    for (const [x, top] of [[4, 2], [6, 3], [8, 1]] as [number, number][]) {
      s.vl(x, top, 10, STEEL.base); s.p(x, top, STEEL.hi); s.p(x + 1, top, STEEL.sh); s.vl(x, 9, 11, POLY.base);
    }
    s.p(9, 2, STEEL.sh); s.p(5, 3, STEEL.sh);
    s.hl(10, 13, 4, STEEL.base); s.vl(10, 4, 10, STEEL.sh); s.p(13, 5, STEEL.sh); // wrench
    s.hl(3, 12, 11, LEATHER.sh);
  },

  // ================================================================ attachments
  scope(s) {
    s.r(2, 6, 12, 4, POLY.base); s.hl(2, 13, 6, POLY.hi); s.hl(2, 13, 9, POLY.sh);
    s.r(0, 5, 3, 6, POLY.base); s.vl(0, 5, 10, POLY.hi); s.r(12, 5, 4, 6, POLY.base); s.hl(12, 15, 5, POLY.hi);
    s.vl(15, 6, 9, GLASS); s.p(15, 6, '#d8f6ff'); s.vl(0, 6, 9, '#1c3a48');
    s.r(7, 4, 2, 2, GUNMETAL.base); s.p(7, 4, GUNMETAL.hi); s.r(7, 10, 2, 1, GUNMETAL.base); // turrets
    s.r(4, 10, 2, 2, GUNMETAL.sh); s.r(10, 10, 2, 2, GUNMETAL.sh); // rings
  },
  laser_sight(s) {
    s.r(3, 6, 8, 5, POLY.base); s.hl(3, 10, 6, POLY.hi); s.hl(3, 10, 10, POLY.sh); s.vl(10, 6, 10, POLY.deep);
    s.r(4, 11, 6, 2, GUNMETAL.base); s.hl(4, 9, 12, GUNMETAL.sh); // rail clamp
    s.p(11, 8, '#ff4a3a'); s.p(11, 7, '#ff9a8a'); s.p(6, 8, '#3a3e46'); s.p(5, 8, '#c8302c');
    for (const x of [12, 13, 14, 15]) s.pa(x, 8, '#ff3a2a', 1 - (x - 12) * 0.2);
  },
  silencer(s) {
    for (let i = 0; i < 10; i++) {
      const x = 3 + i, y = 12 - i;
      s.p(x, y, POLY.hi); s.p(x + 1, y, POLY.base); s.p(x + 1, y + 1, POLY.sh); s.p(x + 2, y + 1, POLY.deep);
      s.p(x + 2, y, POLY.base);
    }
    s.p(13, 2, '#121214'); s.p(14, 2, POLY.base); s.p(13, 1, POLY.hi);
    s.p(3, 13, STEEL.base); s.p(2, 13, STEEL.hi); s.p(3, 14, STEEL.sh); s.p(2, 14, STEEL.base); // threads
  },

  // ================================================================ food & drink
  flatbread(s) {
    s.ell(8, 9, 6.5, 4.5, '#d8a860'); s.ell(7, 8, 5, 3.2, '#ecc47a'); s.hl(3, 12, 13, '#a8743a');
    for (const [x, y] of [[5, 8], [9, 7], [11, 10], [7, 11], [4, 10]] as [number, number][]) s.p(x, y, '#7a4a22');
    s.p(6, 6, '#fbe0a0'); s.p(10, 9, '#a8743a');
  },
  porridge(s) {
    bowl(s, WOOD, { hi: '#fff4d8', base: '#e8d8b0', sh: '#c8b488', deep: '#a8946a' }, true);
    s.p(6, 8, '#a04060'); s.p(9, 9, '#c89a48'); s.line(10, 9, 13, 4, WOOD_DARK.hi); s.p(13, 3, WOOD_DARK.base); // spoon
  },
  fish_soup(s) {
    bowl(s, CERAMIC, { hi: '#f0c890', base: '#d8a060', sh: '#b07a3a', deep: '#7a4a22' }, true);
    s.p(10, 7, '#8aa4b4'); s.p(11, 6, '#8aa4b4'); s.p(12, 6, '#6a8496'); s.p(12, 5, '#5a7488'); s.p(13, 4, '#6a8496'); // fish tail
    s.p(6, 8, '#6aa040'); s.p(8, 9, '#f0e6cc');
  },
  vegetable_soup(s) {
    bowl(s, { hi: '#a8c8e8', base: '#6a96c4', sh: '#4a6e98', deep: '#2e4a6c' }, { hi: '#e8b860', base: '#d0783a', sh: '#a8582a', deep: '#6a3418' }, true);
    s.p(5, 8, '#6aa040'); s.p(7, 9, '#e8e060'); s.p(9, 8, '#6aa040'); s.p(10, 9, '#f09a48');
  },
  meat_pie(s) {
    // golden crust in a tin with crimped edge and steam vents
    s.hl(2, 13, 12, METAL.sh); s.hl(3, 12, 13, METAL.deep);
    s.ell(7.5, 9, 6, 3.4, '#c88a3a'); s.ell(7, 8, 4.8, 2.4, '#e8b05a');
    for (let x = 2; x <= 13; x += 2) s.p(x, 10, '#a86a28');
    s.p(5, 8, '#7a3a20'); s.p(6, 9, '#7a3a20'); s.p(9, 8, '#7a3a20'); s.p(10, 7, '#7a3a20');
    s.p(6, 7, '#fbd890'); steam(s, 5, 5);
  },
  pemmican(s) {
    // dark pressed bars with berry specks, tied with cord on a leaf
    s.r(2, 11, 12, 3, LEAF.base); s.hl(2, 13, 11, LEAF.hi); s.p(13, 13, LEAF.sh);
    for (const [x, y] of [[3, 6], [8, 5]] as [number, number][]) {
      s.r(x, y, 5, 6, '#6a3a24'); s.hl(x, x + 4, y, '#8a5434'); s.vl(x + 4, y, y + 5, '#4a2618');
      s.p(x + 1, y + 2, '#c8304a'); s.p(x + 3, y + 3, '#4a5aa8'); s.p(x + 2, y + 4, '#e8d8b0');
    }
    s.hl(2, 13, 8, CORD); s.p(13, 8, CORD_SH);
  },
  smoked_fish(s) {
    // fish hung by a cord through the gill, deep amber from the smokehouse
    s.vl(8, 0, 2, CORD); s.p(8, 3, CORD_SH);
    for (let y = 3; y <= 12; y++) {
      const half = y < 5 ? 1 + (y - 3) : y > 10 ? 1 : 2.5;
      for (let x = Math.round(8 - half); x <= Math.round(7.5 + half); x++) s.p(x, y, x < 7 ? '#d89a48' : x > 8 ? '#7a4a1e' : '#b8742e');
    }
    s.p(7, 4, '#1e1410'); s.r(6, 13, 4, 2, '#8a5222'); s.p(5, 14, '#6a3a18'); s.p(10, 14, '#6a3a18');
    for (const y of [6, 8, 10]) s.hl(7, 9, y, '#8a5222');
    s.p(11, 5, '#c8c8c8'); s.p(12, 4, '#a8a8a8'); s.p(11, 3, '#c8c8c8'); // smoke
  },
  berry_tea(s) { mug(s, CLAY, '#8a2a48', '#c85a7a'); s.p(9, 4, '#4a5aa8'); },
  herbal_tea(s) { mug(s, CERAMIC, '#7a8a3a', '#a8b85a'); s.p(9, 4, '#55903e'); s.p(10, 3, '#76ac52'); },
  coffee(s) {
    tin(s, 3, 13, { hi: '#8a5a34', base: '#5e3a22', sh: '#422816', deep: '#2a180c' });
    s.ell(7.5, 8, 1.8, 1.4, '#c8955a'); s.vl(7, 7, 9, '#5e3a22'); s.p(8, 7, '#e8b880');
    s.p(5, 4, '#ffffff');
  },
  soda(s) {
    // red can with a white swoosh, ring pull
    s.r(5, 4, 6, 10, '#c8302c'); s.vl(5, 4, 13, '#e86058'); s.vl(10, 4, 13, '#8e2420');
    s.hl(5, 10, 3, METAL.base); s.hl(6, 9, 2, METAL.hi); s.p(8, 2, METAL.sh); s.hl(5, 10, 14, METAL.sh);
    s.line(5, 10, 10, 7, '#ffffff'); s.line(5, 11, 10, 8, '#f0d8d8');
  },
  chocolate(s) {
    // half-unwrapped bar: segmented brown chocolate, red and gold wrapper
    s.r(2, 4, 12, 9, '#5a3422'); s.hl(2, 13, 4, '#7a4a30');
    for (let y = 4; y <= 7; y++) for (let x = 2; x <= 13; x++) if (x % 3 === 1 || y === 7) s.p(x, y, '#3e2216');
    s.r(2, 8, 12, 5, '#b8302c'); s.hl(2, 13, 8, GOLD.base); s.hl(2, 13, 12, '#7a1e1a'); s.r(5, 9, 6, 2, GOLD.hi);
    s.p(3, 5, '#8a5a3a');
  },
  energy_bar(s) {
    // shiny wrapper diagonal, crimped ends
    for (let i = 0; i < 10; i++) {
      const x = 2 + i, y = 12 - i;
      s.p(x, y, '#f0a030'); s.p(x + 1, y, '#f0a030'); s.p(x + 1, y + 1, '#c87a18'); s.p(x + 2, y + 1, '#c87a18'); s.p(x, y - 1, '#ffd078'); s.p(x + 2, y + 2, '#8a5210');
    }
    for (const [x, y] of [[1, 13], [2, 14], [12, 3], [13, 4]] as [number, number][]) s.p(x, y, METAL.hi);
    s.p(6, 9, '#ffffff'); s.p(7, 8, '#3a5ab0'); s.p(8, 7, '#3a5ab0');
  },
  crackers(s) {
    for (const [x, y] of [[2, 7], [6, 4], [8, 8]] as [number, number][]) {
      s.r(x, y, 6, 6, '#e8c47a'); s.hl(x, x + 5, y, '#f8dc9a'); s.vl(x + 5, y, y + 5, '#b88a44'); s.hl(x, x + 5, y + 5, '#b88a44');
      for (const [dx, dy] of [[1, 2], [4, 2], [1, 4], [4, 4], [2, 3]] as [number, number][]) s.p(x + dx, y + dy, '#a87a3a');
    }
  },
  canned_beans(s) {
    tin(s, 4, 13, { hi: '#f0a050', base: '#d8782c', sh: '#a8561a', deep: '#6a3410' });
    for (const [x, y] of [[6, 8], [8, 9], [9, 7], [7, 10]] as [number, number][]) { s.p(x, y, '#a04a2a'); s.p(x + 1, y, '#7a3018'); }
  },
  canned_fish(s) {
    // flat oval sardine tin with the lid half rolled back on its key
    s.ell(8, 10, 6.5, 3.4, METAL.sh); s.ell(8, 9.5, 6, 2.8, METAL.base); s.hl(3, 12, 8, METAL.hi);
    s.ell(9, 10, 4, 1.8, '#8aa4b4'); s.hl(6, 12, 9, '#b8ccd6'); s.p(6, 10, '#5a7488');
    s.line(2, 9, 5, 6, METAL.hi); s.r(3, 5, 4, 2, METAL.base); s.p(4, 4, METAL.hi); // rolled lid + key
    s.r(11, 11, 3, 2, '#3a72b0');
  },
  mre(s) {
    // tan sealed pouch, dark label block
    s.r(3, 2, 10, 13, TANP.base); s.vl(3, 2, 14, TANP.hi); s.vl(12, 2, 14, TANP.sh); s.hl(3, 12, 14, TANP.deep);
    s.hl(3, 12, 2, TANP.hi); for (let x = 3; x <= 12; x += 2) s.p(x, 3, TANP.sh);
    s.r(5, 6, 6, 5, '#3a3226'); s.hl(6, 9, 7, '#c8b898'); s.hl(6, 10, 9, '#8a7e64');
  },

  // ================================================================ medical
  herbal_poultice(s) {
    // cloth bundle tied with cord, green herbs showing through
    s.ell(8, 10, 5.5, 4, CLOTH.base); s.ell(7, 9, 3.5, 2.5, CLOTH.hi); s.hl(4, 12, 13, CLOTH.sh);
    s.p(6, 10, '#76ac52'); s.p(9, 11, '#55903e'); s.p(10, 9, '#76ac52'); s.p(5, 12, '#55903e');
    s.r(6, 4, 4, 3, CLOTH.base); s.p(6, 4, CLOTH.hi); s.hl(6, 9, 6, CORD_SH); s.p(10, 6, CORD); s.p(11, 7, CORD);
    s.p(7, 3, '#76ac52'); s.p(8, 2, '#94c266');
  },
  suture_kit(s) {
    // small tin case, curved needle and a loop of thread
    s.r(2, 7, 12, 7, METAL.base); s.hl(2, 13, 7, METAL.hi); s.hl(2, 13, 13, METAL.deep); s.vl(13, 7, 13, METAL.sh);
    s.r(3, 8, 10, 5, '#e8e2d4'); s.hl(3, 12, 8, '#ffffff');
    s.p(5, 11, METAL.sh); s.p(6, 10, METAL.sh); s.p(7, 9, METAL.base); s.p(8, 9, METAL.base); s.p(9, 10, METAL.hi); // curved needle
    s.line(9, 10, 12, 11, '#3a72b0'); s.p(11, 12, '#3a72b0');
    s.r(4, 4, 8, 3, '#c8302c'); s.hl(4, 11, 4, '#e86058'); s.vl(8, 4, 6, '#ffffff'); s.hl(7, 9, 5, '#ffffff');
  },
  painkillers(s) {
    // orange pill bottle, white cap, a couple of tablets
    s.r(4, 5, 6, 9, '#e88a2a'); s.vl(4, 5, 13, '#f8b060'); s.vl(9, 5, 13, '#b05e14'); s.hl(4, 9, 13, '#7a3e0c');
    s.r(4, 7, 6, 4, '#f6f0e0'); s.hl(5, 8, 8, '#9a948a'); s.hl(5, 7, 9, '#c8c2b8');
    s.r(3, 2, 8, 3, '#f6f0e0'); s.hl(3, 10, 2, '#ffffff'); s.hl(3, 10, 4, '#c8c2b8');
    s.ell(12.5, 12.5, 1.4, 1, '#ffffff'); s.p(13, 13, '#c8c2b8'); s.ell(12, 9.5, 1.2, 0.9, '#f6f0e0');
  },
  antibiotics(s) {
    // blister pack of red/white capsules
    s.r(2, 3, 12, 11, SILVER.sh); s.hl(2, 13, 3, SILVER.base); s.vl(2, 3, 13, SILVER.base); s.hl(2, 13, 13, SILVER.deep);
    for (const y of [4, 8]) for (const x of [3, 7, 11]) {
      s.r(x, y + 1, 2, 3, SILVER.hi);
      s.p(x, y + 1, '#c8302c'); s.p(x + 1, y + 1, '#e86058'); s.p(x, y + 2, '#c8302c'); s.p(x + 1, y + 2, '#c8302c');
      s.p(x, y + 3, '#f6f0e0'); s.p(x + 1, y + 3, '#c8c2b8');
    }
    s.p(11, 9, SILVER.sh); s.p(12, 9, SILVER.sh); s.p(11, 10, SILVER.deep); s.p(12, 11, SILVER.deep); // one popped
  },
  adrenaline_shot(s) {
    // auto-injector pen: yellow body, blue safety cap, orange tip
    for (let i = 0; i < 10; i++) {
      const x = 3 + i, y = 12 - i;
      const R = i < 2 ? { hi: '#7ab8e8', base: '#3a84c8', sh: '#28609a' } : i > 8 ? { hi: '#ffb05a', base: '#e8781e', sh: '#b2520e' } : { hi: '#fff09a', base: '#f2d040', sh: '#c4a016' };
      s.p(x, y, R.hi); s.p(x + 1, y, R.base); s.p(x + 1, y + 1, R.sh); s.p(x + 2, y + 1, R.sh);
    }
    s.p(7, 8, '#2a2620'); s.p(8, 7, '#2a2620'); s.p(8, 8, '#e8e0cc'); // window
    s.p(13, 2, '#e8781e'); s.p(14, 2, '#b2520e');
  },
  blood_bag(s) {
    // red bag with a white label, a hanger hole and a tube
    s.r(3, 2, 9, 11, '#a81e24'); s.vl(3, 2, 12, '#d84a4a'); s.vl(11, 2, 12, '#701418'); s.hl(3, 11, 12, '#5a1014');
    s.hl(4, 10, 2, '#e8e2d4'); s.p(7, 2, '#3a2c2c'); s.p(5, 4, '#e86a6a');
    s.r(5, 6, 5, 4, '#f6f0e0'); s.hl(6, 8, 7, '#c8302c'); s.hl(6, 9, 8, '#9a948a');
    s.vl(7, 13, 14, '#c8c2b8'); s.p(8, 15, '#c8c2b8'); s.p(9, 15, '#a8a298'); s.p(10, 14, '#c8c2b8');
  },
};

const PUFF: Ramp3 = { hi: '#e88a5e', base: '#c0603a', sh: '#8e432a', deep: '#5e2a1c' };
const TANP: Ramp3 = { hi: '#c8b088', base: '#a89068', sh: '#7a6848', deep: '#544630' };

void HQ; void BLADE; void STONE; void RED; void IRON;
