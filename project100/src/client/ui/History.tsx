import { useEffect, useState } from 'react';
import { store, useStore } from '../store';
import { api } from '../net';
import { fmtTick } from './EventFeed';

const CATEGORIES: [string, string][] = [
  ['', 'All events'],
  ['death', 'Deaths'],
  ['group_founded,group_joined,group_left,group_dissolved,expulsion,leadership,leader_died,group_decision,group_proposal_rejected,currency', 'Factions & politics'],
  ['diplomacy,betrayal,agreement,agreement_fulfilled,promise_broken,surrender', 'Diplomacy & agreements'],
  ['attack,infighting,sabotage,structure_destroyed,theft,theft_attempt,looting,raid,raid_planned,break_in,charge_planted,explosion,turret', 'Conflict & raids'],
  ['trade,gift,payment,deposit,withdrawal,harvest', 'Economy'],
  ['construction_complete,construction_started,settlement_founded,settlement_abandoned', 'Construction & settlements'],
  ['discovery,scavenge,monument,supply_drop', 'Exploration & monuments'],
  ['medical', 'Medical care'],
  ['intervention,auto_pause,controller_fallback,controller_restored', 'Observer & system'],
];

/** Searchable archive of authoritative events. Every entry was produced by the simulation itself. */
export function History() {
  const agents = useStore((s) => s.agents);
  const groups = useStore((s) => s.groups);
  const [rows, setRows] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [agent, setAgent] = useState('');
  const [group, setGroup] = useState('');
  const [minImp, setMinImp] = useState(4);
  useEffect(() => {
    const p = new URLSearchParams({ limit: '600', minImportance: String(minImp) });
    if (q) p.set('q', q); if (type) p.set('type', type); if (agent) p.set('agent', agent); if (group) p.set('group', group);
    const t = setTimeout(() => api(`/history?${p}`).then(setRows), 200);
    return () => clearTimeout(t);
  }, [q, type, agent, group, minImp]);
  const byDay = new Map<number, any[]>();
  for (const r of [...rows].reverse()) { const l = byDay.get(r.day) ?? []; l.push(r); byDay.set(r.day, l); }
  return (
    <div className="page">
      <h1>World history</h1>
      <p className="lede">An archive generated only from real simulation events, with no narrator and nothing invented. Filter by person, faction or category, or search the text.</p>
      <div className="box">
        <div className="grid3" style={{ gridTemplateColumns: '2fr 1.3fr 1fr 1fr 1fr' }}>
          <input className="input" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="input" value={type} onChange={(e) => setType(e.target.value)}>{CATEGORIES.map(([v, l]) => <option key={l} value={v}>{l}</option>)}</select>
          <select className="input" value={agent} onChange={(e) => setAgent(e.target.value)}><option value="">Any person</option>{[...agents].sort((a, b) => a.name.localeCompare(b.name)).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          <select className="input" value={group} onChange={(e) => setGroup(e.target.value)}><option value="">Any faction</option>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
          <select className="input" value={minImp} onChange={(e) => setMinImp(Number(e.target.value))}><option value={1}>All importance</option><option value={3}>Notable+</option><option value={4}>Significant+</option><option value={6}>Major+</option><option value={8}>Historic</option></select>
        </div>
      </div>
      {[...byDay.entries()].map(([day, evs]) => (
        <div className="box" key={day}>
          <h2>Day {day}</h2>
          {evs.map((e) => (
            <div key={e.id} className="row" style={{ padding: '4px 0', borderBottom: '1px solid rgba(36,50,66,.4)', alignItems: 'baseline', flexWrap: 'nowrap', cursor: 'pointer' }}
              onClick={() => { if (e.x != null) store.set({ view: 'observe', focusTile: { x: e.x, y: e.y, at: performance.now() }, selected: e.actors[0]?.startsWith('agent_') ? e.actors[0] : null }); }}>
              <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--dim)', width: 90, flex: 'none' }}>{fmtTick(e.tick)}</span>
              <span className="badge" style={{ flex: 'none' }}>{e.type.replace(/_/g, ' ')}</span>
              <span style={{ fontWeight: e.importance >= 7 ? 600 : 400, color: e.type === 'intervention' ? '#ffcc80' : undefined }}>{e.text}</span>
            </div>
          ))}
        </div>
      ))}
      {!rows.length && <div className="empty">No matching events.</div>}
    </div>
  );
}
