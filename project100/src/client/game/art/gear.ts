/**
 * Equipment art for the crafting tiers, merged into the icon / held tables in items.ts.
 *
 *   primitive  bone, wood, knapped stone, sinew and hide: rough warm browns
 *   salvage    dull rusty scrap metal, pipe, duct tape, nails
 *   gunsmith   clean blue-grey steel and walnut
 *   military   dark gunmetal, black polymer, olive drab: sleek
 *
 * Held sprites follow the items.ts convention (16x16, grip near the lower-left, pointing up-right
 * or, for guns, pointing right). Long guns are drawn into a 20x20 canvas with a +2,+2 translation
 * so the grip keeps the same offset from the canvas centre, which the renderer centres on the hand.
 */
import { Spr, mix } from './px';
import { WOOD, WOOD_DARK, METAL, RUST, STONE, GOLD, CLOTH, FIRE, type Ramp3 } from './palette';

// ------------------------------------------------------------------ materials

export const LEATHER: Ramp3 = { hi: '#c08a5a', base: '#9a643c', sh: '#6e4428', deep: '#4a2c1a' };
export const BLADE: Ramp3 = { hi: '#f0f4f6', base: '#b8c2ca', sh: '#7e8a96', deep: '#525c68' };
export const DARKMETAL: Ramp3 = { hi: '#7a828c', base: '#4e545c', sh: '#363a40', deep: '#22252a' };

export const BONE: Ramp3 = { hi: '#fbf4e2', base: '#e0d3b0', sh: '#ad9e7a', deep: '#75674c' };
export const FLINT: Ramp3 = { hi: '#b2aa9c', base: '#857d70', sh: '#5f584f', deep: '#3e3a35' };
export const CORD = '#c9ad78';
export const CORD_SH = '#8a7048';
export const SCRAPM: Ramp3 = { hi: '#b4afa4', base: '#87827a', sh: '#605b55', deep: '#403d39' };
export const TAPE: Ramp3 = { hi: '#d4d8d8', base: '#a6aaac', sh: '#7a7e84', deep: '#55585e' };
export const BLACKTAPE = '#2c2a2c';
export const STEEL: Ramp3 = { hi: '#f2f6fa', base: '#b2bfcc', sh: '#76838f', deep: '#4b5560' };
export const BLUED: Ramp3 = { hi: '#8c98aa', base: '#5a6578', sh: '#3c4556', deep: '#262d3a' };
export const WALNUT: Ramp3 = { hi: '#c4884e', base: '#955d31', sh: '#6a3f1f', deep: '#442713' };
export const GUNMETAL: Ramp3 = { hi: '#8a929c', base: '#535961', sh: '#383c43', deep: '#22252a' };
export const POLY: Ramp3 = { hi: '#646872', base: '#3c3f46', sh: '#2a2c31', deep: '#18191c' };
export const OLIVE: Ramp3 = { hi: '#8e9862', base: '#666e42', sh: '#484f2e', deep: '#2f341d' };
export const HQ: Ramp3 = { hi: '#f4fcff', base: '#aed4ea', sh: '#6c9cbc', deep: '#3f6486' };
export const GLASS = '#6fd6f0';
export const BRASS: Ramp3 = GOLD;
export const COPPER = '#c86a3a';

/** 2-px thick diagonal going up-right from (x,y), `n` steps. Lit on the upper-left side. */
export function shaft(s: Spr, x: number, y: number, n: number, R: Ramp3) {
  for (let i = 0; i < n; i++) {
    s.p(x + i, y - i, R.hi);
    s.p(x + i + 1, y - i, R.base);
    s.p(x + i + 1, y - i + 1, R.sh);
  }
}

/** Horizontal block lit on top, shaded on the bottom row. */
export function blk(s: Spr, x: number, y: number, w: number, h: number, R: Ramp3) {
  s.r(x, y, w, h, R.base);
  s.hl(x, x + w - 1, y, R.hi);
  if (h > 1) s.hl(x, x + w - 1, y + h - 1, R.sh);
}

/** Rough lump (rocks, ore, charcoal) with top-left light. */
export function lump(s: Spr, cx: number, cy: number, rx: number, ry: number, R: Ramp3, seed = 0) {
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
    const dx = (x - cx) / (rx + 0.35), dy = (y - cy) / (ry + 0.35);
    const k = ((x * 7 + y * 13 + seed * 5) % 5) * 0.03;
    if (dx * dx + dy * dy > 1 - k) continue;
    const d = dx * 0.7 + dy;
    s.p(x, y, d < -0.6 ? R.hi : d < 0.25 ? R.base : d < 0.8 ? R.sh : R.deep);
  }
}

// ------------------------------------------------------------------ primitive tools & weapons

function stoneAxe(s: Spr) {
  shaft(s, 2, 14, 9, WOOD);
  // knapped stone wedge lashed to the haft
  const rows: [number, number, number][] = [[2, 10, 12], [3, 9, 13], [4, 9, 14], [5, 9, 14], [6, 10, 13], [7, 11, 12]];
  for (const [y, a, b] of rows) for (let x = a; x <= b; x++) {
    const d = (x - 11.5) * 0.6 + (y - 4.5);
    s.p(x, y, d < -1.6 ? FLINT.hi : d < 0.6 ? FLINT.base : d < 2 ? FLINT.sh : FLINT.deep);
  }
  s.p(13, 3, FLINT.hi); s.p(14, 4, FLINT.base); s.p(11, 4, FLINT.sh); s.p(12, 6, FLINT.hi); // chipped facets
  // sinew lashing around haft + head
  s.p(8, 6, CORD); s.p(9, 7, CORD_SH); s.p(9, 6, CORD); s.p(10, 7, CORD_SH); s.p(8, 7, CORD_SH);
}

function stonePickaxe(s: Spr) {
  shaft(s, 2, 14, 9, WOOD);
  // two-pointed stone head across the haft tip, thick in the middle
  const pts: [number, number, number][] = [
    [4, 3, 0], [5, 3, 1], [6, 3, 1], [7, 4, 1], [8, 4, 2], [9, 4, 2], [10, 5, 2], [11, 6, 1], [12, 7, 1], [12, 8, 1], [13, 9, 0], [13, 10, 0],
  ];
  for (const [x, y, t] of pts) {
    s.p(x, y, FLINT.base); s.p(x, y - 1, FLINT.hi);
    for (let k = 1; k <= t; k++) s.p(x, y + k, k === t ? FLINT.sh : FLINT.base);
  }
  s.p(3, 3, FLINT.sh); s.p(14, 11, FLINT.deep); s.p(7, 3, FLINT.hi); s.p(11, 5, FLINT.sh);
  s.p(9, 6, CORD); s.p(10, 7, CORD_SH); s.p(8, 7, CORD); s.p(10, 6, CORD_SH);
}

function metalAxe(s: Spr) {
  shaft(s, 2, 14, 9, WOOD);
  // forged steel head: wedge with a bright bevelled edge
  s.r(8, 3, 4, 4, STEEL.base);
  s.p(8, 3, STEEL.hi); s.p(9, 3, STEEL.hi); s.p(8, 4, STEEL.hi);
  s.vl(12, 2, 7, BLADE.hi); s.vl(13, 1, 7, STEEL.hi); s.p(13, 8, STEEL.sh); s.p(12, 8, STEEL.sh);
  s.p(14, 1, BLADE.hi); s.p(14, 2, '#ffffff'); s.vl(14, 3, 6, STEEL.base); s.p(14, 7, STEEL.sh);
  s.hl(8, 11, 7, STEEL.sh);
  s.p(7, 5, STEEL.deep); s.p(10, 5, STEEL.sh);
}

function metalPickaxe(s: Spr) {
  shaft(s, 2, 14, 9, WOOD);
  const pts: [number, number][] = [[4, 2], [5, 2], [6, 2], [7, 3], [8, 3], [9, 4], [10, 4], [11, 5], [12, 6], [12, 7], [13, 8], [13, 9], [14, 10], [14, 11]];
  for (const [x, y] of pts) { s.p(x, y, STEEL.base); s.p(x, y - 1, STEEL.hi); s.p(x, y + 1, STEEL.sh); }
  s.p(3, 2, '#ffffff'); s.p(14, 12, STEEL.deep);
  s.r(9, 4, 3, 3, BLUED.base); s.p(9, 4, BLUED.hi); s.p(11, 6, BLUED.sh);
}

function rockHeld(s: Spr) {
  lump(s, 6, 10.5, 3.2, 2.6, STONE, 3);
  s.p(4, 9, STONE.hi); s.p(7, 11, STONE.deep); s.p(8, 10, STONE.sh);
}

function boneClub(s: Spr) {
  // leather-wrapped grip, bone shaft, knobbly femur head
  shaft(s, 2, 14, 3, LEATHER);
  shaft(s, 5, 11, 5, BONE);
  s.ell(11.5, 4.5, 2.4, 2.2, BONE.base);
  s.ell(13.5, 2.5, 1.6, 1.5, BONE.base);
  s.p(10, 3, BONE.hi); s.p(11, 3, BONE.hi); s.p(13, 1, BONE.hi); s.p(10, 4, BONE.hi);
  s.p(13, 5, BONE.sh); s.p(12, 6, BONE.sh); s.p(14, 3, BONE.sh); s.p(12, 3, BONE.sh); s.p(11, 6, BONE.deep);
  s.p(5, 12, CORD); s.p(3, 14, CORD); // binding ends
}

function boneKnife(s: Spr) {
  shaft(s, 3, 13, 3, LEATHER);
  s.p(4, 12, CORD); s.p(5, 11, CORD);
  // jagged bone blade
  for (let i = 0; i < 6; i++) {
    s.p(6 + i, 10 - i, BONE.hi); s.p(7 + i, 10 - i, BONE.base);
    s.p(7 + i, 11 - i, (i & 1) ? BONE.sh : BONE.deep);
  }
  s.p(13, 3, BONE.hi); s.p(13, 4, BONE.sh);
  s.p(6, 11, BONE.sh); s.p(5, 10, BONE.base);
}

function torch(s: Spr) {
  shaft(s, 2, 14, 7, WOOD);
  // charred cloth wrap
  s.r(8, 5, 3, 3, CLOTH.sh); s.p(8, 5, CLOTH.base); s.p(10, 7, '#4a3a2a'); s.p(9, 7, '#5a4632'); s.p(11, 5, CLOTH.deep); s.p(11, 6, '#3a2c22');
  // flame
  const F: [number, number, string][] = [
    [12, 0, FIRE.red], [11, 1, FIRE.orange], [12, 1, FIRE.orange], [13, 1, FIRE.red],
    [10, 2, FIRE.orange], [11, 2, FIRE.yellow], [12, 2, FIRE.yellow], [13, 2, FIRE.orange],
    [9, 3, FIRE.orange], [10, 3, FIRE.yellow], [11, 3, FIRE.white], [12, 3, FIRE.yellow], [13, 3, FIRE.orange],
    [9, 4, FIRE.red], [10, 4, FIRE.yellow], [11, 4, FIRE.white], [12, 4, FIRE.orange], [14, 2, FIRE.red],
  ];
  for (const [x, y, c] of F) s.p(x, y, c);
}

// ------------------------------------------------------------------ salvage / forged melee

function machete(s: Spr) {
  // black-tape grip, small guard, long broad blade widening toward the tip
  shaft(s, 2, 14, 3, { hi: '#4a484a', base: BLACKTAPE, sh: '#1c1a1c', deep: '#101010' });
  s.p(4, 12, TAPE.sh); s.p(3, 13, TAPE.sh);
  s.p(5, 10, SCRAPM.base); s.p(6, 12, SCRAPM.sh); s.p(6, 11, SCRAPM.sh);
  for (let i = 0; i < 8; i++) {
    const w = i < 3 ? 2 : 3;
    s.p(6 + i, 10 - i, BLADE.hi);
    s.p(7 + i, 10 - i, BLADE.base);
    s.p(7 + i, 11 - i, w === 3 ? BLADE.base : BLADE.sh);
    if (w === 3) s.p(8 + i, 11 - i, BLADE.sh);
  }
  s.p(14, 3, BLADE.hi); s.p(15, 3, BLADE.sh); s.p(15, 4, BLADE.sh);
  s.p(9, 7, RUST.base); s.p(11, 6, RUST.sh); // salvage rust
}

function warHammer(s: Spr) {
  shaft(s, 1, 15, 9, WOOD_DARK);
  s.p(3, 13, STEEL.sh); s.p(4, 13, STEEL.sh); s.p(7, 9, STEEL.sh); s.p(8, 9, STEEL.sh); // bands
  // massive square steel head with a back spike
  s.r(9, 1, 6, 5, STEEL.base);
  s.hl(9, 14, 1, STEEL.hi); s.vl(9, 1, 5, STEEL.hi); s.hl(10, 14, 5, STEEL.sh); s.vl(14, 2, 5, STEEL.sh);
  s.p(10, 2, '#ffffff'); s.p(11, 2, STEEL.hi);
  s.vl(15, 1, 5, STEEL.deep); s.p(15, 3, STEEL.sh); // striking face
  s.p(8, 2, STEEL.base); s.p(7, 2, STEEL.sh); s.p(6, 1, STEEL.sh); s.p(8, 3, STEEL.sh); // spike
  s.hl(10, 13, 6, STEEL.deep); // collar where the haft enters
}

// ------------------------------------------------------------------ throwables & charges

function molotov(s: Spr) {
  const G: Ramp3 = { hi: '#a6d8a0', base: '#4e8a52', sh: '#2f5e38', deep: '#1c3a24' };
  // bottle body (tilted), fuel inside, neck to the upper right
  s.ell(6, 10.5, 3.2, 3.2, G.base);
  s.p(4, 9, G.hi); s.p(5, 8, G.hi); s.p(4, 10, G.hi);
  for (let y = 11; y <= 13; y++) for (let x = 4; x <= 9; x++) if (s.has(x, y)) s.p(x, y, y === 11 ? '#e8a040' : '#c87a28');
  s.p(8, 13, G.sh); s.p(9, 12, G.sh);
  s.p(8, 7, G.base); s.p(9, 6, G.base); s.p(9, 7, G.sh); s.p(10, 6, G.sh); s.p(10, 5, G.base);
  // rag
  s.p(11, 4, CLOTH.base); s.p(11, 5, CLOTH.sh); s.p(12, 4, CLOTH.sh); s.p(12, 3, CLOTH.base); s.p(10, 4, CLOTH.hi);
  // little flame on the rag
  s.p(13, 2, FIRE.yellow); s.p(12, 2, FIRE.orange); s.p(13, 1, FIRE.orange); s.p(14, 1, FIRE.red); s.p(13, 0, FIRE.red); s.p(14, 2, FIRE.orange);
}

function pipeGrenade(s: Spr) {
  const P = STEEL;
  // pipe body with threaded end caps, tape band and a lit fuse
  s.r(5, 7, 6, 6, P.base); s.vl(5, 7, 12, P.hi); s.vl(6, 7, 12, mix(P.base, P.hi, 0.4)); s.vl(10, 7, 12, P.sh);
  s.r(4, 5, 8, 2, BLUED.base); s.hl(4, 11, 5, BLUED.hi); s.p(11, 6, BLUED.sh);
  s.r(4, 13, 8, 2, BLUED.base); s.hl(4, 11, 13, BLUED.hi); s.hl(4, 11, 14, BLUED.sh);
  s.hl(5, 10, 9, TAPE.base); s.hl(5, 10, 10, TAPE.sh); s.p(5, 9, TAPE.hi);
  s.p(8, 4, '#3a3028'); s.p(9, 3, '#3a3028'); s.p(10, 2, '#5a4632'); s.p(11, 1, FIRE.yellow); s.p(12, 0, FIRE.orange); s.p(12, 1, FIRE.red);
}

function demolition(s: Spr) {
  const C4: Ramp3 = { hi: '#e2dcb4', base: '#c4bc90', sh: '#968e66', deep: '#6a6446' };
  // four explosive bricks taped together
  s.r(1, 6, 14, 8, C4.base); s.hl(1, 14, 6, C4.hi); s.hl(1, 14, 13, C4.sh); s.vl(14, 6, 13, C4.sh); s.vl(1, 6, 13, C4.hi);
  s.vl(8, 7, 12, C4.deep); s.hl(2, 13, 10, C4.sh);
  for (const x of [4, 11]) { s.vl(x, 6, 13, BLACKTAPE); s.vl(x + 1, 6, 13, '#3c3a3c'); }
  // detonator with a red light and wires
  s.r(6, 3, 5, 4, POLY.base); s.hl(6, 10, 3, POLY.hi); s.hl(6, 10, 6, POLY.sh);
  s.p(9, 4, '#ff3a2a'); s.p(7, 4, '#40e070'); s.p(7, 5, POLY.deep);
  s.line(6, 4, 3, 2, '#c8302c'); s.line(10, 5, 13, 3, '#2e6ad0'); s.p(2, 2, '#c8302c'); s.p(14, 3, '#2e6ad0');
}

function satchel(s: Spr) {
  const B: Ramp3 = { hi: '#a4a070', base: '#7e7a4e', sh: '#5a5634', deep: '#3a3822' };
  s.r(3, 7, 10, 7, B.base); s.hl(3, 12, 7, B.hi); s.vl(3, 7, 13, B.hi); s.vl(12, 7, 13, B.sh); s.hl(3, 12, 13, B.sh);
  s.r(3, 6, 10, 3, mix(B.base, B.hi, 0.3)); s.hl(3, 12, 8, B.deep); s.p(8, 9, BRASS.base);
  s.line(4, 6, 7, 2, LEATHER.sh); s.line(11, 6, 8, 2, LEATHER.sh); s.hl(7, 8, 2, LEATHER.sh);
  s.vl(13, 9, 12, '#3a3028'); s.p(14, 9, '#3a3028'); s.p(15, 8, FIRE.yellow); s.p(15, 7, FIRE.orange);
}

// ------------------------------------------------------------------ power tools

function chainsaw(s: Spr) {
  const O: Ramp3 = { hi: '#ffb05a', base: '#e8781e', sh: '#b2520e', deep: '#783408' };
  // guide bar with chain teeth
  for (let i = 0; i < 8; i++) {
    const x = 7 + i, y = 9 - i;
    s.p(x, y, STEEL.hi); s.p(x + 1, y, STEEL.base); s.p(x + 1, y + 1, STEEL.sh);
    s.p(x - 1, y, (i & 1) ? GUNMETAL.base : GUNMETAL.deep); s.p(x + 2, y + 1, (i & 1) ? GUNMETAL.deep : GUNMETAL.base);
  }
  s.p(15, 1, STEEL.sh); s.p(14, 1, STEEL.base);
  // engine body
  s.r(1, 8, 7, 6, O.base); s.hl(1, 7, 8, O.hi); s.vl(1, 8, 13, O.hi); s.hl(1, 7, 13, O.sh); s.vl(7, 9, 13, O.sh);
  s.r(2, 10, 3, 2, GUNMETAL.base); s.p(2, 10, GUNMETAL.hi); s.p(3, 11, GUNMETAL.deep); // vents
  // top handle
  s.hl(2, 6, 6, POLY.base); s.p(2, 7, POLY.base); s.p(6, 7, POLY.base); s.hl(2, 6, 5, POLY.hi);
  s.p(8, 12, POLY.base); s.p(8, 13, POLY.sh); // rear grip
}

function jackhammer(s: Spr) {
  const Y: Ramp3 = { hi: '#ffe27a', base: '#e8b628', sh: '#b08414', deep: '#76560a' };
  // T handle at the lower-left, yellow motor body, steel chisel bit to the upper right
  s.line(0, 11, 4, 15, POLY.base); s.line(1, 11, 5, 15, POLY.sh); s.p(0, 11, POLY.hi);
  for (let i = 0; i < 5; i++) {
    const x = 3 + i, y = 12 - i;
    s.p(x, y, Y.hi); s.p(x + 1, y, Y.base); s.p(x + 2, y, Y.base); s.p(x + 1, y + 1, Y.sh); s.p(x + 2, y + 1, Y.sh); s.p(x + 3, y + 1, Y.deep);
  }
  s.p(5, 11, GUNMETAL.base); s.p(6, 10, GUNMETAL.base); s.p(7, 9, GUNMETAL.base); // grille stripe
  // collar
  s.p(8, 6, GUNMETAL.hi); s.p(9, 6, GUNMETAL.base); s.p(9, 7, GUNMETAL.sh); s.p(10, 7, GUNMETAL.sh); s.p(10, 6, GUNMETAL.base); s.p(9, 5, GUNMETAL.hi);
  // bit
  for (let i = 0; i < 4; i++) { s.p(10 + i, 5 - i, STEEL.hi); s.p(11 + i, 5 - i, STEEL.sh); }
  s.p(14, 1, '#ffffff'); s.p(15, 0, STEEL.base);
}

function binoculars(s: Spr) {
  const R = POLY;
  for (const x0 of [3, 9]) {
    s.r(x0, 5, 4, 8, R.base); s.vl(x0, 5, 12, R.hi); s.vl(x0 + 3, 5, 12, R.sh);
    s.r(x0, 12, 4, 2, GUNMETAL.base); s.hl(x0, x0 + 3, 12, STEEL.sh); s.hl(x0 + 1, x0 + 2, 13, GLASS); s.p(x0 + 1, 13, '#d8f6ff');
    s.r(x0 + 1, 3, 2, 2, GUNMETAL.base); s.p(x0 + 1, 3, GUNMETAL.hi);
    s.hl(x0, x0 + 3, 8, GUNMETAL.base);
  }
  s.r(7, 6, 2, 3, GUNMETAL.base); s.p(7, 6, STEEL.sh); s.p(8, 5, STEEL.base); // hinge + focus wheel
}

// ------------------------------------------------------------------ bows

function crossbow(s: Spr, held = false) {
  const e = held ? 1 : 0;
  // wooden stock
  s.r(0 - e, 6, 12 + e, 2, WOOD.base); s.hl(0 - e, 11, 6, WOOD.hi); s.hl(0 - e, 11, 7, WOOD.sh);
  s.r(0 - e, 8, 3, 1, WOOD.sh); s.p(0 - e, 8, WOOD.deep);
  s.p(4, 8, SCRAPM.sh); s.p(4, 9, SCRAPM.base); s.p(5, 9, SCRAPM.deep); // trigger
  // leaf-spring limbs of salvaged steel at the front
  const limb: [number, number][] = [[12, 4], [12, 5], [12, 6], [12, 7], [12, 8], [12, 9], [11, 3], [11, 10], [11, 2], [11, 11], [10, 1], [10, 12]];
  for (const [x, y] of limb) { s.p(x, y, SCRAPM.base); s.p(x + 1, y, SCRAPM.sh); }
  s.p(11, 2, SCRAPM.hi); s.p(12, 4, SCRAPM.hi); s.p(13, 6, RUST.base);
  // string drawn back to the nut + a bolt on the rail
  s.line(10, 1, 6, 5, '#e8e0cc'); s.line(10, 12, 6, 8, '#e8e0cc');
  s.hl(5, 14 + e, 5, WOOD_DARK.hi); s.p(15 + e, 5, BLADE.hi); s.p(14 + e, 4, BLADE.base); s.p(5, 4, '#c8402e');
}

function compoundBow(s: Spr) {
  // recurved black limbs with cams at the tips, steel riser + grip in the middle, twin cables
  const A = [13, 1], B = [1, 13], Cc = [3, 3];
  let px = -1, py = -1;
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const x = Math.round((1 - t) * (1 - t) * A[0] + 2 * (1 - t) * t * Cc[0] + t * t * B[0]);
    const y = Math.round((1 - t) * (1 - t) * A[1] + 2 * (1 - t) * t * Cc[1] + t * t * B[1]);
    if (x === px && y === py) continue;
    const mid = t > 0.35 && t < 0.65;
    s.p(x, y, mid ? STEEL.base : POLY.base); s.p(x + 1, y + 1, mid ? STEEL.sh : POLY.sh); s.p(x - 1, y, mid ? STEEL.hi : POLY.hi);
    px = x; py = y;
  }
  s.p(5, 6, LEATHER.base); s.p(6, 5, LEATHER.base); s.p(5, 5, LEATHER.hi); s.p(6, 6, LEATHER.sh);
  // cams
  s.r(13, 0, 2, 2, STEEL.base); s.p(13, 0, STEEL.hi); s.p(14, 1, GUNMETAL.deep);
  s.r(0, 13, 2, 2, STEEL.base); s.p(0, 13, STEEL.hi); s.p(1, 14, GUNMETAL.deep);
  s.line(14, 2, 2, 14, '#e8e0cc');
  s.line(13, 2, 2, 13, '#7a746a');
  s.p(8, 4, '#e04a3a'); s.p(7, 4, GUNMETAL.base); // sight
}

// ------------------------------------------------------------------ guns (horizontal, pointing right)

/** e = extra length for the held (20 px) version. */
type Gun = (s: Spr, held?: boolean) => void;

const pipePistol: Gun = (s) => {
  // pipe barrel with rust, joint coupling, taped plank grip, nail trigger
  s.hl(6, 14, 5, SCRAPM.hi); s.hl(6, 14, 6, SCRAPM.sh); s.p(14, 5, SCRAPM.base); s.p(14, 6, SCRAPM.deep);
  s.p(9, 5, RUST.hi); s.p(12, 6, RUST.base); s.p(10, 6, RUST.sh);
  s.r(4, 4, 3, 4, SCRAPM.base); s.hl(4, 6, 4, SCRAPM.hi); s.hl(4, 6, 7, SCRAPM.sh); s.p(5, 5, SCRAPM.deep);
  s.r(3, 8, 3, 5, WOOD.base); s.vl(3, 8, 12, WOOD.hi); s.vl(5, 8, 12, WOOD.sh); s.p(4, 8, WOOD.sh);
  s.hl(3, 5, 9, TAPE.base); s.p(3, 9, TAPE.hi); s.hl(3, 5, 11, TAPE.sh);
  s.p(7, 8, SCRAPM.deep); s.p(7, 9, SCRAPM.sh); s.hl(6, 8, 10, SCRAPM.sh);
};

const pipeShotgun: Gun = (s, held) => {
  const e = held ? 2 : 0;
  // fat pipe barrel, tape wraps
  s.hl(6, 15 + e, 4, SCRAPM.hi); s.hl(6, 15 + e, 5, SCRAPM.base); s.hl(6, 15 + e, 6, SCRAPM.sh);
  s.vl(15 + e, 4, 6, SCRAPM.deep); s.p(15 + e, 5, '#1c1a1a');
  for (const x of [9, 12 + e]) { s.vl(x, 4, 6, TAPE.base); s.p(x, 4, TAPE.hi); s.p(x, 6, TAPE.sh); s.p(x + 1, 4, TAPE.hi); s.p(x + 1, 5, TAPE.base); s.p(x + 1, 6, TAPE.sh); }
  s.p(11, 6, RUST.base); s.p(8, 4, RUST.hi); s.p(14, 5, RUST.sh);
  // breech coupling + wire binding
  s.r(4, 3, 3, 5, SCRAPM.base); s.hl(4, 6, 3, SCRAPM.hi); s.hl(4, 6, 7, SCRAPM.deep); s.p(6, 5, SCRAPM.sh);
  // plank stock
  s.r(-e, 6, 5 + e, 2, WOOD.base); s.hl(-e, 4, 6, WOOD.hi);
  s.r(-e, 8, 4 + e, 2, WOOD.base); s.hl(-e, 3, 9, WOOD.sh); s.p(-e, 8, WOOD.hi); s.p(4, 8, WOOD.sh);
  s.p(1, 7, SCRAPM.base); s.p(2, 8, SCRAPM.base); // nails
  s.p(5, 8, SCRAPM.deep); s.p(5, 9, SCRAPM.sh); // nail trigger
};

const revolver: Gun = (s) => {
  // barrel + front sight
  s.hl(9, 14, 4, STEEL.hi); s.hl(9, 14, 5, STEEL.base); s.hl(9, 13, 6, STEEL.sh); s.p(14, 3, STEEL.base); s.p(14, 6, STEEL.deep);
  // frame + cylinder
  s.hl(6, 9, 3, BLUED.hi); s.r(6, 4, 4, 5, STEEL.base); s.hl(6, 9, 4, STEEL.hi);
  s.vl(7, 5, 8, STEEL.sh); s.vl(9, 5, 8, STEEL.sh); s.hl(6, 9, 8, STEEL.deep); s.p(8, 6, STEEL.hi);
  s.p(5, 3, BLUED.base); s.p(4, 2, BLUED.hi); s.p(5, 4, BLUED.sh); // hammer
  s.r(5, 4, 1, 4, BLUED.base);
  // trigger guard
  s.p(6, 9, STEEL.sh); s.p(7, 10, STEEL.sh); s.p(8, 9, STEEL.sh); s.p(7, 9, BLUED.deep);
  // walnut grip curving down-left with a steel butt cap
  const g: [number, number, number][] = [[8, 4, 5], [9, 3, 5], [10, 3, 5], [11, 2, 4], [12, 2, 4]];
  for (const [y, a, b] of g) { s.hl(a, b, y, WALNUT.base); s.p(a, y, WALNUT.hi); s.p(b, y, WALNUT.sh); }
  s.p(4, 10, WALNUT.deep); s.p(3, 11, WALNUT.hi);
  s.hl(2, 4, 13, STEEL.sh);
};

const doubleBarrel: Gun = (s, held) => {
  const e = held ? 2 : 0;
  // side-by-side barrels (two tubes stacked in profile)
  s.hl(7, 15 + e, 4, STEEL.hi); s.hl(7, 15 + e, 5, STEEL.base); s.hl(7, 15 + e, 6, STEEL.hi); s.hl(7, 15 + e, 7, STEEL.sh);
  s.p(15 + e, 5, STEEL.deep); s.p(15 + e, 7, STEEL.deep); s.p(15 + e, 3, STEEL.sh);
  // walnut fore-end
  s.hl(8, 11 + e, 8, WALNUT.base); s.p(8, 8, WALNUT.hi); s.p(11 + e, 8, WALNUT.sh);
  // receiver (blued, gold engraving dot) + hammers
  s.r(5, 4, 3, 5, BLUED.base); s.vl(5, 4, 8, BLUED.hi); s.hl(5, 7, 8, BLUED.sh); s.p(6, 6, GOLD.base);
  s.p(5, 3, BLUED.base); s.p(6, 3, BLUED.sh);
  s.p(6, 9, STEEL.sh); s.p(7, 10, STEEL.sh); s.p(8, 9, STEEL.sh); // guard
  // walnut stock
  const st: [number, number, number][] = [[5, 2, 4], [6, 1 - e, 4], [7, 0 - e, 4], [8, 0 - e, 5], [9, 0 - e, 2]];
  for (const [y, a, b] of st) { s.hl(a, b, y, WALNUT.base); s.p(a, y, WALNUT.sh); }
  s.hl(2, 4, 5, WALNUT.hi); s.hl(1 - e, 3, 6, WALNUT.hi); s.p(0 - e, 9, WALNUT.deep); s.vl(-e, 7, 9, WALNUT.deep);
};

const huntingRifle: Gun = (s, held) => {
  const e = held ? 2 : 0;
  // walnut full stock
  s.r(-e, 7, 6 + e, 3, WALNUT.base); s.hl(-e, 5, 7, WALNUT.hi); s.hl(-e, 5, 9, WALNUT.sh); s.vl(-e, 7, 9, WALNUT.deep);
  s.r(4, 6, 9 + e, 2, WALNUT.base); s.hl(4, 12 + e, 6, WALNUT.hi); s.hl(4, 12 + e, 7, WALNUT.sh);
  // barrel + receiver
  s.hl(6, 15 + e, 5, STEEL.base); s.hl(10, 15 + e, 4, STEEL.hi); s.p(15 + e, 4, STEEL.sh);
  s.r(5, 4, 5, 2, BLUED.base); s.hl(5, 9, 4, BLUED.hi);
  s.p(8, 6, STEEL.hi); s.p(8, 7, STEEL.base); s.p(9, 7, STEEL.sh); // bolt handle
  // scope
  s.hl(5, 10, 2, BLUED.base); s.hl(5, 10, 1, BLUED.hi); s.p(4, 1, BLUED.sh); s.p(4, 2, BLUED.deep); s.p(11, 1, BLUED.base); s.p(11, 2, GLASS);
  s.p(6, 3, BLUED.sh); s.p(9, 3, BLUED.sh);
  s.p(6, 8, STEEL.sh); s.p(7, 9, STEEL.sh); s.p(8, 8, STEEL.sh); s.p(7, 8, BLUED.deep);
};

const smg: Gun = (s) => {
  // compact: folding wire stock, boxy receiver, stubby barrel, long straight magazine
  s.hl(1, 3, 4, GUNMETAL.hi); s.vl(1, 4, 7, GUNMETAL.base); s.hl(1, 3, 7, GUNMETAL.sh);
  s.r(4, 3, 8, 4, POLY.base); s.hl(4, 11, 3, POLY.hi); s.hl(4, 11, 6, POLY.sh);
  s.hl(5, 10, 4, GUNMETAL.base); s.p(10, 4, GUNMETAL.hi); s.p(6, 5, GUNMETAL.deep);
  s.hl(12, 13, 4, GUNMETAL.hi); s.hl(12, 13, 5, GUNMETAL.sh); s.p(14, 4, GUNMETAL.base); s.p(14, 5, GUNMETAL.deep);
  s.p(5, 2, GUNMETAL.base); s.p(11, 2, GUNMETAL.base); // sights
  s.r(8, 7, 2, 6, GUNMETAL.base); s.vl(8, 7, 12, GUNMETAL.hi); s.p(9, 12, GUNMETAL.deep); s.p(9, 9, GUNMETAL.sh);
  s.r(4, 7, 2, 4, POLY.base); s.vl(4, 7, 10, POLY.hi); s.p(5, 10, POLY.deep);
  s.p(6, 7, GUNMETAL.sh); s.p(7, 8, GUNMETAL.sh); s.p(6, 8, POLY.deep);
};

const assaultRifle: Gun = (s, held) => {
  const e = held ? 2 : 0;
  // stock
  s.r(-e, 4, 4 + e, 4, POLY.base); s.hl(-e, 3, 4, POLY.hi); s.hl(-e, 3, 7, POLY.sh); s.vl(-e, 4, 7, POLY.deep); s.p(1, 6, POLY.deep);
  // receiver
  s.r(4, 3, 7, 4, GUNMETAL.base); s.hl(4, 10, 3, GUNMETAL.hi); s.hl(4, 10, 6, GUNMETAL.sh); s.p(8, 4, GUNMETAL.deep); s.p(9, 4, GUNMETAL.deep);
  s.p(5, 4, GUNMETAL.hi); s.p(6, 5, GUNMETAL.sh);
  // carry handle / rail
  s.hl(5, 9, 1, POLY.base); s.p(5, 2, POLY.base); s.p(9, 2, POLY.base);
  // vented handguard + barrel + front sight + flash hider
  s.r(11, 3, 3 + e, 3, POLY.base); s.hl(11, 13 + e, 3, POLY.hi); for (let x = 12; x <= 13 + e; x += 2) s.p(x, 4, POLY.deep);
  s.hl(14 + e, 15 + e, 4, GUNMETAL.base); s.p(15 + e, 3, GUNMETAL.sh); s.p(15 + e, 5, GUNMETAL.sh);
  s.vl(13 + e, 1, 2, POLY.base);
  // curved magazine + grip
  const mag: [number, number, number][] = [[7, 7, 8], [8, 7, 9], [9, 8, 9], [10, 8, 10], [11, 9, 10]];
  for (const [y, a, b] of mag) { s.hl(a, b, y, POLY.base); s.p(a, y, POLY.hi); }
  s.r(4, 7, 2, 3, POLY.base); s.vl(4, 7, 9, POLY.hi); s.p(3, 9, POLY.base); s.p(3, 10, POLY.sh);
  s.p(6, 7, GUNMETAL.sh);
};

const pumpShotgun: Gun = (s, held) => {
  const e = held ? 2 : 0;
  // barrel over magazine tube
  s.hl(6, 15 + e, 3, GUNMETAL.hi); s.hl(6, 15 + e, 4, GUNMETAL.base); s.p(15 + e, 4, GUNMETAL.deep);
  s.hl(7, 14 + e, 5, GUNMETAL.sh); s.hl(7, 14 + e, 6, GUNMETAL.deep);
  // ribbed pump grip (tan polymer)
  const TAN: Ramp3 = { hi: '#b8a47a', base: '#8e7c56', sh: '#685a3c', deep: '#443a26' };
  s.r(9, 5, 4 + e, 3, TAN.base); s.hl(9, 12 + e, 5, TAN.hi);
  for (let x = 10; x <= 12 + e; x += 2) s.vl(x, 6, 7, TAN.deep);
  // receiver
  s.r(4, 3, 4, 5, GUNMETAL.base); s.hl(4, 7, 3, GUNMETAL.hi); s.hl(4, 7, 7, GUNMETAL.sh); s.p(6, 5, GUNMETAL.deep);
  s.p(5, 8, GUNMETAL.sh); s.p(6, 9, GUNMETAL.sh); s.p(7, 8, GUNMETAL.sh);
  // polymer stock
  const st: [number, number, number][] = [[4, 2, 3], [5, 0 - e, 3], [6, 0 - e, 3], [7, 0 - e, 4], [8, 0 - e, 1]];
  for (const [y, a, b] of st) { s.hl(a, b, y, POLY.base); s.p(a, y, POLY.deep); }
  s.hl(2, 3, 4, POLY.hi); s.hl(1 - e, 3, 5, POLY.hi); s.p(1, 7, POLY.sh); s.p(2, 7, POLY.sh);
};

const boltRifle: Gun = (s, held) => {
  const e = held ? 3 : 0;
  // olive synthetic thumbhole stock
  s.r(-e, 6, 5 + e, 3, OLIVE.base); s.hl(-e, 4, 6, OLIVE.hi); s.hl(-e, 4, 8, OLIVE.sh); s.vl(-e, 6, 8, OLIVE.deep);
  s.p(3, 7, OLIVE.deep); s.r(4, 5, 7 + e, 2, OLIVE.base); s.hl(4, 10 + e, 5, OLIVE.hi); s.hl(4, 10 + e, 6, OLIVE.sh);
  // long gunmetal barrel + muzzle brake
  s.hl(9, 14 + e, 4, GUNMETAL.base); s.r(14 + e, 3, 2, 3, GUNMETAL.sh); s.p(14 + e, 3, GUNMETAL.hi);
  s.r(5, 3, 5, 2, GUNMETAL.base); s.hl(5, 9, 3, GUNMETAL.hi);
  s.p(8, 5, GUNMETAL.hi); s.p(9, 6, GUNMETAL.base); // bolt
  // big scope with a lens glint
  s.r(4, 0, 8, 2, POLY.base); s.hl(4, 11, 0, POLY.hi); s.p(3, 1, POLY.sh); s.p(12, 0, POLY.base); s.p(12, 1, GLASS);
  s.p(6, 2, POLY.sh); s.p(9, 2, POLY.sh);
  // folded bipod under the fore-end
  s.line(10 + e, 7, 13 + e, 8, GUNMETAL.sh);
  s.p(6, 7, GUNMETAL.sh); s.p(7, 8, GUNMETAL.sh);
};

const rocketLauncher: Gun = (s, held) => {
  const e = held ? 2 : 0;
  // olive tube
  s.r(1 - e, 4, 13 + e, 4, OLIVE.base); s.hl(1 - e, 13, 4, OLIVE.hi); s.hl(1 - e, 13, 5, mix(OLIVE.base, OLIVE.hi, 0.4)); s.hl(1 - e, 13, 7, OLIVE.sh);
  s.vl(1 - e, 4, 7, POLY.base); s.vl(2 - e, 4, 7, OLIVE.deep); // rear venturi
  s.vl(12, 3, 8, OLIVE.deep); s.vl(5, 4, 7, OLIVE.sh);
  // warhead poking out of the front
  s.r(13, 4, 2, 4, '#8a8a7a'); s.hl(13, 14, 4, '#b8b8a6'); s.p(15, 5, '#6a6a5a'); s.p(15, 6, '#6a6a5a'); s.p(15, 4, '#8a8a7a');
  s.p(14 + e, 5, '#8a8a7a'); s.p(14 + e, 6, '#6a6a5a');
  if (held) { s.p(16, 5, '#c8402e'); s.p(16, 6, '#8a2a1e'); s.r(15, 5, 1, 2, '#8a8a7a'); } else s.p(15, 5, '#c8402e');
  // sight + grips
  s.r(7, 2, 2, 2, POLY.base); s.p(7, 2, POLY.hi); s.p(8, 3, GLASS);
  s.r(6, 8, 2, 3, POLY.base); s.p(6, 8, POLY.hi); s.p(7, 10, POLY.deep);
  s.r(10, 8, 1, 2, POLY.base);
};

const GUNS: Record<string, Gun> = {
  pipe_pistol: pipePistol, pipe_shotgun: pipeShotgun, revolver, double_barrel: doubleBarrel,
  hunting_rifle: huntingRifle, smg, assault_rifle: assaultRifle, pump_shotgun: pumpShotgun,
  bolt_rifle: boltRifle, rocket_launcher: rocketLauncher, crossbow,
};

/** Items whose held sprite needs the 20x20 canvas (long guns / launchers). */
export const LONG_HELD = new Set(['pipe_shotgun', 'double_barrel', 'hunting_rifle', 'assault_rifle', 'pump_shotgun', 'bolt_rifle', 'rocket_launcher', 'crossbow']);

export const GEAR_HELD: Record<string, (s: Spr, held?: boolean) => void> = {
  axe: stoneAxe, pickaxe: stonePickaxe, metal_axe: metalAxe, metal_pickaxe: metalPickaxe,
  rock: rockHeld, bone_club: boneClub, bone_knife: boneKnife, torch, machete, war_hammer: warHammer,
  molotov, pipe_grenade: pipeGrenade, demolition_charge: demolition, satchel_charge: satchel,
  chainsaw, jackhammer, binoculars, compound_bow: compoundBow,
  ...GUNS,
};

// ------------------------------------------------------------------ icons

function oreLump(s: Spr, R: Ramp3, seed: number) {
  lump(s, 8, 9, 5.4, 4.4, R, seed);
  lump(s, 11.5, 11.5, 2.4, 1.8, R, seed + 1);
  s.p(5, 6, R.hi); s.p(6, 5, R.hi);
}

/** Small torso piece shape (armour icons). */
export function vest(s: Spr, paint: (x: number, y: number, edge: boolean) => string | null) {
  for (let y = 2; y < 15; y++) for (let x = 1; x < 15; x++) {
    let inside = false;
    if (y >= 3 && y <= 13 && ((x >= 3 && x <= 5) || (x >= 10 && x <= 12))) inside = true; // shoulders + sides
    if (y >= 6 && y <= 13 && x >= 6 && x <= 9) inside = true; // front panel
    if (y === 5 && (x === 6 || x === 9)) inside = true; // V neck
    if ((y === 3 || y === 4) && (x === 2 || x === 13)) inside = true; // shoulder caps
    if (!inside) continue;
    const c = paint(x, y, x === 3 || x === 12 || y === 13);
    if (c) s.p(x, y, c);
  }
}

export function helmetDome(s: Spr, R: Ramp3, top: number, rim: number) {
  for (let y = top; y <= rim; y++) {
    const t = (y - top) / Math.max(1, rim - top);
    const half = Math.min(6, 2.6 + Math.sqrt(t) * 4.2);
    for (let x = Math.round(7.5 - half); x <= Math.round(7.5 + half); x++) {
      const d = (x - 7.5) / half;
      s.p(x, y, d < -0.45 && y < rim - 1 ? R.hi : d > 0.55 ? R.sh : R.base);
    }
  }
}

export const GEAR_ICONS: Record<string, (s: Spr) => void> = {
  // ---------------- ores & smelted materials
  metal_ore(s) {
    const R: Ramp3 = { hi: '#aca59c', base: '#827b72', sh: '#5c5650', deep: '#3c3834' };
    oreLump(s, R, 1);
    for (const [x, y] of [[5, 8], [9, 6], [10, 10], [7, 11], [12, 8], [12, 12]] as [number, number][]) { s.p(x, y, RUST.hi); s.p(x + 1, y, RUST.base); s.p(x, y + 1, RUST.sh); }
  },
  sulfur_ore(s) {
    const R: Ramp3 = { hi: '#b0a690', base: '#86795e', sh: '#5e543f', deep: '#3e3729' };
    oreLump(s, R, 2);
    const Y = { hi: '#fff8a8', base: '#f2d838', sh: '#c4a016', deep: '#8a6c0c' };
    for (const [x, y] of [[6, 6], [10, 8], [7, 10], [11, 11]] as [number, number][]) {
      s.p(x, y - 1, Y.hi); s.p(x, y, Y.base); s.p(x + 1, y, Y.sh); s.p(x - 1, y, Y.base); s.p(x, y + 1, Y.sh);
    }
  },
  hq_ore(s) {
    const R: Ramp3 = { hi: '#6a6c78', base: '#44454f', sh: '#2e2f37', deep: '#1c1d23' };
    oreLump(s, R, 3);
    s.line(4, 9, 8, 7, '#9fe4f4'); s.line(8, 7, 12, 10, '#d8f8ff'); s.line(7, 12, 10, 10, '#9fe4f4');
    s.p(8, 7, '#ffffff'); s.p(12, 10, '#ffffff'); s.p(5, 9, '#5ab0d0'); s.p(11, 9, '#5ab0d0');
  },
  sulfur(s) {
    const Y: Ramp3 = { hi: '#fff8a8', base: '#f0d43a', sh: '#c49c18', deep: '#8a6a0c' };
    for (let y = 6; y <= 13; y++) {
      const half = (y - 5) * 0.85;
      for (let x = Math.round(8 - half); x <= Math.round(7.5 + half); x++) s.p(x, y, x < 7 - half * 0.2 ? Y.hi : x > 8 + half * 0.4 ? Y.sh : Y.base);
    }
    s.hl(2, 13, 13, Y.deep); s.p(8, 5, Y.hi); s.p(6, 9, '#ffffff'); s.p(10, 11, Y.deep); s.p(12, 12, Y.sh);
  },
  charcoal(s) {
    const C: Ramp3 = { hi: '#6a6870', base: '#3a383e', sh: '#26242a', deep: '#141316' };
    lump(s, 6, 10, 3.6, 2.8, C, 1); lump(s, 11, 8.5, 3, 2.6, C, 2); lump(s, 10, 12.5, 2.4, 1.6, C, 3);
    s.p(4, 9, '#8a8890'); s.p(10, 7, '#8a8890'); s.p(6, 11, C.deep); s.hl(9, 12, 9, C.deep);
  },
  hq_metal(s) {
    // shiny trapezoid ingots with a cyan glint
    for (const [x, y] of [[2, 9], [6, 4]] as [number, number][]) {
      s.hl(x + 1, x + 7, y, HQ.hi); s.r(x, y + 1, 9, 2, HQ.base); s.hl(x, x + 8, y + 3, HQ.sh);
      s.p(x, y + 1, HQ.hi); s.p(x + 8, y + 2, HQ.deep); s.p(x + 2, y, '#ffffff'); s.p(x + 3, y + 1, '#ffffff'); s.p(x + 6, y + 2, '#cff4ff');
    }
  },
  // ---------------- animal products
  bone(s) {
    for (let i = 0; i < 7; i++) { s.p(4 + i, 11 - i, BONE.base); s.p(5 + i, 11 - i, BONE.sh); s.p(4 + i, 10 - i, BONE.hi); }
    for (const [cx, cy] of [[3, 12], [4.5, 13.5], [12, 3], [13.5, 4.5]] as [number, number][]) {
      s.ell(cx, cy, 1.4, 1.4, BONE.base); s.p(Math.round(cx - 1), Math.round(cy - 1), BONE.hi);
    }
    s.p(14, 5, BONE.sh); s.p(5, 14, BONE.sh); s.p(13, 3, BONE.hi);
  },
  animal_fat(s) {
    const F: Ramp3 = { hi: '#fffbe8', base: '#f0e2b4', sh: '#cdb880', deep: '#9a8452' };
    s.ell(8, 10, 5.5, 3.6, F.base); s.ell(7, 9, 3.4, 2, F.hi); s.hl(4, 12, 13, F.sh); s.p(12, 11, F.sh);
    s.p(5, 8, '#ffffff'); s.p(10, 11, '#e8a8a0'); s.p(11, 10, '#e8a8a0'); s.p(9, 12, F.sh);
  },
  dried_meat(s) {
    const J: Ramp3 = { hi: '#a8503a', base: '#7a3424', sh: '#56221a', deep: '#3a1610' };
    for (const [x0, y0] of [[2, 8], [5, 5], [4, 11]] as [number, number][]) {
      for (let i = 0; i < 9; i++) { const x = x0 + i, y = y0 + (i % 3 === 1 ? 1 : 0); s.p(x, y, J.base); s.p(x, y + 1, J.sh); s.p(x, y - 1, i % 2 ? J.hi : J.base); }
      s.p(x0 + 3, y0, '#d8a080'); s.p(x0 + 6, y0 + 1, '#d8a080');
    }
    s.p(12, 5, CORD); s.p(12, 6, CORD); s.p(13, 6, CORD_SH);
  },
  // ---------------- chemistry
  low_grade_fuel(s) {
    const R: Ramp3 = { hi: '#e86a4a', base: '#c03a28', sh: '#8a2418', deep: '#561610' };
    s.r(3, 4, 9, 10, R.base); s.vl(3, 4, 13, R.hi); s.vl(11, 4, 13, R.sh); s.hl(3, 11, 13, R.deep); s.hl(3, 11, 4, R.hi);
    s.line(4, 6, 10, 12, R.sh); s.line(4, 12, 10, 6, R.sh); // stamped X
    s.r(9, 2, 2, 2, GUNMETAL.base); s.p(9, 2, GUNMETAL.hi); // spout cap
    s.hl(4, 7, 2, R.sh); s.p(4, 3, R.sh); s.p(7, 3, R.sh); // handle
    s.r(12, 6, 2, 1, '#e8c060'); s.p(13, 7, '#d0a040'); // drip
  },
  gunpowder(s) {
    // dark powder heap with a paper twist packet
    for (let y = 8; y <= 13; y++) {
      const half = (y - 7) * 1.1;
      for (let x = Math.round(8 - half); x <= Math.round(8 + half); x++) s.p(x, y, ((x * 3 + y * 5) % 7 === 0) ? '#7a7880' : x < 8 - half * 0.3 ? '#4e4c54' : '#2e2c32');
    }
    s.hl(2, 14, 13, '#1c1b20'); s.p(8, 7, '#5a5860');
    s.r(10, 2, 4, 5, CLOTH.base); s.vl(10, 2, 6, CLOTH.hi); s.p(13, 6, CLOTH.sh); s.p(11, 1, CLOTH.sh); s.p(12, 1, CLOTH.base);
    s.p(11, 4, '#2e2c32');
  },
  explosive_compound(s) {
    // tin canister with a hazard band
    s.r(4, 3, 8, 11, GUNMETAL.base); s.vl(4, 3, 13, GUNMETAL.hi); s.vl(11, 3, 13, GUNMETAL.sh); s.hl(4, 11, 13, GUNMETAL.deep);
    s.ell(7.5, 3, 3.5, 1, GUNMETAL.hi); s.hl(6, 9, 2, STEEL.sh);
    for (let x = 4; x <= 11; x++) for (let y = 6; y <= 10; y++) s.p(x, y, ((x + y) >> 1) % 2 ? '#e8a020' : '#2a2620');
    s.r(6, 7, 4, 3, '#f2e6c8'); s.p(7, 8, '#c8302c'); s.p(8, 8, '#c8302c'); s.p(7, 9, '#c8302c'); s.p(8, 7, '#c8302c');
  },
  // ---------------- components
  gears(s) {
    const gear = (cx: number, cy: number, r: number, R: Ramp3) => {
      for (let a = 0; a < 8; a++) {
        const t = (a / 8) * Math.PI * 2;
        s.r(Math.round(cx + Math.cos(t) * (r + 0.6) - 0.5), Math.round(cy + Math.sin(t) * (r + 0.6) - 0.5), 2, 2, R.sh);
      }
      s.ell(cx, cy, r, r, R.base); s.p(Math.round(cx - r * 0.5), Math.round(cy - r * 0.6), R.hi); s.p(Math.round(cx - r * 0.7), Math.round(cy - r * 0.2), R.hi);
      s.ell(cx, cy, Math.max(0.6, r * 0.32), Math.max(0.6, r * 0.32), '#1e1c20');
    };
    gear(5.5, 6.5, 3.4, STEEL); gear(11, 11, 2.6, BRASS);
  },
  springs(s) {
    for (let k = 0; k < 5; k++) {
      const y = 3 + k * 2;
      s.line(4, y, 11, y + 1, STEEL.base); s.p(4, y, STEEL.hi); s.p(11, y + 1, STEEL.sh);
      s.line(11, y + 1, 4, y + 2, STEEL.sh);
    }
    s.p(4, 13, STEEL.base); s.p(3, 13, STEEL.sh);
  },
  pipes(s) {
    for (const [x, y] of [[2, 9], [4, 4]] as [number, number][]) {
      s.hl(x, x + 9, y, SCRAPM.hi); s.hl(x, x + 9, y + 1, SCRAPM.base); s.hl(x, x + 9, y + 2, SCRAPM.sh);
      s.vl(x + 10, y, y + 2, SCRAPM.base); s.p(x + 10, y + 1, '#1c1a1a'); s.p(x + 11, y + 1, SCRAPM.sh);
      s.r(x + 3, y - 1, 2, 5, SCRAPM.base); s.vl(x + 3, y - 1, y + 3, SCRAPM.hi); s.p(x + 4, y + 3, SCRAPM.deep);
      s.p(x + 7, y + 1, RUST.base);
    }
  },
  gun_frame(s) {
    // lower receiver: magwell, grip, trigger guard, takedown pins
    s.r(3, 4, 11, 4, GUNMETAL.base); s.hl(3, 13, 4, GUNMETAL.hi); s.hl(3, 13, 7, GUNMETAL.sh); s.vl(13, 4, 7, GUNMETAL.deep);
    s.r(7, 8, 3, 4, GUNMETAL.base); s.vl(7, 8, 11, GUNMETAL.hi); s.p(9, 11, GUNMETAL.deep); // magwell
    s.r(3, 8, 2, 5, POLY.base); s.vl(3, 8, 12, POLY.hi); s.p(2, 12, POLY.base); // grip
    s.p(5, 9, GUNMETAL.sh); s.p(6, 10, GUNMETAL.sh); s.p(5, 10, POLY.deep);
    s.p(4, 5, STEEL.hi); s.p(12, 5, STEEL.hi); s.hl(5, 11, 3, GUNMETAL.sh);
  },
  electronics(s) {
    const PCB: Ramp3 = { hi: '#4ab070', base: '#2a7a48', sh: '#1c5432', deep: '#103620' };
    s.r(2, 3, 12, 10, PCB.base); s.hl(2, 13, 3, PCB.hi); s.vl(2, 3, 12, PCB.hi); s.hl(2, 13, 12, PCB.sh); s.vl(13, 3, 12, PCB.sh);
    s.r(4, 5, 4, 3, '#1e1c22'); s.hl(4, 7, 5, '#3a3840');
    for (let x = 4; x <= 7; x++) { s.p(x, 4, GOLD.base); s.p(x, 8, GOLD.base); }
    s.r(9, 6, 3, 2, '#e0d6b8'); s.p(11, 9, '#e04a3a'); s.p(9, 10, '#40c8f0');
    s.line(5, 9, 8, 11, GOLD.sh); s.hl(8, 12, 11, GOLD.sh); s.vl(10, 4, 5, GOLD.sh);
    for (let x = 3; x <= 12; x += 2) s.p(x, 13, GOLD.hi);
  },
  // ---------------- armour
  cloth_wraps(s) {
    vest(s, (x, y) => {
      const k = (x + y * 2) % 5;
      return k === 0 ? CLOTH.sh : (y & 1) ? CLOTH.base : CLOTH.hi;
    });
    s.hl(3, 12, 13, CLOTH.deep); s.p(12, 9, '#a8524a'); s.p(11, 10, '#a8524a');
  },
  hide_hood(s) {
    const L = LEATHER;
    helmetDome(s, L, 2, 8);
    for (let y = 8; y <= 13; y++) { s.hl(2, 4, y, L.base); s.hl(11, 13, y, L.sh); s.p(2, y, L.hi); }
    s.hl(2, 13, 13, L.deep); s.hl(4, 11, 13, L.sh);
    s.r(5, 7, 6, 6, '#2a1c16'); s.hl(5, 10, 6, L.hi); s.p(4, 8, L.hi); s.p(11, 8, L.sh);
    s.p(7, 2, L.hi); s.p(8, 1, L.base); // hood point
    s.p(6, 4, CORD); s.p(9, 4, CORD);
  },
  wooden_armor(s) {
    vest(s, (x, y) => {
      const col = Math.floor((x - 3) / 3);
      const inC = (x - 3) % 3;
      let c = inC === 0 ? WOOD.hi : inC === 2 ? WOOD.sh : WOOD.base;
      if (col % 2) c = inC === 0 ? WOOD.base : inC === 2 ? WOOD.deep : WOOD.sh;
      if (y === 6 || y === 11) c = LEATHER.sh;
      return c;
    });
    for (const x of [4, 7, 10]) { s.p(x, 7, METAL.base); s.p(x, 10, METAL.base); }
  },
  scrap_armor(s) {
    vest(s, (x, y) => {
      const patch = (Math.floor((x + 1) / 4) * 3 + Math.floor((y + 2) / 4)) % 4;
      const R = patch === 0 ? RUST : SCRAPM;
      const edge = (x + 1) % 4 === 0 || (y + 2) % 4 === 0;
      return edge ? R.deep : (patch === 2 ? R.hi : R.base);
    });
    for (const [x, y] of [[4, 5], [8, 7], [11, 9], [5, 11], [9, 12]] as [number, number][]) s.p(x, y, METAL.hi);
  },
  winter_coat(s) {
    const C: Ramp3 = { hi: '#8a7454', base: '#6a5638', sh: '#4c3c26', deep: '#322718' };
    const FUR: Ramp3 = { hi: '#fffaf0', base: '#e8dcc4', sh: '#b8aa90', deep: '#887a62' };
    // body + sleeves
    s.r(4, 4, 8, 11, C.base); s.vl(4, 4, 14, C.hi); s.vl(11, 4, 14, C.sh);
    s.r(1, 5, 3, 8, C.base); s.vl(1, 5, 12, C.hi); s.r(12, 5, 3, 8, C.sh); s.vl(14, 5, 12, C.deep);
    s.hl(1, 3, 12, FUR.base); s.hl(12, 14, 12, FUR.sh); // cuffs
    s.vl(8, 5, 14, C.deep); for (const y of [7, 10, 13]) { s.p(7, y, FUR.sh); s.p(9, y, BRASS.base); }
    // fluffy fur collar
    for (let x = 3; x <= 12; x++) { s.p(x, 3, (x & 1) ? FUR.hi : FUR.base); s.p(x, 4, (x & 1) ? FUR.base : FUR.sh); }
    s.p(2, 4, FUR.base); s.p(13, 4, FUR.sh); s.p(5, 2, FUR.hi); s.p(8, 2, FUR.base); s.p(11, 2, FUR.base); s.p(7, 5, FUR.sh); s.p(8, 5, FUR.base);
  },
  plate_armor(s) {
    const P: Ramp3 = { hi: '#eef4fa', base: '#9eacbc', sh: '#66727f', deep: '#3a424e' };
    // rounded breastplate with a gorget notch, central ridge, faulds and domed pauldrons
    for (let y = 4; y <= 11; y++) {
      const inset = y >= 10 ? y - 9 : 0;
      for (let x = 3 + inset; x <= 12 - inset; x++) {
        if (y === 4 && x >= 6 && x <= 9) continue;
        const d = (x - 7.5) / 5;
        s.p(x, y, d < -0.55 ? P.hi : d < 0.05 ? P.base : d < 0.6 ? P.sh : P.deep);
      }
    }
    s.hl(6, 9, 5, P.deep); s.p(5, 4, P.hi); s.p(10, 4, P.sh);
    s.vl(7, 6, 10, '#ffffff'); s.vl(8, 6, 10, P.sh);
    s.p(4, 6, '#ffffff'); s.p(4, 7, '#ffffff'); s.p(5, 6, P.hi);
    for (const y of [12, 13]) { s.hl(4, 11, y, y === 12 ? P.base : P.sh); s.p(4, y, P.hi); }
    s.hl(4, 11, 11, P.deep);
    s.ell(2.5, 4.5, 1.8, 1.6, P.base); s.p(2, 3, '#ffffff'); s.p(1, 5, P.hi); s.p(3, 6, P.sh);
    s.ell(12.5, 4.5, 1.8, 1.6, P.sh); s.p(12, 3, P.hi); s.p(14, 5, P.deep);
  },
  metal_helmet(s) {
    helmetDome(s, SCRAPM, 3, 10);
    s.hl(1, 14, 11, SCRAPM.sh); s.hl(1, 14, 12, SCRAPM.deep); s.p(1, 11, SCRAPM.base);
    for (const x of [3, 7, 11]) s.p(x, 9, SCRAPM.hi);
    s.p(5, 5, SCRAPM.hi); s.p(6, 4, SCRAPM.hi); s.p(10, 7, RUST.base); s.p(11, 8, RUST.sh);
  },
  riot_helmet(s) {
    helmetDome(s, POLY, 2, 8);
    s.p(5, 4, '#6a6e76'); s.p(6, 3, '#6a6e76');
    for (let y = 8; y <= 13; y++) s.hl(3, 12, y, y === 8 ? '#8ad0f0' : mix('#3a6a8a', '#8ad0f0', (12 - y) / 8));
    s.hl(2, 13, 8, POLY.sh); s.p(4, 10, '#e8f8ff'); s.p(5, 9, '#e8f8ff'); s.hl(3, 12, 13, '#2a4a62');
  },
  heavy_helmet(s) {
    for (let y = 1; y <= 14; y++) {
      const half = y < 4 ? 2.5 + y * 1.1 : y > 12 ? 5 : 5.6;
      for (let x = Math.round(7.5 - half); x <= Math.round(7.5 + half); x++) {
        const d = (x - 7.5) / half;
        s.p(x, y, d < -0.45 ? HQ.hi : d > 0.5 ? HQ.sh : HQ.base);
      }
    }
    s.hl(3, 12, 7, '#121820'); s.hl(4, 11, 8, HQ.deep); // visor slit
    s.vl(7, 1, 6, '#ffffff'); s.vl(8, 1, 6, HQ.sh); // crest ridge
    for (const x of [5, 7, 9]) s.p(x, 11, HQ.deep);
    s.hl(3, 12, 14, HQ.deep);
  },
  // ---------------- ammo
  shells(s) {
    for (const x of [3, 7, 11]) {
      s.r(x, 3, 3, 8, '#c8302c'); s.vl(x, 3, 10, '#e86058'); s.vl(x + 2, 3, 10, '#8a1e1a'); s.hl(x, x + 2, 3, '#e86058');
      s.r(x, 11, 3, 3, BRASS.base); s.vl(x, 11, 13, BRASS.hi); s.hl(x, x + 2, 13, BRASS.deep); s.p(x + 2, 12, BRASS.sh);
    }
  },
  rifle_rounds(s) {
    for (const x of [3, 7, 11]) {
      s.r(x, 6, 3, 8, BRASS.base); s.vl(x, 6, 13, BRASS.hi); s.vl(x + 2, 6, 13, BRASS.sh); s.hl(x, x + 2, 13, BRASS.deep); s.hl(x, x + 2, 11, BRASS.sh);
      s.r(x, 3, 3, 3, COPPER); s.p(x, 3, '#e8946a'); s.p(x + 1, 1, COPPER); s.p(x + 1, 2, COPPER); s.p(x + 2, 4, '#8a4626'); s.p(x, 2, '#e8946a');
    }
  },
  rockets(s) {
    // rocket lying diagonally: warhead up-right, fins lower-left
    for (let i = 0; i < 8; i++) {
      const x = 3 + i, y = 12 - i;
      s.p(x, y, OLIVE.hi); s.p(x + 1, y, OLIVE.base); s.p(x + 1, y + 1, OLIVE.sh); s.p(x + 2, y + 1, OLIVE.deep);
    }
    s.p(11, 4, '#b8b8a6'); s.p(12, 3, '#9a9a88'); s.p(12, 4, '#8a8a7a'); s.p(13, 3, '#6a6a5a'); s.p(13, 2, '#c8402e'); s.p(14, 2, '#8a2a1e');
    s.hl(8, 10, 8, '#e8d870'); // band
    s.p(1, 12, POLY.base); s.p(2, 14, POLY.base); s.p(1, 13, POLY.sh); s.p(3, 14, POLY.sh); s.p(2, 13, POLY.hi);
  },
  // ---------------- medical
  medkit(s) {
    s.r(2, 5, 12, 9, '#e6e1d4'); s.hl(2, 13, 5, '#fbf8f0'); s.vl(2, 5, 13, '#fbf8f0'); s.hl(2, 13, 13, '#a8a294'); s.vl(13, 5, 13, '#bdb6a8');
    s.r(6, 3, 4, 2, GUNMETAL.base); s.p(6, 3, GUNMETAL.hi); s.r(7, 4, 2, 1, '#1e1c20');
    s.r(7, 7, 2, 5, '#c8302c'); s.r(5, 8, 6, 3, '#c8302c'); s.p(7, 7, '#e86058'); s.p(5, 8, '#e86058');
    s.hl(2, 13, 6, '#c8302c');
  },
  syringe(s) {
    for (let i = 0; i < 6; i++) { s.p(5 + i, 10 - i, '#e8f4f8'); s.p(6 + i, 10 - i, i < 4 ? '#d83a3a' : '#e8f4f8'); s.p(6 + i, 11 - i, '#9ab0b8'); }
    s.p(11, 4, '#e8f4f8'); s.p(12, 3, METAL.base); s.p(13, 2, METAL.base); s.p(14, 1, METAL.hi); // needle
    s.p(4, 11, '#9ab0b8'); s.p(3, 12, '#6a7a82'); s.p(2, 13, '#6a7a82'); s.p(3, 11, '#c8d6dc'); s.p(5, 12, '#6a7a82'); // plunger
    s.p(7, 8, '#ff8a8a');
  },
  // ---------------- misc
  lock(s) {
    for (let y = 2; y <= 7; y++) { s.p(5, y, STEEL.hi); s.p(10, y, STEEL.sh); }
    s.hl(6, 9, 2, STEEL.base); s.hl(6, 9, 1, STEEL.hi);
    s.r(3, 7, 10, 7, BRASS.base); s.hl(3, 12, 7, BRASS.hi); s.vl(3, 7, 13, BRASS.hi); s.hl(3, 12, 13, BRASS.deep); s.vl(12, 7, 13, BRASS.sh);
    s.r(7, 9, 2, 2, '#2a1e10'); s.p(7, 11, '#2a1e10');
  },
};

/** Guns use their own horizontal drawing as the icon too. */
for (const [id, g] of Object.entries(GUNS)) if (!GEAR_ICONS[id]) GEAR_ICONS[id] = (s) => g(s, false);
