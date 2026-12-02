import { useEffect, useMemo, useState } from 'react';
import { store } from '../store';
import { api } from '../net';
import type { ExperimentConfig, ModelGroup } from '../../shared/config';
import { ProviderKeys, PhoneAccess, type ProviderInfo } from './Connections';

interface Preset { id: string; title: string; summary: string; config: ExperimentConfig }

const num = (v: string) => (v === '' ? 0 : Number(v));

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <div className="field"><label>{label}</label>{children}{hint && <span className="hint">{hint}</span>}</div>;
}

export function Setup() {
  const [presets, setPresets] = useState<Preset[]>([]);
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [presetId, setPresetId] = useState('standard');
  const [c, setC] = useState<ExperimentConfig | null>(null);
  const [tests, setTests] = useState<Record<string, any>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [prices, setPrices] = useState<Record<string, any>>({});

  useEffect(() => {
    Promise.all([api<Preset[]>('/presets'), api<ProviderInfo[]>('/providers')]).then(([p, prov]) => {
      setPresets(p); setProviders(prov);
      // with no AI connected yet, start on the free offline demo
      const first = prov.some((x) => x.configured) ? 'standard' : 'mock_demo';
      setPresetId(first); setC(p.find((x) => x.id === first)!.config);
    });
  }, []);
  useEffect(() => {
    if (!c) return;
    for (const g of c.groups) if (g.controller === 'llm' && g.provider && g.model) {
      const k = `${g.provider}:${g.model}`;
      if (!prices[k]) api(`/pricing?provider=${g.provider}&model=${encodeURIComponent(g.model)}`).then((p) => setPrices((x) => ({ ...x, [k]: p })));
    }
  }, [c?.groups]);

  const total = c ? c.groups.reduce((s, g) => s + g.count, 0) : 0;
  const set = <K extends keyof ExperimentConfig>(k: K, v: ExperimentConfig[K]) => setC((x) => (x ? { ...x, [k]: v } : x));
  const setGroup = (i: number, patch: Partial<ModelGroup>) => setC((x) => x ? { ...x, groups: x.groups.map((g, j) => (j === i ? { ...g, ...patch } : g)) } : x);

  const estimate = useMemo(() => {
    if (!c) return null;
    let perDay = 0, unknown = false;
    const decisionsPerAgentDay = Math.min(140, (1440 / Math.max(15, c.decisionIntervalMinutes)) * 2 + 1440 / Math.max(10, c.minDecisionGapMinutes) * 0.35);
    for (const g of c.groups) {
      if (g.controller !== 'llm' || !g.count) continue;
      const p = prices[`${g.provider}:${g.model}`];
      if (!p) continue;
      if (!p.known) unknown = true;
      const inputUncached = 2600, inputCached = 4200, output = 700;
      const caching = g.provider === 'anthropic';
      const perCall = ((caching ? inputUncached : inputUncached + inputCached) * p.price.input + (caching ? inputCached * p.price.cacheRead : 0) + output * p.price.output) / 1e6;
      perDay += g.count * decisionsPerAgentDay * perCall + (c.reflection && g.memory === 'full' ? g.count * 0.004 : 0);
    }
    return { perDay, decisionsPerAgentDay, unknown };
  }, [c, prices]);

  const test = async (provider: string, model: string) => {
    const k = `${provider}:${model}`;
    setTests((t) => ({ ...t, [k]: { pending: true } }));
    try { const r = await api('/providers/test', { body: { provider, model } }); setTests((t) => ({ ...t, [k]: r })); }
    catch (e: any) { setTests((t) => ({ ...t, [k]: { ok: false, error: e.message } })); }
  };

  const start = async () => {
    if (!c) return;
    setBusy(true); setError(null);
    try {
      await api('/experiments', { body: c });
      store.set({ view: 'observe', selected: null });
    } catch (e: any) { setError(e.message); }
    setBusy(false);
  };

  if (!c) return <div className="loading">Loading…</div>;
  const usesLLM = c.groups.some((g) => g.controller === 'llm' && g.count > 0);
  const unconfigured = c.groups.filter((g) => g.controller === 'llm' && g.count > 0 && !providers.find((p) => p.id === g.provider)?.configured);

  return (
    <div className="page">
      <h1>New experiment</h1>
      <p className="lede">Configure the world and the minds that will live in it, then press Begin. Nobody is told to build a civilization. The world provides mechanics, and the agents decide what to do with them.</p>

      <div className="box">
        <h2>1 · Connect an AI {providers.some((p) => p.configured) ? <span className="badge llm" style={{ marginLeft: 6 }}>ready</span> : <span className="badge" style={{ marginLeft: 6 }}>optional for the offline demo</span>}</h2>
        <ProviderKeys providers={providers} onChange={setProviders} />
      </div>

      <div className="box">
        <h2>2 · Choose a preset</h2>
        <div className="cards">
          {presets.map((p) => (
            <div key={p.id} className={`card click ${presetId === p.id ? 'on' : ''}`} onClick={() => { setPresetId(p.id); setC({ ...p.config }); }}>
              <h3>{p.title}</h3><p>{p.summary}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="box">
        <h2>3 · Minds — {total} agent{total === 1 ? '' : 's'} {total > 100 && <span className="neg">(maximum 100)</span>}</h2>
        <div className="group-row head"><span>Group label</span><span>Agents</span><span>Controller</span><span>Provider</span><span>Model</span><span>Memory</span><span>Effort</span><span /></div>
        {c.groups.map((g, i) => {
          const prov = providers.find((p) => p.id === g.provider);
          const tk = `${g.provider}:${g.model}`;
          const tr = tests[tk];
          return (
            <div key={i}>
              <div className="group-row">
                <input className="input" value={g.label} onChange={(e) => setGroup(i, { label: e.target.value })} />
                <input className="input" type="number" min={0} max={100} value={g.count} onChange={(e) => setGroup(i, { count: Math.max(0, Math.min(100, num(e.target.value))) })} />
                <select className="input" value={g.controller} onChange={(e) => setGroup(i, { controller: e.target.value as any, provider: e.target.value === 'llm' ? g.provider ?? 'anthropic' : undefined, model: e.target.value === 'llm' ? g.model ?? 'claude-opus-5-5' : undefined })}>
                  <option value="llm">Language model</option><option value="traditional">Traditional AI</option><option value="mock">Mock (testing)</option>
                </select>
                <select className="input" disabled={g.controller !== 'llm'} value={g.provider ?? ''} onChange={(e) => { const p = providers.find((x) => x.id === e.target.value); setGroup(i, { provider: e.target.value as any, model: p?.models[0] }); }}>
                  {providers.map((p) => <option key={p.id} value={p.id}>{p.label}{p.configured ? '' : ' (no key)'}</option>)}
                </select>
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  <input className="input" disabled={g.controller !== 'llm'} list={`models-${i}`} value={g.model ?? ''} onChange={(e) => setGroup(i, { model: e.target.value })} />
                  <datalist id={`models-${i}`}>{prov?.models.map((m) => <option key={m} value={m} />)}</datalist>
                  {g.controller === 'llm' && <button className="btn sm" disabled={!prov?.configured || tr?.pending} onClick={() => test(g.provider!, g.model!)}>{tr?.pending ? '…' : 'Test'}</button>}
                </div>
                <select className="input" value={g.memory} onChange={(e) => setGroup(i, { memory: e.target.value as any })}><option value="full">Full + reflection</option><option value="short">One day</option><option value="none">None</option></select>
                <select className="input" disabled={g.controller !== 'llm'} value={g.effort} onChange={(e) => setGroup(i, { effort: e.target.value as any })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select>
                <button className="btn sm ghost" disabled={c.groups.length === 1} onClick={() => setC({ ...c, groups: c.groups.filter((_, j) => j !== i) })}>✕</button>
              </div>
              {tr && !tr.pending && <div className={`note ${tr.ok ? '' : 'bad'}`} style={{ marginBottom: 8 }}>{tr.ok ? `✓ ${g.provider} responded in ${tr.latencyMs} ms (served by ${tr.servedModel}). ${tr.priceKnown ? '' : 'Price for this model is not in config/pricing.json — cost estimates will use the default rate.'}` : `✗ ${tr.error}`}</div>}
            </div>
          );
        })}
        <div className="row">
          <button className="btn sm" disabled={c.groups.length >= 8} onClick={() => setC({ ...c, groups: [...c.groups, { id: `g${Date.now() % 100000}`, label: 'New group', count: 0, controller: 'llm', provider: 'anthropic', model: 'claude-opus-5-5', memory: 'full', effort: 'low' }] })}>＋ Add group</button>
          <span className="dim" style={{ fontSize: 12 }}>Groups are interleaved across spawn points so no model gains a geographic advantage.</span>
        </div>
        {unconfigured.length > 0 && <div className="note bad" style={{ marginTop: 10 }}>{unconfigured.map((g) => g.label).join(', ')} use{unconfigured.length === 1 ? 's' : ''} a provider that is not connected yet (paste its key in step 1). Those agents will not be able to think. Depending on “When the AI is unavailable” the experiment will pause, wait, or switch them to the labelled traditional-AI fallback.</div>}
      </div>

      <div className="grid2">
        <div className="box">
          <h2>World</h2>
          <div className="grid2">
            <Field label="Experiment name"><input className="input" value={c.name} onChange={(e) => set('name', e.target.value)} /></Field>
            <Field label="World seed" hint="Same seed + settings = same world and starting conditions."><div className="row" style={{ flexWrap: 'nowrap' }}><input className="input" value={c.seed} onChange={(e) => set('seed', e.target.value)} /><button className="btn sm" onClick={() => set('seed', 'seed-' + Math.floor(Math.random() * 1e6))}>🎲</button></div></Field>
            <Field label="Map size"><select className="input" value={c.mapSize} onChange={(e) => set('mapSize', e.target.value as any)}><option value="small">Small (128×96)</option><option value="medium">Medium (192×144)</option><option value="large">Large (256×192)</option></select></Field>
            <Field label="Spawning"><select className="input" value={c.spawn} onChange={(e) => set('spawn', e.target.value as any)}><option value="scattered">Scattered (fair access to water and food)</option><option value="clustered">A few clusters</option><option value="coast">Along the coast</option><option value="center">Near the centre</option></select></Field>
            <Field label={`Resource abundance ×${c.resourceAbundance}`}><input type="range" min={0.2} max={3} step={0.05} value={c.resourceAbundance} onChange={(e) => set('resourceAbundance', Number(e.target.value))} /></Field>
            <Field label={`Resource regeneration ×${c.regeneration}`}><input type="range" min={0} max={3} step={0.05} value={c.regeneration} onChange={(e) => set('regeneration', Number(e.target.value))} /></Field>
            <Field label="Environmental difficulty"><select className="input" value={c.difficulty} onChange={(e) => set('difficulty', e.target.value as any)}><option value="gentle">Gentle</option><option value="normal">Normal</option><option value="harsh">Harsh</option></select></Field>
            <Field label="Starting equipment"><select className="input" value={c.startingEquipment} onChange={(e) => set('startingEquipment', e.target.value as any)}><option value="none">None</option><option value="basic">Basic (a little food, a bandage)</option><option value="random">Random kit</option></select></Field>
            <Field label={`Combat lethality ×${c.combatLethality}`}><input type="range" min={0.25} max={3} step={0.05} value={c.combatLethality} onChange={(e) => set('combatLethality', Number(e.target.value))} /></Field>
            <Field label="Personality distribution"><select className="input" value={c.personality} onChange={(e) => set('personality', e.target.value as any)}><option value="random">Diverse (random)</option><option value="moderate">Moderate variation</option><option value="identical">Identical for everyone</option></select></Field>
            <Field label="Wildlife"><select className="input" value={c.wildlife ? 'y' : 'n'} onChange={(e) => set('wildlife', e.target.value === 'y')}><option value="y">Animals (including wolves)</option><option value="n">No animals</option></select></Field>
            <Field label="Seasons" hint="Spring, summer, autumn, winter. Winter stops plant growth and makes nights deadly."><div className="row" style={{ flexWrap: 'nowrap' }}><select className="input" value={c.seasons ? 'y' : 'n'} onChange={(e) => set('seasons', e.target.value === 'y')}><option value="n">Off</option><option value="y">On</option></select>{c.seasons && <input className="input" style={{ width: 90 }} type="number" min={1} value={c.seasonLengthDays} onChange={(e) => set('seasonLengthDays', Math.max(1, num(e.target.value)))} title="Days per season" />}</div></Field>
            <Field label="Monuments" hint="Walled compounds (scrapyards, radio stations, military outposts) with crates that refill, recyclers and guard turrets. They give people a reason to travel, progress and fight."><select className="input" value={c.monuments === false ? 'n' : 'y'} onChange={(e) => set('monuments', e.target.value === 'y')}><option value="y">On</option><option value="n">Off</option></select></Field>
            <Field label="Supply drops" hint="Crates of valuable gear dropped from a plane, marked by red smoke."><select className="input" value={c.supplyDrops} onChange={(e) => set('supplyDrops', e.target.value as any)}><option value="off">Off</option><option value="rare">Rare (every 1.5–3 days)</option><option value="frequent">Frequent (every 0.5–1.2 days)</option></select></Field>
            <Field label="Shrinking safe zone"><select className="input" value={c.shrinkingZone ? 'y' : 'n'} onChange={(e) => set('shrinkingZone', e.target.value === 'y')}><option value="n">Off</option><option value="y">On from day 1 (battle royale)</option></select></Field>
            <Field label="Endgame" hint="Normal play first; then a safe zone (announced a day ahead) closes in until one person or one group is left. Gives any world a finale.">
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <select className="input" value={c.endgame ? 'y' : 'n'} onChange={(e) => set('endgame', e.target.value === 'y')}><option value="n">Off (open-ended)</option><option value="y">On</option></select>
                {c.endgame && <><input className="input" style={{ width: 70 }} type="number" min={0.25} step={0.5} value={c.endgameStartDay} onChange={(e) => set('endgameStartDay', Math.max(0.25, num(e.target.value)))} title="Day the zone starts closing" aria-label="Start day" /><input className="input" style={{ width: 70 }} type="number" min={0.25} step={0.5} value={c.endgameDays} onChange={(e) => set('endgameDays', Math.max(0.25, num(e.target.value)))} title="Days it takes to close" aria-label="Days to close" /></>}
              </div>
              {c.endgame && <div className="dim" style={{ fontSize: 11.5 }}>Starts on day {c.endgameStartDay}, closes over {c.endgameDays} day(s).</div>}
            </Field>
          </div>
        </div>
        <div className="box">
          <h2>Time, cognition & budget</h2>
          <div className="grid2">
            <Field label="Time mode" hint="Fair: the clock waits whenever an idle agent is awaiting its decision, so slow models are not disadvantaged. Real-time: the world never waits."><select className="input" value={c.timeMode} onChange={(e) => set('timeMode', e.target.value as any)}><option value="fair">Fair time (lockstep)</option><option value="realtime">Real time</option></select></Field>
            <Field label="Day length at 1× (seconds)"><input className="input" type="number" value={c.dayLengthSeconds} onChange={(e) => set('dayLengthSeconds', num(e.target.value))} /></Field>
            <Field label="Max minutes between decisions" hint="In-world minutes. Agents also decide when tasks finish or something happens."><input className="input" type="number" value={c.decisionIntervalMinutes} onChange={(e) => set('decisionIntervalMinutes', num(e.target.value))} /></Field>
            <Field label="Min minutes between decisions" hint="Except urgent events (attacks, being spoken to)."><input className="input" type="number" value={c.minDecisionGapMinutes} onChange={(e) => set('minDecisionGapMinutes', num(e.target.value))} /></Field>
            <Field label="Hearing range (tiles)"><input className="input" type="number" value={c.communicationRange} onChange={(e) => set('communicationRange', num(e.target.value))} /></Field>
            <Field label="Memories per decision"><input className="input" type="number" value={c.memoryCapacity} onChange={(e) => set('memoryCapacity', num(e.target.value))} /></Field>
            <Field label="Nightly reflection"><select className="input" value={c.reflection ? 'y' : 'n'} onChange={(e) => set('reflection', e.target.value === 'y')}><option value="y">On (full-memory LLM agents)</option><option value="n">Off</option></select></Field>
            <Field label="Concurrent requests"><input className="input" type="number" value={c.concurrency} onChange={(e) => set('concurrency', num(e.target.value))} /></Field>
            <Field label="Requests / minute / model"><input className="input" type="number" value={c.requestsPerMinute} onChange={(e) => set('requestsPerMinute', num(e.target.value))} /></Field>
            <Field label="Max output tokens"><input className="input" type="number" value={c.maxOutputTokens} onChange={(e) => set('maxOutputTokens', num(e.target.value))} /></Field>
            <Field label="Request timeout (s)"><input className="input" type="number" value={c.requestTimeoutSec} onChange={(e) => set('requestTimeoutSec', num(e.target.value))} /></Field>
            <Field label="Hard spending limit (USD)" hint="Requests reserve their worst-case cost before sending, so concurrent requests cannot exceed it."><input className="input" type="number" step="0.5" value={c.budgetUsd} onChange={(e) => set('budgetUsd', num(e.target.value))} /></Field>
            <Field label="When the AI is unavailable" hint="Fallback decisions are clearly labelled and never counted as language-model decisions."><select className="input" value={c.onUnavailable} onChange={(e) => set('onUnavailable', e.target.value as any)}><option value="pause">Pause the experiment</option><option value="wait">Let affected agents wait</option><option value="fallback_traditional">Use traditional-AI fallback (labelled)</option></select></Field>
            <Field label="Maximum duration (days, 0 = none)"><input className="input" type="number" value={c.maxDays} onChange={(e) => set('maxDays', num(e.target.value))} /></Field>
            <Field label="Victory condition"><select className="input" value={c.victory} onChange={(e) => set('victory', e.target.value as any)}><option value="none">None (run until stopped)</option><option value="last_individual">Last survivor</option><option value="last_group">Last group standing</option></select></Field>
            <Field label="Autosave every (in-world minutes)"><input className="input" type="number" value={c.autosaveMinutes} onChange={(e) => set('autosaveMinutes', num(e.target.value))} /></Field>
            <Field label="Store prompts for auditing"><select className="input" value={c.storePrompts ? 'y' : 'n'} onChange={(e) => set('storePrompts', e.target.value === 'y')}><option value="y">Yes (compressed)</option><option value="n">No</option></select></Field>
            <Field label="Sandbox (observer interventions)"><select className="input" value={c.sandbox ? 'y' : 'n'} onChange={(e) => set('sandbox', e.target.value === 'y')}><option value="n">Off — autonomous</option><option value="y">On — interventions allowed and recorded</option></select></Field>
          </div>
        </div>
      </div>

      {usesLLM && estimate && (
        <div className="note warn" style={{ marginBottom: 16 }}>
          Rough cost guide: about <b>${estimate.perDay.toFixed(2)}</b> per in-world day (~{Math.round(estimate.decisionsPerAgentDay)} decisions per agent per day, ~7k prompt tokens each, cached system prompt where supported). Actual spend depends on how eventful the world becomes. Your hard limit is <b>${c.budgetUsd.toFixed(2)}</b>, enough for very roughly {estimate.perDay > 0 ? (c.budgetUsd / estimate.perDay).toFixed(1) : '∞'} days.{estimate.unknown ? ' Some model prices are unknown, so the default rate is used.' : ''} Recorded costs use actual token usage and the rates in config/pricing.json. Your provider's invoice is the authoritative figure. Start with a short controlled run (for example 10 agents, 1 day) before a long one.
        </div>
      )}
      <PhoneAccess />
      {error && <div className="note bad" style={{ marginBottom: 12 }}>{error}</div>}
      <div className="row"><button className="btn primary" style={{ padding: '10px 22px', fontSize: 15 }} disabled={busy || total < 1 || total > 100} onClick={start}>{busy ? 'Generating world…' : `Begin experiment with ${total} agent${total === 1 ? '' : 's'}`}</button></div>
    </div>
  );
}
