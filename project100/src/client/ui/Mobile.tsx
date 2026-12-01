import { useEffect, useRef, useState } from 'react';
import { store, useStore, type View } from '../store';
import { control } from '../net';
import { PhaserView } from './PhaserView';
import { AgentList, controllerBadge } from './AgentList';
import { Inspector } from './Inspector';
import { ViewMenuButton } from './ViewSettings';
import { EventFeed } from './EventFeed';
import { WorldPanel } from './WorldPanel';
import { OverlayPanel, ReplayBar } from './WorldWidgets';
import { portraitUrl, itemIconUrl } from './portrait';
import { ITEMS } from '../../shared/catalog';
import { setSound, soundOn } from '../audio';
import { KillFeed } from './Broadcast';

const SPEEDS = [0.25, 0.5, 1, 2, 4, 8, 16, 32];

/** Compact top bar for phones: time, population, pause/speed, and a menu for everything else. */
export function MobileTopBar() {
  const stats = useStore((s) => s.stats);
  const view = useStore((s) => s.view);
  const exp = useStore((s) => s.experimentId);
  const connected = useStore((s) => s.connected);
  const [menu, setMenu] = useState(false);
  const [sound, setSnd] = useState(soundOn);
  const director = useStore((s) => s.director);
  const go = (v: View) => { store.set({ view: v }); setMenu(false); };
  return (
    <div className="topbar m-top">
      <div className="brand">P100</div>
      {stats && exp ? (
        <>
          <div className="m-clock">
            <div className="clock">{stats.timeLabel.replace('Day ', 'D')}</div>
            <div className="dim" style={{ fontSize: 11 }}>{stats.alive} alive · {stats.dead} dead · {stats.factions} groups{stats.zone ? (stats.zone.active === false ? ` · zone in ${Math.round((stats.zone.startsIn ?? 0) / 60)}h` : ` · zone ${Math.round(stats.zone.r)}`) : ''}{stats.api.requests > 0 ? ` · $${stats.api.costUsd.toFixed(2)}` : ''}</div>
          </div>
          <span className="spacer" />
          <button className={`btn ${stats.running ? '' : 'primary'}`} disabled={!!stats.ended} onClick={() => control(stats.running ? 'pause' : 'resume')}>{stats.running ? '❚❚' : '▶'}</button>
          <select className="input m-speed" value={stats.speed} onChange={(e) => control('speed', Number(e.target.value))}>{SPEEDS.map((sp) => <option key={sp} value={sp}>{sp}×</option>)}</select>
        </>
      ) : <span className="spacer" />}
      {!connected && <span className="dot" style={{ background: 'var(--bad)' }} title="Disconnected" />}
      <button className="btn" onClick={() => setMenu(!menu)} aria-label="Menu">☰</button>
      {menu && (
        <div className="m-menu" onClick={() => setMenu(false)}>
          <div className="m-menu-panel" onClick={(e) => e.stopPropagation()}>
            {exp && <button className={`btn ${view === 'observe' ? 'active' : ''}`} onClick={() => go('observe')}>🗺 World</button>}
            {exp && <button className={`btn ${view === 'history' ? 'active' : ''}`} onClick={() => go('history')}>📜 History</button>}
            {exp && <button className={`btn ${view === 'analytics' ? 'active' : ''}`} onClick={() => go('analytics')}>📊 Analytics</button>}
            <button className={`btn ${view === 'experiments' ? 'active' : ''}`} onClick={() => go('experiments')}>🗂 Experiments</button>
            <button className={`btn ${view === 'setup' ? 'active' : ''}`} onClick={() => go('setup')}>＋ New experiment</button>
            {exp && <button className="btn" onClick={() => { void control('save'); setMenu(false); }}>💾 Save snapshot</button>}
            <button className={`btn ${director ? 'active' : ''}`} onClick={() => { store.set({ director: !director }); setMenu(false); }}>🎬 Auto-director {director ? 'on' : 'off'}</button>
            {exp && stats && <button className="btn" onClick={() => { void control('time_mode', stats.timeMode === 'fair' ? 'realtime' : 'fair'); setMenu(false); }}>⏱ Time: {stats.timeMode === 'fair' ? 'Fair (waits for thinking) → switch to Real time' : 'Real time (smooth) → switch to Fair'}</button>}
            <button className="btn" onClick={() => { setSound(!sound); setSnd(!sound); }}>{sound ? '🔊 Sound on' : '🔈 Sound off'}</button>
            <div className="row" style={{ alignItems: 'center' }}><ViewMenuButton /><span className="dim">Text size, contrast, colours, motion</span></div>
          </div>
        </div>
      )}
    </div>
  );
}

type Sheet = null | 'people' | 'events' | 'talk' | 'groups' | 'layers' | 'agent';

/** Phone layout of the observer: full-screen world, bottom tabs, slide-up sheets. */
export function MobileObserve() {
  const selected = useStore((s) => s.selected);
  const summary = useStore((s) => (s.selected ? s.agentMap.get(s.selected) : undefined));
  const sf = useStore((s) => (s.selected ? s.frame?.agents.find((x) => x.id === s.selected) : undefined));
  const gear = [sf?.w, sf?.ar, sf?.hd].filter(Boolean) as string[];
  const follow = useStore((s) => s.follow);
  const stats = useStore((s) => s.stats);
  const world = useStore((s) => s.world);
  const replay = useStore((s) => s.replay);
  const [sheet, setSheet] = useState<Sheet>(null);
  const prevSel = useRef(selected);
  // picking someone from a list returns to the map with them selected and followed
  useEffect(() => {
    if (selected && selected !== prevSel.current && (sheet === 'people' || sheet === 'events' || sheet === 'groups')) { setSheet(null); store.set({ follow: true }); }
    if (!selected && sheet === 'agent') setSheet(null);
    prevSel.current = selected;
  }, [selected]);
  const tab = (id: Exclude<Sheet, null | 'agent'>, icon: string, label: string) => (
    <button className={`m-tab ${sheet === id ? 'on' : ''}`} onClick={() => setSheet(sheet === id ? null : id)}><span>{icon}</span>{label}</button>
  );
  return (
    <div className="m-observe">
      <div className="world m-world">
        <PhaserView />
        {!world && <div className="loading" style={{ position: 'absolute', inset: 0 }}>Generating world…</div>}
        {stats?.pausedReason && <div className="banner m-banner">{stats.pausedReason}</div>}
        {!stats?.pausedReason && stats && !stats.running && !stats.ended && !replay?.active && <div className="banner info m-banner">Paused — tap ▶ to run</div>}
        <ReplayBar />
        <KillFeed />
        {summary && sheet !== 'agent' && (
          <div className="m-card" onClick={() => setSheet('agent')}>
            <img src={portraitUrl(summary.appearance, 44)} alt="" />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}><b>{summary.name}</b>{controllerBadge(summary)}{summary.isLeader && '👑'}</div>
              <div className="dim m-ellipsis">{summary.action}</div>
              {summary.thought && <div className="m-ellipsis" style={{ fontStyle: 'italic', color: '#ddd8ff', fontSize: 12 }}>“{summary.thought}”</div>}
              <div className="m-vitals" aria-label={`Health ${summary.health}, food ${summary.satiety}, water ${summary.hydration}, energy ${summary.energy}`}>
                {([['❤', summary.health], ['🍖', summary.satiety], ['💧', summary.hydration], ['⚡', summary.energy]] as const).map(([ic, v]) => (
                  <span key={ic}><span aria-hidden>{ic}</span><em className="trk"><i style={{ width: `${v}%`, background: v < 25 ? 'var(--vital-low, var(--bad))' : v < 50 ? 'var(--vital-mid, var(--warn))' : 'var(--vital-ok, var(--good))' }} /></em></span>
                ))}
              </div>
              {gear.length > 0 && <div className="m-gear">{gear.map((g) => <img key={g} src={itemIconUrl(g)} alt={ITEMS[g]?.name ?? g} />)}<span className="dim">Tap for inventory &amp; stats</span></div>}
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              <button className="btn sm" aria-label="Details" onClick={(e) => { e.stopPropagation(); setSheet('agent'); }}>ⓘ</button>
              <button className={`btn sm ${follow ? 'active' : ''}`} aria-label={follow ? 'Stop following' : 'Follow'} onClick={(e) => { e.stopPropagation(); store.set({ follow: !follow }); }}>{follow ? '◉' : '○'}</button>
              <button className="btn sm" aria-label="Deselect" onClick={(e) => { e.stopPropagation(); store.set({ selected: null, follow: false }); }}>✕</button>
            </div>
          </div>
        )}
      </div>
      {sheet && (
        <div className="m-sheet">
          <div className="m-sheet-head">
            <span className="m-grip" />
            <button className="btn sm ghost" onClick={() => setSheet(null)}>Close ✕</button>
          </div>
          <div className="m-sheet-body">
            {sheet === 'people' && <AgentList />}
            {sheet === 'events' && <EventFeed fill />}
            {sheet === 'talk' && <EventFeed fill initialTab="talk" />}
            {sheet === 'groups' && <WorldPanel />}
            {sheet === 'layers' && <div className="m-layers"><OverlayPanel /><div className="dim" style={{ padding: 12, fontSize: 12 }}>Drag with one finger to pan, pinch to zoom, tap a survivor to select them.</div></div>}
            {sheet === 'agent' && selected && <Inspector id={selected} />}
          </div>
        </div>
      )}
      <nav className="m-tabs">
        <button className={`m-tab ${!sheet ? 'on' : ''}`} onClick={() => setSheet(null)}><span>🗺</span>Map</button>
        {tab('people', '👥', 'People')}
        {tab('talk', '💬', 'Talk')}
        {tab('events', '📜', 'Events')}
        {tab('groups', '⚑', 'Groups')}
        {tab('layers', '◫', 'Layers')}
      </nav>
    </div>
  );
}
