import { useEffect, useRef, useState } from 'react';
import { OVERLAYS, store, useStore, type Overlay } from '../store';
import { cameraView } from '../game/WorldScene';
import { api } from '../net';
import { T } from '../../shared/catalog';
import type { AgentFrame } from '../../shared/protocol';

const LABELS: Record<Overlay, string> = {
  territory: 'Territory', population: 'Population', resources: 'Resources', settlements: 'Settlements & places', combat: 'Combat', trade: 'Trade routes',
  destinations: 'Destinations', deaths: 'Recent deaths', construction: 'Construction', danger: 'Danger', perception: 'Agent perception', labels: 'Name labels', health: 'Health bars',
};

export function OverlayPanel() {
  const overlays = useStore((s) => s.overlays);
  const showThoughts = useStore((s) => s.showThoughts);
  const toggle = (o: Overlay) => { const n = new Set(overlays); if (n.has(o)) n.delete(o); else n.add(o); store.set({ overlays: n }); };
  return (
    <div className="floating overlays">
      {OVERLAYS.map((o) => <button key={o} className={`filter ${overlays.has(o) ? 'on' : ''}`} onClick={() => toggle(o)}>{LABELS[o]}</button>)}
      <button className={`filter ${showThoughts ? 'on' : ''}`} title="Show every agent's latest thought bubble (normally only the selected agent's)" onClick={() => store.set({ showThoughts: !showThoughts })}>All thoughts</button>
    </div>
  );
}

const TERRAIN_RGB: Record<number, [number, number, number]> = {
  [T.DEEP_WATER]: [22, 46, 78], [T.WATER]: [40, 86, 140], [T.SHALLOW]: [70, 130, 170], [T.SAND]: [205, 186, 132], [T.GRASS]: [86, 140, 70], [T.FOREST]: [46, 96, 52],
  [T.DIRT]: [130, 104, 70], [T.ROCK]: [120, 120, 112], [T.MOUNTAIN]: [70, 66, 66], [T.ROAD]: [150, 132, 100], [T.FLOOR]: [110, 92, 80], [T.FARMLAND]: [140, 110, 60], [T.BRIDGE]: [150, 110, 70], [T.RUIN_WALL]: [60, 54, 52],
};

export function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null);
  const world = useStore((s) => s.world);
  const terrain = useStore((s) => s.terrain);
  const [base, setBase] = useState<ImageData | null>(null);
  const scale = world ? Math.min(220 / world.width, 160 / world.height) : 1;
  useEffect(() => {
    if (!world || !terrain) return;
    const img = new ImageData(world.width, world.height);
    for (let i = 0; i < terrain.length; i++) { const c = TERRAIN_RGB[terrain[i]] ?? [0, 0, 0]; img.data.set([...c, 255], i * 4); }
    setBase(img);
  }, [world, terrain]);
  useEffect(() => {
    if (!world || !base) return;
    const cv = ref.current!;
    const off = document.createElement('canvas'); off.width = world.width; off.height = world.height;
    off.getContext('2d')!.putImageData(base, 0, 0);
    let raf = 0, last = 0;
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (t - last < 250) return;
      last = t;
      const s = store.get();
      const g = cv.getContext('2d')!;
      g.imageSmoothingEnabled = false;
      g.drawImage(off, 0, 0, cv.width, cv.height);
      for (const st of s.settlements) { g.fillStyle = '#ffe9b0'; g.fillRect(st.x * scale - 2, st.y * scale - 2, 4, 4); }
      for (const a of (s.frame?.agents ?? []) as AgentFrame[]) {
        const grp = a.g ? s.groupMap.get(a.g) : undefined;
        g.fillStyle = a.id === s.selected ? '#ffe08a' : grp?.color ?? '#ffffff';
        g.fillRect(a.x * scale - 1, a.y * scale - 1, a.id === s.selected ? 4 : 2, a.id === s.selected ? 4 : 2);
      }
      g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1;
      g.strokeRect(cameraView.x * scale, cameraView.y * scale, cameraView.w * scale, cameraView.h * scale);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [world, base, scale]);
  if (!world) return null;
  return (
    <div className="floating minimap">
      <canvas ref={ref} width={Math.round(world.width * scale)} height={Math.round(world.height * scale)}
        onClick={(e) => { const r = (e.target as HTMLCanvasElement).getBoundingClientRect(); store.set({ follow: false, focusTile: { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale, at: performance.now() } }); }} />
    </div>
  );
}

/** Replay plays recorded position frames over the current world. It never calls any AI provider. */
export function ReplayBar() {
  const replay = useStore((s) => s.replay);
  const [busy, setBusy] = useState(false);
  const cache = useRef<{ from: number; to: number; frames: any[] } | null>(null);
  useEffect(() => {
    if (!replay?.active || !replay.playing) return;
    const id = setInterval(() => {
      const r = store.get().replay;
      if (!r) return;
      const next = Math.min(r.max, r.tick + 5 * r.speed);
      store.set({ replay: { ...r, tick: next, playing: next < r.max } });
    }, 100);
    return () => clearInterval(id);
  }, [replay?.active, replay?.playing]);
  useEffect(() => {
    if (!replay?.active) return;
    const tick = replay.tick;
    const c = cache.current;
    const apply = (frames: any[]) => {
      let best = frames[0];
      for (const f of frames) if (f.tick <= tick) best = f; else break;
      if (!best) return;
      store.get().frame = {
        tick: best.tick, at: performance.now(), animals: [],
        agents: best.a.map((x: any[]) => ({ id: x[0], x: x[1], y: x[2], a: ['idle', 'walk', 'attack', 'sleep', 'work'][x[3]] ?? 'idle', f: x[4], h: x[5], g: x[6] || undefined })),
      };
    };
    if (c && tick >= c.from && tick <= c.to) { apply(c.frames); return; }
    if (busy) return;
    setBusy(true);
    api(`/replay/frames?from=${Math.max(0, tick - 5)}&to=${tick + 720}`).then((r) => { cache.current = { from: tick - 5, to: tick + 715, frames: r.frames }; apply(r.frames); }).finally(() => setBusy(false));
  }, [replay?.tick, replay?.active]);
  if (!replay?.active) return null;
  const day = (t: number) => `Day ${Math.floor((t + 360) / 1440) + 1} ${String(Math.floor(((t + 360) % 1440) / 60)).padStart(2, '0')}:${String((t + 360) % 60).padStart(2, '0')}`;
  return (
    <div className="floating replaybar">
      <b style={{ color: 'var(--accent)' }}>REPLAY</b>
      <button className="btn sm" onClick={() => store.set({ replay: { ...replay, playing: !replay.playing } })}>{replay.playing ? '❚❚' : '▶'}</button>
      <input type="range" min={replay.min} max={replay.max} value={replay.tick} onChange={(e) => store.set({ replay: { ...replay, tick: Number(e.target.value), playing: false } })} />
      <span className="dim" style={{ fontFamily: 'var(--mono)', fontSize: 11 }}>{day(replay.tick)}</span>
      <select className="input" style={{ width: 70 }} value={replay.speed} onChange={(e) => store.set({ replay: { ...replay, speed: Number(e.target.value) } })}>{[1, 2, 4, 8, 16].map((x) => <option key={x} value={x}>{x}×</option>)}</select>
      <button className="btn sm" onClick={() => store.set({ replay: null })}>Exit</button>
    </div>
  );
}

export async function startReplay() {
  const r = await api<{ min: number; max: number; n: number }>('/replay/range');
  if (!r.n) throw new Error('No recorded frames yet.');
  store.set({ replay: { active: true, tick: r.min, playing: true, speed: 4, min: r.min, max: r.max }, view: 'observe', selected: null });
}
