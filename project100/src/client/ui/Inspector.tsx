import { useEffect, useState } from 'react';
import { store, useStore } from '../store';
import { api } from '../net';
import { portraitUrl, itemIconUrl } from './portrait';
import { controllerBadge } from './AgentList';
import { fmtTick } from './EventFeed';
import { sceneRef } from '../game/WorldScene';
import { playstyleBadge } from './Broadcast';

type Tab = 'overview' | 'relationships' | 'memory' | 'conversations' | 'timeline' | 'decisions';

function Bar({ label, v, color }: { label: string; v: number; color: string }) {
  return <div className="bar"><span>{label}</span><div className="track"><div className="fill" style={{ width: `${Math.max(0, Math.min(100, v))}%`, background: color }} /></div><span>{Math.round(v)}</span></div>;
}
const needColor = (v: number) => (v < 25 ? 'var(--bad)' : v < 50 ? 'var(--warn)' : 'var(--good)');

export function Inspector({ id }: { id: string }) {
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const follow = useStore((s) => s.follow);
  const summary = useStore((s) => s.agentMap.get(id));
  const agentMap = useStore((s) => s.agentMap);
  useEffect(() => {
    let alive = true;
    setD(null);
    const load = () => api(`/agents/${id}`).then((r) => {
      if (!alive) return;
      setD(r); setErr(null);
      if (r.explored) sceneRef.scene?.setPerception(id, Uint8Array.from(atob(r.explored), (c) => c.charCodeAt(0)));
    }).catch((e) => alive && setErr(e.message));
    load();
    const t = setInterval(load, tab === 'overview' ? 1500 : 4000);
    return () => { alive = false; clearInterval(t); };
  }, [id, tab]);
  if (err && !d) return <div className="empty">{err}</div>;
  if (!d) return <div className="empty">Loading…</div>;
  const name = (aid: string) => agentMap.get(aid)?.name ?? aid;
  return (
    <div className="inspector">
      <div className="insp-head">
        <img src={portraitUrl(d.appearance, 72)} alt="" />
        <div style={{ minWidth: 0 }}>
          <h2>{d.name} {d.group?.isLeader && '👑'} {controllerBadge({ controller: d.controller, status: d.status })}</h2>
          <div className="meta">{d.id} · formerly a {d.background} · {d.alive ? `${d.ageDays} days in the world` : `died after ${d.ageDays} days — ${d.causeOfDeath}`}</div>
          <div className="meta">{d.controller === 'llm' ? `${d.provider} / ${d.model}` : d.controller === 'mock' ? 'Mock provider (not genuine AI)' : 'Traditional utility AI'} · group “{d.modelGroup}” · memory: {d.memoryProfile}</div>
          {d.group && <div className="meta"><span className="dot" style={{ background: d.group.color, marginRight: 5 }} />{d.group.name} · {d.group.role}</div>}
          <div className="row" style={{ marginTop: 6 }}>
            {d.alive && <button className={`btn sm ${follow ? 'active' : ''}`} onClick={() => store.set({ follow: !follow })}>{follow ? '◉ Following' : '○ Follow'}</button>}
            <button className="btn sm" onClick={() => store.set({ focusTile: { x: d.position.x, y: d.position.y, at: performance.now() } })}>Locate</button>
            <button className="btn sm ghost" onClick={() => store.set({ selected: null, follow: false })}>Close</button>
          </div>
        </div>
      </div>
      <div className="tabs">
        {(['overview', 'relationships', 'memory', 'conversations', 'timeline', 'decisions'] as Tab[]).map((t) => <button key={t} className={`tab ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
      </div>
      <div className="scroll">
        {tab === 'overview' && (
          <>
            <div className="section">
              <h4>Current state</h4>
              <div className="row" style={{ marginBottom: 8 }}>
                <span className={`badge ${d.status === 'thinking' ? 'think' : ''}`}>{d.status === 'thinking' ? 'awaiting decision…' : d.status}</span>
                <span className="badge">feels {d.emotion}</span>
                <span className="badge">if attacked: {d.combatStance}</span>
                {playstyleBadge(d.playstyle?.label)}
              </div>
              <div className="kv">
                <dt>Doing</dt><dd>{d.action}{d.queue.length ? <span className="dim"> → then {d.queue.join(', ')}</span> : ''}</dd>
                <dt>Short-term goal</dt><dd>{d.shortTermGoal || <span className="dim">—</span>}</dd>
                <dt>Long-term goal</dt><dd>{d.longTermGoal || <span className="dim">—</span>}</dd>
                <dt>Where</dt><dd>({d.position.x}, {d.position.y}) · {d.position.region}</dd>
              </div>
            </div>
            {d.thought && (
              <div className="section">
                <h4>Latest generated thought</h4>
                <div className="thought">“{d.thought}”<small>The character rationale the {d.controller === 'llm' ? 'model' : 'controller'} wrote alongside its decision, shown for observation. It is not the model's hidden reasoning.</small></div>
              </div>
            )}
            <div className="section">
              <h4>Condition</h4>
              <div className="bars">
                <Bar label="Health" v={d.needs.health} color={needColor(d.needs.health)} />
                <Bar label="Satiety" v={d.needs.satiety} color={needColor(d.needs.satiety)} />
                <Bar label="Hydration" v={d.needs.hydration} color={needColor(d.needs.hydration)} />
                <Bar label="Energy" v={d.needs.energy} color={needColor(d.needs.energy)} />
                {d.needs.cold > 5 && <Bar label="Cold" v={d.needs.cold} color="#6aa9ff" />}
                {d.needs.illness > 0 && <Bar label="Illness" v={d.needs.illness} color="#a0d468" />}
              </div>
              {d.needs.bleeding > 0 && <div className="note bad" style={{ marginTop: 8 }}>Bleeding (severity {d.needs.bleeding}/3)</div>}
            </div>
            <div className="section">
              <h4>Inventory · equipment</h4>
              <div className="inv">
                {Object.entries(d.inventory as Record<string, number>).map(([k, v]) => (
                  <span className="slot" key={k} title={k} style={d.equipped.weapon === k || d.equipped.armor === k || d.equipped.head === k ? { borderColor: 'var(--accent)' } : undefined}><img src={itemIconUrl(k)} alt="" />{k.replace(/_/g, ' ')} <b>{v}</b></span>
                ))}
                {!Object.keys(d.inventory).length && <span className="dim">Empty-handed.</span>}
              </div>
              <div className="dim" style={{ marginTop: 6, fontSize: 12 }}>Weapon: {d.equipped.weapon ?? 'none'} · Body: {d.equipped.armor ?? 'none'} · Head: {d.equipped.head ?? 'none'}{Object.keys(d.currency).length ? ` · Currency: ${Object.entries(d.currency).map(([k, v]) => `${v} ${k}`).join(', ')}` : ''}</div>
            </div>
            {(d.beliefs.length > 0 || d.selfImage) && (
              <div className="section">
                <h4>Beliefs (from nightly reflection)</h4>
                {d.selfImage && <div style={{ marginBottom: 6, fontStyle: 'italic' }}>{d.selfImage}</div>}
                <ul style={{ margin: 0, paddingLeft: 18 }}>{d.beliefs.map((b: string, i: number) => <li key={i}>{b}</li>)}</ul>
              </div>
            )}
            <div className="section">
              <h4>Personality</h4>
              <div className="traits">
                {Object.entries(d.personality as Record<string, number>).map(([k, v]) => <div className="trait" key={k}><span>{k}</span><div className="track"><div className="fill" style={{ width: `${v}%` }} /></div></div>)}
              </div>
            </div>
            <div className="section">
              <h4>Skills</h4>
              <div className="traits">
                {Object.entries(d.skills as Record<string, number>).map(([k, v]) => <div className="trait" key={k}><span>{k} <span className="dim">{v}</span></span><div className="track"><div className="fill" style={{ width: `${v}%`, background: 'var(--accent)' }} /></div></div>)}
              </div>
            </div>
            <div className="section">
              <h4>Record</h4>
              <div className="kv">
                <dt>Decisions</dt><dd>{d.stats.decisions} ({d.stats.invalidDecisions} unusable)</dd>
                <dt>Actions</dt><dd>{d.stats.completedActions} completed · {d.stats.failedActions} failed</dd>
                <dt>Conversations</dt><dd>{d.stats.conversations}</dd>
                <dt>Given / received</dt><dd>{d.stats.given} / {d.stats.received} items</dd>
                <dt>Built · treated</dt><dd>{d.stats.built} structures · {d.stats.treated} patients</dd>
                <dt>Kills · thefts</dt><dd>{d.stats.kills} · {d.stats.stolen}</dd>
                <dt>Knowledge</dt><dd>{d.knownPlaces} places · {d.knownAgents} people</dd>
              </div>
            </div>
            <div className="section">
              <h4>Recent perceptions & results</h4>
              {[...d.feedback].reverse().map((f: any, i: number) => <div key={i} style={{ fontSize: 12, marginBottom: 4 }}><span className="dim" style={{ fontFamily: 'var(--mono)', fontSize: 10.5 }}>{fmtTick(f.tick)}</span> <span className={f.kind === 'failure' ? 'neg' : ''}>{f.text}</span></div>)}
            </div>
          </>
        )}
        {tab === 'relationships' && (
          <>
            {!d.relationships.length && <div className="empty">{d.name} has not formed any relationships yet.</div>}
            {d.relationships.map((r: any) => (
              <div className="rel" key={r.id} onClick={() => store.set({ selected: r.id })}>
                <div>
                  <b>{r.name}</b> <span className="dim">{r.id}{!r.alive ? ' · dead' : ''}{!r.nameKnown ? ' · name unknown to them' : ''}</span>
                  <div className="relvals" style={{ marginTop: 4 }}>
                    {(['trust', 'affinity', 'respect', 'fear', 'loyalty', 'suspicion', 'gratitude', 'resentment', 'familiarity'] as const).map((k) => Math.abs(r[k]) >= 1 && <span key={k} className={r[k] > 0 && !['fear', 'suspicion', 'resentment'].includes(k) ? 'pos' : r[k] < 0 || ['fear', 'suspicion', 'resentment'].includes(k) ? 'neg' : ''}>{k} {Math.round(r[k])}</span>)}
                  </div>
                  {r.notes.length > 0 && <div className="dim" style={{ fontSize: 11.5, marginTop: 4 }}>{r.notes.slice(-3).join(' · ')}</div>}
                </div>
                <span className="dim" style={{ fontSize: 11 }}>{r.interactions}×</span>
              </div>
            ))}
          </>
        )}
        {tab === 'memory' && (
          <>
            <div className="section dim" style={{ fontSize: 11.5 }}>Private memories as {d.name} recorded them — their own interpretation, which may differ from what actually happened. Faded entries were condensed into a summary but are kept for the record.</div>
            {d.memories.map((m: any) => (
              <div className="list-item" key={m.id} style={{ opacity: m.consolidated ? 0.45 : 1 }}>
                <div className="row"><span className="badge">{m.kind}</span><span className="dim" style={{ fontSize: 11 }}>importance {m.importance}{m.source !== 'self' && m.source !== 'witnessed' ? ` · ${m.source.replace('told:', 'told by ')}` : m.source === 'witnessed' ? ' · witnessed' : ''}</span></div>
                <div style={{ marginTop: 3 }}>{m.text}</div>
              </div>
            ))}
          </>
        )}
        {tab === 'conversations' && (
          <>
            {!d.conversations.length && <div className="empty">No conversations yet.</div>}
            {groupConversations(d.conversations).map((c) => (
              <div key={c.id}>
                <div className="conv-sep">{fmtTick(c.messages[0].tick)} · conversation {c.id}</div>
                {c.messages.map((m: any, i: number) => (
                  <div key={i} className={`msg ${m.speakerId === d.id ? 'self' : ''}`}>
                    <span className="who" style={{ cursor: 'pointer' }} onClick={() => store.set({ selected: m.speakerId })}>{name(m.speakerId)}</span>
                    {m.addressee && <span className="to"> → {name(m.addressee)}</span>}: {m.text}
                  </div>
                ))}
              </div>
            ))}
          </>
        )}
        {tab === 'timeline' && (
          <>
            {!d.timeline.length && <div className="empty">No recorded events involve {d.name} yet.</div>}
            {d.timeline.map((e: any) => <div className="list-item" key={e.id}><span className="t">{fmtTick(e.tick)}</span> {e.text}</div>)}
          </>
        )}
        {tab === 'decisions' && <Decisions agentId={d.id} decisions={d.decisions} />}
      </div>
    </div>
  );
}

function groupConversations(msgs: any[]) {
  const by = new Map<string, any[]>();
  for (const m of [...msgs].reverse()) { const l = by.get(m.conversationId) ?? []; l.push(m); by.set(m.conversationId, l); }
  return [...by.entries()].map(([id, messages]) => ({ id, messages })).reverse();
}

function Decisions({ agentId, decisions }: { agentId: string; decisions: any[] }) {
  const [open, setOpen] = useState<any>(null);
  return (
    <>
      <div className="section dim" style={{ fontSize: 11.5 }}>Every cognitive request and its validated outcome, for auditing. Click one to see the exact situation report sent to the model.</div>
      {decisions.map((x) => (
        <div className="decision" key={x.id}>
          <div className="row">
            <span className="t" style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--dim)' }}>{fmtTick(x.tick)}</span>
            <span className={`badge ${x.status === 'ok' ? 'llm' : 'mock'}`}>{x.kind} · {x.status}</span>
            <span className="dim" style={{ fontSize: 11 }}>{x.controller}{x.model ? ` · ${x.servedModel ?? x.model}` : ''} · {x.latencyMs} ms{x.inputTokens ? ` · ${x.inputTokens}→${x.outputTokens} tok · $${(x.costUsd ?? 0).toFixed(4)}` : ''}</span>
            <span className="spacer" />
            {x.controller !== 'traditional' && <button className="btn sm" onClick={async () => setOpen(open?.id === x.id ? null : await api(`/agents/${agentId}/decisions/${x.id}`))}>{open?.id === x.id ? 'Hide' : 'Inspect'}</button>}
          </div>
          <div className="dim" style={{ fontSize: 11, marginTop: 3 }}>Triggered by: {x.triggers.join(', ') || 'routine'}</div>
          {x.parsed?.action && <div style={{ marginTop: 4 }}><b>{x.parsed.action.type}</b> {x.parsed.action.target ?? ''} {x.parsed.action.resource ?? ''} {x.parsed.action.message ? `“${x.parsed.action.message}”` : ''}</div>}
          {x.error && <div className="neg" style={{ marginTop: 4, fontSize: 12 }}>{x.error}</div>}
          {open?.id === x.id && (
            <>
              {open.prompt && <><div className="dim" style={{ marginTop: 8 }}>Situation report sent:</div><pre>{open.prompt}</pre></>}
              <div className="dim" style={{ marginTop: 8 }}>Raw response:</div><pre>{open.response ?? '(none)'}</pre>
            </>
          )}
        </div>
      ))}
    </>
  );
}
