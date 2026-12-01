/**
 * Grid A* with 8-way movement, no corner cutting, and reusable buffers.
 * Cost callback returns Infinity for impassable tiles.
 */
export class PathFinder {
  private g: Float32Array;
  private parent: Int32Array;
  private stamp: Uint32Array;
  private closedStamp: Uint32Array;
  private gen = 1;
  private heap: Int32Array;
  private heapF: Float32Array;
  private heapSize = 0;

  constructor(private w: number, private h: number) {
    const n = w * h;
    this.g = new Float32Array(n);
    this.parent = new Int32Array(n);
    this.stamp = new Uint32Array(n);
    this.closedStamp = new Uint32Array(n);
    this.heap = new Int32Array(n * 4);
    this.heapF = new Float32Array(n * 4);
  }

  /**
   * Finds a path from (sx,sy) to any tile within `near` (Chebyshev) of (tx,ty).
   * Returns tile list excluding the start, or null.
   */
  find(sx: number, sy: number, tx: number, ty: number, cost: (x: number, y: number) => number, near = 0, maxExpand = 40000): [number, number][] | null {
    const { w, h } = this;
    sx = Math.floor(sx); sy = Math.floor(sy); tx = Math.floor(tx); ty = Math.floor(ty);
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) return null;
    tx = Math.max(0, Math.min(w - 1, tx)); ty = Math.max(0, Math.min(h - 1, ty));
    if (Math.max(Math.abs(sx - tx), Math.abs(sy - ty)) <= near) return [];
    this.gen++;
    if (this.gen > 0xfffffff0) { this.stamp.fill(0); this.closedStamp.fill(0); this.gen = 1; }
    const gen = this.gen;
    this.heapSize = 0;
    const start = sy * w + sx;
    this.g[start] = 0; this.stamp[start] = gen; this.parent[start] = -1;
    this.push(start, this.heur(sx, sy, tx, ty));
    let expanded = 0;
    let bestIdx = start, bestH = Infinity;
    while (this.heapSize > 0) {
      const cur = this.pop();
      if (this.closedStamp[cur] === gen) continue;
      this.closedStamp[cur] = gen;
      const cx = cur % w, cy = (cur - cx) / w;
      const hcur = Math.max(Math.abs(cx - tx), Math.abs(cy - ty));
      if (hcur <= near) return this.build(cur, start);
      if (hcur < bestH) { bestH = hcur; bestIdx = cur; }
      if (++expanded > maxExpand) break;
      const gc = this.g[cur];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const c = cost(nx, ny);
          if (!isFinite(c)) continue;
          if (dx !== 0 && dy !== 0) {
            if (!isFinite(cost(cx + dx, cy)) || !isFinite(cost(cx, cy + dy))) continue;
          }
          const ni = ny * w + nx;
          if (this.closedStamp[ni] === gen) continue;
          const ng = gc + c * (dx !== 0 && dy !== 0 ? 1.4142 : 1);
          if (this.stamp[ni] !== gen || ng < this.g[ni]) {
            this.stamp[ni] = gen; this.g[ni] = ng; this.parent[ni] = cur;
            this.push(ni, ng + this.heur(nx, ny, tx, ty));
          }
        }
      }
    }
    void bestIdx;
    return null;
  }

  private heur(x: number, y: number, tx: number, ty: number): number {
    const dx = Math.abs(x - tx), dy = Math.abs(y - ty);
    return (dx + dy) + (1.4142 - 2) * Math.min(dx, dy);
  }

  private build(end: number, start: number): [number, number][] {
    const out: [number, number][] = [];
    let c = end;
    while (c !== start && c >= 0) {
      out.push([c % this.w, Math.floor(c / this.w)]);
      c = this.parent[c];
    }
    out.reverse();
    return out;
  }

  private push(i: number, f: number) {
    if (this.heapSize >= this.heap.length) return;
    let k = this.heapSize++;
    this.heap[k] = i; this.heapF[k] = f;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (this.heapF[p] <= this.heapF[k]) break;
      this.swap(p, k); k = p;
    }
  }

  private pop(): number {
    const top = this.heap[0];
    this.heapSize--;
    if (this.heapSize > 0) {
      this.heap[0] = this.heap[this.heapSize]; this.heapF[0] = this.heapF[this.heapSize];
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < this.heapSize && this.heapF[l] < this.heapF[m]) m = l;
        if (r < this.heapSize && this.heapF[r] < this.heapF[m]) m = r;
        if (m === k) break;
        this.swap(m, k); k = m;
      }
    }
    return top;
  }

  private swap(a: number, b: number) {
    const ti = this.heap[a]; this.heap[a] = this.heap[b]; this.heap[b] = ti;
    const tf = this.heapF[a]; this.heapF[a] = this.heapF[b]; this.heapF[b] = tf;
  }
}
