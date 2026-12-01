/**
 * Per-agent private memory. Every item belongs to exactly one agent and is only ever
 * retrieved for that agent's own context. The authoritative world history lives
 * separately in the event log; memories are the agent's own (possibly mistaken) record.
 */
export type MemoryKind = 'episodic' | 'semantic' | 'social' | 'reflection' | 'commitment' | 'summary' | 'note';

export interface MemoryItem {
  id: number;
  agentId: string;
  tick: number;
  kind: MemoryKind;
  text: string;
  importance: number;
  /** witnessed | self | told:<agentId> | inferred | rumour */
  source: string;
  about: string[];
  consolidated: boolean;
}

export interface RetrievalQuery {
  tick: number;
  agentIds: string[];
  keywords: string[];
  limit: number;
  profile: 'full' | 'short' | 'none';
}

const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'to', 'of', 'in', 'on', 'at', 'is', 'i', 'me', 'my', 'it', 'for', 'with', 'was', 'be', 'that', 'this', 'you', 'we', 'they', 'he', 'she', 'his', 'her', 'their', 'from', 'by', 'as', 'are', 'have', 'had', 'not', 'but', 'so', 'some', 'near', 'day']);

export function tokenize(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9_]+/).filter((w) => w.length > 2 && !STOP.has(w));
}

export class MemoryBank {
  private byAgent = new Map<string, MemoryItem[]>();
  private nextId = 1;
  /** Hook for persistence. */
  onAdd: ((m: MemoryItem) => void) | null = null;
  onUpdate: ((m: MemoryItem) => void) | null = null;

  setNextId(n: number) { this.nextId = Math.max(this.nextId, n); }

  add(agentId: string, tick: number, kind: MemoryKind, text: string, importance: number, source: string, about: string[] = []): MemoryItem {
    const m: MemoryItem = { id: this.nextId++, agentId, tick, kind, text: text.slice(0, 600), importance: Math.max(1, Math.min(10, Math.round(importance))), source, about, consolidated: false };
    let list = this.byAgent.get(agentId);
    if (!list) { list = []; this.byAgent.set(agentId, list); }
    list.push(m);
    this.onAdd?.(m);
    return m;
  }

  load(items: MemoryItem[]) {
    for (const m of items) {
      let list = this.byAgent.get(m.agentId);
      if (!list) { list = []; this.byAgent.set(m.agentId, list); }
      list.push(m);
      this.nextId = Math.max(this.nextId, m.id + 1);
    }
  }

  all(agentId: string): MemoryItem[] { return this.byAgent.get(agentId) ?? []; }

  count(agentId: string): number { return this.byAgent.get(agentId)?.length ?? 0; }

  /** Relevance-ranked retrieval. Never touches other agents' memories. */
  retrieve(agentId: string, q: RetrievalQuery): MemoryItem[] {
    if (q.profile === 'none') return [];
    const list = this.byAgent.get(agentId);
    if (!list || list.length === 0) return [];
    const kw = new Set(q.keywords.map((k) => k.toLowerCase()));
    const ids = new Set(q.agentIds);
    const horizon = q.profile === 'short' ? q.tick - 1440 : -Infinity;
    const scored: [number, MemoryItem][] = [];
    for (const m of list) {
      if (m.consolidated) continue;
      if (m.tick < horizon) continue;
      const ageDays = (q.tick - m.tick) / 1440;
      const recency = 3 * Math.pow(0.5, ageDays / 0.75);
      let relevance = 0;
      for (const a of m.about) if (ids.has(a)) relevance += 2.5;
      if (kw.size) {
        let hits = 0;
        for (const t of tokenize(m.text)) if (kw.has(t)) hits++;
        relevance += Math.min(3, hits * 0.75);
      }
      const longTermBoost = m.importance >= 8 ? 2 : 0;
      const kindBoost = m.kind === 'commitment' ? 1.5 : m.kind === 'reflection' || m.kind === 'summary' ? 0.8 : 0;
      scored.push([m.importance * 0.45 + recency + relevance + longTermBoost + kindBoost, m]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    return scored.slice(0, q.limit).map((s) => s[1]).sort((a, b) => a.tick - b.tick);
  }

  /**
   * Compresses old, low-importance episodic memories into a summary item. The originals are
   * marked consolidated (excluded from prompts) but never deleted, so the full record survives.
   */
  consolidate(agentId: string, tick: number, threshold = 160): MemoryItem | null {
    const list = this.byAgent.get(agentId);
    if (!list) return null;
    const active = list.filter((m) => !m.consolidated && m.kind === 'episodic');
    if (active.length < threshold) return null;
    const victims = active.filter((m) => m.importance < 6 && tick - m.tick > 720).slice(0, 60);
    if (victims.length < 20) return null;
    const firstDay = Math.floor((victims[0].tick + 360) / 1440) + 1;
    const lastDay = Math.floor((victims[victims.length - 1].tick + 360) / 1440) + 1;
    const top = [...victims].sort((a, b) => b.importance - a.importance).slice(0, 10).map((m) => m.text.replace(/\s+/g, ' ').slice(0, 110));
    const about = Array.from(new Set(victims.flatMap((m) => m.about))).slice(0, 12);
    for (const v of victims) { v.consolidated = true; this.onUpdate?.(v); }
    const range = firstDay === lastDay ? `Day ${firstDay}` : `Days ${firstDay}–${lastDay}`;
    return this.add(agentId, tick, 'summary', `${range} (condensed from ${victims.length} minor memories): ${top.join(' / ')}`, 5, 'self', about);
  }
}
