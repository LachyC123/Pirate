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

/** Everything said aloud, as a readable chat: who said it, to whom, grouped by conversation. */
function TalkList({ onlySelected }: { onlySelected: boolean }) {
  const chat = useStore((s) => s.chat);
  const agentMap = useStore((s) => s.agentMap);
  const selected = useStore((s) => s.selected);
  const ref = useRef<HTMLDivElement>(null);
  const lines = onlySelected && selected ? chat.filter((l) => l.agentId === selected || l.to === selected) : chat;
  useEffect(() => { const el = ref.current; if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 120) el.scrollTop = el.scrollHeight; }, [lines.length]);
  const name = (id: string | null) => (id ? agentMap.get(id)?.name ?? id : '');
  const pick = (id: string) => store.set({ selected: id, follow: true });
  return (
    <div className="scroll talk" ref={ref}>
      {lines.map((l, i) => {
        const prev = lines[i - 1];
        const newConv = !prev || prev.conv !== l.conv || l.tick - prev.tick > 90;
        const a = agentMap.get(l.agentId);
        return (
          <div key={l.id} className={`talk-row ${newConv ? 'new' : ''} ${selected && (l.agentId === selected || l.to === selected) ? 'mine' : ''}`}>
            {newConv && <div className="talk-when">{fmtTick(l.tick)}</div>}
            <div>
              <button className="talk-who" onClick={() => pick(l.agentId)} style={a?.groupId ? { color: store.get().groupMap.get(a.groupId)?.color } : undefined}>{name(l.agentId)}</button>
              {l.to ? <> <span className="dim">→</span> <button className="talk-who to" onClick={() => pick(l.to!)}>{name(l.to)}</button></> : <span className="dim"> to everyone nearby</span>}
              <span className="talk-text">{l.text}</span>
            </div>
          </div>
        );
      })}
      {!lines.length && <div className="empty">{onlySelected && selected ? `${name(selected)} has not said anything yet.` : 'Nobody has said anything yet.'}</div>}
    </div>
  );
}

export function EventFeed({ fill = false, initialTab = 'events' }: { fill?: boolean; initialTab?: 'events' | 'talk' } = {}) {
  const events = useStore((s) => s.events);
  const selected = useStore((s) => s.selected);
  const [tab, setTab] = useState<'events' | 'talk'>(initialTab);
  const [onlySel, setOnlySel] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [minImp, setMinImp] = useState(3);
  const ref = useRef<HTMLDivElement>(null);
  const shown = events.filter((e) => e.importance >= minImp).slice(-200);
  useEffect(() => { const el = ref.current; if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 80) el.scrollTop = el.scrollHeight; }, [shown.length]);
  return (
    <div className={`feed ${collapsed && !fill ? 'collapsed' : ''} ${fill ? 'fill' : ''}`}>
      <div className="panel-head" style={{ padding: '6px 12px' }}>
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={tab === 'events'} className={`tab ${tab === 'events' ? 'on' : ''}`} onClick={() => setTab('events')}>World events</button>
          <button role="tab" aria-selected={tab === 'talk'} className={`tab ${tab === 'talk' ? 'on' : ''}`} onClick={() => setTab('talk')}>💬 Talk</button>
        </div>
        {tab === 'events' ? (
          <select className="input" style={{ width: 130, padding: '2px 6px' }} value={minImp} onChange={(e) => setMinImp(Number(e.target.value))}>
            <option value={1}>Everything</option><option value={3}>Notable</option><option value={5}>Important</option><option value={7}>Major only</option>
          </select>
        ) : selected ? (
          <label className="dim" style={{ fontSize: 12, display: 'flex', gap: 4, alignItems: 'center' }}><input type="checkbox" checked={onlySel} onChange={(e) => setOnlySel(e.target.checked)} />only the selected person</label>
        ) : <span />}
        {!fill && <button className="btn ghost sm" onClick={() => setCollapsed(!collapsed)}>{collapsed ? '▲' : '▼'}</button>}
      </div>
      {(!collapsed || fill) && tab === 'talk' && <TalkList onlySelected={onlySel} />}
      {(!collapsed || fill) && tab === 'events' && (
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
