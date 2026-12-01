/**
 * Worn-armour overlay sheets. Same layout as drawCharacterSheet (CHAR_COLS x CHAR_ROWS frames of
 * CHAR_W x CHAR_H, frame `${row}_${col}`); drawn on top of the body sheet with the same frame it
 * shows the armour on the figure.
 *
 * To line up exactly, the figure is re-drawn into a tagging buffer with the real body code
 * (characters.ts), which records which body part produced each visible pixel and where the torso
 * and head are in that frame (walk bob, work lean, attack lunge, lying frames). Armour is painted
 * over the matching parts only, so arms and hands that pass in front of the torso stay visible, and
 * the original pixel's light level is reused so the armour inherits the body's shading.
 */
import type { Appearance } from '../../../shared/protocol';
import { CHAR_W, CHAR_H, CHAR_COLS, CHAR_ROWS } from './contract';
import { Spr, col, mix, A, type C } from './px';
import { WOOD, METAL, RUST, CLOTH, GOLD, BELT, type Ramp3 } from './palette';
import { TG, look, drawFront, drawSide, lying, type FigGeo, type Look } from './characters';

// ------------------------------------------------------------------ tagging buffer

class TagSpr extends Spr {
  tag: number = TG.NONE;
  geo: FigGeo | null = null;
  readonly t: Uint8Array;
  private readonly skin: Set<number>;

  constructor(w: number, h: number, skin: string[]) {
    super(w, h);
    this.t = new Uint8Array(this.w * this.h);
    this.skin = new Set(skin.map((c) => col(c)));
  }

  private tagFor(c: C): number {
    return this.tag === TG.ARM && this.skin.has(col(c)) ? TG.HAND : this.tag;
  }

  p(x: number, y: number, c: C | null | undefined): void {
    if (c === null || c === undefined) return;
    super.p(x, y, c);
    const X = Math.round(x + this.ox), Y = Math.round(y + this.oy);
    if (X >= 0 && Y >= 0 && X < this.w && Y < this.h) this.t[Y * this.w + X] = this.tagFor(c);
  }

  r(x: number, y: number, w: number, h: number, c: C | null | undefined): void {
    if (c === null || c === undefined || w <= 0 || h <= 0) return;
    super.r(x, y, w, h, c);
    const t = this.tagFor(c);
    const x0 = Math.max(0, Math.round(x + this.ox)), y0 = Math.max(0, Math.round(y + this.oy));
    const x1 = Math.min(this.w, Math.round(x + this.ox) + Math.round(w)), y1 = Math.min(this.h, Math.round(y + this.oy) + Math.round(h));
    for (let yy = y0; yy < y1; yy++) this.t.fill(t, yy * this.w + x0, yy * this.w + Math.max(x0, x1));
  }
}

// ------------------------------------------------------------------ painting context

const RI = (R: Ramp3, l: number) => (l <= 0 ? R.hi : l === 1 ? R.base : l === 2 ? R.sh : R.deep);

class Ctx {
  readonly g: FigGeo;
  constructor(readonly b: TagSpr, readonly ov: Spr, private readonly lv: Map<number, number>) {
    this.g = b.geo ?? { view: 'front', x0: 8, x1: 15, ty: 14, hx: 7, hy: 4 };
  }
  get front() { return this.g.view === 'front'; }
  get back() { return this.g.view === 'back'; }
  get side() { return this.g.view === 'side'; }
  vis(x: number, y: number): number { return this.b.in(x, y) ? this.b.t[y * this.b.w + x] : TG.NONE; }
  /** Light level 0 (lit) .. 3 (deep shadow) of the body pixel under (x, y). */
  level(x: number, y: number): number { return this.lv.get(this.b.g(x, y)) ?? 1; }
  put(x: number, y: number, c: string | null | undefined) { if (c) this.ov.p(x, y, c); }
  /** Torso (and optionally belt) pixels: fn(x, y, u, v, W, level). */
  torso(fn: (x: number, y: number, u: number, v: number, W: number, l: number) => string | null, withBelt = false) {
    const { x0, x1, ty } = this.g;
    for (let y = ty - 1; y <= ty + 7; y++) for (let x = x0 - 1; x <= x1 + 1; x++) {
      const t = this.vis(x, y);
      if (t !== TG.TORSO && !(withBelt && t === TG.BELT)) continue;
      this.put(x, y, fn(x, y, x - x0, y - ty, x1 - x0 + 1, this.level(x, y)));
    }
  }
  /** Sleeve (non-hand arm) pixels: fn(x, y, level, cuff) where cuff = a hand pixel is directly below. */
  sleeves(fn: (x: number, y: number, l: number, cuff: boolean) => string | null) {
    for (let y = 0; y < this.b.h; y++) for (let x = 0; x < this.b.w; x++) {
      if (this.vis(x, y) !== TG.ARM) continue;
      const cuff = this.vis(x, y + 1) === TG.HAND || this.vis(x - 1, y) === TG.HAND || this.vis(x + 1, y) === TG.HAND;
      this.put(x, y, fn(x, y, this.level(x, y), cuff));
    }
  }
  /** Shoulder pads: sleeve pixels in the top `rows` rows below the shoulder line, rounded on top. */
  pads(R: Ramp3, rows = 2, rivet?: string) {
    const { ty } = this.g;
    const top = ty - 1, bot = ty + rows;
    const pts: [number, number][] = [];
    for (let y = ty - 3; y <= bot; y++) for (let x = 0; x < this.b.w; x++) if (this.vis(x, y) === TG.ARM && y >= ty - 3) pts.push([x, y]);
    // only the part of the arm near the shoulder line
    const near = pts.filter(([, y]) => y >= ty && y <= bot);
    const set = new Set(near.map(([x, y]) => y * 64 + x));
    for (const [x, y] of near) {
      const above = this.vis(x, y - 1);
      if (y - 1 >= top && !set.has((y - 1) * 64 + x) && (above === TG.NONE || above === TG.TORSO || above === TG.SCARF)) {
        this.put(x, y - 1, R.hi);
      }
    }
    for (const [x, y] of near) {
      const l = y === ty ? 0 : y === bot ? 2 : Math.max(1, this.level(x, y));
      this.put(x, y, RI(R, l));
    }
    if (rivet) for (const [x, y] of near) if (y === ty + 1 && (x & 1)) this.put(x, y, rivet);
  }
  /** Paint row spans (absolute coordinates) except over raised arms / hands. */
  spans(rows: [number, number, number][], fn: (x: number, y: number, a: number, b: number) => string | null) {
    for (const [y, a, b] of rows) for (let x = a; x <= b; x++) {
      const t = this.vis(x, y);
      if (t === TG.ARM || t === TG.HAND) continue;
      this.put(x, y, fn(x, y, a, b));
    }
  }
}

// ------------------------------------------------------------------ materials

const LEATHER: Ramp3 = { hi: '#c08a5a', base: '#9a643c', sh: '#6e4428', deep: '#4a2c1a' };
const LACE = '#e0c48a';
const SCRAPM: Ramp3 = { hi: '#b4afa4', base: '#87827a', sh: '#605b55', deep: '#403d39' };
const STEEL: Ramp3 = { hi: '#eef4fa', base: '#9eacbc', sh: '#66727f', deep: '#3a424e' };
const HIDE: Ramp3 = { hi: '#b89c78', base: '#8e7656', sh: '#66523a', deep: '#423424' };
const HQ: Ramp3 = { hi: '#f4fcff', base: '#aed4ea', sh: '#6c9cbc', deep: '#3f6486' };
const NAVY: Ramp3 = { hi: '#5a6478', base: '#3a4252', sh: '#262c38', deep: '#181c24' };
const POLY: Ramp3 = { hi: '#5c6068', base: '#34363c', sh: '#24262a', deep: '#16171a' };
const COAT: Ramp3 = { hi: '#8e7650', base: '#6c5636', sh: '#4e3c24', deep: '#332716' };
const FUR: Ramp3 = { hi: '#fffaf0', base: '#ebdfc6', sh: '#bcae92', deep: '#8a7c64' };
const VISOR = '#6cc4f4';
const SLIT = '#10141a';

// ------------------------------------------------------------------ body armour

type Paint = (c: Ctx) => void;

const clothWraps: Paint = (c) => {
  const R = CLOTH;
  c.torso((x, y, u, v, W, l) => {
    if ((u + v * 2) % 5 === 0) return R.sh;
    return RI(R, Math.min(3, l + (v & 1)));
  });
  c.sleeves((x, y, l, cuff) => (cuff ? R.sh : ((y & 1) ? RI(R, Math.min(3, l + 1)) : RI(R, l))));
};

const leatherArmor: Paint = (c) => {
  const R = LEATHER;
  const mid = Math.floor((c.g.x0 + c.g.x1) / 2);
  c.torso((x, y, u, v, W, l) => {
    if (v === 0) return R.hi;
    if (c.front && (x === mid || x === mid + 1) && v >= 1 && v <= 4) return (v & 1) ? LACE : R.deep;
    if (c.side && u === Math.floor(W / 2) && v >= 1) return R.sh;
    if (v === 5) return R.sh;
    return RI(R, l);
  });
  c.pads(R, 1);
};

const woodenArmor: Paint = (c) => {
  const R = WOOD;
  c.torso((x, y, u, v, W, l) => {
    if (v === 6) return R.deep; // plank ends over the belt
    if (v === 1 || v === 4) return (c.front && (u === 1 || u === W - 2)) ? METAL.hi : LEATHER.sh; // straps + nails
    const plank = Math.floor((u + 1) / 3);
    const inP = (u + 1) % 3;
    if (inP === 0 && u > 0) return R.deep; // gap between planks
    let lvl = plank % 2 ? 1 : 0;
    if (inP === 1) lvl = Math.max(0, lvl - 1);
    return RI(R, Math.min(3, lvl + (l >= 2 ? 1 : 0)));
  }, true);
  c.pads(WOOD, 2);
};

const scrapArmor: Paint = (c) => {
  c.torso((x, y, u, v, W, l) => {
    const patch = (Math.floor((u + 1) / 3) * 5 + Math.floor((v + 1) / 3) * 3) % 4;
    const R = patch === 1 ? RUST : SCRAPM;
    const seam = (u + 1) % 3 === 0 && v % 3 === 1;
    if (seam) return METAL.hi; // rivet
    if ((v + 1) % 3 === 0) return R.deep;
    return RI(R, Math.min(3, l + (patch === 3 ? 1 : 0)));
  }, true);
  c.pads(RUST, 2, METAL.hi);
};

const winterCoat: Paint = (c) => {
  const R = COAT;
  const { x0, x1, ty } = c.g;
  const mid = Math.floor((x0 + x1) / 2);
  c.torso((x, y, u, v, W, l) => {
    if (v === 0) return (x & 1) ? FUR.hi : FUR.base; // fur collar
    if (v === 1 && (u === 0 || u === W - 1 || (c.front && Math.abs(x - mid - 0.5) < 2))) return FUR.sh;
    if (c.front && x === mid) return R.deep;
    if (c.front && x === mid - 1 && (v === 2 || v === 4)) return GOLD.sh; // toggles
    return RI(R, l);
  }, true);
  // hem down over the hips
  for (let x = x0 - 1; x <= x1 + 1; x++) {
    const y = ty + 7;
    if (c.vis(x, y) === TG.LEG) c.put(x, y, x === x0 ? R.hi : x >= x1 ? R.sh : R.base);
  }
  // full sleeves with fur cuffs
  c.sleeves((x, y, l, cuff) => (cuff ? (l >= 2 ? FUR.sh : FUR.base) : RI(R, l)));
  // fluffy collar puffing out over the shoulders (never over the face)
  for (const x of [x0 - 1, x0, x1, x1 + 1]) {
    const t = c.vis(x, ty);
    if (t === TG.NONE || t === TG.ARM || t === TG.TORSO || t === TG.SCARF) c.put(x, ty, x === x0 - 1 ? FUR.hi : x === x1 + 1 ? FUR.sh : FUR.base);
  }
  for (const x of [x0, x1]) {
    const t = c.vis(x, ty - 1);
    if (t === TG.NONE || t === TG.SCARF) c.put(x, ty - 1, x === x0 ? FUR.hi : FUR.base);
  }
};

const riotVest: Paint = (c) => {
  const R = NAVY;
  c.torso((x, y, u, v, W, l) => {
    if (v === 0) return R.hi;
    if (c.front || c.side) {
      if (v === 3 && u > 0 && u < W - 1) return '#d8d0a8'; // reflective strip
      if (v >= 1 && v <= 2 && u > 0 && u < W - 1) return l <= 0 ? R.hi : mix(R.base, R.hi, 0.35); // chest plate
      if (v >= 4 && (u === 1 || u === W - 2)) return R.hi; // pouch tops
    } else if (v === 2 && u > 0 && u < W - 1) return '#d8d0a8';
    return RI(R, l);
  });
  c.pads(R, 1);
};

const plateArmor: Paint = (c) => {
  const R = STEEL;
  const { x0, x1 } = c.g;
  const mid = Math.floor((x0 + x1) / 2);
  c.torso((x, y, u, v, W, l) => {
    if (v === 4) return R.deep; // breastplate rim
    if (v >= 5) return v === 5 ? (u === 0 ? R.hi : R.base) : R.sh; // faulds over the belt
    if (v === 0) return u === 0 || u === W - 1 ? R.sh : R.hi; // gorget edge
    if (c.front && x === mid) return v <= 2 ? '#ffffff' : R.hi; // central ridge
    if (c.front && x === mid + 1) return R.sh;
    if ((c.front || c.side) && u === 1 && v >= 1 && v <= 2) return '#ffffff'; // gleam
    if (u === W - 1) return R.deep;
    return RI(R, Math.min(3, l + (u >= W - 2 ? 1 : 0)));
  }, true);
  c.pads(R, 2);
  // pauldrons flare one pixel outward and end in a dark rim
  const { ty } = c.g;
  if (!c.side) {
    for (let y = ty; y <= ty + 2; y++) {
      for (const [x, out] of [[x0 - 3, -1], [x1 + 3, 1]] as [number, number][]) {
        const inner = x - out;
        if (c.vis(inner, y) === TG.ARM && c.vis(x, y) === TG.NONE) c.put(x, y, out < 0 ? (y === ty + 2 ? R.sh : R.base) : (y === ty + 2 ? R.deep : R.sh));
      }
    }
  }
  c.sleeves((x, y) => (y === ty + 3 ? R.deep : null));
};

// ------------------------------------------------------------------ head armour

/** Dome rows (helmet crown) for the current view, top row `top`, ending at `rim`. */
function domeRows(c: Ctx, top: number, rim: number): [number, number, number][] {
  const { hx, hy } = c.g;
  const rows: [number, number, number][] = [];
  for (let y = top; y <= rim; y++) {
    const r = y - hy;
    let a: number, b: number;
    if (c.side) {
      if (r <= -2) { a = hx + 3; b = hx + 7; } else if (r === -1) { a = hx + 1; b = hx + 9; } else if (r === 0) { a = hx; b = hx + 10; } else { a = hx - 1; b = hx + 10; }
    } else {
      if (r <= -2) { a = hx + 2; b = hx + 7; } else if (r === -1) { a = hx + 1; b = hx + 8; } else if (r === 0) { a = hx; b = hx + 9; } else { a = hx - 1; b = hx + 10; }
    }
    rows.push([y, a, b]);
  }
  return rows;
}

/** Lit from the top-left: shade by position across the span. */
function domeShade(R: Ramp3, x: number, a: number, b: number, y: number, top: number): string {
  const t = (x - a) / Math.max(1, b - a);
  if (y === top) return t < 0.6 ? R.hi : R.base;
  return t < 0.25 ? R.hi : t > 0.78 ? R.sh : R.base;
}

/** Cover hair poking out above the helmet top (buns, afros) and any cap (its brim included). */
function coverTop(c: Ctx, top: number, R: Ramp3) {
  for (let y = 0; y < c.b.h; y++) for (let x = 0; x < c.b.w; x++) {
    const t = c.vis(x, y);
    if ((t === TG.HAIR && y < top) || t === TG.CAP) c.put(x, y, y >= c.g.hy + 3 ? R.sh : y === top - 1 ? R.base : R.hi);
  }
}

const metalHelmet: Paint = (c) => {
  const R = SCRAPM;
  const { hx, hy } = c.g;
  const top = hy - 2, rim = c.back ? hy + 4 : hy + 3;
  coverTop(c, top, R);
  c.spans(domeRows(c, top, rim), (x, y, a, b) => {
    if (y === rim) return x === a ? R.base : R.deep;
    if (y === rim - 1 && (x - a) % 3 === 1) return R.hi; // rivets
    return domeShade(R, x, a, b, y, top);
  });
  if (c.side) {
    c.spans([[hy + 3, hx - 2, hx - 1]], () => R.sh); // brim
    c.spans([[hy + 4, hx + 8, hx + 10]], (x) => (x === hx + 8 ? R.sh : R.deep)); // neck flare
  }
  if (!c.side) c.put(hx + 7, hy + 1, RUST.base);
};

const riotHelmet: Paint = (c) => {
  const R = POLY;
  const { hx, hy } = c.g;
  const top = hy - 2, rim = c.back ? hy + 4 : hy + 2;
  coverTop(c, top, R);
  c.spans(domeRows(c, top, rim), (x, y, a, b) => (y === rim && c.back ? R.deep : domeShade(R, x, a, b, y, top)));
  if (c.back) return;
  // clear face shield (semi-transparent), opaque rim on top, with a highlight streak
  const ya = hy + 3, yb = hy + 8;
  const xa = c.side ? hx - 2 : hx, xb = c.side ? hx + 4 : hx + 9;
  for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
    const t = c.vis(x, y);
    if (t === TG.ARM || t === TG.HAND) continue;
    if (y === ya) { c.put(x, y, R.sh); continue; }
    const streak = (x - xa) + (y - ya) === 3 || (x - xa) + (y - ya) === 4;
    c.ov.pa(x, y, streak ? '#ffffff' : VISOR, streak ? 0.7 : 0.42);
  }
  if (c.side) c.spans([[hy + 1, hx + 10, hx + 10], [hy + 2, hx + 10, hx + 10]], () => R.deep);
};

const heavyHelmet: Paint = (c) => {
  const R = HQ;
  const { hx, hy } = c.g;
  const top = hy - 2;
  coverTop(c, top, R);
  const rows: [number, number, number][] = [];
  for (let y = top; y <= hy + 9; y++) {
    const r = y - hy;
    if (c.side) rows.push(r <= -2 ? [y, hx + 2, hx + 8] : r === -1 ? [y, hx + 1, hx + 9] : [y, hx - 1, hx + 10]);
    else rows.push(r <= -2 ? [y, hx + 2, hx + 7] : r === -1 ? [y, hx + 1, hx + 8] : r === 9 ? [y, hx, hx + 9] : [y, hx - 1, hx + 10]);
  }
  const ridge = c.side ? -1 : hx + 4;
  c.spans(rows, (x, y, a, b) => {
    if (y === hy + 9) return R.deep;
    if (!c.back) {
      const slitA = c.side ? hx - 1 : hx + 1, slitB = c.side ? hx + 4 : hx + 8;
      if (y === hy + 5 && x >= slitA && x <= slitB) return SLIT;
      if (y === hy + 6 && x >= slitA && x <= slitB) return R.deep;
      if (y === hy + 8 && !c.side && (x === hx + 3 || x === hx + 6)) return SLIT; // breathing holes
      if (y === hy + 8 && c.side && (x === hx || x === hx + 2)) return SLIT;
    }
    if (x === ridge && y <= hy + 4) return '#ffffff';
    if (x === ridge + 1 && y <= hy + 4) return R.sh;
    if (c.side && y <= hy + 1 && x >= hx + 2 && x <= hx + 8 && y === top) return R.hi;
    return domeShade(R, x, a, b, y, top);
  });
  if (c.side) c.spans([[top, hx + 3, hx + 7]], () => '#ffffff');
};

const hideHood: Paint = (c) => {
  const R = HIDE;
  const { hx, hy, ty } = c.g;
  const top = hy - 2;
  coverTop(c, top, R);
  const rows: [number, number, number][] = [];
  if (c.side) {
    rows.push([hy - 3, hx + 7, hx + 8]); // hood point at the back
    for (const r of domeRows(c, top, hy + 2)) rows.push(r);
    for (let y = hy + 3; y <= hy + 9; y++) rows.push([y, hx + 3, hx + 10]);
    rows.push([ty, hx + 4, hx + 9]);
  } else {
    if (c.back) rows.push([hy - 3, hx + 4, hx + 5]);
    for (const r of domeRows(c, top, hy + 3)) rows.push(r);
    for (let y = hy + 4; y <= hy + 9; y++) {
      if (c.back) rows.push([y, hx - 1, hx + 10]);
      else { rows.push([y, hx - 1, hx]); rows.push([y, hx + 9, hx + 10]); }
    }
    rows.push([ty, hx + 1, hx + 8]); // cowl over the shoulders
  }
  c.spans(rows, (x, y, a, b) => {
    if (y === ty) return x === a ? R.base : R.sh;
    // fur trim around the face opening
    if (!c.back && !c.side && ((y === hy + 3 && x > hx && x < hx + 9) || ((x === hx || x === hx + 9) && y > hy + 3))) return (x + y) & 1 ? FUR.base : FUR.sh;
    if (c.side && x === hx + 3 && y > hy + 2) return (y & 1) ? FUR.base : FUR.sh;
    if (c.side && y === hy + 2 && x < hx + 3) return FUR.base;
    // stitched seam over the crown
    if (!c.side && x === hx + 4 && y < hy + 3) return R.deep;
    if (c.side && y === hy && x > hx + 3) return R.deep;
    return domeShade(R, x, a, b, y, top);
  });
  if (!c.side && !c.back) { c.put(hx + 3, ty, '#e0c48a'); c.put(hx + 6, ty, '#e0c48a'); } // drawstring ends
};

const ARMOR: Record<string, Paint> = {
  cloth_wraps: clothWraps,
  leather_armor: leatherArmor,
  wooden_armor: woodenArmor,
  scrap_armor: scrapArmor,
  winter_coat: winterCoat,
  riot_vest: riotVest,
  plate_armor: plateArmor,
  hide_hood: hideHood,
  metal_helmet: metalHelmet,
  riot_helmet: riotHelmet,
  heavy_helmet: heavyHelmet,
};

/** Ids that drawArmorSheet supports, by slot. */
export const ARMOR_BODY = ['cloth_wraps', 'leather_armor', 'wooden_armor', 'scrap_armor', 'winter_coat', 'riot_vest', 'plate_armor'];
export const ARMOR_HEAD = ['hide_hood', 'metal_helmet', 'riot_helmet', 'heavy_helmet'];

// ------------------------------------------------------------------ sheet

const DEFAULT_LOOK: Appearance = { skin: 1, hair: 1, hairStyle: 0, shirt: 0, pants: 0, build: 1, accessory: 0 };

function levels(L: Look): Map<number, number> {
  const m = new Map<number, number>();
  for (const R of [L.H, L.P, L.K, L.S]) { m.set(col(R.hi), 0); m.set(col(R.base), 1); m.set(col(R.sh), 2); m.set(col(R.deep), 3); }
  m.set(col(BELT), 2);
  return m;
}

function paintLayer(p: Paint, b: TagSpr, lv: Map<number, number>): Spr {
  const ov = new Spr(b.w, b.h);
  p(new Ctx(b, ov, lv));
  return ov;
}

/** Outline the armour where it sticks out past the (outlined) body silhouette. */
function finishLayer(ov: Spr, body: Spr): Spr {
  const tmp = new Spr(ov.w, ov.h);
  tmp.d.set(ov.d);
  tmp.outline(0.8);
  for (let i = 0; i < ov.d.length; i++) {
    if (A(ov.d[i]) === 0 && A(tmp.d[i]) !== 0 && A(body.d[i]) === 0) ov.d[i] = tmp.d[i];
  }
  return ov;
}

/**
 * Armour overlay sheet for a body (`cloth_wraps leather_armor wooden_armor scrap_armor winter_coat
 * riot_vest plate_armor`) or head (`hide_hood metal_helmet riot_helmet heavy_helmet`) item, or null.
 * Pass the wearer's appearance for a pixel-exact fit (torso width depends on build, helmet coverage
 * on hair style / cap); without it a medium build is assumed.
 */
export function drawArmorSheet(item: string, a?: Partial<Appearance>): HTMLCanvasElement | null {
  const p = ARMOR[item];
  if (!p) return null;
  const L = look({ ...DEFAULT_LOOK, ...(a ?? {}) });
  const skin = [L.K.hi, L.K.base, L.K.sh, L.K.deep];
  const lv = levels(L);
  const sheet = new Spr(CHAR_W * CHAR_COLS, CHAR_H * CHAR_ROWS);
  for (let row = 0; row < CHAR_ROWS; row++) {
    for (let c = 0; c < 7; c++) {
      const b = new TagSpr(CHAR_W, CHAR_H, skin);
      if (row === 0) drawFront(b, L, c, false, 'open');
      else if (row === 3) drawFront(b, L, c, true, 'open');
      else drawSide(b, L, c, 'open');
      let ov = paintLayer(p, b, lv);
      let body: Spr = b;
      if (row === 2) { ov = ov.flipX(); body = b.flipX(); }
      body.outline(0.8);
      sheet.blit(finishLayer(ov, body), c * CHAR_W, row * CHAR_H);
    }
    for (const dead of [false, true]) {
      const fr = lying(L, dead, {
        make: () => new TagSpr(CHAR_W, CHAR_H, skin),
        paint: (up) => paintLayer(p, up as TagSpr, lv),
        finish: finishLayer,
      });
      sheet.blit(fr, (dead ? 8 : 7) * CHAR_W, row * CHAR_H);
    }
  }
  return sheet.toCanvas();
}
