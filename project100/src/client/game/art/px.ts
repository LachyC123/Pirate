/**
 * Low-level pixel-art helpers shared by every art file.
 *
 * Sprites are painted into a `Spr` pixel buffer (one Uint32 per pixel, integer coordinates only,
 * no anti-aliasing), post-processed (outline, shading, rotation) and converted to a canvas with a
 * single putImageData. This is the same discipline as fillRect-on-integer-coordinates, just faster
 * and it lets us read pixels back for selective outlines.
 */

export type C = string | number;

// ------------------------------------------------------------------ colour

/** The only global cache in the module: parsed palette colours. */
const colCache = new Map<string, number>();

/** '#rrggbb' / '#rgb' / '#rrggbbaa' -> packed little-endian RGBA (ABGR in a Uint32). */
export function col(c: C): number {
  if (typeof c === 'number') return c;
  let v = colCache.get(c);
  if (v !== undefined) return v;
  let h = c.charAt(0) === '#' ? c.slice(1) : c;
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const r = parseInt(h.slice(0, 2), 16) || 0;
  const g = parseInt(h.slice(2, 4), 16) || 0;
  const b = parseInt(h.slice(4, 6), 16) || 0;
  const a = h.length >= 8 ? parseInt(h.slice(6, 8), 16) : 255;
  v = (((a & 255) << 24) | (b << 16) | (g << 8) | r) >>> 0;
  colCache.set(c, v);
  return v;
}

export function pack(r: number, g: number, b: number, a = 255): number {
  return (((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
}
export const R = (v: number) => v & 255;
export const G = (v: number) => (v >>> 8) & 255;
export const B = (v: number) => (v >>> 16) & 255;
export const A = (v: number) => v >>> 24;

export function hex(v: number): string {
  const s = (n: number) => n.toString(16).padStart(2, '0');
  return '#' + s(R(v)) + s(G(v)) + s(B(v));
}

export function mixN(a: number, b: number, t: number): number {
  return pack(
    Math.round(R(a) + (R(b) - R(a)) * t),
    Math.round(G(a) + (G(b) - G(a)) * t),
    Math.round(B(a) + (B(b) - B(a)) * t),
    A(a),
  );
}

export function mix(a: C, b: C, t: number): string {
  return hex(mixN(col(a), col(b), t));
}

/** Hue-shifted darken: shadows lean toward a cool purple, as in hand-made pixel art. */
export function dk(c: C, t = 0.3): string {
  return mix(c, '#1c1330', t);
}
/** Hue-shifted lighten: highlights lean toward warm cream. */
export function lt(c: C, t = 0.3): string {
  return mix(c, '#fff3d0', t);
}

export function lum(v: number): number {
  return (R(v) * 0.299 + G(v) * 0.587 + B(v) * 0.114) / 255;
}

/** Shade ramp [deep shadow, shadow, base, light, highlight] from one base colour. */
export function ramp(base: string): [string, string, string, string, string] {
  return [dk(base, 0.5), dk(base, 0.26), base, lt(base, 0.22), lt(base, 0.45)];
}

export const OUTLINE = '#21171d';
export const SHADOW_A = 0.28;

// ------------------------------------------------------------------ hashing / noise

export function hash(x: number, y: number, s = 0): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul((s | 0) + 0x3c6ef372, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth value noise in [0,1) with lattice spacing `sc` pixels. */
export function vnoise(x: number, y: number, sc: number, s = 0): number {
  const fx = x / sc, fy = y / sc;
  const ix = Math.floor(fx), iy = Math.floor(fy);
  let tx = fx - ix, ty = fy - iy;
  tx = tx * tx * (3 - 2 * tx);
  ty = ty * ty * (3 - 2 * ty);
  const a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
  const top = a + (b - a) * tx, bot = c + (d - c) * tx;
  return top + (bot - top) * ty;
}

/** Simple deterministic PRNG for sprite variation. */
export function rng(seed: number): () => number {
  let s = (seed | 0) ^ 0x5bd1e995;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function strHash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ------------------------------------------------------------------ canvas

export function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w | 0);
  c.height = Math.max(1, h | 0);
  const ctx = c.getContext('2d');
  if (ctx) ctx.imageSmoothingEnabled = false;
  return c;
}

export function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

// ------------------------------------------------------------------ sprite buffer

export class Spr {
  readonly w: number;
  readonly h: number;
  readonly d: Uint32Array;
  /** Translation applied to every draw call (for posing whole figures). */
  ox = 0;
  oy = 0;

  constructor(w: number, h: number) {
    this.w = w | 0;
    this.h = h | 0;
    this.d = new Uint32Array(this.w * this.h);
  }

  in(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  /** Set one pixel (opaque colour or null to skip). */
  p(x: number, y: number, c: C | null | undefined): void {
    if (c === null || c === undefined) return;
    x = Math.round(x + this.ox);
    y = Math.round(y + this.oy);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.d[y * this.w + x] = col(c);
  }

  /** Alpha-blend a pixel over what is there. */
  pa(x: number, y: number, c: C, a: number): void {
    x = Math.round(x + this.ox);
    y = Math.round(y + this.oy);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    const src = col(c);
    const dst = this.d[i];
    const da = A(dst) / 255;
    if (da === 0) {
      this.d[i] = (src & 0x00ffffff) | ((Math.round(a * 255) & 255) << 24) >>> 0;
      this.d[i] >>>= 0;
      return;
    }
    const oa = a + da * (1 - a);
    const m = mixN(dst, src, a / oa);
    this.d[i] = ((m & 0x00ffffff) | ((Math.round(oa * 255) & 255) << 24)) >>> 0;
  }

  /** Read pixel (no translation). */
  g(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.d[y * this.w + x];
  }
  /** Is the pixel (in translated coords) opaque? */
  has(x: number, y: number): boolean {
    return A(this.g(Math.round(x + this.ox), Math.round(y + this.oy))) > 0;
  }

  r(x: number, y: number, w: number, h: number, c: C | null | undefined): void {
    if (c === null || c === undefined || w <= 0 || h <= 0) return;
    const v = col(c);
    const x0 = Math.max(0, Math.round(x + this.ox)), y0 = Math.max(0, Math.round(y + this.oy));
    const x1 = Math.min(this.w, Math.round(x + this.ox) + Math.round(w)), y1 = Math.min(this.h, Math.round(y + this.oy) + Math.round(h));
    for (let yy = y0; yy < y1; yy++) {
      const row = yy * this.w;
      for (let xx = x0; xx < x1; xx++) this.d[row + xx] = v;
    }
  }

  /** Horizontal line from x0 to x1 inclusive. */
  hl(x0: number, x1: number, y: number, c: C | null | undefined): void {
    if (x1 < x0) [x0, x1] = [x1, x0];
    this.r(x0, y, x1 - x0 + 1, 1, c);
  }
  /** Vertical line from y0 to y1 inclusive. */
  vl(x: number, y0: number, y1: number, c: C | null | undefined): void {
    if (y1 < y0) [y0, y1] = [y1, y0];
    this.r(x, y0, 1, y1 - y0 + 1, c);
  }

  /** Bresenham line. */
  line(x0: number, y0: number, x1: number, y1: number, c: C | null | undefined): void {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.p(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  /** Filled ellipse with centre (cx, cy) in pixel-centre coordinates. */
  ell(cx: number, cy: number, rx: number, ry: number, c: C | null | undefined): void {
    if (c === null || c === undefined) return;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      const t = (y - cy) / (ry + 0.35);
      if (t < -1 || t > 1) continue;
      const half = (rx + 0.35) * Math.sqrt(1 - t * t);
      const x0 = Math.ceil(cx - half), x1 = Math.floor(cx + half);
      if (x1 >= x0) this.hl(x0, x1, y, c);
    }
  }

  /** Is (x,y) inside the ellipse used by ell()? */
  static inEll(x: number, y: number, cx: number, cy: number, rx: number, ry: number): boolean {
    const dx = (x - cx) / (rx + 0.35), dy = (y - cy) / (ry + 0.35);
    return dx * dx + dy * dy <= 1;
  }

  /** Per-pixel paint over a rectangle. */
  each(x0: number, y0: number, w: number, h: number, fn: (x: number, y: number) => C | null | undefined): void {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      const c = fn(x, y);
      if (c !== null && c !== undefined) this.p(x, y, c);
    }
  }

  /** Recolour already-painted pixels in a rectangle (translated coords). */
  tint(x0: number, y0: number, w: number, h: number, fn: (v: number, x: number, y: number) => number | null): void {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      const X = Math.round(x + this.ox), Y = Math.round(y + this.oy);
      if (!this.in(X, Y)) continue;
      const i = Y * this.w + X;
      const v = this.d[i];
      if (A(v) === 0) continue;
      const n = fn(v, x, y);
      if (n !== null) this.d[i] = n >>> 0;
    }
  }

  /** Copy opaque pixels of src onto this buffer at (dx,dy). */
  blit(src: Spr, dx: number, dy: number, flip = false): void {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const v = src.d[y * src.w + (flip ? src.w - 1 - x : x)];
      const a = A(v);
      if (a === 0) continue;
      const X = x + dx, Y = y + dy;
      if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) continue;
      if (a === 255) this.d[Y * this.w + X] = v;
      else {
        const sv = this.ox, sy = this.oy;
        this.ox = 0; this.oy = 0;
        this.pa(X, Y, v | 0xff000000, a / 255);
        this.ox = sv; this.oy = sy;
      }
    }
  }

  flipX(): Spr {
    const o = new Spr(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) o.d[y * this.w + x] = this.d[y * this.w + (this.w - 1 - x)];
    return o;
  }

  /** Rotate 90 degrees counter-clockwise (top goes to the left). */
  rotCCW(): Spr {
    const o = new Spr(this.h, this.w);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      // (x,y) -> (y, w-1-x)
      o.d[(this.w - 1 - x) * o.w + y] = this.d[y * this.w + x];
    }
    return o;
  }

  /** Bounding box of opaque pixels. */
  bbox(): { x0: number; y0: number; x1: number; y1: number } {
    let x0 = this.w, y0 = this.h, x1 = -1, y1 = -1;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (A(this.d[y * this.w + x]) === 0) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return { x0, y0, x1, y1 };
  }

  /**
   * Selective outline: every transparent pixel touching an opaque one becomes a very dark version
   * of that neighbour (reads as a dark outline on any terrain but keeps a hint of the material hue).
   */
  outline(strength = 0.78, base: C = OUTLINE, diagonal = false): this {
    const w = this.w, h = this.h, d = this.d;
    const out = new Uint32Array(d);
    const oc = col(base);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (A(d[i]) !== 0) continue;
      let n = 0;
      if (x > 0 && A(d[i - 1]) > 200) n = d[i - 1];
      else if (x < w - 1 && A(d[i + 1]) > 200) n = d[i + 1];
      else if (y < h - 1 && A(d[i + w]) > 200) n = d[i + w];
      else if (y > 0 && A(d[i - w]) > 200) n = d[i - w];
      else if (diagonal) {
        if (x > 0 && y > 0 && A(d[i - w - 1]) > 200) n = d[i - w - 1];
        else if (x < w - 1 && y > 0 && A(d[i - w + 1]) > 200) n = d[i - w + 1];
        else if (x > 0 && y < h - 1 && A(d[i + w - 1]) > 200) n = d[i + w - 1];
        else if (x < w - 1 && y < h - 1 && A(d[i + w + 1]) > 200) n = d[i + w + 1];
      }
      if (n !== 0) out[i] = (mixN(n, oc, strength) | 0xff000000) >>> 0;
    }
    d.set(out);
    return this;
  }

  /** Desaturate everything toward a cool grey (used for corpses). */
  greyed(amount = 0.85, tintC: C = '#8a9096'): this {
    const tc = col(tintC);
    for (let i = 0; i < this.d.length; i++) {
      const v = this.d[i];
      if (A(v) === 0) continue;
      const l = lum(v);
      const grey = pack(l * 255, l * 255, l * 255, A(v));
      const g2 = mixN(grey, (tc & 0x00ffffff) | (A(v) << 24), 0.25);
      this.d[i] = (mixN(v, g2, amount) & 0x00ffffff | (A(v) << 24)) >>> 0;
    }
    return this;
  }

  toCanvas(): HTMLCanvasElement {
    const c = canvas(this.w, this.h);
    const ctx = ctx2d(c);
    const img = ctx.createImageData(this.w, this.h);
    new Uint32Array(img.data.buffer).set(this.d);
    ctx.putImageData(img, 0, 0);
    return c;
  }
}

/** Soft pixel shadow ellipse (alpha-blended, never outlined). */
export function shadow(s: Spr, cx: number, cy: number, rx: number, ry: number, a = SHADOW_A): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      if (!Spr.inEll(x, y, cx, cy, rx, ry)) continue;
      const inner = Spr.inEll(x, y, cx, cy, rx - 1.2, ry - 0.6);
      s.pa(x, y, '#140c14', inner ? a : a * 0.55);
    }
  }
}
