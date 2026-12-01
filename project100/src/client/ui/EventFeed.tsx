import { useEffect, useRef, useState } from 'react';
import { store, useStore } from '../store';

export function fmtTick(t: number) {
  const m = t + 360;
  return `D${Math.floor(m / 1440) + 1} ${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

const ICON: Record<string, string> = {
  death: '✝', attack: '⚔', group_founded: '⚑', group_joined: '＋', group_left: '－', construction_complete: '⌂', construction_started: '⚒', trade: '⇄', gift: '🎁', agreement: '🤝',
  betrayal: '⚡', promise_broken: '✗', theft: '🗝', theft_attempt: '🗝', medical: '✚', discovery: '◎', settlement_founded: '★', diplomacy: '⚖', leadership: '👑', group_decision: '☑',
  intervention: '⚠', experiment_start: '▶', experiment_end: '■', day_start: '☀', surrender: '🏳', scavenge: '⌕', hunt: '➶', harvest: '❦', weather: '☁', looting: '⌕', currency: '¤', expulsion: '⛔', controller_fallback: 'ⓣ',
};

export function EventFeed({ fill = false }: { fill?: boolean } = {}) {
  const events = useStore((s) => s.events);
  const [collapsed, setCollapsed] = useState(false);
  const [minImp, setMinImp] = useState(3);
  const ref = useRef<HTMLDivElement>(null);
  const shown = events.filter((e) => e.importance >= minImp).slice(-200);
  useEffect(() => { const el = ref.current; if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 80) el.scrollTop = el.scrollHeight; }, [shown.length]);
  return (
    <div className={`feed ${collapsed && !fill ? 'collapsed' : ''} ${fill ? 'fill' : ''}`}>
      <div className="panel-head" style={{ padding: '6px 12px' }}>
        <h3>World events</h3>
        <select className="input" style={{ width: 150, padding: '2px 6px' }} value={minImp} onChange={(e) => setMinImp(Number(e.target.value))}>
          <option value={1}>Everything</option><option value={3}>Notable</option><option value={5}>Important</option><option value={7}>Major only</option>
        </select>
        {!fill && <button className="btn ghost sm" onClick={() => setCollapsed(!collapsed)}>{collapsed ? '▲' : '▼'}</button>}
      </div>
      {(!collapsed || fill) && (
        <div className="scroll" ref={ref}>
          {shown.map((e) => (
            <div key={e.id} className={`feed-row ${e.importance >= 7 ? 'imp-high' : ''} ${e.type}`} title={e.type}
              onClick={() => {
                if (e.x !== undefined && e.y !== undefined) store.set({ focusTile: { x: e.x, y: e.y, at: performance.now() }, follow: false });
                if (e.actors[0]?.startsWith('agent_')) store.set({ selected: e.actors[0] });
              }}>
              <span className="t">{fmtTick(e.tick)}</span><span>{ICON[e.type] ?? '·'}</span><span className="txt">{e.text}</span>
            </div>
          ))}
          {!shown.length && <div className="empty">Nothing has happened yet.</div>}
        </div>
      )}
    </div>
  );
}
