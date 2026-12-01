import { useState } from 'react';
import { store, useStore } from './store';
import { control } from './net';
import { PhaserView } from './ui/PhaserView';
import { AgentList } from './ui/AgentList';
import { Inspector } from './ui/Inspector';
import { EventFeed } from './ui/EventFeed';
import { Setup } from './ui/Setup';
import { Experiments } from './ui/Experiments';
import { History } from './ui/History';
import { Analytics } from './ui/Analytics';
import { WorldPanel } from './ui/WorldPanel';
import { OverlayPanel, Minimap, ReplayBar } from './ui/WorldWidgets';
import { setSound, soundOn } from './audio';
import { useIsMobile } from './ui/useMobile';
import { KillFeed, useDirector } from './ui/Broadcast';
import { HoverCard } from './ui/HoverCard';
import { ViewMenuButton, Shortcuts, useViewerKeys } from './ui/ViewSettings';
import { MobileObserve, MobileTopBar } from './ui/Mobile';

const SPEEDS = [0.25, 0.5, 1, 2, 4, 8, 16, 32];

function fmtMins(m: number) { const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m`; }
export function zoneChip(z: { r: number; active?: boolean; startsIn?: number; endsIn?: number; finalR?: number } | null | undefined) {
  if (!z) return null;
  if (z.active === false) return <span className="chip" title="Endgame: when the safe zone starts closing">⭕ Zone in <b>{fmtMins(z.startsIn ?? 0)}</b></span>;
  return <span className="chip bad" title="The safe zone is closing: anyone outside is hurt">⭕ Zone <b>{Math.round(z.r)}</b> tiles{z.endsIn ? ` · final in ${fmtMins(z.endsIn)}` : ' · final'}</span>;
}

function TopBar() {
  const stats = useStore((s) => s.stats);
  const view = useStore((s) => s.view);
  const connected = useStore((s) => s.connected);
  const exp = useStore((s) => s.experimentId);
  const config = useStore((s) => s.config);
  const [toast, setToast] = useState<string | null>(null);
  const [sound, setSoundState] = useState(soundOn);
  const api = stats?.api;
  const say = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3500); };
  const nav = (v: typeof view) => store.set({ view: v });
  const hasLLM = config?.groups.some((g) => g.controller === 'llm' && g.count > 0);
  const weatherIcon: Record<string, string> = { clear: '☀', cloudy: '☁', rain: '🌧', storm: '⛈', fog: '🌫' };
  return (
    <div className="topbar">
      <div className="brand">PROJECT 100 <small>{config ? config.name : 'autonomous civilization experiment'}</small></div>
      {stats && exp && (
        <>
          <div className="clock" title="In-world time">{stats.darkness > 0.5 ? '☾' : weatherIcon[stats.weather] ?? '☀'} {stats.timeLabel}</div>
          <div className="chips">
            <span className="chip good" title="Living agents">Alive <b>{stats.alive}</b></span>
            <span className="chip bad" title="Permanent deaths">Dead <b>{stats.dead}</b></span>
            <span className="chip info" title="Organisations founded by agents">Factions <b>{stats.factions}</b></span>
            <span className="chip" title="Clusters of shelters and facilities">Settlements <b>{stats.settlements}</b></span>
            {zoneChip(stats.zone)}
            {hasLLM && api && (
              <span className={`chip ${api.status === 'provider down' || api.status === 'budget reached' ? 'bad' : api.status === 'degraded' ? 'warn' : 'good'}`} title={`Requests ${api.requests} · in flight ${api.inFlight} · queued ${api.queued} · failures ${api.failures} · invalid ${api.invalid} · tokens ${api.inputTokens.toLocaleString()} in / ${api.outputTokens.toLocaleString()} out · avg latency ${(api.avgLatencyMs / 1000).toFixed(1)}s · reserved $${api.reservedUsd.toFixed(3)}`}>
                <span className="dot" style={{ background: api.status === 'active' ? 'var(--good)' : api.status === 'idle' ? 'var(--dim)' : 'var(--bad)' }} />
                AI <b>{api.status}</b> · {api.inFlight} in flight · <b>${api.costUsd.toFixed(2)}</b> / ${api.budgetUsd.toFixed(0)}
              </span>
            )}
            {stats.timeMode === 'fair' && stats.blockedOnCognition > 0 && <button className="chip think" title="Fair time: the world clock waits while agents are thinking, which can make the world stop and start. Click to switch to real time (the world never waits)." onClick={() => control('time_mode', 'realtime')}>⏳ waiting on <b>{stats.blockedOnCognition}</b> mind{stats.blockedOnCognition > 1 ? 's' : ''} · go real-time</button>}
            {stats.timeMode === 'realtime' && <button className="chip" title="Real time: the world never waits for thinking agents. Click for fair time (the clock waits, so slow models are not disadvantaged)." onClick={() => control('time_mode', 'fair')}>⏱ real time</button>}
            {stats.interventions > 0 && <span className="chip warn" title="Observer interventions recorded in history">Interventions <b>{stats.interventions}</b></span>}
          </div>
          <div className="controls">
            <button className={`btn ${stats.running ? '' : 'primary'}`} disabled={!!stats.ended} onClick={() => control(stats.running ? 'pause' : 'resume')}>{stats.running ? '❚❚ Pause' : '▶ Resume'}</button>
            <div className="seg" title="Simulation speed">
              {SPEEDS.map((sp) => <button key={sp} className={stats.speed === sp ? 'on' : ''} onClick={() => control('speed', sp)}>{sp < 1 ? `${sp}` : sp}×</button>)}
            </div>
            <DirectorButton />
            <button className={`btn ${sound ? 'active' : ''}`} title="Synthesised ambience and event cues" aria-label={sound ? 'Sound on' : 'Sound off'} onClick={() => { setSound(!sound); setSoundState(!sound); }}>{sound ? '🔊' : '🔈'}</button>
            <ViewMenuButton />
            <button className="btn" title="Save a named snapshot" onClick={async () => { const r = await control('save'); say(`Saved snapshot #${(r as any).snapshotId}`); }}>💾</button>
          </div>
        </>
      )}
      {!exp && <div className="spacer" />}
      <div className="nav">
        {exp && <button className={`btn ghost ${view === 'observe' ? 'active' : ''}`} onClick={() => nav('observe')}>World</button>}
        {exp && <button className={`btn ghost ${view === 'history' ? 'active' : ''}`} onClick={() => nav('history')}>History</button>}
        {exp && <button className={`btn ghost ${view === 'analytics' ? 'active' : ''}`} onClick={() => nav('analytics')}>Analytics</button>}
        <button className={`btn ghost ${view === 'experiments' ? 'active' : ''}`} onClick={() => nav('experiments')}>Experiments</button>
        <button className={`btn ${view === 'setup' ? 'active' : ''}`} onClick={() => nav('setup')}>＋ New</button>
      </div>
      {!connected && <span className="chip bad">Disconnected — retrying…</span>}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function DirectorButton() {
  const on = useStore((s) => s.director);
  return <button className={`btn ${on ? 'active' : ''}`} title="Auto-director: the camera cuts to the most interesting action" onClick={() => store.set({ director: !on })}>🎬{on ? ' Director' : ''}</button>;
}

function Observe() {
  const selected = useStore((s) => s.selected);
  const stats = useStore((s) => s.stats);
  const replay = useStore((s) => s.replay);
  const world = useStore((s) => s.world);
  return (
    <div className={`observe ${selected ? '' : 'no-inspector'}`}>
      <div className="sidebar"><AgentList /></div>
      <div className="center">
        <div className="world">
          <PhaserView />
          {!world && <div className="loading" style={{ position: 'absolute', inset: 0 }}>Generating world…</div>}
          {stats?.pausedReason && <div className="banner">{stats.pausedReason}{stats.pausedReason.includes('Paused automatically') && <> &nbsp;<button className="btn sm" onClick={() => control('retry_providers')}>Retry provider</button> <button className="btn sm" onClick={() => control('fallback', true)}>Enable traditional-AI fallback</button></>}</div>}
          {!stats?.pausedReason && stats && !stats.running && !stats.ended && !replay?.active && <div className="banner info">Paused — press ▶ Resume to let the world run.</div>}
          <div className="floating world-hint">Drag to pan · scroll to zoom · hover or click a survivor · double-click to follow · <span className="kbd">,</span> <span className="kbd">.</span> cycle survivors · <span className="kbd">?</span> shortcuts</div>
          <KillFeed />
          <HoverCard />
          <OverlayPanel />
          <Minimap />
          <ReplayBar />
        </div>
        <EventFeed />
      </div>
      <div className="rightbar">{selected ? <Inspector id={selected} /> : <WorldPanel />}</div>
    </div>
  );
}

export function App() {
  const view = useStore((s) => s.view);
  const exp = useStore((s) => s.experimentId);
  const mobile = useIsMobile();
  useDirector();
  useViewerKeys();
  return (
    <div className={`app ${mobile ? 'mobile' : ''}`}>
      <Shortcuts />
      {mobile ? <MobileTopBar /> : <TopBar />}
      {view === 'observe' && exp && (mobile ? <MobileObserve /> : <Observe />)}
      {view === 'observe' && !exp && <div className="loading">Connecting to the simulation server…</div>}
      {view === 'setup' && <Setup />}
      {view === 'experiments' && <Experiments />}
      {view === 'history' && <History />}
      {view === 'analytics' && <Analytics />}
    </div>
  );
}
