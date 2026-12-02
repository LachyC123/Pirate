import { useSyncExternalStore } from 'react';
import type { ZoneView, AgentFrame, AgentSummary, AnimalFrame, ContainerView, CorpseView, GroupView, NodeView, ServerMessage, SettlementView, StatsView, StructureView, WorldEventView, WorldStatic } from '../shared/protocol';
import type { ExperimentConfig } from '../shared/config';

export type View = 'observe' | 'setup' | 'experiments' | 'history' | 'analytics';

/** A bubble: shown from `from` until `until` (performance.now() times). Each speaker's lines queue so every one can be read. */
export interface Speech { agentId: string; text: string; from: number; until: number; kind: 'say' | 'think'; to: string | null; conv: string | null }

/** How long a line stays up: long enough to read at a comfortable pace, whatever the world speed. */
export const readMs = (text: string) => Math.max(3800, Math.min(12000, 2400 + text.length * 60));
export interface Fx { kind: string; x: number; y: number; x2?: number; y2?: number; t: number }

export const OVERLAYS = ['territory', 'population', 'resources', 'settlements', 'combat', 'trade', 'destinations', 'deaths', 'construction', 'danger', 'perception', 'labels', 'health'] as const;
export type Overlay = (typeof OVERLAYS)[number];

export interface State {
  connected: boolean;
  experimentId: string | null;
  config: ExperimentConfig | null;
  world: WorldStatic | null;
  terrain: Uint8Array | null;
  worldVersion: number;
  nodes: Map<number, NodeView>;
  nodesVersion: number;
  containers: ContainerView[];
  structures: StructureView[];
  corpses: CorpseView[];
  settlements: SettlementView[];
  structVersion: number;
  agents: AgentSummary[];
  agentMap: Map<string, AgentSummary>;
  groups: GroupView[];
  groupMap: Map<string, GroupView>;
  territory: { w: number; h: number; cell: number; owners: (string | null)[] } | null;
  stats: StatsView | null;
  events: WorldEventView[];
  frame: { tick: number; agents: AgentFrame[]; animals: AnimalFrame[]; zones?: ZoneView[]; at: number } | null;
  speech: Speech[];
  fx: Fx[];
  selected: string | null;
  follow: boolean;
  view: View;
  overlays: Set<Overlay>;
  showThoughts: boolean;
  director: boolean;
  focusTile: { x: number; y: number; at: number } | null;
  replay: { active: boolean; tick: number; playing: boolean; speed: number; min: number; max: number } | null;
  /** Survivor under the mouse pointer on the map (screen position relative to the map). */
  hover: { id: string; x: number; y: number } | null;
  showShortcuts: boolean;
  /** Recent things said aloud, for the Talk feed. */
  chat: ChatLine[];
}

export interface ChatLine { id: number; agentId: string; to: string | null; conv: string | null; text: string; tick: number; heard: number }
let chatSeq = 0;

const state: State = {
  connected: false, experimentId: null, config: null, world: null, terrain: null, worldVersion: 0,
  nodes: new Map(), nodesVersion: 0, containers: [], structures: [], corpses: [], settlements: [], structVersion: 0,
  agents: [], agentMap: new Map(), groups: [], groupMap: new Map(), territory: null, stats: null, events: [], frame: null,
  speech: [], fx: [], selected: null, follow: false, view: 'observe', overlays: new Set(['labels', 'settlements', 'health']), showThoughts: false, director: false, focusTile: null, replay: null, hover: null, showShortcuts: false, chat: [],
};

let version = 0;
const listeners = new Set<() => void>();
let scheduled = false;
function emit() {
  version++;
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => { scheduled = false; for (const l of listeners) l(); });
}

if (typeof window !== 'undefined') (window as any).__p100store = { get: () => state, set: (p: Partial<State>) => store.set(p), handle: (m: ServerMessage) => handleMessage(m) };

export const store = {
  get: () => state,
  set(patch: Partial<State>) { Object.assign(state, patch); emit(); },
  subscribe(l: () => void) { listeners.add(l); return () => listeners.delete(l); },
  version: () => version,
};

/** React hook: re-renders on any store change; select a slice to keep renders cheap. */
export function useStore<T>(sel: (s: State) => T): T {
  useSyncExternalStore(store.subscribe, store.version);
  return sel(state);
}

let helloSeen = false;

export function handleMessage(m: ServerMessage) {
  const s = state;
  switch (m.t) {
    case 'hello':
      if (m.experimentId !== s.experimentId) {
        Object.assign(s, { world: null, terrain: null, nodes: new Map(), structures: [], corpses: [], settlements: [], agents: [], agentMap: new Map(), groups: [], groupMap: new Map(), events: [], frame: null, selected: null, territory: null, replay: null, chat: [] });
      }
      if (!helloSeen) s.view = m.experimentId ? 'observe' : 'setup';
      else if (!m.experimentId && s.view === 'observe') s.view = 'setup';
      helloSeen = true;
      s.experimentId = m.experimentId; s.config = m.config;
      break;
    case 'static': {
      s.world = m.world;
      s.terrain = Uint8Array.from(atob(m.world.terrain), (c) => c.charCodeAt(0));
      s.nodes = new Map(m.nodes.map((n) => [n.id, n]));
      s.containers = m.containers;
      s.worldVersion++; s.nodesVersion++;
      break;
    }
    case 'nodes': for (const n of m.nodes) s.nodes.set(n.id, n); s.nodesVersion++; break;
    case 'containers': s.containers = m.containers; s.structVersion++; break;
    case 'structures': s.structures = m.structures; s.corpses = m.corpses; s.settlements = m.settlements; s.structVersion++; break;
    case 'agents': s.agents = m.agents; s.agentMap = new Map(m.agents.map((a) => [a.id, a])); break;
    case 'groups': s.groups = m.groups; s.groupMap = new Map(m.groups.map((g) => [g.id, g])); break;
    case 'territory': s.territory = { w: m.w, h: m.h, cell: m.cell, owners: m.owners }; break;
    case 'stats': s.stats = m.stats; break;
    case 'events': {
      s.events = [...s.events, ...m.events].slice(-600);
      break;
    }
    case 'frame': if (!s.replay?.active) s.frame = { tick: m.tick, agents: m.agents, animals: m.animals, zones: m.zones, at: performance.now() }; break;
    case 'chat': s.chat = m.lines.map((l) => ({ id: ++chatSeq, ...l })); break;
    case 'speech': {
      if (s.replay?.active) break;
      const now = performance.now();
      s.speech = s.speech.filter((x) => x.until > now);
      if (m.kind === 'think') {
        // only the latest thought matters
        s.speech = s.speech.filter((x) => !(x.agentId === m.agentId && x.kind === 'think'));
        s.speech.push({ agentId: m.agentId, text: m.text, kind: 'think', from: now, until: now + readMs(m.text), to: null, conv: null });
      } else {
        // queue behind this person's earlier lines; if they are talking faster than anyone can read,
        // drop their oldest waiting line (the Talk tab keeps every word)
        const mine = s.speech.filter((x) => x.agentId === m.agentId && x.kind === 'say').sort((p, q) => p.from - q.from);
        const waiting = mine.filter((x) => x.from > now);
        if (waiting.length >= 2) {
          const drop = waiting[0];
          s.speech = s.speech.filter((x) => x !== drop);
          let t = Math.max(now, ...mine.filter((x) => x.from <= now).map((x) => x.until));
          for (const w of waiting.slice(1)) { const d = w.until - w.from; w.from = t + 200; w.until = w.from + d; t = w.until; }
        }
        const last = s.speech.filter((x) => x.agentId === m.agentId && x.kind === 'say').reduce((t, x) => Math.max(t, x.until), 0);
        const from = last > now ? last + 200 : now;
        s.speech.push({ agentId: m.agentId, text: m.text, kind: 'say', from, until: from + readMs(m.text), to: m.to ?? null, conv: m.conv ?? null });
      }
      if (m.kind === 'say') {
        s.chat = [...s.chat.slice(-199), { id: ++chatSeq, agentId: m.agentId, to: m.to ?? null, conv: m.conv ?? null, text: m.text, tick: m.tick, heard: m.heard ?? 0 }];
      }
      break;
    }
    case 'fx': if (!s.replay?.active) { s.fx.push({ ...m, t: performance.now() }); if (s.fx.length > 80) s.fx.splice(0, s.fx.length - 80); } break;
  }
  emit();
}
