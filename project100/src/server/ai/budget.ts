/**
 * Hard spending control with reservations. Before a request is sent, its worst-case cost is
 * reserved; concurrent requests therefore cannot jointly exceed the limit. When the response
 * arrives the reservation is replaced by the cost computed from actual token usage.
 */
export class Budget {
  spent = 0;
  reserved = 0;
  private open = new Map<number, number>();
  private next = 1;
  constructor(public limit: number) {}

  reserve(amount: number): number | null {
    if (this.spent + this.reserved + amount > this.limit + 1e-12) return null;
    const id = this.next++;
    this.open.set(id, amount);
    this.reserved += amount;
    return id;
  }

  settle(id: number, actual: number) {
    const r = this.open.get(id);
    if (r === undefined) return;
    this.open.delete(id);
    this.reserved = this.open.size === 0 ? 0 : Math.max(0, this.reserved - r);
    this.spent += actual;
  }

  release(id: number) { this.settle(id, 0); }

  get remaining() { return Math.max(0, this.limit - this.spent - this.reserved); }
  get exhausted() { return this.spent >= this.limit; }
}
