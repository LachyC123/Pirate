import { useEffect, useState } from 'react';
import { store, useStore } from '../store';
import { api } from '../net';
import { fmtTick } from './EventFeed';
import { startReplay } from './WorldWidgets';
import { PhoneAccess } from './Connections';

export function Experiments() {
  const [list, setList] = useState<any[]>([]);
  const [snaps, setSnaps] = useState<Record<string, any[]>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const current = useStore((s) => s.experimentId);
  const refresh = () => api('/experiments').then(setList);
  useEffect(() => { refresh(); }, []);
  const load = async (id: string, snapshotId?: number) => {
    try {
      const r = await api(`/experiments/${id}/load`, { body: { snapshotId } });
      setMsg(r.branched ? 'Loaded an older snapshot as a new branch. The original timeline is untouched.' : null);
      store.set({ view: 'observe', selected: null });
    } catch (e: any) { setMsg(e.message); }
  };
  return (
    <div className="page">
      <h1>Experiments</h1>
      <p className="lede">Every experiment is stored in its own SQLite database under <code>data/experiments/</code>. Loading resumes from the latest save. Dead agents stay dead and every memory is kept. Loading an older snapshot creates a separate branch. Replays use recorded frames only and never call an AI provider.</p>
      {msg && <div className="note warn" style={{ marginBottom: 12 }}>{msg}</div>}
      {current && (
        <div className="box">
          <h2>Current experiment</h2>
          <div className="row">
            <b>{current}</b><span className="spacer" />
            <button className="btn" onClick={() => startReplay().catch((e) => setMsg(e.message))}>▶ Replay from the start</button>
            <a className="btn" href={`/api/export/${current}.json`}>Export JSON</a>
            {['metrics', 'agents', 'events', 'decisions', 'models'].map((t) => <a key={t} className="btn sm" href={`/api/export/${current}/${t}.csv`}>{t}.csv</a>)}
            <button className="btn danger" onClick={async () => { if (confirm('End this experiment? It will be saved and can be reviewed but not continued.')) { await api('/control', { body: { action: 'end' } }); refresh(); } }}>End experiment</button>
          </div>
        </div>
      )}
      <PhoneAccess />
      <div className="box">
        <h2>Saved experiments</h2>
        {!list.length && <div className="empty">No experiments yet. Start one with “＋ New”.</div>}
        <table className="t">
          <thead><tr><th>Name</th><th>Seed</th><th>Agents</th><th>Progress</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {list.map((x) => (
              <>
                <tr key={x.id}>
                  <td><b>{x.name}</b><div className="dim" style={{ fontSize: 11 }}>{x.id}</div></td>
                  <td style={{ fontFamily: 'var(--mono)' }}>{x.seed}</td>
                  <td className="num">{x.agents}</td>
                  <td>Day {x.lastDay}<div className="dim" style={{ fontSize: 11 }}>{x.snapshots} snapshots</div></td>
                  <td>{x.id === current ? <span className="badge llm">loaded</span> : x.ended ? <span className="badge">ended</span> : <span className="badge">saved</span>}{x.ended && <div className="dim" style={{ fontSize: 11 }}>{x.ended}</div>}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn sm" onClick={() => load(x.id)}>{x.ended ? 'Review' : 'Load'}</button>{' '}
                    <button className="btn sm" onClick={async () => setSnaps({ ...snaps, [x.id]: snaps[x.id] ? undefined as any : await api(`/experiments/${x.id}/snapshots`) })}>Snapshots</button>{' '}
                    <button className="btn sm" title="Start a fresh run with the same seed and settings" onClick={async () => { await api(`/experiments/${x.id}/restart`, { body: {} }); store.set({ view: 'observe' }); }}>Rerun seed</button>{' '}
                    <a className="btn sm" href={`/api/export/${x.id}.json`}>JSON</a>{' '}
                    <button className="btn sm danger" onClick={async () => { if (confirm(`Delete ${x.name} permanently?`)) { await api(`/experiments/${x.id}`, { method: 'DELETE' }); refresh(); } }}>Delete</button>
                  </td>
                </tr>
                {snaps[x.id] && (
                  <tr key={x.id + '-s'}><td colSpan={6}>
                    {snaps[x.id].map((s: any) => (
                      <div key={s.id} className="row" style={{ padding: '3px 0' }}>
                        <span className="badge">{s.kind}</span><span style={{ fontFamily: 'var(--mono)', fontSize: 12 }}>{fmtTick(s.tick)}</span><span>{s.label}</span><span className="dim" style={{ fontSize: 11 }}>{new Date(s.created_at).toLocaleString()}</span>
                        <button className="btn sm" onClick={() => load(x.id, s.id)}>Load this snapshot</button>
                      </div>
                    ))}
                  </td></tr>
                )}
              </>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
