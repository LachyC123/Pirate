import { useState } from 'react';
import { store, useStore } from '../store';
import { api } from '../net';
import { cameraView } from '../game/WorldScene';

const INTERVENTIONS: [string, string, string][] = [
  ['resource_shortage', 'Resource shortage', 'Food plants near the camera centre wither (80% reduction).'],
  ['supply_cache', 'Supply cache', 'A container of supplies appears at the camera centre.'],
  ['disease', 'Disease outbreak', 'Several people near the camera centre fall ill; illness spreads for two days.'],
  ['disaster', 'Earthquake', 'Damages structures and injures people near the camera centre.'],
  ['weather', 'Storm', 'Forces a storm.'],
  ['wildlife', 'Release wolves', 'Four wolves appear near the camera centre.'],
  ['remove_resources', 'Remove resources', 'Clears every resource node near the camera centre.'],
  ['arm_t1', 'Arm survivors (salvage)', 'Everyone near the camera centre receives random tier-1 weapons, ammunition and armour.'],
  ['arm_t3', 'Arm survivors (military)', 'Everyone near the camera centre receives random tier-2/3 weapons, ammunition and armour.'],
];

export function WorldPanel() {
  const groups = useStore((s) => s.groups);
  const settlements = useStore((s) => s.settlements);
  const agentMap = useStore((s) => s.agentMap);
  const stats = useStore((s) => s.stats);
  const [msg, setMsg] = useState<string | null>(null);
  const live = groups.filter((g) => !g.dissolved).sort((a, b) => b.members.length - a.members.length);
  const gone = groups.filter((g) => g.dissolved);
  const intervene = async (type: string) => {
    const cam = cameraView;
    try {
      const r = await api('/intervene', { body: { type, x: cam.x + cam.w / 2, y: cam.y + cam.h / 2, radius: 25, kind: type === 'weather' ? 'storm' : undefined } });
      setMsg(r.detail);
    } catch (e: any) { setMsg(e.message); }
  };
  return (
    <div className="inspector">
      <div className="panel-head"><h3>Organisations</h3><span className="dim">{live.length}</span></div>
      <div className="scroll">
        {!live.length && <div className="empty">No organisations exist. Nobody has been told to form one — if one appears, the agents decided to create it.</div>}
        {live.map((g) => (
          <div key={g.id} className="group-card">
            <h4><span className="dot" style={{ background: g.color }} />{g.name}<span className="dim" style={{ fontWeight: 400 }}>· {g.members.length} member{g.members.length > 1 ? 's' : ''}</span></h4>
            <div className="muted" style={{ fontSize: 12 }}>{g.description}</div>
            <div className="dim" style={{ fontSize: 11, marginTop: 4 }}>
              Decisions: {g.decisionRule} · admission: {g.admissionPolicy} · leader: {g.leaderId ? agentMap.get(g.leaderId)?.name ?? g.leaderId : 'none'}{g.currency ? ` · currency: ${g.currency}` : ''}
            </div>
            {g.rules.length > 0 && <ul style={{ margin: '6px 0 0 16px', padding: 0, fontSize: 12 }}>{g.rules.map((r) => <li key={r.id}>{r.text}</li>)}</ul>}
            {Object.entries(g.relations).filter(([, v]) => v !== 'neutral').length > 0 && (
              <div style={{ fontSize: 11, marginTop: 4 }}>{Object.entries(g.relations).filter(([, v]) => v !== 'neutral').map(([id, v]) => <span key={id} className="badge" style={{ marginRight: 4 }}>{v} → {groups.find((x) => x.id === id)?.name ?? id}</span>)}</div>
            )}
            <div className="row" style={{ marginTop: 6 }}>
              {g.members.slice(0, 14).map((m) => <button key={m.id} className="filter" onClick={() => store.set({ selected: m.id })} title={m.role}>{agentMap.get(m.id)?.name ?? m.id}{m.role !== 'member' ? ` (${m.role})` : ''}</button>)}
            </div>
          </div>
        ))}
        {gone.length > 0 && <div className="section"><h4>Dissolved</h4><div className="dim">{gone.map((g) => g.name).join(', ')}</div></div>}
        <div className="panel-head"><h3>Settlements</h3><span className="dim">{settlements.length}</span></div>
        {!settlements.length && <div className="empty">No settlements yet. A settlement appears when people build shelters and facilities close together.</div>}
        {settlements.map((s) => (
          <div key={s.id} className="group-card" style={{ cursor: 'pointer' }} onClick={() => store.set({ focusTile: { x: s.x, y: s.y, at: performance.now() }, follow: false })}>
            <h4>⌂ {s.name}</h4>
            <div className="dim" style={{ fontSize: 12 }}>{s.structures} structures · {s.residents} people nearby{s.groupId ? ` · ${groups.find((g) => g.id === s.groupId)?.name ?? ''}` : ''}</div>
          </div>
        ))}
        {stats?.sandbox && (
          <>
            <div className="panel-head"><h3>Sandbox interventions</h3></div>
            <div className="section">
              <div className="note warn" style={{ marginBottom: 8 }}>Every intervention is recorded in the history and analytics so outcomes are never mistaken for purely autonomous developments.</div>
              {INTERVENTIONS.map(([id, label, desc]) => (
                <div key={id} className="row" style={{ marginBottom: 6 }}><button className="btn sm" onClick={() => intervene(id)}>{label}</button><span className="dim" style={{ fontSize: 11 }}>{desc}</span></div>
              ))}
              {msg && <div className="note" style={{ marginTop: 8 }}>{msg}</div>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
