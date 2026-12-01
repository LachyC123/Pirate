import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { api } from '../net';
import { fmtTick } from './EventFeed';

/** Categorical slots (validated for the dark surface: CVD ΔE ≥ 10, contrast ≥ 3:1). Assigned in fixed order. */
const SERIES = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];

interface Series { name: string; color: string; values: number[] }

function LineChart({ title, ticks, series, height = 190, format = (v: number) => String(Math.round(v)) }: { title: string; ticks: number[]; series: Series[]; height?: number; format?: (v: number) => string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(480);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => { const ro = new ResizeObserver(() => setW(ref.current?.clientWidth ?? 480)); if (ref.current) ro.observe(ref.current); return () => ro.disconnect(); }, []);
  const pad = { l: 42, r: 12, t: 8, b: 22 };
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const n = ticks.length;
  const x = (i: number) => pad.l + (n <= 1 ? 0 : (i / (n - 1)) * (w - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / max) * (height - pad.t - pad.b);
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  return (
    <div className="chart" ref={ref}>
      <h3>{title}</h3>
      {n < 2 ? <div className="empty">Collecting data… (recorded every in-world hour)</div> : (
        <svg width={w} height={height} style={{ display: 'block' }}
          onMouseMove={(e) => { const r = (e.currentTarget as SVGElement).getBoundingClientRect(); const i = Math.round(((e.clientX - r.left - pad.l) / (w - pad.l - pad.r)) * (n - 1)); setHover(i >= 0 && i < n ? i : null); }}
          onMouseLeave={() => setHover(null)}>
          {grid.map((g, i) => <g key={i}><line x1={pad.l} x2={w - pad.r} y1={y(g)} y2={y(g)} stroke="#243242" strokeWidth={1} /><text x={pad.l - 6} y={y(g) + 3} textAnchor="end" fontSize={10} fill="#8ea0b3">{format(g)}</text></g>)}
          <text x={pad.l} y={height - 6} fontSize={10} fill="#8ea0b3">{fmtTick(ticks[0])}</text>
          <text x={w - pad.r} y={height - 6} fontSize={10} fill="#8ea0b3" textAnchor="end">{fmtTick(ticks[n - 1])}</text>
          {series.map((s) => <polyline key={s.name} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />)}
          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={height - pad.b} stroke="#8ea0b3" strokeDasharray="3 3" />
              {series.map((s) => <circle key={s.name} cx={x(hover)} cy={y(s.values[hover] ?? 0)} r={4} fill={s.color} stroke="#121a23" strokeWidth={2} />)}
              <foreignObject x={Math.min(x(hover) + 8, w - 180)} y={pad.t} width={170} height={20 + series.length * 16}>
                <div style={{ background: 'rgba(13,20,28,.95)', border: '1px solid #2f4054', borderRadius: 6, padding: '4px 7px', fontSize: 11 }}>
                  <div style={{ color: '#8ea0b3' }}>{fmtTick(ticks[hover])}</div>
                  {series.map((s) => <div key={s.name} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span><i style={{ display: 'inline-block', width: 8, height: 3, background: s.color, marginRight: 5, verticalAlign: 'middle' }} />{s.name}</span><b>{format(s.values[hover] ?? 0)}</b></div>)}
                </div>
              </foreignObject>
            </g>
          )}
        </svg>
      )}
      {series.length > 1 && <div className="legend">{series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</div>}
    </div>
  );
}

function HBars({ title, data }: { title: string; data: [string, number][] }) {
  const max = Math.max(1, ...data.map((d) => d[1]));
  return (
    <div className="chart">
      <h3>{title}</h3>
      {!data.length && <div className="empty">None yet.</div>}
      {data.map(([k, v]) => (
        <div key={k} style={{ display: 'grid', gridTemplateColumns: '120px 1fr 40px', gap: 8, alignItems: 'center', fontSize: 12, marginBottom: 5 }} title={`${k}: ${v}`}>
          <span className="muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k}</span>
          <div style={{ height: 10, background: '#1d2732', borderRadius: 3 }}><div style={{ width: `${(v / max) * 100}%`, height: '100%', background: SERIES[0], borderRadius: '0 4px 4px 0' }} /></div>
          <span className="num">{v}</span>
        </div>
      ))}
    </div>
  );
}

export function Analytics() {
  const [d, setD] = useState<any>(null);
  const exp = useStore((s) => s.experimentId);
  useEffect(() => { const load = () => api('/analytics').then(setD); load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, []);
  const m = d?.metrics ?? [];
  const ticks = m.map((r: any) => r.tick);
  const col = (k: string) => m.map((r: any) => r[k] ?? 0);
  const modelIds = useMemo(() => Object.keys(d?.models ?? {}), [d]);
  if (!d) return <div className="loading">Loading analytics…</div>;
  const pct = (v: number) => `${(v * 100).toFixed(0)}%`;
  const rows: [string, (x: any) => string][] = [
    ['Controller', (x) => x.controller === 'llm' ? `${x.provider} / ${x.model}` : x.controller],
    ['Memory', (x) => x.memory],
    ['Agents · alive', (x) => `${x.agents} · ${x.alive}`],
    ['Survival rate', (x) => pct(x.survivalRate)],
    ['Mean survival (days)', (x) => x.meanSurvivalDays.toFixed(2)],
    ['Deaths by cause', (x) => Object.entries(x.deathsByCause).map(([k, v]) => `${k} ${v}`).join(', ') || '—'],
    ['Decisions', (x) => String(x.decisions)],
    ['Unusable responses', (x) => `${x.invalidDecisions} (${pct(x.invalidRate)})`],
    ['Action failure rate', (x) => pct(x.actionFailureRate)],
    ['Conversations', (x) => String(x.conversations)],
    ['Items given', (x) => String(x.itemsGiven)],
    ['Medical assists', (x) => String(x.medicalAssists)],
    ['Structures built', (x) => String(x.structuresBuilt)],
    ['Groups founded · led', (x) => `${x.groupsFounded} · ${x.groupsLed}`],
    ['Alive & in a group', (x) => String(x.inGroups)],
    ['Kills · thefts', (x) => `${x.kills} · ${x.thefts}`],
    ['Mean wealth (alive)', (x) => x.meanWealth.toFixed(1)],
    ['Play styles (observer labels)', (x) => Object.entries(x.playstyles ?? {}).sort((a: any, b: any) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')],
    ['Raids', (x) => String(x.raids ?? 0)],
    ['API requests', (x) => String(x.requests)],
    ['Tokens in / out', (x) => `${x.inputTokens.toLocaleString()} / ${x.outputTokens.toLocaleString()}`],
    ['Recorded cost', (x) => `$${x.costUsd.toFixed(3)}`],
    ['Mean latency', (x) => x.meanLatencyMs ? `${(x.meanLatencyMs / 1000).toFixed(2)} s` : '—'],
    ['Provider failures', (x) => String(x.providerFailures)],
  ];
  const c = d.counters;
  return (
    <div className="page">
      <h1>Experiment analytics</h1>
      <p className="lede">Raw counts and rates from recorded decisions and outcomes. No composite “intelligence score” is computed: these figures describe one run of one world and are not scientific conclusions. Compare across repeated seeds before drawing any. {exp && <>Export: <a href={`/api/export/${exp}.json`}>JSON</a> · <a href={`/api/export/${exp}/models.csv`}>models.csv</a> · <a href={`/api/export/${exp}/metrics.csv`}>metrics.csv</a> · <a href={`/api/export/${exp}/decisions.csv`}>decisions.csv</a></>}</p>
      {d.interventions?.length > 0 && <div className="note warn" style={{ marginBottom: 14 }}>This run includes {d.interventions.length} observer intervention(s): {d.interventions.map((i: any) => `${fmtTick(i.tick)} ${i.type}`).join('; ')}. Outcomes after them are not purely autonomous.</div>}
      <div className="box">
        <h2>Model comparison</h2>
        <div style={{ overflowX: 'auto' }}>
          <table className="t">
            <thead><tr><th>Metric</th>{modelIds.map((id, i) => <th key={id}><span className="dot" style={{ background: SERIES[i % SERIES.length], marginRight: 6 }} />{d.models[id].label}</th>)}</tr></thead>
            <tbody>{rows.map(([label, f]) => <tr key={label}><td className="muted">{label}</td>{modelIds.map((id) => <td key={id} className="num" style={{ textAlign: 'left' }}>{f(d.models[id])}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </div>
      <div className="grid2" style={{ marginBottom: 16 }}>
        <LineChart title="Population by model group" ticks={ticks} series={modelIds.map((id, i) => ({ name: d.models[id].label, color: SERIES[i % SERIES.length], values: m.map((r: any) => r.perGroupAlive?.[id] ?? 0) }))} />
        <LineChart title="Average needs of the living" ticks={ticks} series={[{ name: 'Health', color: SERIES[0], values: col('avgHealth') }, { name: 'Satiety', color: SERIES[1], values: col('avgSatiety') }, { name: 'Hydration', color: SERIES[2], values: col('avgHydration') }]} />
        <LineChart title="Social activity (cumulative)" ticks={ticks} series={[{ name: 'Conversations', color: SERIES[0], values: col('conversations') }, { name: 'Gifts', color: SERIES[1], values: col('gifts') }, { name: 'Trades', color: SERIES[2], values: col('trades') }, { name: 'Agreements', color: SERIES[3], values: col('agreements') }]} />
        <LineChart title="Conflict (cumulative)" ticks={ticks} series={[{ name: 'Attacks', color: SERIES[0], values: col('attacks') }, { name: 'Kills', color: SERIES[1], values: col('kills') }, { name: 'Thefts', color: SERIES[2], values: col('thefts') }, { name: 'Betrayals', color: SERIES[3], values: col('betrayals') }]} />
        <LineChart title="Organisation" ticks={ticks} series={[{ name: 'Factions', color: SERIES[0], values: col('factions') }, { name: 'Largest faction', color: SERIES[1], values: col('largestFaction') }, { name: 'Settlements', color: SERIES[2], values: col('settlements') }]} />
        <LineChart title="Structures completed" ticks={ticks} series={[{ name: 'Structures', color: SERIES[0], values: col('structures') }]} />
        <LineChart title="Wealth inequality (Gini of carried goods)" ticks={ticks} series={[{ name: 'Gini', color: SERIES[0], values: col('gini') }]} format={(v) => v.toFixed(2)} />
        <LineChart title="API spend (USD, cumulative)" ticks={ticks} series={[{ name: 'Cost', color: SERIES[0], values: m.map((r: any) => r.api?.costUsd ?? 0) }]} format={(v) => `$${v.toFixed(2)}`} />
      </div>
      <div className="grid3">
        <HBars title="Deaths by cause" data={Object.entries(c.deathsByCause as Record<string, number>).sort((a, b) => b[1] - a[1])} />
        <HBars title="Resources produced" data={Object.entries(c.produced as Record<string, number>).sort((a, b) => b[1] - a[1]).slice(0, 12)} />
        <HBars title="Resources consumed" data={Object.entries(c.consumed as Record<string, number>).sort((a, b) => b[1] - a[1]).slice(0, 12)} />
      </div>
      <div className="box" style={{ marginTop: 16 }}>
        <h2>Totals</h2>
        <div className="grid3">
          {[['Raids', c.raids ?? 0], ['Explosions', c.explosions ?? 0], ['Supply drops', c.supplyDrops ?? 0], ['Conversations', c.conversations], ['Messages', c.messages], ['Trades', c.trades], ['Gifts', c.gifts], ['Agreements', c.agreements], ['Agreements kept', c.agreementsFulfilled], ['Betrayals / broken', c.betrayals], ['Mutual alliances', c.alliances], ['Groups founded', c.groupsFounded], ['Leadership changes', c.leadershipChanges], ['Votes cast', c.votes], ['Medical assists', c.medicalAssists], ['Attacks', c.attacks], ['Kills', c.kills], ['Thefts', c.thefts], ['Structures completed', c.structuresCompleted], ['Actions completed', c.completedActions], ['Actions failed', c.failedActions]].map(([k, v]) => (
            <div key={k as string} className="row" style={{ justifyContent: 'space-between', borderBottom: '1px solid var(--line)', padding: '5px 0' }}><span className="muted">{k}</span><b className="num">{v as number}</b></div>
          ))}
        </div>
      </div>
      <div className="box">
        <h2>Provider health</h2>
        {!Object.keys(d.providers).length && <div className="dim">No language-model requests yet.</div>}
        {Object.entries(d.providers).map(([k, v]: any) => <div key={k} className="provider"><span className="dot" style={{ background: v.status === 'ok' ? 'var(--good)' : 'var(--bad)' }} /><b style={{ width: 280 }}>{k}</b><span>{v.status}</span><span className="dim">{v.lastError ?? ''}</span></div>)}
        <div className="dim" style={{ marginTop: 8, fontSize: 12 }}>Totals: {d.cognition.requests} requests · {d.cognition.inputTokens.toLocaleString()} input tokens ({d.cognition.cacheRead.toLocaleString()} served from cache) · {d.cognition.outputTokens.toLocaleString()} output tokens · ${d.cognition.costUsd.toFixed(4)} recorded · {d.cognition.traditionalDecisions} traditional and {d.cognition.mockDecisions} mock decisions (no cost).</div>
      </div>
    </div>
  );
}
