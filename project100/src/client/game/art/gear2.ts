/**
 * Expansion II equipment: the second wave of weapons, tools, shields and lights. Merged into the
 * icon / held tables in items.ts, same conventions as gear.ts:
 *
 *   held sprites 16x16, grip near the lower-left, pointing up-right (guns point right); long guns,
 *   long blades and launchers are drawn into a 20x20 canvas with a +2,+2 translation (they may use
 *   x/y from -2 to 17) so the grip keeps the same offset from the canvas centre.
 *   `held` is false when the same drawing is used as the 16x16 inventory icon: it must then fit 0..15.
 *
 * Tier looks: primitive rough wood/bone/flint and cord; salvage rusty scrap, tape and nails;
 * gunsmith clean steel and walnut; military dark gunmetal, black polymer and olive drab.
 */
import { Spr, type C } from './px';
import { WOOD, WOOD_DARK, METAL, RUST, STONE, CLOTH, FIRE, type Ramp3 } from './palette';
import {
  LEATHER, BLADE, BONE, FLINT, CORD, CORD_SH, SCRAPM, TAPE, BLACKTAPE, STEEL, BLUED, WALNUT, GUNMETAL, POLY,
  OLIVE, HQ, GLASS, BRASS, COPPER, shaft, lump,
} from './gear';

type Draw = (s: Spr, held?: boolean) => void;

export const IRON: Ramp3 = { hi: '#7a7570', base: '#4f4b48', sh: '#363331', deep: '#211f1e' };
const TAN: Ramp3 = { hi: '#c4b088', base: '#9a865e', sh: '#6e5e40', deep: '#463c28' };
const YEL: Ramp3 = { hi: '#ffe27a', base: '#e8b628', sh: '#b08414', deep: '#76560a' };
const RED: Ramp3 = { hi: '#f07a62', base: '#c8382c', sh: '#8e2420', deep: '#5a1614' };
const TAPE_R: Ramp3 = { hi: '#4a484a', base: BLACKTAPE, sh: '#1c1a1c', deep: '#101010' };

/**
 * Paint a region expressed in diagonal coordinates: a = x - y runs along the up-right axis (+2 per
 * diagonal step), b = x + y runs across it (+2 per step toward the lower-right). Fills every pixel
 * with a0 <= a <= a1 and b0 <= b <= b1, so the result is a solid tilted rectangle.
 */
export function diag(s: Spr, a0: number, a1: number, b0: number, b1: number, f: (a: number, b: number, x: number, y: number) => C | null) {
  for (let y = -2; y < 18; y++) for (let x = -2; x < 18; x++) {
    const a = x - y, b = x + y;
    if (a < a0 || a > a1 || b < b0 || b > b1) continue;
    const c = f(a, b, x, y);
    if (c !== null) s.p(x, y, c);
  }
}

/** Ramp colour for a position across a tilted part: lit on the upper-left (small b). */
function across(R: Ramp3, b: number, b0: number, b1: number): string {
  const t = (b - b0) / Math.max(1, b1 - b0);
  return t < 0.25 ? R.hi : t < 0.6 ? R.base : t < 0.85 ? R.sh : R.deep;
}

/** Bezier bow limb (shared by the longbow). */
function bowLimb(s: Spr, A: number[], B: number[], Cc: number[], R: Ramp3) {
  let px = -99, py = -99;
  for (let t = 0; t <= 1.0001; t += 0.015) {
    const x = Math.round((1 - t) * (1 - t) * A[0] + 2 * (1 - t) * t * Cc[0] + t * t * B[0]);
    const y = Math.round((1 - t) * (1 - t) * A[1] + 2 * (1 - t) * t * Cc[1] + t * t * B[1]);
    if (x === px && y === py) continue;
    s.p(x, y, R.base); s.p(x + 1, y + 1, R.sh); s.p(x - 1, y, R.hi);
    px = x; py = y;
  }
}

// ------------------------------------------------------------------ primitive

const sling: Draw = (s) => {
  // two braided cords from the fist up to a leather pouch cradling a stone
  s.line(3, 12, 9, 5, CORD); s.line(4, 13, 12, 7, CORD_SH);
  for (const [x, y] of [[5, 10], [7, 7], [6, 11], [9, 9]] as [number, number][]) s.p(x, y, CORD_SH);
  // pouch (cupped below/right of the stone)
  s.p(9, 6, LEATHER.hi); s.p(10, 7, LEATHER.base); s.p(11, 7, LEATHER.base); s.p(12, 6, LEATHER.sh); s.p(13, 5, LEATHER.sh); s.p(11, 8, LEATHER.sh);
  s.p(13, 4, LEATHER.deep);
  // stone
  s.ell(11, 4.5, 1.6, 1.4, STONE.base); s.p(10, 4, STONE.hi); s.p(11, 3, STONE.hi); s.p(12, 5, STONE.sh); s.p(11, 6, STONE.sh);
  // finger loop + knot
  s.p(2, 13, LEATHER.base); s.p(3, 14, LEATHER.sh); s.p(2, 14, LEATHER.deep); s.p(4, 12, CORD);
};

const stoneKnife: Draw = (s) => {
  shaft(s, 2, 14, 4, WOOD);
  s.p(4, 12, CORD); s.p(5, 11, CORD_SH); s.p(5, 12, CORD_SH); s.p(3, 13, CORD); // lashing
  // knapped flint blade, leaf-shaped: bright chipped edge on top, darker body, narrow tip
  for (let i = 0; i < 7; i++) {
    const x = 6 + i, y = 10 - i;
    s.p(x, y, (i & 1) ? FLINT.hi : '#cfc8bb');
    s.p(x + 1, y, FLINT.base);
    s.p(x + 1, y + 1, i < 5 ? FLINT.base : FLINT.sh);
    if (i >= 1 && i <= 4) { s.p(x + 2, y + 1, FLINT.sh); s.p(x + 2, y + 2, i === 2 || i === 4 ? FLINT.deep : null); }
  }
  s.p(13, 3, FLINT.hi); s.p(13, 4, FLINT.sh); s.p(14, 3, FLINT.sh);
};

const boneSpear: Draw = (s) => {
  shaft(s, 0, 15, 11, WOOD);
  // sinew lashing
  s.p(9, 6, CORD); s.p(10, 6, CORD_SH); s.p(10, 5, CORD); s.p(11, 5, CORD_SH);
  // broad pale bone point
  s.p(11, 4, BONE.hi); s.p(12, 4, BONE.base); s.p(12, 3, BONE.hi); s.p(13, 3, BONE.base); s.p(13, 4, BONE.sh);
  s.p(12, 5, BONE.sh); s.p(14, 3, BONE.sh); s.p(13, 2, BONE.hi); s.p(14, 2, BONE.base); s.p(14, 1, BONE.hi); s.p(15, 1, BONE.sh); s.p(15, 0, BONE.hi);
  s.p(11, 3, BONE.base); s.p(12, 2, BONE.hi);
};

const pitchfork: Draw = (s, held) => {
  const e = held ? 2 : 0;
  shaft(s, -e, 15 + e, 10 + e, WOOD);
  // wooden crossbar lashed across the end of the haft
  for (const [x, y] of [[7, 4], [8, 5], [9, 6], [10, 7], [11, 8]] as [number, number][]) { s.p(x, y, WOOD_DARK.base); s.p(x + 1, y, WOOD_DARK.sh); }
  s.p(9, 7, CORD); s.p(10, 6, CORD_SH);
  // three sharpened tines parallel to the haft
  for (const [x, y, n] of [[8, 3, 3], [10, 5, 4], [12, 7, 3]] as [number, number, number][]) {
    for (let i = 0; i < n; i++) { s.p(x + i, y - 1 - i, WOOD.hi); s.p(x + i + 1, y - 1 - i, WOOD.sh); }
    s.p(x + n, y - 1 - n, BONE.base);
  }
};

const stoneMace: Draw = (s) => {
  shaft(s, 2, 14, 8, WOOD);
  s.p(3, 13, LEATHER.base); s.p(4, 12, LEATHER.hi); s.p(4, 13, LEATHER.sh); s.p(5, 12, LEATHER.sh); // grip
  // heavy round stone lashed to the end
  lump(s, 11, 4.5, 3.3, 3.1, STONE, 5);
  s.p(9, 3, STONE.hi); s.p(10, 2, STONE.hi); s.p(12, 6, STONE.deep);
  // cord binding crossing the stone
  s.line(8, 6, 12, 2, CORD); s.p(9, 6, CORD_SH); s.p(10, 7, CORD_SH); s.p(9, 7, CORD);
};

const longbow: Draw = (s, held) => {
  const k = held ? 2 : 0;
  bowLimb(s, [14 + k, 1 - k], [1 - k, 14 + k], [1 - k, 1 - k], WOOD_DARK);
  s.line(14 + k, 2 - k, 2 - k, 14 + k, '#e8e0cc');
  // leather grip at the middle of the limb
  s.p(4 - k / 2, 5 - k / 2, LEATHER.hi); s.p(5 - k / 2, 4 - k / 2, LEATHER.base); s.p(4 - k / 2, 4 - k / 2, LEATHER.base); s.p(5 - k / 2, 5 - k / 2, LEATHER.sh);
  s.p(14 + k, 1 - k, BONE.base); s.p(1 - k, 14 + k, BONE.base); // horn nocks
};

const boneSickle: Draw = (s) => sickle(s, false);
const metalSickle: Draw = (s) => sickle(s, true);

function sickle(s: Spr, metal: boolean) {
  const R = metal ? BLADE : BONE;
  // handle
  if (metal) { shaft(s, 2, 14, 4, WOOD); s.p(4, 12, TAPE.base); s.p(5, 11, TAPE.sh); s.p(5, 12, TAPE.sh); }
  else { shaft(s, 2, 14, 4, WOOD); s.p(4, 12, CORD); s.p(5, 12, CORD_SH); }
  // crescent blade: arc from the top of the handle over to the right, tip curling down
  const cx = 10, cy = 6.5, r = 4.6;
  for (let deg = 215; deg >= -40; deg -= 3) {
    const t = (deg * Math.PI) / 180;
    const x = Math.round(cx + r * Math.cos(t)), y = Math.round(cy - r * Math.sin(t));
    const thick = deg > 150 ? 2 : deg > 30 ? 2 : 1;
    s.p(x, y, R.hi);
    if (thick > 1) {
      const ix = Math.round(cx + (r - 1) * Math.cos(t)), iy = Math.round(cy - (r - 1) * Math.sin(t));
      s.p(ix, iy, R.base);
      const jx = Math.round(cx + (r - 1.8) * Math.cos(t)), jy = Math.round(cy - (r - 1.8) * Math.sin(t));
      if (deg < 175 && deg > 60) s.p(jx, jy, metal ? SCRAPM.sh : BONE.sh);
    }
  }
  if (metal) { s.p(9, 3, RUST.base); s.p(13, 4, RUST.sh); }
  else { s.p(8, 3, BONE.sh); s.p(12, 2, BONE.base); }
}

function roundShield(s: Spr) {
  const cx = 8, cy = 8, r = 5.6;
  // vertical planks
  for (let y = 1; y <= 15; y++) for (let x = 1; x <= 15; x++) {
    if (!Spr.inEll(x, y, cx, cy, r, r)) continue;
    const plank = Math.floor((x - 2) / 3);
    const inP = (x - 2) % 3;
    const R = plank % 2 ? WOOD_DARK : WOOD;
    let c = inP === 0 ? R.hi : inP === 2 ? R.sh : R.base;
    if ((x - cx) + (y - cy) > r * 0.9) c = R.deep;
    s.p(x, y, c);
  }
  // leather rim
  for (let y = 1; y <= 15; y++) for (let x = 1; x <= 15; x++) {
    if (!Spr.inEll(x, y, cx, cy, r, r) || Spr.inEll(x, y, cx, cy, r - 1, r - 1)) continue;
    s.p(x, y, (x - cx) + (y - cy) < -2 ? LEATHER.hi : (x - cx) + (y - cy) > 2 ? LEATHER.sh : LEATHER.base);
  }
  // raised boss of hardened leather + a cross-strap
  s.hl(2, 14, cy, LEATHER.sh); s.hl(3, 13, cy + 1, LEATHER.deep);
  s.ell(cx, cy, 1.6, 1.6, LEATHER.base); s.p(cx - 1, cy - 1, LEATHER.hi); s.p(cx, cy - 1, LEATHER.hi); s.p(cx + 1, cy + 1, LEATHER.deep); s.p(cx + 1, cy, LEATHER.sh);
}

function fishingNet(s: Spr) {
  // pole + hoop with a mesh bag; a cork float tied on
  shaft(s, 1, 14, 6, WOOD);
  const cx = 10.5, cy = 5.5, r = 3.6;
  for (let y = 0; y <= 12; y++) for (let x = 5; x <= 16; x++) {
    const inO = Spr.inEll(x, y, cx, cy, r, r), inI = Spr.inEll(x, y, cx, cy, r - 1, r - 1);
    if (inO && !inI) s.p(x, y, (x - cx) + (y - cy) < 0 ? WOOD.hi : WOOD.sh);
    else if (inI) {
      if ((x + y) % 2 === 0 || (x - y + 40) % 4 === 0) s.p(x, y, (x + y) % 4 === 0 ? CORD : CORD_SH);
    }
  }
  // sagging mesh below the hoop
  for (const [x, y] of [[9, 9], [11, 9], [13, 9], [10, 10], [12, 10], [11, 11], [12, 8], [10, 8]] as [number, number][]) s.p(x, y, CORD_SH);
  s.p(14, 9, '#e04a3a'); s.p(14, 10, '#f4f0e6'); // float
}

// ------------------------------------------------------------------ salvage

const cleaver: Draw = (s) => {
  shaft(s, 2, 14, 4, WOOD_DARK);
  s.p(4, 12, METAL.hi); s.p(3, 13, METAL.hi); // rivets
  // broad rectangular blade: spine upper-left, bright edge lower-right, hanging hole near the tip
  diag(s, -5, 9, 14, 21, (a, b) => {
    if (b === 21) return BLADE.hi;
    if (b === 20) return BLADE.base;
    if (a === 9) return SCRAPM.sh;
    if (b === 14) return SCRAPM.hi;
    if (a >= 5 && a <= 6 && b >= 15 && b <= 16) return '#1e1c20';
    return across(SCRAPM, b, 14, 19);
  });
  s.p(10, 6, RUST.base); s.p(8, 9, RUST.sh);
};

const spikedClub: Draw = (s) => {
  shaft(s, 2, 14, 4, WOOD);
  s.p(3, 13, TAPE.base); s.p(4, 12, TAPE.hi); s.p(4, 13, TAPE.sh);
  // club head thickening toward the end
  diag(s, -4, 12, 13, 21, (a, b) => {
    const w = 1 + Math.min(3, Math.max(0, (a + 4) / 4));
    if (Math.abs(b - 17) > w) return null;
    return across(WOOD, b, 17 - w, 17 + w);
  });
  s.p(9, 7, WOOD.deep); s.p(11, 5, WOOD.deep);
  // nails driven through, heads on the far side, points sticking out
  for (const [x, y, dx, dy] of [[7, 6, -1, -1], [10, 3, -1, -1], [12, 10, 1, 1], [14, 6, 1, 1], [9, 11, 1, 1], [13, 1, 0, -1], [6, 9, -1, 0]] as [number, number, number, number][]) {
    s.p(x, y, METAL.hi); s.p(x + dx, y + dy, METAL.sh);
  }
};

const nailgun: Draw = (s) => {
  // yellow power-tool body pointing right, nose with a nail strip, black grip, battery pack, tape repair
  s.r(3, 3, 9, 4, YEL.base); s.hl(3, 11, 3, YEL.hi); s.vl(3, 3, 6, YEL.hi); s.hl(4, 11, 6, YEL.sh);
  s.r(11, 4, 3, 3, GUNMETAL.base); s.hl(11, 13, 4, GUNMETAL.hi); s.p(14, 5, GUNMETAL.sh); s.p(15, 5, GUNMETAL.deep); s.p(14, 6, GUNMETAL.deep);
  s.p(6, 4, YEL.deep); s.p(7, 4, YEL.deep); s.p(8, 4, YEL.deep); // vents
  // nail magazine strip angled under the nose
  for (let i = 0; i < 6; i++) { s.p(8 + i, 7, i % 2 ? SCRAPM.hi : SCRAPM.base); s.p(8 + i, 8, SCRAPM.sh); }
  s.p(14, 7, SCRAPM.deep);
  // grip + battery
  s.r(4, 7, 3, 4, POLY.base); s.vl(4, 7, 10, POLY.hi); s.p(6, 10, POLY.deep);
  s.r(3, 11, 6, 2, POLY.sh); s.hl(3, 8, 11, YEL.sh); s.p(3, 12, POLY.base); s.hl(4, 8, 12, POLY.deep);
  s.p(7, 7, GUNMETAL.sh); s.p(7, 8, GUNMETAL.sh); // trigger
  s.vl(9, 3, 6, TAPE.base); s.p(9, 3, TAPE.hi); s.p(10, 6, TAPE.sh);
};

const handCannon: Draw = (s) => {
  // squat black-iron tube with bands and a flared muzzle, lashed to a wooden tiller
  s.r(5, 4, 9, 4, IRON.base); s.hl(5, 13, 4, IRON.hi); s.hl(5, 13, 7, IRON.sh); s.hl(6, 12, 5, IRON.hi);
  s.vl(14, 3, 8, IRON.base); s.p(14, 3, IRON.hi); s.p(15, 4, IRON.sh); s.vl(15, 5, 6, '#141212'); s.p(15, 7, IRON.sh); s.p(14, 8, IRON.deep);
  for (const x of [7, 11]) { s.vl(x, 4, 7, IRON.deep); s.p(x, 4, IRON.sh); }
  s.r(4, 4, 1, 4, IRON.sh); s.p(4, 4, IRON.base);
  // touch hole with a curl of smoke
  s.p(6, 3, '#e8a040'); s.p(6, 2, '#b8b2a8'); s.p(5, 1, '#d8d2c8'); s.p(6, 0, '#b8b2a8');
  // tiller
  s.line(0, 11, 4, 7, WOOD.base); s.line(1, 11, 5, 7, WOOD.sh); s.line(0, 10, 4, 6, WOOD.hi); s.p(0, 12, WOOD.deep);
  s.p(4, 8, CORD); s.p(5, 8, CORD_SH);
  s.p(6, 8, WOOD_DARK.sh); s.p(6, 9, WOOD_DARK.sh);
};

const musket: Draw = (s, held) => {
  const e = held ? 2 : 0;
  // long dark barrel over a full-length stock with brass bands and a ramrod
  s.hl(5, 15 + e, 4, IRON.hi); s.hl(5, 15 + e, 5, IRON.sh); s.p(15 + e, 4, IRON.base); s.p(15 + e, 5, IRON.deep);
  s.p(14 + e, 3, BRASS.base); // front sight
  s.hl(4, 12 + e, 6, WOOD.base); s.hl(4, 12 + e, 7, WOOD.sh); s.p(12 + e, 7, WOOD.deep);
  s.hl(7, 14 + e, 8, WOOD_DARK.hi); s.p(14 + e, 8, BRASS.sh);
  for (const x of [8, 11 + e]) { s.vl(x, 4, 7, BRASS.base); s.p(x, 4, BRASS.hi); }
  // flintlock
  s.r(3, 4, 3, 2, SCRAPM.base); s.p(3, 4, SCRAPM.hi); s.p(3, 3, IRON.base); s.p(2, 2, IRON.hi); s.p(4, 3, FLINT.base);
  // butt stock curving down to the lower-left
  const st: [number, number, number][] = [[5, 1, 3], [6, -e, 3], [7, -e, 3], [8, -e, 2], [9, -e, 0]];
  for (const [y, a, b] of st) { s.hl(a, b, y, WOOD.base); s.p(a, y, WOOD.sh); }
  s.hl(1, 3, 5, WOOD.hi); s.hl(-e + 1, 2, 6, WOOD.hi); s.vl(-e, 7, 9, WOOD.deep); s.p(-e, 6, BRASS.sh);
  // trigger guard
  s.p(5, 8, BRASS.base); s.p(6, 9, BRASS.base); s.p(7, 8, BRASS.sh); s.p(6, 8, WOOD.deep);
};

function tinBomb(s: Spr, lit: boolean) {
  // dented tin can wrapped in wire, a fuse poking from the lid
  s.r(4, 6, 7, 8, METAL.base); s.vl(4, 6, 13, METAL.hi); s.vl(5, 6, 13, METAL.hi); s.vl(10, 6, 13, METAL.sh); s.hl(4, 10, 13, METAL.deep);
  s.ell(7, 6, 3.3, 0.9, METAL.hi); s.hl(5, 9, 6, METAL.sh);
  s.p(8, 9, METAL.sh); s.p(9, 10, METAL.sh); // dent
  for (const y of [8, 11]) s.hl(4, 10, y, SCRAPM.sh);
  s.r(5, 9, 4, 2, '#c8a43a'); s.p(5, 9, '#e8c860'); s.p(8, 10, '#8a6a20'); // faded label
  s.p(7, 5, '#3a3028'); s.p(8, 4, '#3a3028'); s.p(9, 3, '#5a4632');
  if (lit) { s.p(10, 2, FIRE.yellow); s.p(11, 1, FIRE.orange); s.p(10, 1, FIRE.red); s.p(11, 2, FIRE.white); s.p(12, 0, FIRE.red); }
  else s.p(10, 2, '#5a4632');
}

function flareStick(s: Spr, lit: boolean) {
  // red cardboard tube, black grip end at the lower-left
  for (let i = 0; i < 8; i++) {
    const x = 3 + i, y = 12 - i;
    const R = i < 2 ? POLY : RED;
    s.p(x, y, R.hi); s.p(x + 1, y, R.base); s.p(x + 1, y + 1, R.sh);
  }
  s.p(5, 10, '#f0e6cc'); s.p(6, 10, '#f0e6cc'); // label band
  if (!lit) {
    s.p(11, 4, '#e8e0cc'); s.p(12, 4, '#c8c0a8'); s.p(12, 5, '#a8a088'); // striker cap
    return;
  }
  // blinding magenta-red flame with sparks
  const F: [number, number, string][] = [
    [11, 4, '#fff6f0'], [12, 4, '#ffd0d8'], [11, 3, '#ffd0d8'], [12, 3, '#ffffff'], [13, 3, '#ff8aa0'], [12, 2, '#ff8aa0'], [13, 2, '#ff5a6a'],
    [10, 3, '#ff8aa0'], [11, 2, '#ff5a6a'], [14, 2, '#e8304a'], [13, 1, '#e8304a'], [12, 1, '#ff5a6a'], [14, 1, '#b02030'], [13, 4, '#ff5a6a'], [12, 5, '#e8304a'],
  ];
  for (const [x, y, c] of F) s.p(x, y, c);
  for (const [x, y] of [[15, 0], [9, 1], [15, 4], [10, 0]] as [number, number][]) s.p(x, y, FIRE.yellow);
}

const shovel: Draw = (s) => {
  // D-grip at the lower-left
  s.p(1, 13, WOOD.hi); s.p(1, 14, WOOD.base); s.p(2, 15, WOOD.sh); s.p(3, 15, WOOD.sh); s.p(0, 13, WOOD.sh); s.p(1, 12, WOOD.hi); s.p(2, 12, WOOD.base);
  shaft(s, 2, 13, 6, WOOD);
  s.p(7, 8, SCRAPM.sh); s.p(8, 8, SCRAPM.base); // socket
  // spade blade, rounded tip
  diag(s, -3, 11, 12, 22, (a, b) => {
    const tip = a - 7;
    if (tip > 0 && Math.abs(b - 17) > 5 - tip) return null;
    if (a < -1 && Math.abs(b - 17) > 2) return null;
    if (b === 12 || (a <= 1 && b <= 14)) return SCRAPM.hi;
    if (b >= 21) return SCRAPM.deep;
    if (Math.abs(b - 17) <= 0 && a > -2 && a < 6) return SCRAPM.sh; // centre ridge
    return across(SCRAPM, b, 12, 22);
  });
  s.p(12, 6, RUST.base); s.p(11, 9, RUST.sh); s.p(13, 3, '#d8d4cc');
};

const sledgehammer: Draw = (s) => {
  shaft(s, 0, 16, 10, WOOD);
  s.p(1, 14, TAPE.base); s.p(2, 14, TAPE.sh); s.p(2, 13, TAPE.hi); s.p(3, 13, TAPE.sh); // taped grip
  // big blocky iron head, square to the handle
  s.r(8, 0, 7, 6, IRON.base);
  s.hl(8, 14, 0, IRON.hi); s.vl(8, 0, 5, IRON.hi); s.hl(9, 14, 5, IRON.sh); s.vl(14, 1, 5, IRON.sh);
  s.vl(15, 0, 5, IRON.deep); s.vl(7, 1, 4, IRON.sh); // striking faces
  s.p(9, 1, '#9a948e'); s.p(10, 1, IRON.hi); s.hl(9, 13, 6, IRON.deep);
  s.p(12, 3, RUST.base); s.p(13, 4, RUST.sh); s.p(10, 4, IRON.sh);
};

const crowbar: Draw = (s) => {
  // painted steel bar, flattened split end at the bottom, hook curling at the top
  for (let i = 0; i < 10; i++) {
    const x = 3 + i, y = 13 - i;
    s.p(x, y, RED.hi); s.p(x + 1, y, RED.base); s.p(x + 1, y + 1, RED.sh);
  }
  s.p(9, 7, SCRAPM.base); s.p(7, 9, SCRAPM.sh); s.p(5, 11, RED.deep); // chipped paint
  s.p(2, 14, SCRAPM.base); s.p(3, 14, SCRAPM.sh); s.p(1, 15, SCRAPM.hi); s.p(2, 15, SCRAPM.sh); // flat end
  // hook
  s.p(13, 3, RED.base); s.p(13, 2, RED.hi); s.p(12, 1, RED.hi); s.p(11, 1, RED.base); s.p(10, 2, RED.base); s.p(10, 3, RED.sh); s.p(11, 2, RED.deep); s.p(9, 3, SCRAPM.base);
  s.p(14, 3, RED.sh); s.p(14, 2, RED.sh); s.p(13, 1, RED.base);
};

function lantern(s: Spr) {
  // wire bail on top, glowing glass chimney in a dark frame, flame inside
  s.p(6, 1, SCRAPM.sh); s.p(7, 0, SCRAPM.base); s.p(8, 0, SCRAPM.base); s.p(9, 1, SCRAPM.sh); s.p(5, 2, SCRAPM.sh); s.p(10, 2, SCRAPM.sh); s.p(5, 3, SCRAPM.sh); s.p(10, 3, SCRAPM.sh);
  s.r(5, 4, 6, 1, IRON.base); s.hl(6, 9, 3, IRON.hi); s.p(5, 4, IRON.hi);
  for (let y = 5; y <= 11; y++) {
    s.hl(5, 10, y, y < 7 ? '#ffe9a0' : y > 9 ? '#f5b04a' : '#ffd75a');
    s.p(5, y, IRON.sh); s.p(10, y, IRON.deep);
  }
  s.p(6, 6, '#fffbe8'); s.p(6, 7, '#fff6d0');
  s.p(7, 8, FIRE.white); s.p(8, 8, FIRE.white); s.p(7, 7, FIRE.yellow); s.p(8, 9, FIRE.orange); s.p(7, 9, FIRE.orange); s.p(8, 7, FIRE.white);
  s.r(4, 12, 8, 2, IRON.base); s.hl(4, 11, 12, IRON.hi); s.hl(4, 11, 13, IRON.sh);
}

const spyglass: Draw = (s) => {
  // three telescoping brass sections widening toward the objective, leather on the big tube
  diag(s, -8, 0, 14, 18, (a, b) => across(BRASS, b, 14, 18)); // eyepiece
  diag(s, 1, 8, 13, 19, (a, b) => (a === 1 ? BRASS.deep : across(BRASS, b, 13, 19)));
  diag(s, 9, 18, 12, 20, (a, b) => {
    if (a <= 10 || a >= 17) return across(BRASS, b, 12, 20);
    return across(LEATHER, b, 12, 20);
  });
  s.p(13, 2, GLASS); s.p(14, 3, '#d8f6ff'); s.p(12, 1, BRASS.hi);
  s.p(2, 13, BRASS.deep);
};

// ------------------------------------------------------------------ shields

function scrapShield(s: Spr) {
  // hammered sheet panels riveted to a frame; rust bloom, tape at a seam
  for (let y = 2; y <= 14; y++) for (let x = 3; x <= 13; x++) {
    if ((y === 2 || y === 14) && (x === 3 || x === 13)) continue;
    const panel = (x <= 8 ? 0 : 1) + (y <= 7 ? 0 : 2);
    const R = panel === 1 ? RUST : SCRAPM;
    let c = R.base;
    if (x === 3 || y === 2) c = R.hi; else if (x === 13 || y === 14) c = R.deep;
    else if (x === 8 || y === 7) c = SCRAPM.deep;
    else if ((x + y * 3) % 7 === 0) c = R.sh;
    s.p(x, y, c);
  }
  for (const [x, y] of [[4, 3], [12, 3], [4, 13], [12, 13], [8, 3], [8, 13], [4, 7], [12, 7]] as [number, number][]) s.p(x, y, METAL.hi);
  s.vl(8, 9, 12, TAPE.base); s.p(8, 9, TAPE.hi);
}

function riotShield(s: Spr) {
  // tall clear polycarbonate panel with a black frame, a viewport band and a highlight streak
  for (let y = 0; y <= 15; y++) for (let x = 3; x <= 13; x++) {
    const edge = x === 3 || x === 13 || y === 0 || y === 15;
    if (edge) { s.p(x, y, x === 3 || y === 0 ? POLY.hi : POLY.base); continue; }
    if (y === 4) { s.p(x, y, POLY.sh); continue; }
    const streak = (x - 4) + (y - 5) === 3 || (x - 4) + (y - 5) === 4 || (x - 4) + (y - 1) === 1;
    s.pa(x, y, streak ? '#ffffff' : '#9ad6f0', streak ? 0.75 : 0.45);
  }
  // handle and arm strap seen through the clear panel
  for (let x = 6; x <= 10; x++) s.pa(x, 8, '#1c1e22', 0.7);
  s.pa(6, 9, '#1c1e22', 0.7); s.pa(10, 9, '#1c1e22', 0.7);
  s.hl(4, 12, 12, POLY.sh); s.hl(4, 12, 13, '#e8e0cc'); // white band at the foot
}

// ------------------------------------------------------------------ gunsmith

const combatKnife: Draw = (s) => {
  shaft(s, 2, 14, 3, POLY);
  s.p(3, 13, POLY.deep); s.p(4, 12, POLY.deep); // grip grooves
  // steel guard
  s.p(4, 10, STEEL.hi); s.p(5, 11, STEEL.base); s.p(6, 12, STEEL.sh); s.p(5, 10, STEEL.sh);
  // clip-point blade with a dark fuller
  for (let i = 0; i < 7; i++) {
    s.p(6 + i, 10 - i, BLADE.hi); s.p(7 + i, 10 - i, i > 1 && i < 5 ? BLADE.sh : BLADE.base); s.p(7 + i, 11 - i, BLADE.base); s.p(8 + i, 11 - i, i < 5 ? BLADE.sh : null);
  }
  s.p(13, 3, BLADE.hi); s.p(14, 2, '#ffffff'); s.p(14, 3, BLADE.sh);
};

const longsword: Draw = (s, held) => {
  const k = held ? 2 : 0;
  // pommel + long leather grip
  s.p(1 - k, 15 + k, BRASS.hi); s.p(2 - k, 15 + k, BRASS.sh); s.p(1 - k, 14 + k, BRASS.base);
  for (let i = 0; i < 2 + k; i++) { s.p(2 - k + i, 14 + k - i, LEATHER.hi); s.p(3 - k + i, 14 + k - i, LEATHER.sh); }
  // wide cross-guard perpendicular to the blade
  for (const [x, y, c] of [[2, 10, STEEL.hi], [3, 11, STEEL.base], [4, 12, STEEL.base], [5, 13, STEEL.sh], [6, 14, STEEL.deep], [3, 10, STEEL.sh]] as [number, number, string][]) s.p(x, y, c);
  // long blade with a central fuller
  const n = 10 + k;
  for (let i = 0; i < n; i++) {
    s.p(4 + i, 11 - i, BLADE.hi); s.p(5 + i, 11 - i, i > 0 && i < n - 2 ? BLADE.sh : BLADE.base); s.p(5 + i, 12 - i, BLADE.base); s.p(6 + i, 12 - i, BLADE.sh);
  }
  s.p(4 + n, 11 - n, BLADE.hi);
};

const battleAxe: Draw = (s) => {
  shaft(s, 1, 15, 11, WALNUT);
  s.p(2, 14, LEATHER.base); s.p(3, 13, LEATHER.base); s.p(3, 14, LEATHER.sh);
  // double-bit head: two crescents either side of the haft near its top
  const cx = 10.5, cy = 4.5;
  for (let y = -1; y <= 11; y++) for (let x = 3; x <= 17; x++) {
    const a = (x - cx) - (y - cy), b = (x - cx) + (y - cy); // along / across the haft
    if (Math.abs(a) > 2.6 + Math.abs(b) * 0.35 || Math.abs(b) > 5.2) continue;
    if (Math.abs(b) < 1.2) continue;
    const edge = Math.abs(b) > 4.2;
    s.p(x, y, edge ? BLADE.hi : b < 0 ? STEEL.hi : a < 0 ? STEEL.base : STEEL.sh);
  }
  s.p(10, 4, STEEL.deep); s.p(11, 5, STEEL.deep); s.p(12, 3, WALNUT.hi);
};

const flangedMace: Draw = (s) => {
  shaft(s, 2, 14, 7, WALNUT);
  s.p(3, 13, LEATHER.base); s.p(4, 12, LEATHER.hi); s.p(4, 13, LEATHER.sh); s.p(5, 12, LEATHER.sh);
  // collar
  s.p(8, 8, HQ.sh); s.p(9, 8, HQ.base); s.p(9, 7, HQ.hi);
  // flanged head: a dark core with bright high-grade flanges radiating out
  s.ell(11.5, 4.5, 2, 2, STEEL.sh); s.p(11, 4, STEEL.base); s.p(12, 5, STEEL.deep);
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [-1, 1], [1, 1], [-1, -1]] as [number, number][]) {
    const diagF = dx !== 0 && dy !== 0;
    for (let k = 2; k <= (diagF ? 2 : 3); k++) s.p(Math.round(11.5 + dx * k), Math.round(4.5 + dy * k), k === 3 ? HQ.sh : (dx + dy < 0 ? HQ.hi : dx + dy > 0 ? HQ.deep : HQ.base));
  }
  s.p(14, 1, HQ.base); s.p(15, 0, HQ.hi); // spike
};

const repeatingCrossbow: Draw = (s, held) => {
  const e = held ? 2 : 0;
  // walnut stock pointing right with the prod at the front
  s.r(-e, 8, 12 + e, 2, WALNUT.base); s.hl(-e, 11, 8, WALNUT.hi); s.hl(-e, 11, 9, WALNUT.sh);
  s.r(-e, 10, 3, 1, WALNUT.sh); s.p(-e, 10, WALNUT.deep);
  // box magazine of bolts on top, with the cocking lever arching back
  s.r(4, 3, 7, 4, WALNUT.base); s.hl(4, 10, 3, WALNUT.hi); s.vl(10, 3, 6, WALNUT.sh); s.hl(4, 10, 6, WALNUT.sh);
  s.hl(5, 9, 4, WALNUT.deep); s.p(11, 4, BLADE.hi); s.p(11, 5, BLADE.base); // bolt tips peeking out
  s.hl(4, 10, 7, STEEL.sh);
  s.line(3, 4, 0, 1, STEEL.base); s.line(4, 4, 1, 1, STEEL.sh); s.p(0, 0, STEEL.hi);
  // steel prod (limbs) + string
  const limb: [number, number][] = [[12, 6], [12, 7], [12, 8], [12, 9], [12, 10], [12, 11], [11, 5], [11, 12], [11, 4], [11, 13]];
  for (const [x, y] of limb) { s.p(x, y, STEEL.base); s.p(x + 1, y, STEEL.sh); }
  s.p(11, 4, STEEL.hi); s.p(12, 6, STEEL.hi);
  s.line(11, 4, 9, 7, '#e8e0cc'); s.line(11, 13, 9, 10, '#e8e0cc');
  s.hl(12, 14 + e, 8, WALNUT.deep); s.p(15 + e, 8, BLADE.hi);
  s.p(4, 10, STEEL.sh); s.p(4, 11, STEEL.base); s.p(5, 11, STEEL.deep); // trigger
};

const leverRifle: Draw = (s, held) => {
  const e = held ? 2 : 0;
  // octagon barrel over a tube magazine, walnut fore-end and stock, brass receiver, lever loop
  s.hl(9, 15 + e, 4, STEEL.hi); s.hl(9, 15 + e, 5, STEEL.sh); s.p(15 + e, 3, STEEL.base);
  s.hl(9, 14 + e, 6, BLUED.base); s.p(14 + e, 6, BLUED.deep);
  s.r(9, 6, 4 + e, 2, WALNUT.base); s.hl(9, 12 + e, 6, WALNUT.hi); s.hl(9, 12 + e, 7, WALNUT.sh);
  s.r(5, 4, 4, 4, BRASS.base); s.hl(5, 8, 4, BRASS.hi); s.hl(5, 8, 7, BRASS.sh); s.p(7, 5, BRASS.deep);
  s.p(4, 3, BLUED.base); s.p(5, 3, BLUED.sh); // hammer
  // lever loop under the receiver
  s.hl(5, 8, 8, BLUED.base); s.p(4, 9, BLUED.base); s.p(8, 9, BLUED.base); s.hl(4, 8, 10, BLUED.sh); s.p(5, 9, '#1e1c20');
  // stock
  const st: [number, number, number][] = [[5, 2, 4], [6, -e, 4], [7, -e, 4], [8, -e, 3], [9, -e, 1]];
  for (const [y, a, b] of st) { s.hl(a, b, y, WALNUT.base); s.p(a, y, WALNUT.sh); }
  s.hl(2, 4, 5, WALNUT.hi); s.hl(1 - e, 3, 6, WALNUT.hi); s.vl(-e, 7, 9, WALNUT.deep);
};

const semiAutoRifle: Draw = (s, held) => {
  const e = held ? 2 : 0;
  // long walnut stock with a handguard, steel barrel, gas tube, short box magazine, peep sight
  s.hl(10, 15 + e, 4, STEEL.base); s.hl(10, 15 + e, 3, STEEL.hi); s.p(15 + e, 2, STEEL.sh);
  s.r(4, 5, 10 + e, 2, WALNUT.base); s.hl(4, 13 + e, 5, WALNUT.hi); s.hl(4, 13 + e, 6, WALNUT.sh);
  s.hl(9, 12 + e, 4, WALNUT.hi); s.p(12 + e, 5, STEEL.sh); // handguard + band
  s.r(5, 3, 5, 2, BLUED.base); s.hl(5, 9, 3, BLUED.hi); s.p(8, 4, STEEL.hi); s.p(9, 4, STEEL.base); // receiver + op rod
  s.p(5, 2, BLUED.base); s.p(5, 1, BLUED.hi);
  s.r(7, 7, 2, 3, BLUED.base); s.p(7, 7, BLUED.hi); s.p(8, 9, BLUED.deep); // magazine
  // stock
  const st: [number, number, number][] = [[6, -e, 4], [7, -e, 6], [8, -e, 3], [9, -e, 1]];
  for (const [y, a, b] of st) { s.hl(a, b, y, WALNUT.base); s.p(a, y, WALNUT.sh); }
  s.hl(1 - e, 3, 6, WALNUT.hi); s.vl(-e, 6, 9, WALNUT.deep); s.p(1 - e, 9, WALNUT.sh);
  s.p(5, 8, STEEL.sh); s.p(6, 9, STEEL.sh); s.p(5, 9, WALNUT.deep); // trigger guard
};

function canister(s: Spr, body: Ramp3, band: string, label: string) {
  s.r(5, 5, 6, 9, body.base); s.vl(5, 5, 13, body.hi); s.vl(10, 5, 13, body.sh); s.hl(5, 10, 13, body.deep);
  s.hl(5, 10, 6, band); s.hl(5, 10, 7, band);
  s.r(6, 9, 4, 3, label);
  // fuse head, spoon and ring
  s.r(6, 3, 4, 2, GUNMETAL.base); s.hl(6, 9, 3, GUNMETAL.hi);
  s.vl(11, 4, 9, GUNMETAL.base); s.p(11, 3, GUNMETAL.hi); s.p(10, 3, GUNMETAL.sh);
  s.p(4, 3, METAL.hi); s.p(3, 4, METAL.base); s.p(4, 5, METAL.base); s.p(5, 4, METAL.sh);
}

function smokeGrenade(s: Spr, puff: boolean) {
  canister(s, { hi: '#9aa08a', base: '#6e7462', sh: '#4c5244', deep: '#30342c' }, '#e8e4d8', '#4c5244');
  s.p(7, 10, '#e8e4d8'); s.p(8, 10, '#e8e4d8');
  if (puff) {
    for (const [cx, cy, r] of [[12.5, 2, 1.6], [14.5, 4.5, 1.3], [12, 0, 1]] as [number, number, number][]) {
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if (!Spr.inEll(x, y, cx, cy, r, r) || s.has(x, y)) continue;
        const d = (x - cx) + (y - cy);
        s.p(x, y, d < -0.8 ? '#f4f4f0' : d > 0.8 ? '#a8aaa8' : '#d4d6d2');
      }
    }
  }
}

function incendiaryGrenade(s: Spr) {
  canister(s, { hi: '#8a929c', base: '#535961', sh: '#383c43', deep: '#22252a' }, '#c8302c', '#c8302c');
  // little flame mark on the label
  s.p(7, 10, FIRE.yellow); s.p(8, 9, FIRE.yellow); s.p(8, 10, FIRE.orange); s.p(7, 11, FIRE.orange); s.p(8, 11, FIRE.yellow);
}

function breachingCharge(s: Spr) {
  // flat shaped-charge strip on a frame, adhesive edges, red detonator and wire
  const B: Ramp3 = { hi: '#a4a070', base: '#7e7a4e', sh: '#5a5634', deep: '#3a3822' };
  s.r(2, 6, 12, 7, B.base); s.hl(2, 13, 6, B.hi); s.vl(2, 6, 12, B.hi); s.hl(2, 13, 12, B.sh); s.vl(13, 6, 12, B.sh);
  // copper liner chevron
  for (let i = 0; i < 4; i++) { s.p(4 + i, 8 + Math.min(i, 3 - i), COPPER); s.p(8 + i, 8 + Math.min(i, 3 - i), COPPER); }
  s.hl(3, 12, 11, '#e8a020'); s.p(3, 11, '#f0c040'); s.p(5, 11, '#2a2620'); s.p(8, 11, '#2a2620'); s.p(11, 11, '#2a2620'); // hazard tape
  // detonator
  s.r(6, 3, 4, 3, POLY.base); s.hl(6, 9, 3, POLY.hi); s.p(8, 4, '#ff3a2a'); s.p(7, 4, POLY.deep);
  s.line(9, 3, 12, 1, '#c8302c'); s.p(13, 1, '#c8302c'); s.p(14, 2, METAL.base);
}

// ------------------------------------------------------------------ military

function fragGrenade(s: Spr) {
  // olive egg body with segment grooves, fuse assembly, spoon and pull ring
  for (let y = 6; y <= 14; y++) for (let x = 3; x <= 12; x++) {
    if (!Spr.inEll(x, y, 7.5, 10, 4, 4.2)) continue;
    const d = (x - 7.5) * 0.7 + (y - 10);
    let c = d < -2.5 ? OLIVE.hi : d < 1 ? OLIVE.base : d < 3.2 ? OLIVE.sh : OLIVE.deep;
    if ((x === 5 || x === 9) || y === 9 || y === 12) c = d < 0 ? OLIVE.sh : OLIVE.deep;
    s.p(x, y, c);
  }
  s.p(5, 8, OLIVE.hi); s.p(6, 7, OLIVE.hi);
  s.r(6, 4, 4, 2, GUNMETAL.base); s.hl(6, 9, 4, GUNMETAL.hi);
  s.vl(11, 5, 10, GUNMETAL.base); s.p(11, 4, GUNMETAL.hi); s.p(10, 4, GUNMETAL.sh); // spoon
  s.p(4, 3, METAL.hi); s.p(3, 4, METAL.base); s.p(4, 5, METAL.base); s.p(5, 4, METAL.sh); s.p(5, 3, METAL.base); // ring
}

const marksmanRifle: Draw = (s, held) => {
  const e = held ? 2 : 0;
  // black polymer adjustable stock, tan furniture, long fluted barrel with a brake, mid scope, 10-round mag
  s.r(-e, 4, 4 + e, 3, POLY.base); s.hl(-e, 3, 4, POLY.hi); s.hl(-e, 3, 6, POLY.sh); s.vl(-e, 4, 7, POLY.deep); s.p(-e, 7, POLY.base);
  s.p(2, 7, POLY.sh); s.p(3, 7, POLY.sh);
  s.r(4, 4, 6, 3, GUNMETAL.base); s.hl(4, 9, 4, GUNMETAL.hi); s.hl(4, 9, 6, GUNMETAL.sh);
  s.r(10, 4, 3 + e, 2, TAN.base); s.hl(10, 12 + e, 4, TAN.hi); s.p(11, 5, TAN.deep); s.p(12 + e, 5, TAN.sh);
  s.hl(13 + e, 15 + e, 5, GUNMETAL.base); s.p(15 + e, 4, GUNMETAL.sh); s.p(15 + e, 6, GUNMETAL.sh); s.p(14 + e, 4, GUNMETAL.hi);
  // scope
  s.r(4, 1, 7, 2, POLY.base); s.hl(4, 10, 1, POLY.hi); s.p(3, 1, POLY.sh); s.p(11, 1, POLY.base); s.p(11, 2, GLASS); s.p(7, 0, POLY.sh);
  s.p(5, 3, POLY.sh); s.p(9, 3, POLY.sh);
  // magazine + grip
  s.r(7, 7, 2, 3, GUNMETAL.base); s.p(7, 7, GUNMETAL.hi); s.p(8, 9, GUNMETAL.deep);
  s.r(4, 7, 2, 3, POLY.base); s.vl(4, 7, 9, POLY.hi); s.p(3, 10, POLY.sh);
  s.p(6, 7, GUNMETAL.sh);
};

const lmg: Draw = (s, held) => {
  const e = held ? 2 : 0;
  // heavy receiver with carry handle, long barrel with a fold-out bipod, belt box hanging underneath
  s.r(-e, 4, 4 + e, 3, POLY.base); s.hl(-e, 3, 4, POLY.hi); s.hl(-e, 3, 6, POLY.sh); s.vl(-e, 4, 7, POLY.deep);
  s.r(3, 3, 7, 4, GUNMETAL.base); s.hl(3, 9, 3, GUNMETAL.hi); s.hl(3, 9, 6, GUNMETAL.sh); s.p(5, 4, GUNMETAL.deep); s.p(8, 5, GUNMETAL.deep);
  s.hl(10, 15 + e, 4, GUNMETAL.base); s.hl(10, 15 + e, 5, GUNMETAL.sh); s.hl(10, 13 + e, 3, POLY.base);
  for (let x = 11; x <= 13 + e; x += 2) s.p(x, 3, POLY.deep);
  s.r(15 + e, 3, 1, 3, GUNMETAL.deep);
  s.hl(5, 8, 1, POLY.base); s.p(5, 2, POLY.base); s.p(8, 2, POLY.base); // carry handle
  // bipod legs splayed forward
  s.line(13 + e, 6, 15 + e, 9, GUNMETAL.base); s.line(12 + e, 6, 12 + e, 9, GUNMETAL.sh);
  // ammo box with a brass belt feeding in
  s.r(5, 7, 4, 4, OLIVE.base); s.hl(5, 8, 7, OLIVE.hi); s.vl(8, 7, 10, OLIVE.sh); s.hl(5, 8, 10, OLIVE.deep);
  s.p(9, 7, BRASS.base); s.p(9, 8, BRASS.sh); s.p(10, 7, BRASS.hi);
  s.r(2, 7, 2, 3, POLY.base); s.vl(2, 7, 9, POLY.hi); s.p(1, 10, POLY.sh); // grip
};

const flamethrower: Draw = (s, held) => {
  const e = held ? 2 : 0;
  // long wand with a hooded nozzle and pilot flame, two grips, a red fuel tank slung underneath
  s.hl(3, 13 + e, 5, GUNMETAL.base); s.hl(3, 13 + e, 4, GUNMETAL.hi); s.hl(3, 13 + e, 6, GUNMETAL.sh);
  s.r(9, 3, 3, 5, POLY.base); s.hl(9, 11, 3, POLY.hi); s.p(11, 7, POLY.deep); // heat shield
  s.r(13 + e, 3, 2, 5, GUNMETAL.sh); s.p(13 + e, 3, GUNMETAL.hi); s.p(14 + e, 5, '#1c1a1a'); s.hl(13 + e, 14 + e, 7, GUNMETAL.deep);
  // pilot flame
  s.p(15 + e, 5, FIRE.yellow); s.p(15 + e, 4, FIRE.orange); s.p(15 + e, 6, FIRE.red); if (held) { s.p(16 + e, 5, FIRE.orange); s.p(16 + e, 4, FIRE.red); }
  // grips
  s.r(3, 7, 2, 4, POLY.base); s.vl(3, 7, 10, POLY.hi); s.p(4, 10, POLY.deep);
  s.r(10, 8, 2, 2, POLY.base); s.p(10, 8, POLY.hi);
  // fuel tank under the rear of the wand, hose looping up
  s.r(-e, 7, 3 + e, 6, RED.base); s.vl(-e, 7, 12, RED.hi); s.hl(-e, 2, 12, RED.deep); s.vl(2, 8, 12, RED.sh);
  s.hl(-e, 2, 7, RED.hi); s.p(1, 6, GUNMETAL.base); s.p(0, 6, GUNMETAL.sh);
  s.line(2, 6, 3, 5, BLACKTAPE);
  s.p(-e, 9, '#e8e0cc'); s.p(1 - e, 9, '#e8e0cc'); // warning band
};

const grenadeLauncher: Draw = (s, held) => {
  const e = held ? 2 : 0;
  // revolving drum launcher: fat short barrel, big drum, folding stock, foregrip
  s.r(-e, 4, 3 + e, 2, POLY.base); s.hl(-e, 2, 4, POLY.hi); s.vl(-e, 4, 8, POLY.base); s.p(-e, 8, POLY.sh); s.p(1 - e, 8, POLY.sh);
  s.r(3, 3, 3, 4, GUNMETAL.base); s.hl(3, 5, 3, GUNMETAL.hi);
  // drum
  s.ell(8, 6.5, 2.6, 3.4, OLIVE.base);
  for (const y of [4, 6, 8]) s.hl(6, 10, y, OLIVE.sh);
  s.p(7, 3, OLIVE.hi); s.p(6, 5, OLIVE.hi); s.p(6, 7, OLIVE.hi); s.vl(10, 4, 9, OLIVE.deep);
  s.p(8, 5, BRASS.base); s.p(8, 7, BRASS.base); s.p(8, 9, BRASS.sh);
  // fat barrel
  s.r(11, 3, 4 + e, 4, GUNMETAL.base); s.hl(11, 14 + e, 3, GUNMETAL.hi); s.hl(11, 14 + e, 6, GUNMETAL.sh);
  s.vl(15 + e, 3, 6, GUNMETAL.deep); s.vl(15 + e, 4, 5, '#121214');
  s.p(13, 2, POLY.base); s.p(14, 2, POLY.base); // ladder sight
  s.r(12, 7, 2, 3, POLY.base); s.p(12, 7, POLY.hi); // foregrip
  s.r(4, 7, 2, 3, POLY.base); s.vl(4, 7, 9, POLY.hi); s.p(3, 10, POLY.sh); // grip
};

function flashlight(s: Spr, lit: boolean) {
  // black tube pointing up-right with a wider head and a glowing lens
  for (let i = 0; i < 7; i++) {
    const x = 3 + i, y = 12 - i;
    s.p(x, y, POLY.hi); s.p(x + 1, y, POLY.base); s.p(x + 1, y + 1, POLY.sh);
    if (i % 2 === 0 && i < 4) s.p(x + 1, y, POLY.deep); // knurling
  }
  diag(s, 6, 10, 15, 21, (a, b) => across(GUNMETAL, b, 15, 21)); // head
  s.p(6, 11, '#c8302c'); // switch
  // lens
  for (const [x, y] of [[11, 3], [12, 4], [13, 5], [12, 3], [13, 4]] as [number, number][]) s.p(x, y, '#fff6d0');
  s.p(12, 2, GUNMETAL.base); s.p(14, 4, GUNMETAL.base); s.p(14, 5, GUNMETAL.sh);
  if (lit) {
    // beam fanning out to the upper-right
    for (let k = 1; k <= 3; k++) for (let j = -k; j <= k; j++) {
      const x = 13 + k + (j > 0 ? j : 0), y = 3 - k + (j < 0 ? -j : 0) + (j > 0 ? j : 0) - (j > 0 ? j : 0);
      s.pa(x + (j < 0 ? -1 : 0), y + (j < 0 ? 0 : j), '#fff2b0', 0.55 - k * 0.12);
    }
  }
}

// ------------------------------------------------------------------ tables

export const GEAR2_HELD: Record<string, Draw> = {
  sling, stone_knife: stoneKnife, bone_spear: boneSpear, pitchfork, stone_mace: stoneMace, longbow,
  bone_sickle: boneSickle, metal_sickle: metalSickle,
  wooden_shield: (s) => roundShield(s), scrap_shield: (s) => scrapShield(s), riot_shield: (s) => riotShield(s),
  fishing_net: (s) => fishingNet(s),
  cleaver, spiked_club: spikedClub, nailgun, hand_cannon: handCannon, musket,
  tin_bomb: (s, held) => tinBomb(s, !!held), flare: (s, held) => flareStick(s, !!held),
  shovel, sledgehammer, crowbar, lantern: (s) => lantern(s), spyglass,
  combat_knife: combatKnife, longsword, battle_axe: battleAxe, mace: flangedMace,
  repeating_crossbow: repeatingCrossbow, lever_rifle: leverRifle, semi_auto_rifle: semiAutoRifle,
  smoke_grenade: (s, held) => smokeGrenade(s, !!held), incendiary_grenade: (s) => incendiaryGrenade(s),
  breaching_charge: (s) => breachingCharge(s),
  frag_grenade: (s) => fragGrenade(s), marksman_rifle: marksmanRifle, light_machine_gun: lmg,
  flamethrower, grenade_launcher: grenadeLauncher, flashlight: (s, held) => flashlight(s, !!held),
};

/** Expansion II items whose held sprite needs the 20x20 canvas. */
export const LONG_HELD2 = [
  'pitchfork', 'longbow', 'longsword', 'musket', 'repeating_crossbow', 'lever_rifle', 'semi_auto_rifle',
  'marksman_rifle', 'light_machine_gun', 'flamethrower', 'grenade_launcher',
];

void TAPE_R; void CLOTH;
