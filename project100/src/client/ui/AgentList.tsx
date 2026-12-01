import { useMemo, useState } from 'react';
import { store, useStore } from '../store';
import { portraitUrl } from './portrait';
import { PLAYSTYLE } from './Broadcast';
import type { AgentSummary } from '../../shared/protocol';

const FILTERS: [string, (a: AgentSummary) => boolean][] = [
  ['All', () => true],
  ['Alive', (a) => a.alive],
  ['Independent', (a) => a.alive && !a.groupId],
  ['In factions', (a) => a.alive && !!a.groupId],
  ['Leaders', (a) => a.isLeader],
  ['Injured', (a) => a.alive && a.injured],
  ['Fighting', (a) => a.fighting],
  ['Talking', (a) => a.talking],
  ['Building', (a) => a.building],
  ['Thinking', (a) => a.status === 'thinking'],
  ['Dead', (a) => !a.alive],
];

export function controllerBadge(a: { controller: string; status?: string }) {
  if (a.status === 'fallback') return <span className="badge fallback" title="Temporarily controlled by the traditional AI fallback — not language-model decisions">FALLBACK</span>;
  if (a.controller === 'llm') return <span className="badge llm" title="Genuine language-model decisions">LLM</span>;
  if (a.controller === 'mock') return <span className="badge mock" title="Deterministic mock provider — NOT genuine AI">MOCK</span>;
  return <span className="badge trad" title="Programmed utility-AI baseline">TRAD</span>;
}

export function AgentList() {
  const agents = useStore((s) => s.agents);
  const selected = useStore((s) => s.selected);
  const groupMap = useStore((s) => s.groupMap);
  const config = useStore((s) => s.config);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('Alive');
  const [model, setModel] = useState('');
  const list = useMemo(() => {
    const f = FILTERS.find(([n]) => n === filter)?.[1] ?? (() => true);
    const ql = q.toLowerCase();
    return agents.filter((a) => f(a) && (!model || a.groupLabel === model) && (!ql || a.name.toLowerCase().includes(ql) || a.id.includes(ql) || (a.groupName ?? '').toLowerCase().includes(ql)))
      .sort((x, y) => Number(y.alive) - Number(x.alive) || x.name.localeCompare(y.name));
  }, [agents, q, filter, model]);
  return (
    <>
      <div className="panel-head"><h3>Survivors</h3><span className="dim">{list.length}</span></div>
      <div style={{ padding: '8px 12px 0' }}><input className="search" placeholder="Search name, id or faction…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="filters">
        {FILTERS.map(([n]) => <button key={n} className={`filter ${filter === n ? 'on' : ''}`} onClick={() => setFilter(n)}>{n}</button>)}
        {config && config.groups.length > 1 && (
          <select className="input" style={{ marginTop: 4 }} value={model} onChange={(e) => setModel(e.target.value)}>
            <option value="">All AI models</option>
            {config.groups.map((g) => <option key={g.id} value={g.label}>{g.label}</option>)}
          </select>
        )}
      </div>
      <div className="scroll">
        {list.map((a) => {
          const g = a.groupId ? groupMap.get(a.groupId) : undefined;
          return (
            <div key={a.id} className={`agent-row ${selected === a.id ? 'sel' : ''} ${a.alive ? '' : 'dead'}`} onClick={() => store.set({ selected: a.id })} onDoubleClick={() => store.set({ selected: a.id, follow: true })}>
              <img src={portraitUrl(a.appearance, 34)} alt="" />
              <div style={{ minWidth: 0 }}>
                <div className="name"><span className={`dot status-dot ${a.status}`} />{g && <span className="dot" style={{ background: g.color }} title={g.name} />}<span>{a.name}</span>{a.isLeader && <span title="Leader">👑</span>}{a.playstyle && PLAYSTYLE[a.playstyle] && <span title={`Play style so far: ${PLAYSTYLE[a.playstyle][1]}`}>{PLAYSTYLE[a.playstyle][0]}</span>}</div>
                <div className="sub">{a.alive ? a.action : a.action}</div>
              </div>
              <div style={{ display: 'grid', gap: 4, justifyItems: 'end' }}>
                {controllerBadge(a)}
                {a.alive && <div className="hpbar" title={`Health ${a.health}`}><i style={{ width: `${a.health}%`, background: a.health < 30 ? 'var(--bad)' : a.health < 60 ? 'var(--warn)' : 'var(--good)' }} /></div>}
              </div>
            </div>
          );
        })}
        {!list.length && <div className="empty">No survivors match.</div>}
      </div>
    </>
  );
}
