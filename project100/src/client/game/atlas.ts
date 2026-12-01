import Phaser from 'phaser';

/**
 * Packs the many small generated images (trees, rocks, buildings, characters, held items...) into a
 * few large shared textures. A GPU draws everything that shares a texture in one batch, so this turns
 * thousands of draw calls per frame into a handful, which is what keeps phones smooth.
 *
 * Every image is addressed by a logical key. A plain image becomes the frame `key` on its page; a
 * sprite sheet becomes frames `key|row_col`. Images too large for a page get a texture of their own,
 * addressed the same way.
 */
export class Atlas {
  private pages: { key: string; tex: Phaser.Textures.CanvasTexture; x: number; y: number; shelfH: number }[] = [];
  private where = new Map<string, string>();
  private dirty = new Set<Phaser.Textures.CanvasTexture>();
  private n = 0;

  constructor(private scene: Phaser.Scene, private size = 2048, private pad = 2) {}

  has(key: string): boolean { return this.where.has(key); }

  /** The texture key that holds `key`. */
  page(key: string): string { return this.where.get(key) ?? '__MISSING'; }

  /** Frame name for a plain image (`sub` omitted) or one cell of a sheet. */
  frame(key: string, sub?: string): string { return sub === undefined ? key : `${key}|${sub}`; }

  /** Adds an image, or a sheet of `cols`×`rows` cells of `fw`×`fh` when a grid is given. Returns `key`. */
  add(key: string, cnv: HTMLCanvasElement, grid?: { fw: number; fh: number; cols: number; rows: number }): string {
    if (this.where.has(key)) return key;
    const w = cnv.width, h = cnv.height;
    let tex: Phaser.Textures.Texture, ox = 0, oy = 0;
    if (w + this.pad > this.size || h + this.pad > this.size) {
      const k = `__solo_${this.n++}`;
      tex = this.scene.textures.addCanvas(k, cnv)!;
    } else {
      const spot = this.place(w, h);
      spot.page.tex.context.drawImage(cnv, spot.x, spot.y);
      this.dirty.add(spot.page.tex);
      tex = spot.page.tex; ox = spot.x; oy = spot.y;
    }
    this.where.set(key, tex.key);
    tex.add(key, 0, ox, oy, w, h);
    if (grid) for (let r = 0; r < grid.rows; r++) for (let c = 0; c < grid.cols; c++) {
      tex.add(`${key}|${r}_${c}`, 0, ox + c * grid.fw, oy + r * grid.fh, grid.fw, grid.fh);
    }
    return key;
  }

  /** Uploads pages changed since the last call. Call once per frame, before rendering. */
  flush() {
    if (!this.dirty.size) return;
    for (const t of this.dirty) t.refresh();
    this.dirty.clear();
  }

  /** Simple shelf packing: fill rows left to right, start a new row when one is full, a new page when the page is. */
  private place(w: number, h: number) {
    const W = w + this.pad, H = h + this.pad;
    let p = this.pages[this.pages.length - 1];
    if (p && p.x + W > this.size) { p.y += p.shelfH; p.x = 0; p.shelfH = 0; }
    if (!p || p.y + H > this.size) {
      const key = `__atlas_${this.pages.length}`;
      const tex = this.scene.textures.createCanvas(key, this.size, this.size)!;
      p = { key, tex, x: 0, y: 0, shelfH: 0 };
      this.pages.push(p);
    }
    const spot = { page: p, x: p.x, y: p.y };
    p.x += W;
    p.shelfH = Math.max(p.shelfH, H);
    return spot;
  }
}
