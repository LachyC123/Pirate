/**
 * Animal sheets: ANIMAL_COLS (idle, walkA, walkB, attack) x 4 facings (down, left, right, up),
 * ANIMAL_FRAME (20) px square. Feet rest around y = 17 (the renderer anchors at 0.85).
 */
import { ANIMAL_FRAME, ANIMAL_COLS } from './contract';
import { Spr, shadow } from './px';
import type { Ramp3 } from './palette';

const F = ANIMAL_FRAME;
type View = 'front' | 'side' | 'back';

interface Pal extends Ramp3 { belly: string; accent: string; eye: string }

const RABBIT: Pal = { hi: '#d0ac80', base: '#a8825a', sh: '#7e5e40', deep: '#563e2a', belly: '#ece0c8', accent: '#e8a0a0', eye: '#1e1418' };
const DEER: Pal = { hi: '#d6a874', base: '#b0804e', sh: '#865e38', deep: '#583c24', belly: '#ecdab8', accent: '#e6d6b0', eye: '#1e1418' };
const BOAR: Pal = { hi: '#86624a', base: '#634634', sh: '#463024', deep: '#2c1c14', belly: '#7a5a46', accent: '#a88a78', eye: '#2a0c0c' };
const WOLF: Pal = { hi: '#b8babc', base: '#8a8c90', sh: '#626468', deep: '#3e4046', belly: '#d6d2ca', accent: '#f0c040', eye: '#f0c040' };
const HOOF = '#2a201c';
const TUSK = '#f2ead8';

/** Leg: 1 or 2 px wide vertical-ish line from (x0,y0) to the ground at (x1, y1). */
function leg(s: Spr, x0: number, y0: number, x1: number, y1: number, c: string, foot: string, w = 1) {
  const n = Math.max(1, y1 - y0);
  for (let y = y0; y <= y1; y++) {
    const x = Math.round(x0 + (x1 - x0) * ((y - y0) / n));
    for (let i = 0; i < w; i++) s.p(x + i, y, y === y1 ? foot : c);
  }
}

/** Ellipse shaded from the top-left. */
function blob(s: Spr, cx: number, cy: number, rx: number, ry: number, P: Ramp3, belly?: string) {
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
    if (!Spr.inEll(x, y, cx, cy, rx, ry)) continue;
    const d = (x - cx) / (rx + 0.5) * 0.45 + (y - cy) / (ry + 0.5);
    let c = d < -0.55 ? P.hi : d < 0.35 ? P.base : d < 0.75 ? P.sh : P.deep;
    if (belly && y > cy + ry * 0.35 && Math.abs(x - cx) < rx * 0.6) c = belly;
    s.p(x, y, c);
  }
}

// ------------------------------------------------------------------ rabbit

function rabbit(s: Spr, v: View, f: number) {
  const P = RABBIT;
  if (v === 'side') {
    const up = f === 1 ? 2 : f === 3 ? 1 : 0;
    const crouch = f === 2;
    const by = 13.5 - up + (crouch ? 0.5 : 0);
    // hind leg
    if (f === 1) { s.hl(14, 17, 15, P.sh); s.hl(15, 18, 16, P.deep); }
    else { s.hl(12, 15, 17, P.sh); s.p(12, 16, P.sh); }
    blob(s, 11, by, crouch ? 4.6 : 4.2, crouch ? 2.6 : 3, P, P.belly);
    blob(s, 13, by + 0.5, 2.5, 2.4, P);
    // front paws
    s.p(7, by + 3 + (f === 1 ? -1 : 0), P.base); s.p(7, Math.min(17, by + 3.6), P.sh);
    if (f !== 1) s.hl(6, 7, 17, P.sh);
    // head
    const hx = 6.5, hy = by - 2.4;
    blob(s, hx, hy, 2.6, 2.2, P);
    s.p(hx - 1, hy - 0.5, P.eye); s.p(hx - 2.6, hy + 0.5, P.accent);
    s.p(hx - 2, hy + 1, P.belly);
    // ears
    const ey = f === 3 ? 1 : 0;
    s.vl(hx + 1.5, hy - 6 - ey, hy - 2, P.sh); s.vl(hx + 2.5, hy - 5 - ey, hy - 2, P.deep);
    s.vl(hx, hy - 6 - ey, hy - 2, P.base); s.vl(hx + 0.6, hy - 5 - ey, hy - 2, P.accent); s.p(hx, hy - 6 - ey, P.hi);
    // tail
    s.ell(15.6, by - 1, 1.1, 1.1, '#f6f0e4');
    return;
  }
  const cx = 9.5;
  const lift = f === 1 ? 1 : f === 2 ? -1 : 0;
  const hop = f === 3 ? -1 : 0;
  if (v === 'front') {
    s.p(cx - 2, 17 - Math.max(0, lift), P.sh); s.p(cx - 1, 17 - Math.max(0, lift), P.sh);
    s.p(cx + 1, 17 - Math.max(0, -lift), P.sh); s.p(cx + 2, 17 - Math.max(0, -lift), P.sh);
    blob(s, cx, 14 + hop, 3.6, 2.8, P, P.belly);
    blob(s, cx, 10.5 + hop, 3, 2.5, P);
    s.vl(cx - 2, 5 + hop, 8.5 + hop, P.base); s.vl(cx - 1.4, 5.5 + hop, 8.5 + hop, P.accent);
    s.vl(cx + 1.6, 5 + hop, 8.5 + hop, P.sh); s.vl(cx + 2.2, 5.5 + hop, 8.5 + hop, P.deep);
    s.p(cx - 1.5, 10 + hop, P.eye); s.p(cx + 1.5, 10 + hop, P.eye);
    s.p(cx - 0.5, 11.5 + hop, P.accent); s.p(cx + 0.5, 11.5 + hop, P.accent); s.p(cx, 12.5 + hop, P.belly);
  } else {
    s.hl(cx - 3, cx - 1, 17 - Math.max(0, lift), P.sh); s.hl(cx + 1, cx + 3, 17 - Math.max(0, -lift), P.sh);
    blob(s, cx, 9.5 + hop, 2.6, 2.2, P);
    s.vl(cx - 1.5, 4.5 + hop, 8 + hop, P.base); s.vl(cx + 1.5, 4.5 + hop, 8 + hop, P.sh);
    blob(s, cx, 13.5 + hop, 3.9, 3.1, P);
    s.ell(cx, 15.3 + hop, 1.2, 1.1, '#f6f0e4');
  }
}

// ------------------------------------------------------------------ deer

function antlers(s: Spr, x: number, y: number, dir: 1 | -1, near: boolean) {
  const c = near ? '#d8c69c' : '#a8966e';
  // main beam curving outward with two tines
  s.p(x, y, c); s.p(x + dir, y - 1, c); s.p(x + dir, y - 2, c); s.p(x + 2 * dir, y - 3, c);
  s.p(x, y - 2, c); s.p(x, y - 3, c);
  s.p(x + 2 * dir, y - 1, c);
}

function deer(s: Spr, v: View, f: number) {
  const P = DEER;
  if (v === 'side') {
    const charge = f === 3;
    const dx = charge ? -1 : 0;
    // far legs
    const swing = f === 1 ? 2 : f === 2 ? -2 : 0;
    leg(s, 8 + dx, 12, 8 + dx - swing / 2, 17, P.sh, HOOF);
    leg(s, 14 + dx, 12, 14 + dx + swing / 2, 17, P.sh, HOOF);
    // body
    blob(s, 11 + dx, 10, 5.3, 2.9, P, P.belly);
    s.p(16 + dx, 8, '#f2ead8'); s.p(16 + dx, 9, P.hi); s.p(17 + dx, 8, '#f2ead8');
    // near legs
    leg(s, 7 + dx, 12, 7 + dx + swing / 2, 17, P.base, HOOF);
    leg(s, 13 + dx, 12, 13 + dx - swing / 2, 17, P.base, HOOF);
    s.p(13 + dx, 12, P.sh); s.p(14 + dx, 12, P.sh);
    // neck + head
    const hx = charge ? 4 : 4 + dx, hy = charge ? 8.5 : 4.5;
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const x = Math.round(7 + dx + (hx + 1 - (7 + dx)) * t), y = Math.round(9 + (hy + 1 - 9) * t);
      s.hl(x - 1, x + 1, y, i < 2 ? P.base : P.hi);
      s.p(x + 1, y, P.sh);
    }
    blob(s, hx, hy, 2.2, 1.6, P);
    s.hl(hx - 3, hx - 1, hy + 1, P.sh); s.p(hx - 3, hy + 1, HOOF); s.p(hx - 3, hy, P.base);
    s.p(hx - 1, hy - 0.5, P.eye);
    s.p(hx + 1.5, hy - 1.5, P.sh); s.p(hx + 2.5, hy - 1.5, P.base);
    if (charge) antlers(s, hx, hy - 2, -1, true);
    else { antlers(s, hx + 1, hy - 2, 1, false); antlers(s, hx, hy - 2, -1, true); }
    return;
  }
  const cx = 9.5;
  const a = f === 1 ? 1 : f === 2 ? -1 : 0;
  const lower = f === 3 ? 2 : 0;
  if (v === 'front') {
    blob(s, cx, 10.5, 4.2, 3.4, P, P.belly);
    leg(s, cx - 2, 13, cx - 2, 17 - Math.max(0, a), P.base, HOOF);
    leg(s, cx + 2, 13, cx + 2, 17 - Math.max(0, -a), P.sh, HOOF);
    leg(s, cx - 3, 12, cx - 3, 16, P.sh, HOOF); leg(s, cx + 3, 12, cx + 3, 16, P.deep, HOOF);
    // head with ears and antlers
    const hy = 6 + lower;
    s.hl(cx - 4, cx - 3, hy - 1, P.base); s.hl(cx + 3, cx + 4, hy - 1, P.sh);
    blob(s, cx, hy, 2.2, 2.4, P);
    s.hl(cx - 1, cx + 1, hy + 2, P.belly); s.hl(cx - 1, cx + 1, hy + 3, P.sh); s.p(cx, hy + 3, HOOF);
    s.p(cx - 1.5, hy - 0.5, P.eye); s.p(cx + 1.5, hy - 0.5, P.eye);
    antlers(s, cx - 2, hy - 2, -1, true); antlers(s, cx + 2, hy - 2, 1, true);
  } else {
    const hy = 5 + lower;
    blob(s, cx, hy, 2, 2, P);
    s.hl(cx - 4, cx - 3, hy - 1, P.base); s.hl(cx + 3, cx + 4, hy - 1, P.sh);
    antlers(s, cx - 2, hy - 2, -1, true); antlers(s, cx + 2, hy - 2, 1, true);
    blob(s, cx, 10.5, 4.3, 3.8, P);
    s.ell(cx, 12, 1.6, 1.6, '#f2ead8'); s.p(cx, 11, P.sh);
    leg(s, cx - 2.5, 13, cx - 2.5, 17 - Math.max(0, a), P.base, HOOF);
    leg(s, cx + 2.5, 13, cx + 2.5, 17 - Math.max(0, -a), P.sh, HOOF);
  }
}

// ------------------------------------------------------------------ boar

function boar(s: Spr, v: View, f: number) {
  const P = BOAR;
  if (v === 'side') {
    const charge = f === 3;
    const dx = charge ? -2 : 0;
    const sw = f === 1 ? 1 : f === 2 ? -1 : 0;
    leg(s, 7 + dx, 14, 7 + dx - sw, 17, P.deep, HOOF, 2);
    leg(s, 14 + dx, 14, 14 + dx + sw, 17, P.deep, HOOF, 2);
    blob(s, 11 + dx, 11.5, 5.4, 3.6, P, P.belly);
    // bristly mane along the back
    for (let x = 7; x <= 15; x++) if (x % 2 === 0) s.p(x + dx, 7.5 - (x < 11 ? 0.5 : 0), P.deep);
    s.hl(7 + dx, 14 + dx, 8, P.sh);
    leg(s, 6 + dx, 14, 6 + dx + sw, 17, P.sh, HOOF, 2);
    leg(s, 13 + dx, 14, 13 + dx - sw, 17, P.sh, HOOF, 2);
    s.p(16.5 + dx, 10, P.sh); s.p(17.5 + dx, 9, P.sh); s.p(17.5 + dx, 10.5, P.deep);
    // head: wedge with snout and tusk
    const hy = charge ? 13 : 12;
    blob(s, 5 + dx, hy, 2.8, 2.4, P);
    s.r(1 + dx, hy + 0.5, 2, 2, P.accent); s.p(1 + dx, hy + 0.5, '#c8a898'); s.p(1 + dx, hy + 1.5, '#4a2e2a');
    s.p(3 + dx, hy, TUSK); s.p(3 + dx, hy - 1, TUSK);
    s.p(4 + dx, hy - 1, P.eye); s.p(4.5 + dx, hy - 1.5, '#a83a2a');
    s.p(6 + dx, hy - 3, P.sh); s.p(6 + dx, hy - 4, P.deep); s.p(7 + dx, hy - 3, P.deep);
    return;
  }
  const cx = 9.5;
  const a = f === 1 ? 1 : f === 2 ? -1 : 0;
  const lo = f === 3 ? 1 : 0;
  if (v === 'front') {
    blob(s, cx, 9, 5.2, 3.6, P);
    for (let x = 6; x <= 13; x += 2) s.p(x, 5.5, P.deep);
    leg(s, cx - 3, 14, cx - 3, 17 - Math.max(0, a), P.sh, HOOF, 2);
    leg(s, cx + 2, 14, cx + 2, 17 - Math.max(0, -a), P.deep, HOOF, 2);
    blob(s, cx, 11.5 + lo, 3.5, 3.1, P);
    s.p(cx - 4, 8 + lo, P.sh); s.p(cx - 4, 7 + lo, P.deep); s.p(cx + 4, 8 + lo, P.deep); s.p(cx + 4, 7 + lo, P.deep);
    s.ell(cx, 13.8 + lo, 1.8, 1.2, P.accent); s.p(cx - 0.6, 14 + lo, '#4a2e2a'); s.p(cx + 0.6, 14 + lo, '#4a2e2a');
    s.p(cx - 2.5, 13 + lo, TUSK); s.p(cx - 2.5, 12 + lo, TUSK); s.p(cx + 2.5, 13 + lo, TUSK); s.p(cx + 2.5, 12 + lo, TUSK);
    s.p(cx - 1.5, 10.5 + lo, P.eye); s.p(cx + 1.5, 10.5 + lo, P.eye);
  } else {
    s.p(cx - 3, 6, P.sh); s.p(cx + 3, 6, P.deep);
    blob(s, cx, 7.5, 2.6, 1.8, P);
    blob(s, cx, 11, 5, 4.2, P);
    for (let x = 6; x <= 13; x += 2) s.p(x, 6.8, P.deep);
    s.p(cx, 14, P.sh); s.p(cx, 15, P.deep);
    leg(s, cx - 3, 14, cx - 3, 17 - Math.max(0, a), P.sh, HOOF, 2);
    leg(s, cx + 2, 14, cx + 2, 17 - Math.max(0, -a), P.deep, HOOF, 2);
  }
}

// ------------------------------------------------------------------ wolf

function wolf(s: Spr, v: View, f: number) {
  const P = WOLF;
  if (v === 'side') {
    const atk = f === 3;
    const dx = atk ? -2 : 0;
    const sw = f === 1 ? 2 : f === 2 ? -2 : 0;
    leg(s, 8 + dx, 12, 8 + dx - sw / 2, 17, P.sh, P.deep, 1);
    leg(s, 14 + dx, 12, 14 + dx + sw / 2, 17, P.sh, P.deep, 1);
    // tail
    for (let i = 0; i < 5; i++) { const x = 15 + i + dx, y = 9 + Math.floor(i * 0.9) + (atk ? -1 : 0); s.p(x, y, P.base); s.p(x, y + 1, P.sh); s.p(x, y - 1, i > 3 ? P.hi : P.base); }
    s.p(19 + dx, 13 + (atk ? -1 : 0), P.belly);
    blob(s, 11 + dx, 10.5, 5, 2.7, P, P.belly);
    s.hl(8 + dx, 14 + dx, 8, P.sh); s.hl(9 + dx, 13 + dx, 8, P.deep);
    leg(s, 7 + dx, 12, 7 + dx + sw / 2, 17, P.base, P.deep, 2);
    leg(s, 13 + dx, 12, 13 + dx - sw / 2, 17, P.base, P.deep, 2);
    // head
    const hx = 5 + dx, hy = atk ? 9 : 8;
    blob(s, hx, hy, 2.6, 2.3, P);
    s.p(hx + 2, hy + 1, P.belly); s.p(hx + 1, hy + 2, P.belly);
    if (atk) {
      s.hl(hx - 4, hx - 1, hy - 0.5, P.base); s.p(hx - 4, hy - 0.5, '#1a1a1c');
      s.hl(hx - 3, hx - 1, hy + 0.5, '#a8302a'); s.p(hx - 3, hy + 0.5, '#f4f0e6'); s.p(hx - 1, hy + 0.5, '#f4f0e6');
      s.hl(hx - 3, hx - 1, hy + 1.5, P.belly);
      s.p(hx + 1, hy - 2.5, P.sh); s.p(hx + 2, hy - 2.5, P.deep); s.p(hx + 3, hy - 2, P.deep);
    } else {
      s.hl(hx - 4, hx - 1, hy, P.base); s.hl(hx - 3, hx - 1, hy + 1, P.belly); s.p(hx - 4, hy, '#1a1a1c');
      s.p(hx, hy - 3, P.base); s.p(hx, hy - 4, P.sh); s.p(hx + 1, hy - 3, P.sh); s.p(hx + 1, hy - 4, P.deep); s.p(hx + 1, hy - 5, P.deep);
    }
    s.p(hx - 1, hy - 1, P.eye);
    return;
  }
  const cx = 9.5;
  const a = f === 1 ? 1 : f === 2 ? -1 : 0;
  const lo = f === 3 ? 1 : 0;
  if (v === 'front') {
    blob(s, cx, 12, 4, 3, P, P.belly);
    leg(s, cx - 2, 13, cx - 2, 17 - Math.max(0, a), P.base, P.deep, 2);
    leg(s, cx + 1, 13, cx + 1, 17 - Math.max(0, -a), P.sh, P.deep, 2);
    // head with pointed ears
    const hy = 8.5 + lo;
    s.vl(cx - 3, hy - 4, hy - 1, P.base); s.vl(cx - 2, hy - 3, hy - 1, P.sh); s.p(cx - 3, hy - 4, P.deep);
    s.vl(cx + 3, hy - 4, hy - 1, P.sh); s.vl(cx + 2, hy - 3, hy - 1, P.deep);
    blob(s, cx, hy, 3.2, 2.6, P);
    s.ell(cx, hy + 2, 1.6, 1.3, P.belly);
    s.p(cx - 0.5, hy + 1.5, '#1a1a1c'); s.p(cx + 0.5, hy + 1.5, '#1a1a1c');
    if (f === 3) { s.hl(cx - 1, cx + 1, hy + 3, '#a8302a'); s.p(cx - 1, hy + 3, '#f4f0e6'); s.p(cx + 1, hy + 3, '#f4f0e6'); }
    s.p(cx - 1.5, hy - 0.5, P.eye); s.p(cx + 1.5, hy - 0.5, P.eye);
    s.p(cx - 1.5, hy - 1.5, P.deep); s.p(cx + 1.5, hy - 1.5, P.deep);
  } else {
    blob(s, cx, 7, 2.6, 2.2, P);
    s.vl(cx - 2, 3.5, 5.5, P.base); s.vl(cx + 2, 3.5, 5.5, P.sh);
    blob(s, cx, 11, 4.1, 3.6, P);
    s.vl(cx, 8, 11, P.deep);
    leg(s, cx - 3, 13, cx - 3, 17 - Math.max(0, a), P.base, P.deep, 2);
    leg(s, cx + 2, 13, cx + 2, 17 - Math.max(0, -a), P.sh, P.deep, 2);
    // bushy tail hanging down
    for (let y = 13; y <= 16; y++) { s.p(cx - 1, y, P.base); s.p(cx, y, P.sh); }
    s.p(cx - 1, 17, P.belly); s.p(cx, 17, P.hi);
  }
}

const DRAW: Record<string, (s: Spr, v: View, f: number) => void> = { rabbit, deer, boar, wolf };
const SHADOW_R: Record<string, number> = { rabbit: 4, deer: 6, boar: 6.5, wolf: 6 };

export function drawAnimalSheet(kind: string): HTMLCanvasElement {
  const draw = DRAW[kind] ?? rabbit;
  const sheet = new Spr(ANIMAL_COLS * F, 4 * F);
  const views: View[] = ['front', 'side', 'side', 'back'];
  for (let row = 0; row < 4; row++) for (let col = 0; col < ANIMAL_COLS; col++) {
    let fig = new Spr(F, F);
    draw(fig, views[row], col);
    if (row === 2) fig = fig.flipX();
    fig.outline(0.8);
    const fr = new Spr(F, F);
    const r = SHADOW_R[kind] ?? 5;
    shadow(fr, 9.5, 17.5, views[row] === 'side' ? r : r * 0.7, 1.4);
    fr.blit(fig, 0, 0);
    sheet.blit(fr, col * F, row * F);
  }
  return sheet.toCanvas();
}
