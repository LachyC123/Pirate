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
import { Spr, col, mix, hash, A, type C } from './px';
import { WOOD, METAL, RUST, CLOTH, GOLD, BELT, SHOE, type Ramp3 } from './palette';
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

const SHOE_COLS = new Set([SHOE.hi, SHOE.base, SHOE.sh, SHOE.deep].map((c) => col(c)));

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
  /** Every visible pixel carrying one of `tags`: fn(x, y, tag, level). */
  tagged(tags: number[], fn: (x: number, y: number, t: number, l: number) => string | null) {
    for (let y = 0; y < this.b.h; y++) for (let x = 0; x < this.b.w; x++) {
      const t = this.vis(x, y);
      if (tags.includes(t)) this.put(x, y, fn(x, y, t, this.level(x, y)));
    }
  }
  /** Is the body pixel under (x, y) one of the shoe colours? */
  shoe(x: number, y: number): boolean { return SHOE_COLS.has(this.b.g(x, y)); }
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

// ------------------------------------------------------------------ expansion II: body

const BONE: Ramp3 = { hi: '#fbf4e2', base: '#e0d3b0', sh: '#ad9e7a', deep: '#75674c' };
const CORD = '#c9ad78';
const SHAG: Ramp3 = { hi: '#c8a47a', base: '#9a7650', sh: '#6e5236', deep: '#4a3624' };
const QUILT: Ramp3 = { hi: '#e88a5e', base: '#c0603a', sh: '#8e432a', deep: '#5e2a1c' };
const OLIVE: Ramp3 = { hi: '#8e9862', base: '#666e42', sh: '#484f2e', deep: '#2f341d' };
const HAZ: Ramp3 = { hi: '#ffe88a', base: '#f0c830', sh: '#c09a18', deep: '#806410' };
const JUG: Ramp3 = { hi: '#7a828c', base: '#4a5058', sh: '#30343a', deep: '#1c1e22' };
const MAIL: Ramp3 = { hi: '#e2e8ee', base: '#a8b2bc', sh: '#6c7680', deep: '#444c56' };
const SIGN_R: Ramp3 = { hi: '#e86058', base: '#c8302c', sh: '#8e2420', deep: '#5a1614' };
const SIGN_Y = '#f2c838';
const SIGN_W = '#ece8e0';
const GHILLIE = ['#55803a', '#365a2c', '#7aa648', '#6a5a36', '#4c3c24', '#8a7a4a', '#44663a'];
const RUBBER = '#2a2c30';
const GREEN_LENS = '#38e070';

/** Mid column of the torso in the current view. */
const midX = (c: Ctx) => Math.floor((c.g.x0 + c.g.x1) / 2);

/** Paint pixels just outside the body, next to `inner` tags, chosen by `pick` (fringes, flares). */
function fringe(c: Ctx, inner: number[], y0: number, y1: number, pick: (x: number, y: number) => string | null) {
  const hits: [number, number][] = [];
  for (let y = y0; y <= y1; y++) for (let x = 0; x < c.b.w; x++) {
    if (c.vis(x, y) !== TG.NONE) continue;
    const n = [c.vis(x - 1, y), c.vis(x + 1, y), c.vis(x, y - 1)];
    if (n.some((t) => inner.includes(t))) hits.push([x, y]);
  }
  for (const [x, y] of hits) c.put(x, y, pick(x, y));
}

const boneArmor: Paint = (c) => {
  const mid = midX(c);
  c.torso((x, y, u, v, W, l) => {
    if (v === 0) return RI(SHAG, Math.max(0, l - 1));
    if (v >= 1 && v <= 5 && (v & 1)) {
      if (c.front && (x === mid || x === mid + 1)) return v === 3 ? CORD : BONE.deep; // sternum lacing
      return u === 0 ? BONE.hi : u === W - 1 ? BONE.sh : RI(BONE, Math.min(2, l));
    }
    return RI(SHAG, Math.min(3, l + 1));
  });
  c.pads(BONE, 1);
};

const furCloak: Paint = (c) => {
  const { x0, x1, ty } = c.g;
  const shag = (x: number, y: number, l: number) => (hash(x - x0, y - ty, 7) < 0.22 ? SHAG.deep : RI(SHAG, l));
  const ragged = (x: number) => hash(x - x0, 3, 9) < 0.45;
  const collar = (x: number) => ((x & 1) ? '#e8dcc4' : '#c8b898');
  if (c.back) {
    // the cloak covers the whole back and hangs to the knees, a little wider than the body
    c.torso((x, y, u, v, W, l) => (v === 0 ? collar(x) : shag(x, y, l)), true);
    c.sleeves((x, y, l, cuff) => (cuff ? null : shag(x, y, l)));
    for (let y = ty + 7; y <= ty + 10; y++) for (let x = x0 - 2; x <= x1 + 2; x++) {
      const t = c.vis(x, y);
      if (t !== TG.LEG && t !== TG.NONE && t !== TG.BELT) continue;
      if (y === ty + 10 && ragged(x)) continue;
      if ((x === x0 - 2 || x === x1 + 2) && y > ty + 8) continue;
      c.put(x, y, x <= x0 - 1 ? SHAG.base : x >= x1 + 1 ? SHAG.deep : shag(x, y, y > ty + 8 ? 2 : 1));
    }
    return;
  }
  if (c.side) {
    // profile: the cloak covers the near arm and back half of the body and trails behind
    const half = x0 + Math.floor((x1 - x0 + 1) / 2) - 1;
    c.torso((x, y, u, v, W, l) => (v === 0 ? collar(x) : x < half ? null : shag(x, y, l)), true);
    c.sleeves((x, y, l, cuff) => (cuff ? null : shag(x, y, Math.max(1, l))));
    for (let y = ty; y <= ty + 10; y++) for (let x = half; x <= x1 + 2; x++) {
      const t = c.vis(x, y);
      if (t !== TG.NONE && t !== TG.LEG && t !== TG.BELT) continue;
      if (y < ty + 7 && x <= x1) continue;
      if (x > x1 + 1 && y < ty + 2) continue;
      if (y === ty + 10 && ragged(x)) continue;
      c.put(x, y, x >= x1 + 1 ? SHAG.sh : shag(x, y, 2));
    }
    return;
  }
  // front: open cloak; fur over the arms and down each side, dark lining showing at the edges
  c.torso((x, y, u, v, W, l) => {
    if (v === 0) return collar(x);
    if (u === 0 || u === W - 1) return shag(x, y, u === 0 ? 0 : 2);
    if (u === 1 || u === W - 2) return '#3a2a20';
    return null;
  });
  c.sleeves((x, y, l, cuff) => (cuff ? null : shag(x, y, l)));
  for (let y = ty + 4; y <= ty + 10; y++) for (const x of [x0 - 2, x0 - 1, x1 + 1, x1 + 2]) {
    const t = c.vis(x, y);
    if (t !== TG.NONE && t !== TG.LEG) continue;
    if (y === ty + 10 && ragged(x)) continue;
    c.put(x, y, x < x0 ? (x === x0 - 2 ? SHAG.hi : SHAG.base) : (x === x1 + 2 ? SHAG.deep : SHAG.sh));
  }
  c.put(midX(c), ty, '#e0d3b0'); c.put(midX(c) + 1, ty, '#ad9e7a'); // bone clasp
};

const paddedJacket: Paint = (c) => {
  const R = QUILT;
  const mid = midX(c);
  // puffer: horizontal baffles (lit row, base row, shaded seam) over torso and sleeves
  const baffle = (y: number, l: number) => {
    const k = (y - c.g.ty + 2) % 3;
    return k === 0 ? RI(R, Math.max(0, l - 1)) : k === 2 ? RI(R, Math.min(3, l + 1)) : RI(R, l);
  };
  c.torso((x, y, u, v, W, l) => {
    if (v === 0) return R.hi; // collar
    if (c.front && x === mid) return v === 5 ? '#d6dade' : '#9aa1a8'; // zip
    return baffle(y, u === W - 1 ? 2 : l);
  }, true);
  c.sleeves((x, y, l, cuff) => (cuff ? R.deep : baffle(y, l)));
  // puffy hem over the hips
  for (let x = c.g.x0; x <= c.g.x1; x++) if (c.vis(x, c.g.ty + 7) === TG.LEG) c.put(x, c.g.ty + 7, x === c.g.x0 ? R.base : R.sh);
};

const roadSignVest: Paint = (c) => {
  const mid = midX(c);
  const { ty } = c.g;
  c.torso((x, y, u, v, W, l) => {
    if (v === 0) return '#a6aaac';
    if (c.back) {
      // a stop sign bolted across the back: red octagon with a white rim
      const dx = Math.abs(x - mid - 0.5), dy = Math.abs(v - 3);
      const d = dx + dy * 0.9;
      if (d > 4.3) return RI({ hi: '#c4c8ca', base: '#a6aaac', sh: '#7a7e84', deep: '#55585e' }, l);
      if (d > 3.5) return SIGN_W;
      return v === 3 && dx < 3 ? SIGN_W : RI(SIGN_R, Math.min(2, l));
    }
    if (c.side) return v === 2 || v === 4 ? SIGN_W : RI(SIGN_R, l);
    // front: yellow warning diamond on the chest, red/white panels on the sides
    const dx = Math.abs(x - mid - 0.5), dy = Math.abs(v - 3);
    if (dx + dy <= 2.6) return dx + dy > 1.6 ? '#2a2620' : SIGN_Y;
    if (u === 0 || u === W - 1) return v % 2 ? SIGN_W : RI(SIGN_R, l);
    return RI(SIGN_R, Math.min(3, l + (u > W / 2 ? 1 : 0)));
  });
  c.pads({ hi: '#d4d8d8', base: '#a6aaac', sh: '#7a7e84', deep: '#55585e' }, 1, '#e8eef0');
  if (c.front) { c.put(c.g.x0, ty + 1, '#e8eef0'); c.put(c.g.x1, ty + 1, '#e8eef0'); }
};

const ghillieSuit: Paint = (c) => {
  const { x0, ty } = c.g;
  const camo = (x: number, y: number) => GHILLIE[Math.floor(hash(x - x0, y - ty, 3) * GHILLIE.length)];
  // shaggy over torso, sleeves, legs and as a hood over the hair; strips hang past the silhouette
  c.torso((x, y) => camo(x, y), true);
  c.sleeves((x, y) => camo(x, y));
  c.tagged([TG.LEG], (x, y) => (c.shoe(x, y) ? null : y > ty + 8 && hash(x - x0, y - ty, 5) < 0.5 ? null : camo(x, y)));
  c.tagged([TG.HAIR, TG.CAP, TG.PACK], (x, y) => camo(x, y));
  // hood: frame the face with strands at the sides of the head (not over the face)
  const { hx, hy } = c.g;
  if (!c.side) {
    for (let y = hy + 2; y <= hy + 7; y++) for (const x of [hx - 1, hx + 10]) if (c.vis(x, y) !== TG.ARM && c.vis(x, y) !== TG.HAND) c.put(x, y, camo(x, y));
  } else {
    for (let y = hy + 1; y <= hy + 8; y++) for (let x = hx + 5; x <= hx + 10; x++) {
      const t = c.vis(x, y);
      if (t === TG.HEAD || t === TG.NONE || t === TG.HAIR) c.put(x, y, camo(x, y));
    }
  }
  c.spans(domeRows(c, hy - 1, c.back ? hy + 8 : hy + 2), (x, y) => camo(x, y));
  // loose strips hanging beyond the outline
  fringe(c, [TG.TORSO, TG.ARM, TG.LEG, TG.HAIR], 0, c.b.h - 1, (x, y) => {
    const h = hash(x - x0, y - ty, 11);
    if (h > 0.42) return null;
    if (y >= ty + 8 && h > 0.25) return null;
    return GHILLIE[Math.floor(h * 13) % GHILLIE.length];
  });
};

const chainmail: Paint = (c) => {
  const R = MAIL;
  const { x0, x1, ty } = c.g;
  const ring = (x: number, y: number, l: number) => (((x + y) & 1) ? RI(R, Math.min(3, l + 2)) : RI(R, l));
  c.torso((x, y, u, v, W, l) => {
    if (v === 0) return LEATHER.sh; // leather collar
    return ring(x, y, u === W - 1 ? 2 : l);
  }, true);
  // mail skirt over the hips, short mail sleeves
  for (let x = x0; x <= x1; x++) if (c.vis(x, ty + 7) === TG.LEG) c.put(x, ty + 7, ring(x, ty + 7, 2));
  c.sleeves((x, y, l, cuff) => (cuff ? R.deep : y > ty + 3 ? null : ring(x, y, l)));
};

const hazmatSuit: Paint = (c) => {
  const R = HAZ;
  const { hx, hy, ty } = c.g;
  c.torso((x, y, u, v, W, l) => {
    if (c.front && x === midX(c) && v >= 1) return R.sh; // sealed zip
    if (v === 5) return RUBBER; // waist seal
    return RI(R, l);
  }, true);
  c.sleeves((x, y, l) => RI(R, l));
  c.tagged([TG.HAND], () => RUBBER); // gloves
  c.tagged([TG.LEG], (x, y, t, l) => (c.shoe(x, y) ? (l <= 1 ? '#3a3c40' : RUBBER) : RI(R, l)));
  c.tagged([TG.HAIR, TG.CAP, TG.SCARF], (x, y, t, l) => RI(R, Math.max(0, l)));
  // hood over the whole head with a clear visor over the face
  const fx0 = c.side ? hx - 1 : hx + 1, fx1 = c.side ? hx + 4 : hx + 8;
  const rows: [number, number, number][] = [];
  for (const r of domeRows(c, hy - 2, hy + 2)) rows.push(r);
  for (let y = hy + 3; y <= hy + 9; y++) rows.push(c.side ? [y, hx - 1, hx + 10] : [y, hx - 1, hx + 10]);
  rows.push([ty, c.g.x0, c.g.x1]);
  c.spans(rows, (x, y, a, b) => {
    if (!c.back && y >= hy + 3 && y <= hy + 8 && x >= fx0 && x <= fx1) return null;
    if (y === ty) return R.sh;
    return domeShade(R, x, a, b, y, hy - 2);
  });
  if (!c.back) for (let y = hy + 3; y <= hy + 8; y++) for (let x = fx0; x <= fx1; x++) {
    const t = c.vis(x, y);
    if (t === TG.ARM || t === TG.HAND) continue;
    if (y === hy + 3 || x === fx0 || x === fx1 || y === hy + 8) { c.put(x, y, RUBBER); continue; }
    const streak = (x - fx0) + (y - hy - 3) === 3;
    c.ov.pa(x, y, streak ? '#ffffff' : '#9ad6f0', streak ? 0.75 : 0.45);
  }
};

const tacticalVest: Paint = (c) => {
  const R = OLIVE;
  const mid = midX(c);
  c.torso((x, y, u, v, W, l) => {
    if (v === 0) return R.hi; // shoulder straps
    if (c.front) {
      if (v >= 3 && v <= 4) {
        // three magazine pouches with flaps
        const k = (u - 1) % 3;
        if (u === 0 || u === W - 1) return R.sh;
        return v === 3 ? (k === 2 ? R.deep : R.hi) : (k === 2 ? R.deep : R.base);
      }
      if (v === 1 && x >= mid - 1 && x <= mid + 2) return '#7a8458'; // name-tape patch
      if (v === 5) return R.deep; // cummerbund
      return RI(R, l);
    }
    // back / side: plate with MOLLE rows
    if (v === 2 || v === 4) return RI(R, Math.min(3, l + 2));
    return RI(R, l);
  });
  c.pads(R, 0);
};

const juggernaut: Paint = (c) => {
  const R = JUG;
  const { x0, x1, ty } = c.g;
  const mid = midX(c);
  c.torso((x, y, u, v, W, l) => {
    if (v === 0) return R.sh; // gorget
    if (v === 2 || v === 4) return R.deep;
    if (v === 3 || v === 5) return u === 0 ? R.hi : RI(R, Math.max(0, l - 1));
    if (c.front && (x === mid || x === mid + 1) && v === 1) return x === mid ? R.hi : R.sh;
    if ((c.front || c.back) && (u === 1 || u === W - 2) && v === 1) return '#b8c0c8'; // bolts
    return RI(R, Math.min(3, l + (u >= W - 2 ? 1 : 0)));
  }, true);
  // faulds, greaves and sabatons
  c.tagged([TG.LEG], (x, y, t, l) => {
    if (c.shoe(x, y)) return R.deep;
    if (y === ty + 7) return x === x0 ? R.base : R.sh;
    if (y === ty + 8) return R.deep;
    return y === ty + 9 ? R.hi : RI(R, Math.min(3, l + 1));
  });
  // plated arms and gauntlets
  c.sleeves((x, y, l) => ((y - ty) % 3 === 2 ? R.deep : RI(R, l)));
  c.tagged([TG.HAND], (x, y, t, l) => RI(R, Math.min(3, l + 1)));
  c.pads(R, 2, '#b8c0c8');
  // chunky pauldrons: two pixels proud of the shoulder on each side, and a ridge above
  if (!c.side) {
    for (let y = ty - 1; y <= ty + 3; y++) {
      for (const [xa, out] of [[x0 - 3, -1], [x1 + 3, 1]] as [number, number][]) {
        for (let k = 0; k <= 1; k++) {
          const x = xa + out * k;
          if (c.vis(x - out * (k + 1), y) !== TG.ARM && !(k === 1 && c.vis(x - out, y) === TG.NONE && c.vis(x - out * 2, y) === TG.ARM)) continue;
          if (c.vis(x, y) !== TG.NONE) continue;
          if (y === ty + 3 && k === 1) continue;
          c.put(x, y, out < 0 ? (y === ty + 3 ? R.sh : y === ty - 1 ? R.hi : R.base) : (y >= ty + 2 ? R.deep : R.sh));
        }
      }
    }
  } else {
    const sx = c.g.x0 + 1;
    for (let y = ty - 1; y <= ty + 2; y++) for (let x = sx - 1; x <= sx + 3; x++) {
      const t = c.vis(x, y);
      if (t === TG.HEAD || t === TG.HAIR || t === TG.HAND) continue;
      if (y === ty - 1 && (x === sx - 1 || x === sx + 3)) continue;
      c.put(x, y, y === ty - 1 ? R.hi : y === ty + 2 ? R.deep : x === sx - 1 ? R.hi : R.base);
    }
  }
};

// ------------------------------------------------------------------ expansion II: head

const boneHelmet: Paint = (c) => {
  const R = BONE;
  const { hx, hy } = c.g;
  const top = hy - 2, rim = c.back ? hy + 3 : hy + 2;
  coverTop(c, top, R);
  c.spans(domeRows(c, top, rim), (x, y, a, b) => {
    if (y === rim) return (x - a) % 2 ? R.sh : R.base; // brow ridge
    if (!c.side && x === hx + 4 && y > top && y < rim) return R.deep; // suture
    return domeShade(R, x, a, b, y, top);
  });
  // eye sockets of the skull over the brow (front), jagged teeth crest on top
  if (c.front) { c.put(hx + 2, hy + 1, R.deep); c.put(hx + 7, hy + 1, R.deep); c.put(hx + 3, hy + 1, R.sh); c.put(hx + 6, hy + 1, R.sh); }
  const crest = c.side ? [hx + 3, hx + 5, hx + 7] : [hx + 2, hx + 4, hx + 6];
  for (const x of crest) c.spans([[top - 1, x, x]], () => R.hi);
  if (c.side) c.spans([[hy + 1, hx - 2, hx - 1], [hy + 2, hx - 2, hx - 2]], () => R.sh); // snout brow
};

const bucketHelmet: Paint = (c) => {
  const R: Ramp3 = { hi: '#e6eaee', base: '#aab2ba', sh: '#78808a', deep: '#4c535c' };
  const { hx, hy } = c.g;
  const top = hy - 3;
  coverTop(c, top, R);
  const rows: [number, number, number][] = [];
  for (let y = top; y <= hy + 8; y++) {
    const narrow = y < hy ? 1 : 0;
    rows.push([y, hx - 1 + narrow, hx + 10 - narrow]);
  }
  c.spans(rows, (x, y, a, b) => {
    if (y === top) return R.sh; // flat base of the bucket
    if (y === hy + 8) return R.deep; // rolled rim
    if (y === hy || y === hy + 6) return R.sh; // ridges
    if (!c.back) {
      const ex0 = c.side ? hx - 1 : hx + 1, ex1 = c.side ? hx + 3 : hx + 8;
      if (y === hy + 4 && x >= ex0 && x <= ex1 && (c.side || x <= hx + 3 || x >= hx + 6)) return '#141216'; // eye holes
    }
    if (c.front && x === hx + 7 && y === hy + 2) return R.sh; // dent
    if (c.front && x === hx + 2 && y === hy + 7) return RUST.base;
    const t = (x - a) / Math.max(1, b - a);
    return t < 0.25 ? R.hi : t > 0.8 ? R.sh : R.base;
  });
  // wire handle hanging at the side
  if (c.side) c.spans([[hy + 5, hx + 9, hx + 9], [hy + 6, hx + 10, hx + 10], [hy + 7, hx + 10, hx + 10]], () => R.deep);
  else { c.put(hx - 2, hy + 3, R.sh); c.put(hx - 2, hy + 4, R.deep); c.put(hx + 11, hy + 3, R.deep); c.put(hx + 11, hy + 4, R.deep); }
};

const gasMask: Paint = (c) => {
  const { hx, hy } = c.g;
  const rows: [number, number, number][] = [];
  if (c.back) {
    // only the straps across the back of the head
    c.spans([[hy + 4, hx, hx + 9], [hy + 6, hx + 1, hx + 8]], (x, y) => (x === hx + 4 && y === hy + 4 ? '#8a8e94' : RUBBER));
    return;
  }
  if (c.side) {
    for (let y = hy + 3; y <= hy + 9; y++) rows.push([y, hx - 1, hx + 4]);
    c.spans(rows, (x, y) => (x === hx - 1 && y <= hy + 4 ? null : x === hx + 4 ? '#1c1e22' : y === hy + 3 ? '#4a4c52' : RUBBER));
    // lens
    c.spans([[hy + 4, hx, hx + 2], [hy + 5, hx, hx + 2], [hy + 6, hx, hx + 2]], (x, y) => (x === hx + 2 || y === hy + 4 || y === hy + 6 ? '#5a5e66' : x === hx && y === hy + 5 ? '#6a9aa8' : '#1c2a30'));
    // filter canister forward and down
    c.spans([[hy + 7, hx - 3, hx - 1], [hy + 8, hx - 3, hx - 1], [hy + 9, hx - 3, hx - 1]], (x, y) => (x === hx - 3 ? OLIVE.hi : y === hy + 9 ? OLIVE.deep : x === hx - 1 ? OLIVE.sh : OLIVE.base));
    // strap back over the head
    c.spans([[hy + 4, hx + 5, hx + 10], [hy + 2, hx + 7, hx + 9]], (x) => (x === hx + 8 ? '#8a8e94' : RUBBER));
    return;
  }
  for (let y = hy + 3; y <= hy + 9; y++) rows.push(y === hy + 9 ? [y, hx + 2, hx + 7] : [y, hx, hx + 9]);
  c.spans(rows, (x, y) => (y === hy + 3 ? '#4a4c52' : x === hx ? '#3c3e44' : x === hx + 9 ? '#1c1e22' : RUBBER));
  // two round dark lenses in metal rims over the eyes
  for (const ex of [hx + 1, hx + 6]) {
    c.spans([[hy + 4, ex, ex + 2], [hy + 5, ex, ex + 2], [hy + 6, ex, ex + 2]], (x, y) => {
      const rimP = (x === ex || x === ex + 2) && (y === hy + 4 || y === hy + 6);
      if (rimP) return null;
      if (x === ex || x === ex + 2 || y === hy + 4 || y === hy + 6) return '#6a6e76';
      return '#1c2a30';
    });
    c.put(ex + 1, hy + 5, ex === hx + 1 ? '#8ac0d0' : '#5a8a9a');
  }
  // filter canister on the chin, straps out to the sides
  c.spans([[hy + 8, hx + 3, hx + 6], [hy + 9, hx + 3, hx + 6], [hy + 10, hx + 3, hx + 6]], (x, y) => (y === hy + 10 ? OLIVE.deep : x === hx + 3 ? OLIVE.hi : x === hx + 6 ? OLIVE.sh : (y === hy + 9 ? '#1c1c1c' : OLIVE.base)));
  c.spans([[hy + 4, hx - 1, hx - 1], [hy + 4, hx + 10, hx + 10]], () => RUBBER);
};

const kevlarHelmet: Paint = (c) => {
  const R = OLIVE;
  const { hx, hy } = c.g;
  const top = hy - 2, rim = c.back ? hy + 4 : hy + 3;
  coverTop(c, top, R);
  c.spans(domeRows(c, top, rim), (x, y, a, b) => {
    if (y === rim) return x === a ? R.base : R.deep;
    if (!c.back && !c.side && y === rim - 1 && x >= hx + 3 && x <= hx + 6) return x === hx + 3 ? '#646872' : '#3c3f46'; // NVG mount
    if (c.side && y === rim - 1 && x >= hx && x <= hx + 1) return '#3c3f46';
    return domeShade(R, x, a, b, y, top);
  });
  // flared rim over the ears + chin strap
  if (c.side) {
    c.spans([[hy + 3, hx - 2, hx - 1], [hy + 4, hx + 7, hx + 10], [hy + 5, hx + 9, hx + 10]], (x) => (x < hx ? R.sh : R.deep));
    c.spans([[hy + 5, hx + 4, hx + 4], [hy + 6, hx + 4, hx + 4], [hy + 7, hx + 3, hx + 3], [hy + 8, hx + 3, hx + 3]], () => '#3a3822');
  } else {
    c.spans([[hy + 4, hx - 1, hx - 1], [hy + 4, hx + 10, hx + 10], [hy + 5, hx - 1, hx - 1], [hy + 5, hx + 10, hx + 10]], (x) => (x < hx ? R.base : R.deep));
    if (c.front) c.spans([[hy + 6, hx, hx], [hy + 7, hx, hx], [hy + 8, hx + 1, hx + 1], [hy + 6, hx + 9, hx + 9], [hy + 7, hx + 9, hx + 9], [hy + 8, hx + 8, hx + 8]], () => '#3a3822');
  }
  if (!c.side) c.put(hx + 2, top + 1, R.hi);
};

const nightVision: Paint = (c) => {
  const { hx, hy } = c.g;
  const strap = '#2a2c22';
  if (c.back) {
    c.spans([[hy + 4, hx, hx + 9], [hy - 1, hx + 4, hx + 4], [hy, hx + 4, hx + 4], [hy + 1, hx + 4, hx + 4], [hy + 2, hx + 4, hx + 4], [hy + 3, hx + 4, hx + 4]], (x, y) => (x === hx + 4 && y === hy + 4 ? '#5a5e66' : strap));
    return;
  }
  if (c.side) {
    // twin tubes sticking out in front of the eyes, green lens at the end
    c.spans([[hy + 4, hx - 3, hx + 2], [hy + 5, hx - 3, hx + 2], [hy + 6, hx - 2, hx + 2]], (x, y) => {
      if (x === hx - 3) return y === hy + 4 ? '#b8ffc8' : GREEN_LENS;
      if (x === hx - 2 && y === hy + 6) return '#1a8a3a';
      return y === hy + 4 ? '#646872' : y === hy + 6 ? '#24262a' : '#3c3f46';
    });
    c.spans([[hy + 4, hx + 3, hx + 10], [hy + 1, hx + 5, hx + 5], [hy + 2, hx + 4, hx + 4], [hy + 3, hx + 3, hx + 3]], () => strap);
    c.spans([[hy + 3, hx, hx + 1]], () => '#3c3f46'); // mount arm
    return;
  }
  // front: housing across the eyes with two green lenses, strap at the sides and over the crown
  c.spans([[hy + 4, hx + 1, hx + 8], [hy + 5, hx + 1, hx + 8], [hy + 6, hx + 1, hx + 8], [hy + 7, hx + 2, hx + 7]], (x, y) => {
    for (const ex of [hx + 2, hx + 6]) if ((x === ex || x === ex + 1) && (y === hy + 5 || y === hy + 6)) return x === ex && y === hy + 5 ? '#b8ffc8' : y === hy + 6 && x === ex + 1 ? '#1a8a3a' : GREEN_LENS;
    if (y === hy + 4) return '#646872';
    if (y === hy + 7) return '#24262a';
    return x === hx + 1 ? '#4e525a' : '#3c3f46';
  });
  c.spans([[hy + 3, hx + 4, hx + 5], [hy + 2, hx + 4, hx + 5]], (x) => (x === hx + 4 ? '#646872' : '#3c3f46')); // mount
  c.spans([[hy + 5, hx - 1, hx], [hy + 5, hx + 9, hx + 10], [hy - 1, hx + 4, hx + 5], [hy, hx + 4, hx + 5], [hy + 1, hx + 4, hx + 5]], () => strap);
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
  bone_armor: boneArmor,
  fur_cloak: furCloak,
  padded_jacket: paddedJacket,
  road_sign_vest: roadSignVest,
  ghillie_suit: ghillieSuit,
  chainmail,
  hazmat_suit: hazmatSuit,
  tactical_vest: tacticalVest,
  juggernaut_armor: juggernaut,
  bone_helmet: boneHelmet,
  bucket_helmet: bucketHelmet,
  gas_mask: gasMask,
  kevlar_helmet: kevlarHelmet,
  night_vision: nightVision,
};

/** Ids that drawArmorSheet supports, by slot. */
export const ARMOR_BODY = [
  'cloth_wraps', 'leather_armor', 'wooden_armor', 'scrap_armor', 'winter_coat', 'riot_vest', 'plate_armor',
  'bone_armor', 'fur_cloak', 'padded_jacket', 'road_sign_vest', 'ghillie_suit', 'chainmail', 'hazmat_suit', 'tactical_vest', 'juggernaut_armor',
];
export const ARMOR_HEAD = ['hide_hood', 'metal_helmet', 'riot_helmet', 'heavy_helmet', 'bone_helmet', 'bucket_helmet', 'gas_mask', 'kevlar_helmet', 'night_vision'];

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
