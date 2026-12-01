/**
 * Survivors: paper-doll chibi sprite sheets and inspector portraits.
 *
 * Frame is CHAR_W x CHAR_H (24 x 28). The figure is ~12-14 px wide, ~22 px tall, the lowest shoe
 * row is y = 25 and its outline y = 26 (= CHAR_H - 2, the contract's foot anchor).
 */
import type { Appearance } from '../../../shared/protocol';
import { CHAR_W, CHAR_H, CHAR_COLS, CHAR_ROWS } from './contract';
import { Spr, shadow, canvas, ctx2d, mix, lt, hash } from './px';
import {
  SKIN, HAIR, SHIRT, PANTS, SHOE, EYE, BELT, BUCKLE, CAP, SCARF, PACK, PACK_STRAP, BEDROLL, BLANKET,
  CLOTH, type Ramp3,
} from './palette';

/**
 * Body-part tags. The armour overlay (armor.ts) draws the figure into a tagging sprite buffer; these
 * hooks record which part produced each visible pixel and where the torso/head sit in each frame,
 * so the overlay lines up exactly. They are no-ops for a plain Spr.
 */
export const TG = { NONE: 0, LEG: 1, TORSO: 2, BELT: 3, ARM: 4, HAND: 5, HEAD: 6, HAIR: 7, CAP: 8, SCARF: 9, PACK: 10, OTHER: 11 } as const;

/** Frame geometry recorded while drawing (side view is always the left-facing profile). */
export interface FigGeo {
  view: 'front' | 'back' | 'side';
  /** torso columns (front: cx-hw .. cx+hw-1; side: tl .. tr) */
  x0: number; x1: number;
  /** torso top row; belt at ty+6, hips at ty+7 */
  ty: number;
  /** head box origin: head rows hy .. hy+9, columns hx .. hx+9 */
  hx: number; hy: number;
}

interface Taggable { tag?: number; geo?: FigGeo | null }
function tg(s: Spr, t: number) { const x = s as Spr & Taggable; if (x.tag !== undefined) x.tag = t; }
function setGeo(s: Spr, g: FigGeo) { const x = s as Spr & Taggable; if (x.geo !== undefined) x.geo = g; }

export interface Look {
  K: Ramp3; H: Ramp3; style: number; S: Ramp3; P: Ramp3; build: number; acc: number;
  cap: Ramp3; scarf: Ramp3; tie: string; seed: number;
}

const wrap = (v: number, n: number) => ((Math.floor(Number(v) || 0) % n) + n) % n;

export function look(a: Appearance): Look {
  const skin = wrap(a.skin, SKIN.length), hair = wrap(a.hair, HAIR.length);
  const shirt = wrap(a.shirt, SHIRT.length), pants = wrap(a.pants, PANTS.length);
  return {
    K: SKIN[skin], H: HAIR[hair], style: wrap(a.hairStyle, 6), S: SHIRT[shirt], P: PANTS[pants],
    build: wrap(a.build, 3), acc: wrap(a.accessory, 4),
    cap: CAP[(shirt + hair) % CAP.length], scarf: SCARF[(pants + skin + shirt) % SCARF.length],
    tie: ['#c8453a', '#3f6e92', '#d8b04a', '#5a8a4a'][(shirt + pants) % 4],
    seed: skin * 7 + hair * 13 + shirt * 31 + pants * 53,
  };
}

export type Eyes = 'open' | 'closed' | 'x';

// ------------------------------------------------------------------ hair masks

class Mask {
  m = new Uint8Array(40 * 40);
  set(x: number, y: number) { if (x >= -4 && y >= -4 && x < 36 && y < 36) this.m[(y + 4) * 40 + x + 4] = 1; }
  get(x: number, y: number) { return x >= -4 && y >= -4 && x < 36 && y < 36 ? this.m[(y + 4) * 40 + x + 4] === 1 : false; }
  del(x: number, y: number) { if (x >= -4 && y >= -4 && x < 36 && y < 36) this.m[(y + 4) * 40 + x + 4] = 0; }
  row(y: number, x0: number, x1: number) { for (let x = x0; x <= x1; x++) this.set(x, y); }
  ell(cx: number, cy: number, rx: number, ry: number) {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      if (Spr.inEll(x, y, cx, cy, rx, ry)) this.set(x, y);
    }
  }
  clear(x0: number, y0: number, x1: number, y1: number) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.del(x, y); }
  /** Paint the mask with top-left lit shading. `lightX` columns left of it are lit at the top. */
  paint(s: Spr, H: Ramp3, o: { hiX: number; hiY: number; shX: number; curly?: boolean; strands?: number; seed?: number }) {
    for (let y = -4; y < 36; y++) for (let x = -4; x < 36; x++) {
      if (!this.get(x, y)) continue;
      const below = this.get(x, y + 1);
      let c: string = H.base;
      if (o.curly) {
        const k = ((x * 3 + y * 5) & 3) === 0;
        if (x > o.shX || !below) c = H.sh; else if (y <= o.hiY && x <= o.hiX) c = k ? H.base : H.hi; else c = k ? H.sh : H.base;
        if (!below && x > o.shX) c = H.deep;
      } else {
        if (!below) c = H.sh;
        else if (x > o.shX) c = H.sh;
        else if (y <= o.hiY && x <= o.hiX) c = H.hi;
        else if (o.strands !== undefined && y >= o.strands && x % 3 === 1 && this.get(x, y + 2)) c = H.sh;
      }
      s.p(x, y, c);
    }
  }
}

/** Remove random boundary pixels for a bumpy (curly) silhouette. */
function bumpy(m: Mask, seed: number) {
  const kill: [number, number][] = [];
  for (let y = -4; y < 36; y++) for (let x = -4; x < 36; x++) {
    if (!m.get(x, y)) continue;
    const edge = !m.get(x - 1, y) || !m.get(x + 1, y) || !m.get(x, y - 1);
    if (edge && hash(x, y, seed) < 0.16) kill.push([x, y]);
  }
  for (const [x, y] of kill) m.del(x, y);
}

// ------------------------------------------------------------------ heads

function headRows(hx: number): [number, number][] {
  return [
    [hx + 2, hx + 7], [hx + 1, hx + 8], [hx, hx + 9], [hx, hx + 9], [hx, hx + 9],
    [hx, hx + 9], [hx, hx + 9], [hx, hx + 9], [hx + 1, hx + 8], [hx + 2, hx + 7],
  ];
}

function headFront(s: Spr, L: Look, hx: number, hy: number, eyes: Eyes, back: boolean) {
  const K = L.K;
  // ears
  s.p(hx - 1, hy + 5, K.base); s.p(hx - 1, hy + 6, K.sh);
  s.p(hx + 10, hy + 5, K.sh); s.p(hx + 10, hy + 6, K.deep);
  headRows(hx).forEach(([a, b], r) => s.hl(a, b, hy + r, K.base));
  for (let r = 2; r <= 7; r++) s.p(hx + 9, hy + r, K.sh);
  s.p(hx + 8, hy + 8, K.sh);
  s.hl(hx + 2, hx + 7, hy + 9, K.sh);
  s.p(hx, hy + 4, K.hi); s.p(hx, hy + 5, K.hi); s.p(hx + 1, hy + 3, K.hi);
  if (back) {
    s.hl(hx + 1, hx + 8, hy + 8, K.sh);
    return;
  }
  // face
  const blush = mix(K.base, '#e0705e', 0.32);
  s.p(hx + 1, hy + 7, blush); s.p(hx + 8, hy + 7, blush);
  s.p(hx + 4, hy + 8, mix(K.sh, '#7a3a34', 0.35)); s.p(hx + 5, hy + 8, mix(K.sh, '#7a3a34', 0.35));
  if (eyes === 'open') {
    s.vl(hx + 2, hy + 5, hy + 6, EYE); s.vl(hx + 7, hy + 5, hy + 6, EYE);
    s.p(hx + 2, hy + 4, mix(K.sh, L.H.sh, 0.5)); s.p(hx + 7, hy + 4, mix(K.sh, L.H.sh, 0.5));
  } else if (eyes === 'closed') {
    s.hl(hx + 1, hx + 2, hy + 6, EYE); s.hl(hx + 7, hx + 8, hy + 6, EYE);
  } else {
    for (const ex of [hx + 2, hx + 7]) {
      s.p(ex - 1, hy + 4, EYE); s.p(ex + 1, hy + 4, EYE); s.p(ex, hy + 5, EYE); s.p(ex - 1, hy + 6, EYE); s.p(ex + 1, hy + 6, EYE);
    }
  }
}

function headSide(s: Spr, L: Look, hx: number, hy: number, eyes: Eyes) {
  const K = L.K;
  headRows(hx).forEach(([a, b], r) => s.hl(a, b, hy + r, K.base));
  for (let r = 2; r <= 7; r++) s.p(hx + 9, hy + r, K.sh);
  s.p(hx + 8, hy + 8, K.sh); s.hl(hx + 2, hx + 7, hy + 9, K.sh);
  s.p(hx - 1, hy + 6, K.base); // nose
  s.p(hx, hy + 3, K.hi); s.p(hx, hy + 4, K.hi);
  s.p(hx + 5, hy + 5, K.sh); s.p(hx + 5, hy + 6, K.deep); s.p(hx + 6, hy + 5, K.sh); // ear
  s.p(hx + 2, hy + 7, mix(K.base, '#e0705e', 0.32));
  s.p(hx + 1, hy + 8, mix(K.sh, '#7a3a34', 0.35));
  if (eyes === 'open') { s.vl(hx + 2, hy + 5, hy + 6, EYE); s.p(hx + 2, hy + 4, mix(K.sh, L.H.sh, 0.5)); }
  else s.hl(hx + 1, hx + 2, hy + 6, EYE);
}

// hair --------------------------------------------------------------

function hairFront(s: Spr, L: Look, hx: number, hy: number) {
  const m = new Mask();
  const st = L.style;
  if (st === 3) { shaved(s, L, hx, hy, 'front'); return; }
  if (st === 4) {
    m.ell(hx + 4.5, hy + 2, 6.3, 5.2);
    m.clear(hx + 1, hy + 3, hx + 8, hy + 9);
    m.clear(hx - 3, hy + 7, hx + 12, hy + 9);
    bumpy(m, L.seed);
    m.paint(s, L.H, { hiX: hx + 4, hiY: hy, shX: hx + 8, curly: true });
    return;
  }
  m.row(hy - 1, hx + 2, hx + 7);
  m.row(hy, hx + 1, hx + 8);
  m.row(hy + 1, hx, hx + 9);
  m.row(hy + 2, hx, hx + 9);
  if (st === 0) {
    m.row(hy + 3, hx, hx + 1); m.row(hy + 3, hx + 3, hx + 5); m.row(hy + 3, hx + 7, hx + 9);
    m.row(hy + 4, hx, hx); m.row(hy + 4, hx + 9, hx + 9); m.set(hx, hy + 5); m.set(hx + 9, hy + 5);
    m.set(hx + 4, hy + 4);
  } else if (st === 1) {
    m.row(hy + 1, hx - 1, hx + 10); m.row(hy + 2, hx - 1, hx + 10);
    m.row(hy + 3, hx - 1, hx + 3); m.row(hy + 3, hx + 6, hx + 10);
    for (let y = hy + 4; y <= hy + 10; y++) { m.row(y, hx - 1, hx); m.row(y, hx + 9, hx + 10); }
    m.set(hx - 1, hy + 11); m.set(hx + 10, hy + 11); m.set(hx + 1, hy + 4); m.set(hx + 8, hy + 4);
  } else if (st === 2) {
    m.row(hy + 3, hx, hx + 2); m.row(hy + 3, hx + 5, hx + 9);
    m.set(hx, hy + 4); m.set(hx + 9, hy + 4);
  } else if (st === 5) {
    m.row(hy + 3, hx, hx); m.row(hy + 3, hx + 9, hx + 9); m.set(hx + 1, hy + 3); m.set(hx + 8, hy + 3);
    m.set(hx, hy + 4); m.set(hx + 9, hy + 4);
  }
  m.paint(s, L.H, { hiX: hx + 4, hiY: hy + 1, shX: hx + 7, strands: st === 1 ? hy + 4 : undefined });
  if (st === 5) bunBall(s, L, hx + 4.5, hy - 3);
}

function ponytailBehindFront(s: Spr, L: Look, hx: number, hy: number) {
  if (L.style !== 2) return;
  s.vl(hx + 10, hy + 3, hy + 8, L.H.sh); s.vl(hx + 11, hy + 4, hy + 9, L.H.base); s.p(hx + 11, hy + 10, L.H.sh);
  s.p(hx + 10, hy + 3, L.tie);
}

function hairSide(s: Spr, L: Look, hx: number, hy: number) {
  const m = new Mask();
  const st = L.style;
  if (st === 3) { shaved(s, L, hx, hy, 'side'); return; }
  if (st === 4) {
    m.ell(hx + 5.5, hy + 2.3, 6.4, 5.4);
    m.clear(hx - 3, hy + 3, hx + 4, hy + 10);
    m.clear(hx - 3, hy + 8, hx + 13, hy + 10);
    bumpy(m, L.seed + 1);
    m.paint(s, L.H, { hiX: hx + 5, hiY: hy, shX: hx + 9, curly: true });
    return;
  }
  m.row(hy - 1, hx + 3, hx + 8);
  m.row(hy, hx + 1, hx + 9);
  m.row(hy + 1, hx, hx + 10);
  m.row(hy + 2, hx, hx + 10);
  if (st !== 5) m.row(hy + 3, hx, hx + 2);
  else m.set(hx, hy + 3);
  m.row(hy + 3, hx + 5, hx + 10);
  m.row(hy + 4, hx + 6, hx + 10); m.set(hx + 4, hy + 4);
  m.row(hy + 5, hx + 7, hx + 10); m.row(hy + 6, hx + 7, hx + 10);
  m.row(hy + 7, hx + 7, hx + 9); m.row(hy + 8, hx + 7, hx + 8);
  if (st === 1) {
    for (let y = hy + 7; y <= hy + 11; y++) m.row(y, hx + 6, hx + 10);
    m.row(hy + 12, hx + 7, hx + 9);
  }
  m.paint(s, L.H, { hiX: hx + 5, hiY: hy + 1, shX: hx + 8, strands: st === 1 ? hy + 6 : undefined });
  if (st === 5) bunBall(s, L, hx + 9.5, hy - 1.5);
  if (st === 2) {
    s.p(hx + 11, hy + 2, L.tie); s.p(hx + 11, hy + 3, L.tie);
    s.hl(hx + 12, hx + 13, hy + 3, L.H.base); s.hl(hx + 12, hx + 13, hy + 4, L.H.base);
    s.vl(hx + 12, hy + 5, hy + 8, L.H.base); s.vl(hx + 13, hy + 5, hy + 7, L.H.sh); s.p(hx + 12, hy + 9, L.H.sh);
    s.p(hx + 12, hy + 3, L.H.hi);
  }
}

function hairBack(s: Spr, L: Look, hx: number, hy: number) {
  const m = new Mask();
  const st = L.style;
  if (st === 3) { shaved(s, L, hx, hy, 'back'); return; }
  if (st === 4) {
    m.ell(hx + 4.5, hy + 2.8, 6.3, 5.6);
    m.clear(hx - 3, hy + 9, hx + 12, hy + 11);
    bumpy(m, L.seed + 2);
    m.paint(s, L.H, { hiX: hx + 4, hiY: hy + 1, shX: hx + 8, curly: true });
    return;
  }
  m.row(hy - 1, hx + 2, hx + 7);
  m.row(hy, hx + 1, hx + 8);
  for (let y = hy + 1; y <= hy + 6; y++) m.row(y, hx, hx + 9);
  m.row(hy + 7, hx + 1, hx + 8);
  m.row(hy + 8, hx + 2, hx + 7);
  if (st === 1) {
    m.row(hy + 1, hx - 1, hx + 10); m.row(hy + 2, hx - 1, hx + 10);
    for (let y = hy + 3; y <= hy + 11; y++) m.row(y, hx - 1, hx + 10);
    for (let x = hx; x <= hx + 9; x++) if ((x + hy) % 3 !== 0) m.set(x, hy + 12);
  }
  m.paint(s, L.H, { hiX: hx + 4, hiY: hy + 1, shX: hx + 7, strands: st === 1 ? hy + 4 : undefined });
  if (st !== 1 && st !== 4) { s.p(hx + 3, hy + 2, L.H.sh); s.p(hx + 5, hy + 3, L.H.sh); s.p(hx + 4, hy + 5, L.H.sh); }
  if (st === 2) {
    s.hl(hx + 4, hx + 5, hy + 6, L.tie);
    for (let y = hy + 7; y <= hy + 11; y++) { s.p(hx + 4, y, L.H.base); s.p(hx + 5, y, L.H.sh); }
    s.p(hx + 4, hy + 12, L.H.sh);
  }
  if (st === 5) bunBall(s, L, hx + 4.5, hy + 0.5);
}

function bunBall(s: Spr, L: Look, bx: number, by: number) {
  const H = L.H;
  s.ell(bx, by, 2.4, 1.9, H.base);
  s.hl(Math.round(bx - 0.5), Math.round(bx + 0.5), Math.round(by + 2), L.tie);
  s.p(bx - 1.5, by - 1, H.hi); s.p(bx - 0.5, by - 1.5, H.hi); s.p(bx - 1.5, by, H.hi);
  s.p(bx + 1.5, by + 0.5, H.sh); s.p(bx + 0.5, by + 1, H.sh); s.p(bx + 2.5, by, H.sh);
}

function shaved(s: Spr, L: Look, hx: number, hy: number, view: 'front' | 'side' | 'back') {
  const stub = mix(L.K.base, L.H.base, 0.5), stub2 = mix(L.K.sh, L.H.sh, 0.5);
  const rows = view === 'back' ? 7 : 3;
  headRows(hx).forEach(([a, b], r) => {
    if (r >= rows) return;
    for (let x = a; x <= b; x++) {
      if (view === 'side' && r >= 2 && x < hx + 5) continue;
      if (((x + r) & 1) === 0 || r === 0) s.p(x, hy + r, x > hx + 6 ? stub2 : stub);
    }
  });
  // scalp highlight
  s.p(hx + 3, hy, L.K.hi); s.p(hx + 4, hy + 1, L.K.hi);
}

// ------------------------------------------------------------------ accessories

function capFront(s: Spr, L: Look, hx: number, hy: number, back: boolean) {
  const c = L.cap;
  s.hl(hx + 2, hx + 7, hy - 1, c.base);
  s.hl(hx + 1, hx + 8, hy, c.base);
  s.hl(hx, hx + 9, hy + 1, c.base);
  s.hl(hx, hx + 9, hy + 2, c.base);
  s.p(hx + 2, hy - 1, c.hi); s.hl(hx + 1, hx + 3, hy, c.hi); s.p(hx + 1, hy + 1, c.hi);
  s.vl(hx + 9, hy + 1, hy + 2, c.sh); s.p(hx + 8, hy, c.sh);
  s.p(hx + 4, hy - 2, c.sh); s.p(hx + 5, hy - 2, c.sh);
  if (back) { s.hl(hx, hx + 9, hy + 3, c.sh); s.hl(hx + 4, hx + 5, hy + 3, L.H.base); return; }
  s.hl(hx - 1, hx + 10, hy + 3, c.sh);
  s.hl(hx + 1, hx + 8, hy + 3, c.deep);
  s.hl(hx + 3, hx + 6, hy + 1, c.hi);
}
function capSide(s: Spr, L: Look, hx: number, hy: number) {
  const c = L.cap;
  s.hl(hx + 2, hx + 8, hy - 1, c.base);
  s.hl(hx + 1, hx + 9, hy, c.base);
  s.hl(hx + 1, hx + 10, hy + 1, c.base);
  s.hl(hx + 1, hx + 10, hy + 2, c.base);
  s.hl(hx + 2, hx + 4, hy - 1, c.hi); s.p(hx + 1, hy, c.hi);
  s.vl(hx + 10, hy + 1, hy + 2, c.sh); s.p(hx + 9, hy, c.sh);
  s.hl(hx - 3, hx + 3, hy + 3, c.sh); s.hl(hx - 2, hx + 1, hy + 3, c.deep);
  s.p(hx + 9, hy + 3, c.sh);
}

function scarf(s: Spr, L: Look, view: 'front' | 'side' | 'back', x0: number, x1: number, y: number) {
  const c = L.scarf;
  s.hl(x0, x1, y, c.base); s.hl(x0, x1, y + 1, c.sh);
  s.p(x0, y, c.hi);
  for (let x = x0 + 1; x <= x1; x += 3) s.p(x, y, c.hi);
  if (view === 'front') {
    const m = Math.floor((x0 + x1) / 2);
    s.hl(m - 1, m + 2, y + 2, c.base); s.hl(m, m + 1, y + 3, c.sh); s.p(m - 1, y + 2, c.hi);
  } else if (view === 'side') {
    s.hl(x1 + 1, x1 + 2, y + 1, c.sh); s.p(x1 + 2, y + 2, c.base); s.p(x1 + 3, y + 2, c.sh);
  } else {
    const m = Math.floor((x0 + x1) / 2);
    s.p(m, y + 2, c.base); s.p(m + 1, y + 2, c.sh); s.p(m + 1, y + 3, c.sh); s.p(m - 1, y + 3, c.base);
  }
}

// ------------------------------------------------------------------ bodies

type ArmF = 'down' | 'long' | 'short' | 'up' | 'fwd' | 'strike';

export function drawFront(s: Spr, L: Look, f: number, back: boolean, eyes: Eyes, extraDy = 0) {
  const cx = 12, hw = [3, 4, 5][L.build];
  let dy = extraDy, liftL = 0, liftR = 0;
  let aL: ArmF = 'down', aR: ArmF = 'down';
  switch (f) {
    case 1: liftL = 1; aL = 'short'; aR = 'long'; break;
    case 2: liftR = 1; aR = 'short'; aL = 'long'; break;
    case 3: aL = 'up'; aR = 'up'; break;
    case 4: aL = 'fwd'; aR = 'fwd'; dy = 1; break;
    case 5: aR = 'up'; aL = 'short'; liftR = 1; break;
    case 6: aR = 'strike'; aL = 'short'; dy = back ? -1 : 1; liftL = 1; break;
  }
  const S = L.S, P = L.P, K = L.K;
  const ty = 14 + dy, hy = 4 + dy, hx = 7;
  setGeo(s, { view: back ? 'back' : 'front', x0: cx - hw, x1: cx + hw - 1, ty, hx, hy });
  tg(s, TG.LEG);
  // --- legs
  const lw = hw === 5 ? 3 : 2;
  const lx = cx - 1 - lw, rx = cx + 1;
  const hipY = 21 + dy;
  s.hl(lx, rx + lw - 1, hipY, P.base);
  s.p(lx, hipY, P.hi); s.p(rx + lw - 1, hipY, P.sh);
  if (!back) s.hl(cx - 1, cx, hipY, P.sh);
  for (const [x, lift, left] of [[lx, liftL, true], [rx, liftR, false]] as [number, number, boolean][]) {
    const bottom = 23 - lift;
    for (let y = hipY + 1; y <= bottom; y++) {
      s.hl(x, x + lw - 1, y, P.base);
      if (left) s.p(x, y, P.hi); else s.p(x + lw - 1, y, P.sh);
    }
    const sy = 24 - lift;
    s.hl(x, x + lw - 1, sy, SHOE.base);
    s.hl(left ? x - (back ? 0 : 1) : x, x + lw - 1 + (left || back ? 0 : 1), sy + 1, SHOE.sh);
    if (!back) s.p(left ? x : x + lw - 1, sy, SHOE.hi);
  }
  // --- arms behind body (none in front view)
  // --- torso
  tg(s, TG.TORSO);
  const x0 = cx - hw, x1 = cx + hw - 1;
  s.hl(x0 + 1, x1 - 1, ty, S.base);
  for (let y = ty + 1; y < ty + 6; y++) { s.hl(x0, x1, y, S.base); s.p(x0, y, S.hi); s.p(x1, y, S.sh); }
  s.hl(x0 + 1, x1 - 1, ty + 5, S.sh);
  s.p(x0, ty + 5, S.base);
  tg(s, TG.BELT);
  s.hl(x0, x1, ty + 6, BELT);
  tg(s, TG.TORSO);
  if (!back) {
    s.p(cx - 1, ty + 6, BUCKLE);
    s.hl(cx - 1, cx, ty, K.sh); s.p(cx - 1, ty + 1, K.base); s.p(cx, ty + 1, K.sh);
    s.p(cx - 2, ty, S.hi); s.p(cx + 1, ty, S.hi);
    s.vl(cx, ty + 2, ty + 4, S.sh);
  } else {
    s.p(cx - 2, ty + 3, S.sh); s.p(cx + 1, ty + 3, S.sh);
  }
  // --- arms (except raised ones)
  const arm = (side: -1 | 1, pose: ArmF) => {
    tg(s, TG.ARM);
    const ax = side < 0 ? x0 - 2 : x1 + 1;
    const outer = side < 0 ? ax : ax + 1, inner = side < 0 ? ax + 1 : ax;
    const sOut = side < 0 ? S.hi : S.sh;
    const kOut = side < 0 ? K.base : K.sh;
    const inw = -side;
    if (pose === 'up') {
      s.p(inner, ty, S.base);
      for (let y = ty - 3; y <= ty; y++) { s.hl(ax, ax + 1, y, S.base); s.p(outer, y, sOut); }
      for (let y = ty - 6; y <= ty - 4; y++) { s.hl(ax, ax + 1, y, K.base); s.p(outer, y, kOut); }
      s.p(inner, ty - 6, K.hi);
      return;
    }
    s.p(inner, ty, S.base);
    if (pose === 'fwd') {
      for (let y = ty + 1; y <= ty + 3; y++) { s.hl(ax, ax + 1, y, S.base); s.p(outer, y, sOut); }
      s.p(inner, ty + 4, K.base); s.p(inner + inw, ty + 4, K.base);
      s.hl(Math.min(inner + inw, cx - 1 + (side > 0 ? 1 : 0)), Math.max(inner + inw, cx - 1 + (side > 0 ? 1 : 0)), ty + 5, K.base);
      s.p(inner + inw, ty + 5, K.sh);
      return;
    }
    if (pose === 'strike') {
      for (let y = ty + 1; y <= ty + 3; y++) { s.hl(ax, ax + 1, y, S.base); s.p(outer, y, sOut); }
      s.hl(ax + inw, ax + 1 + inw, ty + 4, S.sh);
      for (let y = ty + 5; y <= ty + 8; y++) { s.hl(ax + inw, ax + 1 + inw, y, K.base); s.p(outer + inw, y, kOut); }
      s.hl(ax + inw, ax + 1 + inw, ty + 8, K.sh);
      return;
    }
    const end = pose === 'long' ? ty + 7 : pose === 'short' ? ty + 5 : ty + 6;
    const sleeveEnd = pose === 'short' ? ty + 2 : ty + 3;
    for (let y = ty + 1; y <= sleeveEnd; y++) { s.hl(ax, ax + 1, y, S.base); s.p(outer, y, sOut); }
    s.hl(ax, ax + 1, sleeveEnd, S.sh);
    for (let y = sleeveEnd + 1; y <= end; y++) { s.hl(ax, ax + 1, y, K.base); s.p(outer, y, kOut); }
    s.p(outer, end, K.sh);
  };
  if (aL !== 'up') arm(-1, aL);
  if (aR !== 'up') arm(1, aR);
  // backpack
  tg(s, TG.PACK);
  if (L.acc === 3) {
    if (back) {
      const px0 = cx - 4, px1 = cx + 3;
      s.r(px0, ty - 1, px1 - px0 + 1, 8, PACK.base);
      s.vl(px0, ty - 1, ty + 6, PACK.hi); s.vl(px1, ty - 1, ty + 6, PACK.sh);
      s.hl(px0, px1, ty + 6, PACK.sh);
      s.hl(px0, px1, ty + 1, PACK.deep); s.hl(px0 + 1, px1 - 1, ty, PACK.sh);
      s.r(cx - 2, ty + 3, 4, 2, PACK.sh); s.hl(cx - 2, cx + 1, ty + 3, PACK.hi);
      s.hl(px0 - 1, px1 + 1, ty - 3, BEDROLL.base); s.hl(px0 - 1, px1 + 1, ty - 2, BEDROLL.sh);
      s.p(px0 - 1, ty - 3, BEDROLL.hi); s.p(px0, ty - 3, BEDROLL.hi);
    } else {
      s.vl(x0 + 1, ty, ty + 4, PACK_STRAP); s.vl(x1 - 1, ty, ty + 4, PACK_STRAP);
      s.p(x0 + 1, ty + 2, BUCKLE); s.p(x1 - 1, ty + 2, BUCKLE);
    }
  }
  // --- head + hair
  tg(s, TG.HAIR);
  if (!back) ponytailBehindFront(s, L, hx, hy);
  tg(s, TG.HEAD);
  headFront(s, L, hx, hy, eyes, back);
  tg(s, TG.HAIR);
  if (back) hairBack(s, L, hx, hy); else hairFront(s, L, hx, hy);
  tg(s, TG.CAP);
  if (L.acc === 1) capFront(s, L, hx, hy, back);
  tg(s, TG.SCARF);
  if (L.acc === 2) scarf(s, L, back ? 'back' : 'front', x0 + 1, x1 - 1, ty - 1);
  if (aL === 'up') arm(-1, 'up');
  if (aR === 'up') arm(1, 'up');
}

type ArmS = 'down' | 'fwd' | 'back' | 'upback' | 'downfwd' | 'windup' | 'punch';

/** Left-facing profile. */
export function drawSide(s: Spr, L: Look, f: number, eyes: Eyes) {
  let dx = 0, dy = 0;
  const front = { fx: 0, lift: 0 }, rear = { fx: 0, lift: 0 };
  let near: ArmS = 'down';
  let far: ArmS | null = null;
  switch (f) {
    case 1: front.fx = -2; rear.fx = 2; near = 'fwd'; far = 'back'; break;
    case 2: dy = -1; rear.fx = 1; rear.lift = 2; break;
    case 3: near = 'upback'; front.fx = -1; rear.fx = 1; break;
    case 4: near = 'downfwd'; dx = -1; dy = 1; front.fx = -1; rear.fx = 1; break;
    case 5: near = 'windup'; dx = 1; front.fx = -1; rear.fx = 2; far = 'fwd'; break;
    case 6: near = 'punch'; dx = -2; front.fx = -3; rear.fx = 2; far = 'back'; break;
  }
  const S = L.S, P = L.P, K = L.K;
  const ty = 14 + dy, hy = 4 + dy, hx = 6 + dx;
  const tl = [10, 9, 8][L.build] + dx, tr = [14, 14, 15][L.build] + dx;
  const sx = 11 + dx;
  setGeo(s, { view: 'side', x0: tl, x1: tr, ty, hx, hy });
  const armS = (pose: ArmS, dark: boolean) => {
    tg(s, TG.ARM);
    const sb = dark ? S.sh : S.base, sh2 = dark ? S.deep : S.sh, kb = dark ? K.sh : K.base, ks = dark ? K.deep : K.sh;
    const ox = dark ? 1 : 0;
    const x = sx + ox;
    const sl = (xx: number, y: number) => { s.p(xx, y, sb); s.p(xx + 1, y, sh2); };
    const sk = (xx: number, y: number) => { s.p(xx, y, kb); s.p(xx + 1, y, ks); };
    switch (pose) {
      case 'down': for (let y = ty + 1; y <= ty + 3; y++) sl(x, y); for (let y = ty + 4; y <= ty + 6; y++) sk(x, y); break;
      case 'fwd': sl(x, ty + 1); sl(x, ty + 2); sl(x - 1, ty + 3); sk(x - 2, ty + 4); sk(x - 2, ty + 5); break;
      case 'back': sl(x, ty + 1); sl(x, ty + 2); sl(x + 1, ty + 3); sk(x + 2, ty + 4); sk(x + 2, ty + 5); break;
      case 'upback': sl(x, ty + 1); sl(x + 1, ty); sl(x + 1, ty - 1); sl(x + 2, ty - 2); sk(x + 2, ty - 3); sk(x + 2, ty - 4); s.p(x + 2, ty - 5, kb); break;
      case 'downfwd': sl(x - 1, ty + 1); sl(x - 2, ty + 2); sl(x - 3, ty + 3); sk(x - 4, ty + 4); sk(x - 4, ty + 5); break;
      case 'windup': sl(x + 1, ty + 1); sl(x + 2, ty); sl(x + 3, ty - 1); sk(x + 3, ty - 2); sk(x + 4, ty - 3); break;
      case 'punch':
        for (let xx = x - 3; xx <= x + 1; xx++) { s.p(xx, ty + 1, sb); s.p(xx, ty + 2, sh2); }
        s.r(x - 5, ty + 1, 2, 2, kb); s.p(x - 5, ty + 2, ks); s.p(x - 6, ty + 1, kb);
        break;
    }
  };
  // far arm
  if (far) armS(far, true);
  // backpack behind
  tg(s, TG.PACK);
  if (L.acc === 3) {
    const bx = tr + 1;
    s.r(bx, ty - 1, 3, 8, PACK.base); s.vl(bx + 2, ty - 1, ty + 6, PACK.sh); s.hl(bx, bx + 2, ty + 6, PACK.sh);
    s.hl(bx, bx + 2, ty, PACK.deep); s.p(bx, ty + 3, PACK.hi); s.p(bx, ty + 4, PACK.hi);
    s.hl(bx - 1, bx + 2, ty - 3, BEDROLL.base); s.hl(bx - 1, bx + 2, ty - 2, BEDROLL.sh); s.p(bx - 1, ty - 3, BEDROLL.hi);
  }
  // legs
  tg(s, TG.LEG);
  const hipY = 21 + dy;
  const leg = (x0: number, fx: number, lift: number, dark: boolean) => {
    const pb = dark ? P.sh : P.base, ph = dark ? P.sh : P.hi, ps = dark ? P.deep : P.sh;
    const bottom = 23 - lift;
    const n = Math.max(1, bottom - hipY);
    for (let y = hipY; y <= bottom; y++) {
      const t = (y - hipY) / n;
      const x = Math.round(x0 + dx + (fx - dx) * t);
      s.p(x, y, ph); s.p(x + 1, y, y === hipY ? pb : ps);
      if (y === hipY) s.p(x + 1, y, pb);
    }
    const fxp = x0 + fx;
    const sy = 24 - lift;
    s.hl(fxp, fxp + 1, sy, dark ? SHOE.sh : SHOE.base);
    s.hl(fxp - 1, fxp + 1, sy + 1, dark ? SHOE.deep : SHOE.sh);
    if (!dark) s.p(fxp, sy, SHOE.hi);
  };
  leg(12, rear.fx, rear.lift, true);
  leg(10, front.fx, front.lift, false);
  s.hl(tl + 1, tr, hipY, P.base);
  // torso
  tg(s, TG.TORSO);
  s.hl(tl + 1, tr - 1, ty, S.base);
  for (let y = ty + 1; y < ty + 6; y++) { s.hl(tl, tr, y, S.base); s.p(tl, y, S.hi); s.p(tr, y, S.sh); }
  s.hl(tl + 1, tr - 1, ty + 5, S.sh); s.p(tl, ty + 5, S.base);
  tg(s, TG.BELT);
  s.hl(tl, tr, ty + 6, BELT);
  tg(s, TG.TORSO);
  s.p(tl + 1, ty, K.sh); s.p(tl + 2, ty, K.sh);
  tg(s, TG.PACK);
  if (L.acc === 3) { s.p(tr - 1, ty, PACK_STRAP); s.p(tr - 2, ty + 1, PACK_STRAP); s.p(tr - 2, ty + 2, PACK_STRAP); }
  // near arm (raised poses drawn after the head)
  const raised = near === 'upback' || near === 'windup';
  if (!raised) armS(near, false);
  // head
  tg(s, TG.HEAD);
  headSide(s, L, hx, hy, eyes);
  tg(s, TG.HAIR);
  hairSide(s, L, hx, hy);
  tg(s, TG.CAP);
  if (L.acc === 1) capSide(s, L, hx, hy);
  tg(s, TG.SCARF);
  if (L.acc === 2) scarf(s, L, 'side', tl + 1, tr - 1, ty - 1);
  if (raised) armS(near, false);
}

// ------------------------------------------------------------------ sheet

function figure(L: Look, row: number, col: number): Spr {
  const s = new Spr(CHAR_W, CHAR_H);
  if (row === 0) drawFront(s, L, col, false, 'open');
  else if (row === 3) drawFront(s, L, col, true, 'open');
  else {
    drawSide(s, L, col, 'open');
    if (row === 2) return s.flipX();
  }
  return s;
}

/** Optional extra layer (armour) drawn on the same upright pose and rotated/placed identically. */
export interface LyingLayer {
  /** Buffer the upright body is drawn into (a tagging buffer). */
  make(): Spr;
  /** Paint the layer for the upright body (same size, transparent elsewhere). */
  paint(up: Spr): Spr;
  /** Final touch once both are placed in the frame (body is outlined, without shadow). */
  finish(layer: Spr, body: Spr): Spr;
}

/** Lying-down frame (sleep / dead). With `layer`, returns that layer's frame instead of the body. */
export function lying(L: Look, dead: boolean, layer?: LyingLayer): Spr {
  const up = layer ? layer.make() : new Spr(CHAR_W, CHAR_H);
  tg(up, TG.OTHER);
  if (!dead) {
    // pillow under the head (drawn upright, rotated with the body)
    up.r(5, 5, 14, 6, CLOTH.base); up.hl(5, 18, 5, CLOTH.hi); up.hl(5, 18, 10, CLOTH.sh); up.vl(18, 5, 10, CLOTH.sh);
  }
  drawFront(up, L, 0, false, dead ? 'x' : 'closed', dead ? 2 : 3);
  if (!dead) {
    // blanket from the chest down, a little lump for the feet
    tg(up, TG.OTHER);
    const B = BLANKET;
    up.r(5, 17, 14, 9, B.base);
    up.hl(5, 18, 17, B.hi); up.vl(5, 18, 25, B.hi); up.vl(18, 18, 25, B.sh); up.hl(5, 18, 25, B.sh);
    up.hl(6, 17, 18, lt(B.hi, 0.3));
    up.hl(6, 17, 21, L.S.base); up.hl(6, 17, 22, L.S.sh);
    up.p(9, 24, B.sh); up.p(14, 24, B.sh); up.p(11, 20, B.sh);
  }
  const extra = layer ? layer.paint(up) : null;
  const rot = up.rotCCW();
  if (dead) rot.greyed(0.82);
  const bb = rot.bbox();
  const out = new Spr(CHAR_W, CHAR_H);
  const bw = bb.x1 - bb.x0 + 1;
  const ox = Math.round((CHAR_W - bw) / 2) - bb.x0;
  const oy = 24 - bb.y1;
  if (layer && extra) {
    const body = new Spr(CHAR_W, CHAR_H);
    body.blit(rot, ox, oy);
    body.outline(0.8);
    const er = extra.rotCCW();
    if (dead) er.greyed(0.82);
    const lay = new Spr(CHAR_W, CHAR_H);
    lay.blit(er, ox, oy);
    return layer.finish(lay, body);
  }
  if (dead) shadow(out, 12, 23, 10, 2.2, 0.3);
  else shadow(out, 12, 24, 10.5, 1.8, 0.22);
  const body = new Spr(CHAR_W, CHAR_H);
  body.blit(rot, ox, oy);
  body.outline(0.8);
  out.blit(body, 0, 0);
  return out;
}

export function drawCharacterSheet(a: Appearance): HTMLCanvasElement {
  const L = look(a);
  const sheet = new Spr(CHAR_W * CHAR_COLS, CHAR_H * CHAR_ROWS);
  for (let row = 0; row < CHAR_ROWS; row++) {
    for (let c = 0; c < 7; c++) {
      const fig = figure(L, row, c).outline(0.8);
      const fr = new Spr(CHAR_W, CHAR_H);
      shadow(fr, 11.5, 25.5, 5.2, 1.6);
      fr.blit(fig, 0, 0);
      sheet.blit(fr, c * CHAR_W, row * CHAR_H);
    }
    sheet.blit(lying(L, false), 7 * CHAR_W, row * CHAR_H);
    sheet.blit(lying(L, true), 8 * CHAR_W, row * CHAR_H);
  }
  return sheet.toCanvas();
}

// ------------------------------------------------------------------ portrait

const PB = 32;

function portraitBust(L: Look): Spr {
  const s = new Spr(PB, PB);
  const K = L.K, S = L.S, H = L.H;
  const bw = [0, 1, 2][L.build];
  // long hair / ponytail / afro behind the head
  const back = new Mask();
  if (L.style === 1) {
    back.ell(15.5, 12, 9.2, 9);
    for (let y = 12; y <= 27; y++) back.row(y, 6, 25);
    for (let x = 6; x <= 25; x++) if (hash(x, 1, L.seed) < 0.4) back.del(x, 27);
  } else if (L.style === 4) {
    back.ell(15.5, 10, 11.2, 9.4);
    bumpy(back, L.seed + 9);
  }
  back.paint(s, H, { hiX: 13, hiY: 6, shX: 21, curly: L.style === 4, strands: L.style === 1 ? 14 : undefined });
  if (L.style === 2) {
    s.r(24, 10, 3, 9, H.base); s.vl(26, 10, 18, H.sh); s.r(25, 19, 2, 2, H.sh); s.r(24, 9, 2, 2, L.tie);
  }
  // shoulders
  const rows: [number, number, number][] = [[23, 10, 21], [24, 7, 24], [25, 6, 25], [26, 5, 26]];
  for (const [y, a, b] of rows) s.hl(a - bw, b + bw, y, S.base);
  s.r(5 - bw, 27, 22 + bw * 2, 5, S.base);
  for (let y = 24; y < 32; y++) { s.p(6 - bw + (y < 26 ? 1 : 0) - (y >= 26 ? 1 : 0), y, S.hi); s.p(7 - bw, y, S.hi); }
  for (let y = 24; y < 32; y++) { s.p(25 + bw - (y < 26 ? 1 : 0) + (y >= 26 ? 1 : 0), y, S.sh); s.p(24 + bw, y, S.sh); }
  s.vl(10 - bw, 27, 31, S.sh); s.vl(21 + bw, 27, 31, S.sh);
  // neck + collar
  s.r(13, 19, 6, 5, K.base); s.hl(13, 18, 19, K.sh); s.hl(13, 18, 20, K.sh); s.vl(18, 21, 23, K.sh);
  s.hl(12, 19, 24, K.base); s.hl(13, 18, 25, K.base); s.hl(14, 17, 26, K.sh); s.hl(15, 16, 27, K.sh);
  s.p(11, 23, S.hi); s.p(12, 24, S.hi); s.p(13, 25, S.hi); s.p(14, 26, S.hi); s.p(15, 27, S.hi);
  s.p(20, 23, S.sh); s.p(19, 24, S.sh); s.p(18, 25, S.sh); s.p(17, 26, S.sh); s.p(16, 27, S.sh);
  s.vl(15, 28, 31, S.sh); s.p(16, 29, S.hi);
  // head
  const head: [number, number][] = [
    [11, 20], [9, 22], [8, 23], [8, 23], [8, 23], [8, 23], [8, 23], [8, 23], [8, 23], [8, 23],
    [8, 23], [9, 22], [9, 22], [10, 21], [11, 20], [13, 18],
  ];
  const hy = 4;
  s.r(7, hy + 8, 1, 3, K.base); s.p(6, hy + 9, K.sh); s.r(24, hy + 8, 1, 3, K.sh); s.p(25, hy + 9, K.deep);
  head.forEach(([a, b], r) => s.hl(a, b, hy + r, K.base));
  head.forEach(([a, b], r) => { if (r >= 2 && r <= 12) { s.p(b, hy + r, K.sh); if (r > 6) s.p(b - 1, hy + r, K.sh); } });
  s.hl(11, 20, hy + 14, K.sh); s.hl(13, 18, hy + 15, K.sh); s.p(10, hy + 13, K.sh); s.p(21, hy + 13, K.sh);
  s.vl(9, hy + 4, hy + 8, K.hi); s.p(10, hy + 3, K.hi);
  // face
  const brow = mix(H.sh, K.sh, 0.25);
  s.hl(10, 12, hy + 6, brow); s.hl(19, 21, hy + 6, brow);
  for (const ex of [11, 19]) {
    s.r(ex, hy + 8, 2, 3, EYE);
    s.p(ex, hy + 8, '#f4efe6');
    s.p(ex + 1, hy + 10, mix(EYE, '#4a5a7a', 0.5));
  }
  s.p(16, hy + 10, K.sh); s.p(16, hy + 11, K.sh); s.p(15, hy + 11, K.sh);
  const lip = mix(K.sh, '#8a3a36', 0.4);
  s.hl(15, 16, hy + 13, lip); s.p(14, hy + 12, mix(K.sh, lip, 0.4)); s.p(17, hy + 12, mix(K.sh, lip, 0.4)); s.hl(15, 16, hy + 14, K.hi);
  const blush = mix(K.base, '#e0705e', 0.3);
  s.hl(9, 10, hy + 11, blush); s.hl(21, 22, hy + 11, blush);
  // hair front
  const m = new Mask();
  const st = L.style;
  if (st === 3) {
    const stub = mix(K.base, H.base, 0.5);
    for (let r = 0; r < 5; r++) { const [a, b] = head[r]; for (let x = a; x <= b; x++) if (((x + r) & 1) === 0 || r === 0) s.p(x, hy + r, stub); }
    s.p(13, hy + 1, K.hi); s.p(14, hy + 2, K.hi);
  } else if (st === 4) {
    m.ell(15.5, hy + 4, 10.3, 6.5);
    m.clear(9, hy + 5, 22, hy + 16);
    for (let y = hy + 5; y <= hy + 9; y++) { m.row(y, 6, 8); m.row(y, 23, 25); }
    bumpy(m, L.seed + 4);
    m.paint(s, H, { hiX: 14, hiY: hy + 1, shX: 21, curly: true });
  } else {
    m.row(hy - 2, 12, 19);
    m.row(hy - 1, 10, 21);
    m.row(hy, 8, 23);
    for (let y = hy + 1; y <= hy + 3; y++) m.row(y, 7, 24);
    if (st === 0) {
      m.row(hy + 4, 7, 24);
      const fr = [1, 1, 0, 1, 1, 1, 0, 0, 1, 1, 1, 1, 0, 1, 1, 1, 0, 1];
      fr.forEach((v, i) => { if (v) m.set(7 + i, hy + 5); });
      m.row(hy + 6, 7, 8); m.row(hy + 6, 23, 24); m.row(hy + 7, 7, 8); m.row(hy + 7, 23, 24);
      m.set(7, hy + 8); m.set(24, hy + 8);
    } else if (st === 1) {
      m.row(hy + 4, 6, 14); m.row(hy + 4, 17, 25);
      m.row(hy + 5, 6, 11); m.row(hy + 5, 20, 25);
      for (let y = hy + 6; y <= hy + 12; y++) { m.row(y, 6, 8); m.row(y, 23, 25); }
    } else if (st === 2) {
      m.row(hy + 4, 7, 12); m.row(hy + 4, 16, 24); m.row(hy + 5, 7, 9); m.row(hy + 5, 22, 24); m.set(7, hy + 6); m.set(24, hy + 6);
    } else if (st === 5) {
      m.row(hy + 4, 7, 9); m.row(hy + 4, 22, 24); m.set(7, hy + 5); m.set(24, hy + 5);
      m.ell(15.5, hy - 3.5, 3.4, 2.6);
    }
    m.paint(s, H, { hiX: 14, hiY: hy + 1, shX: 20, strands: hy + 6 });
    if (st === 5) s.hl(13, 18, hy - 1, H.deep);
  }
  // accessories
  if (L.acc === 1) {
    const c = L.cap;
    s.ell(15.5, hy + 1, 8.6, 4.6, c.base);
    s.r(7, hy + 1, 18, 3, c.base);
    s.hl(11, 15, hy - 2, c.hi); s.hl(9, 12, hy - 1, c.hi); s.hl(8, 10, hy, c.hi);
    for (let y = hy - 1; y <= hy + 3; y++) s.p(23 + (y < hy + 1 ? 0 : 1), y, c.sh);
    s.hl(5, 26, hy + 4, c.sh); s.hl(6, 25, hy + 5, c.deep);
    s.hl(14, 17, hy - 3, c.sh);
    s.vl(15, hy - 2, hy + 3, c.sh);
  } else if (L.acc === 2) {
    const c = L.scarf;
    s.r(11, 20, 10, 4, c.base); s.hl(11, 20, 20, c.hi); s.hl(11, 20, 23, c.sh);
    for (let x = 12; x <= 20; x += 3) s.vl(x, 21, 22, c.hi);
    s.r(14, 24, 4, 3, c.base); s.r(15, 27, 2, 2, c.sh); s.p(14, 24, c.hi);
  } else if (L.acc === 3) {
    s.r(9 - bw, 24, 2, 8, PACK_STRAP); s.r(21 + bw, 24, 2, 8, PACK_STRAP);
    s.p(9 - bw, 28, BUCKLE); s.p(22 + bw, 28, BUCKLE);
    s.r(3 - bw, 21, 4, 4, PACK.base); s.r(25 + bw, 21, 4, 4, PACK.sh);
  }
  return s;
}

export function drawPortrait(a: Appearance, size: number): HTMLCanvasElement {
  const L = look(a);
  const bust = portraitBust(L).outline(0.78);
  const bg = new Spr(PB, PB);
  // muted backdrop with a soft lit disc behind the head
  const back = '#2b3138', disc = mix('#3c4650', L.S.base, 0.12), rim = mix(back, disc, 0.5);
  bg.r(0, 0, PB, PB, back);
  for (let y = 0; y < PB; y++) for (let x = 0; x < PB; x++) {
    const d = Math.hypot(x - 15.5, y - 13);
    if (d < 12) bg.p(x, y, disc);
    else if (d < 13.5 && ((x + y) & 1) === 0) bg.p(x, y, rim);
  }
  bg.blit(bust, 0, 0);
  const out = canvas(size, size);
  const ctx = ctx2d(out);
  ctx.fillStyle = back;
  ctx.fillRect(0, 0, size, size);
  const k = Math.max(1, Math.floor(size / PB));
  const src = bg.toCanvas();
  if (size < PB) ctx.drawImage(src, 0, 0, size, size);
  else {
    const dw = PB * k;
    ctx.drawImage(src, Math.floor((size - dw) / 2), size - dw, dw, dw);
    // extend the shirt to the bottom edge if letterboxed
  }
  return out;
}

