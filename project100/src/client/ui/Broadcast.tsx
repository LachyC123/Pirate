import { useEffect, useRef, useState } from 'react';
import { store, useStore } from '../store';
import type { WorldEventView } from '../../shared/protocol';
import { useIsMobile } from './useMobile';

export const PLAYSTYLE: Record<string, [string, string]> = {
  killer: ['⚔', 'Killer'], raider: ['🗡', 'Raider'], trader: ['💰', 'Trader'], medic: ['⚕', 'Medic'], builder: ['🏰', 'Builder'],
  farmer: ['🌾', 'Farmer'], peacemaker: ['🕊', 'Peacemaker'], scavenger: ['🧭', 'Scavenger'], hermit: ['🌲', 'Hermit'],
};
export function playstyleBadge(p: string | null | undefined) {
  if (!p || !PLAYSTYLE[p]) return null;
  return <span className="badge" title={`Play style so far (observer label, based on what they have actually done): ${PLAYSTYLE[p][1]}`}>{PLAYSTYLE[p][0]} {PLAYSTYLE[p][1]}</span>;
}

const FEED: Record<string, [string, string]> = {
  death: ['☠', 'death'], attack: ['⚔', 'fight'], raid: ['🗝', 'raid'], break_in: ['🔨', 'raid'], structure_destroyed: ['💥', 'raid'], explosion: ['💥', 'raid'],
  charge_planted: ['🧨', 'raid'], theft: ['🖐', 'crime'], theft_attempt: ['🖐', 'crime'], betrayal: ['⚡', 'crime'], supply_drop: ['📦', 'world'], season: ['❄', 'world'],
  group_founded: ['⚑', 'politics'], leadership: ['👑', 'politics'], diplomacy: ['⚖', 'politics'], settlement_founded: ['⌂', 'world'], surrender: ['🏳', 'fight'],
  fire_bomb: ['🔥', 'raid'], turret: ['🎯', 'fight'], trap: ['🪤', 'fight'], crafted: ['🛠', 'world'], sabotage: ['💥', 'raid'],
};

/** Game-style notices for the most dramatic events, fading after a few seconds. */
export function KillFeed() {
  const events = useStore((s) => s.events);
  const [items, setItems] = useState<(WorldEventView & { at: number })[]>([]);
  const last = useRef(events.at(-1)?.id ?? 0);
  const mobile = useIsMobile();
  useEffect(() => {
    const fresh = events.filter((e) => e.id > last.current && FEED[e.type] && (e.type !== 'attack' || e.importance >= 6) && (e.type !== 'crafted' || e.importance >= 4));
    if (events.length) last.current = Math.max(last.current, events.at(-1)!.id);
    if (fresh.length) setItems((it) => [...it, ...fresh.map((e) => ({ ...e, at: performance.now() }))].slice(-6));
  }, [events]);
  useEffect(() => { const t = setInterval(() => setItems((it) => it.filter((x) => performance.now() - x.at < 14000)), 1000); return () => clearInterval(t); }, []);
  if (!items.length) return null;
  return (
    <div className="killfeed">
      {(mobile ? items.slice(-2) : items).map((e) => (
        <div key={e.id} className={`kf kf-${FEED[e.type][1]}`} onClick={() => { if (e.x !== undefined) store.set({ focusTile: { x: e.x, y: e.y!, at: performance.now() }, follow: false }); }}>
          <span>{FEED[e.type][0]}</span>{e.text}
        </div>
      ))}
    </div>
  );
}

const WEIGHT: Record<string, number> = {
  death: 10, explosion: 9, raid: 9, break_in: 8, charge_planted: 8, fire_bomb: 8, turret: 7, trap: 7, crafted: 3, sabotage: 7, betrayal: 8, attack: 7, structure_destroyed: 7, surrender: 6, supply_drop: 6, leadership: 7,
  group_founded: 6, diplomacy: 6, theft: 5, theft_attempt: 5, agreement: 4, trade: 3, medical: 4, settlement_founded: 5, construction_complete: 2, gift: 2,
};
export const directorHold = { until: 0 };

/** Auto-director: every few seconds, cuts to the most interesting thing happening. */
export function useDirector() {
  const on = useStore((s) => s.director);
  const lastCut = useRef({ at: 0, eventId: 0, agent: '' });
  useEffect(() => {
    if (!on) return;
    const tick = () => {
      const now = performance.now();
      if (now < directorHold.until || now - lastCut.current.at < 7000) return;
      const s = store.get();
      if (!s.stats || s.replay?.active) return;
      const recent = s.events.filter((e) => e.id > lastCut.current.eventId && e.x !== undefined && s.stats!.tick - e.tick < 240);
      let best: WorldEventView | null = null, bv = 0;
      for (const e of recent) { const v = (WEIGHT[e.type] ?? 0) + e.importance * 0.3; if (v > bv) { bv = v; best = e; } }
      if (best && bv >= 4) {
        const actor = best.actors.find((a) => s.agentMap.get(a)?.alive);
        lastCut.current = { at: now, eventId: best.id, agent: actor ?? '' };
        store.set({ focusTile: { x: best.x!, y: best.y!, at: now }, selected: actor ?? null, follow: !!actor });
        return;
      }
      // nothing dramatic: follow someone doing something social or risky
      const alive = s.agents.filter((a) => a.alive && a.id !== lastCut.current.agent);
      const pool = alive.filter((a) => a.fighting).length ? alive.filter((a) => a.fighting) : alive.filter((a) => a.talking || a.building).length ? alive.filter((a) => a.talking || a.building) : alive;
      if (!pool.length) return;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      lastCut.current = { ...lastCut.current, at: now, agent: pick.id };
      store.set({ selected: pick.id, follow: true });
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [on]);
}
