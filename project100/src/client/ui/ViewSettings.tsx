/**
 * Viewer comfort and accessibility: text size, high contrast, colour-blind-friendly colours,
 * reduced motion, and keyboard shortcuts. Preferences are kept in this browser only.
 */
import { useEffect, useState } from 'react';
import { store, useStore } from '../store';
import { control } from '../net';

export interface ViewPrefs { text: 'm' | 'l' | 'xl'; contrast: boolean; cb: boolean; reduceMotion: boolean }
const KEY = 'p100.view';
const DEFAULTS: ViewPrefs = { text: 'm', contrast: false, cb: false, reduceMotion: false };

export function loadPrefs(): ViewPrefs {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return DEFAULTS; }
}
export function applyPrefs(p: ViewPrefs) {
  const c = document.documentElement.classList;
  c.toggle('text-l', p.text === 'l');
  c.toggle('text-xl', p.text === 'xl');
  c.toggle('contrast', p.contrast);
  c.toggle('cb', p.cb);
  c.toggle('reduce-motion', p.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches);
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private mode */ }
}

export function ViewMenuButton() {
  const [open, setOpen] = useState(false);
  const [p, setP] = useState<ViewPrefs>(loadPrefs);
  const overlays = useStore((s) => s.overlays);
  const set = (q: Partial<ViewPrefs>) => { const n = { ...p, ...q }; setP(n); applyPrefs(n); };
  const toggleOverlay = (o: 'health' | 'labels') => { const n = new Set(overlays); if (n.has(o)) n.delete(o); else n.add(o); store.set({ overlays: n }); };
  return (
    <>
      <button className={`btn ${open ? 'active' : ''}`} title="View settings and accessibility" aria-expanded={open} aria-label="View settings" onClick={() => setOpen(!open)}>Aa</button>
      {open && (
        <div className="viewmenu" role="dialog" aria-label="View settings">
          <h4>View settings</h4>
          <div className="dim" style={{ fontSize: 12, marginBottom: 4 }}>Text size</div>
          <div className="seg" role="group" aria-label="Text size">
            {(['m', 'l', 'xl'] as const).map((t) => <button key={t} className={`btn sm ${p.text === t ? 'active' : ''}`} aria-pressed={p.text === t} onClick={() => set({ text: t })}>{t === 'm' ? 'Normal' : t === 'l' ? 'Large' : 'Extra large'}</button>)}
          </div>
          <label><input type="checkbox" checked={p.contrast} onChange={(e) => set({ contrast: e.target.checked })} /> High contrast</label>
          <label><input type="checkbox" checked={p.cb} onChange={(e) => set({ cb: e.target.checked })} /> Colour-blind friendly colours (blue / orange)</label>
          <label><input type="checkbox" checked={p.reduceMotion} onChange={(e) => set({ reduceMotion: e.target.checked })} /> Reduce motion (no screen shake)</label>
          <label><input type="checkbox" checked={overlays.has('health')} onChange={() => toggleOverlay('health')} /> Health bars over people</label>
          <label><input type="checkbox" checked={overlays.has('labels')} onChange={() => toggleOverlay('labels')} /> Name labels</label>
          <button className="btn sm" style={{ marginTop: 6 }} onClick={() => { setOpen(false); store.set({ showShortcuts: true } as any); }}>Keyboard shortcuts…</button>
        </div>
      )}
    </>
  );
}

const SHORTCUTS: [string, string][] = [
  ['Space', 'Pause / resume'], [', or [', 'Previous survivor'], ['. or ]', 'Next survivor'], ['F', 'Follow the selected survivor'], ['Esc', 'Deselect'],
  ['W A S D / arrows', 'Pan the map'], ['H', 'Health bars on/off'], ['L', 'Name labels on/off'], ['?', 'This list'],
];

export function Shortcuts() {
  const show = useStore((s) => (s as any).showShortcuts as boolean | undefined);
  if (!show) return null;
  const close = () => store.set({ showShortcuts: false } as any);
  return (
    <div className="shortcuts" onClick={close} role="dialog" aria-label="Keyboard shortcuts">
      <div onClick={(e) => e.stopPropagation()}>
        <h3 style={{ marginTop: 0 }}>Keyboard shortcuts</h3>
        <table><tbody>{SHORTCUTS.map(([k, v]) => <tr key={k}><td><kbd>{k}</kbd></td><td>{v}</td></tr>)}</tbody></table>
        <div className="dim" style={{ fontSize: 12, marginTop: 10 }}>Tab moves between controls; items in an inventory show their details when focused.</div>
        <button className="btn sm" style={{ marginTop: 10 }} onClick={close} autoFocus>Close</button>
      </div>
    </div>
  );
}

/** Global keys that are not handled inside the map itself. */
export function useViewerKeys() {
  useEffect(() => {
    applyPrefs(loadPrefs());
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const s = store.get();
      if (e.key === '?') { store.set({ showShortcuts: !(s as any).showShortcuts } as any); e.preventDefault(); return; }
      if (s.view !== 'observe') return;
      if (e.key === ' ' && t?.tagName !== 'BUTTON') { if (s.stats) control(s.stats.running ? 'pause' : 'resume').catch(() => {}); e.preventDefault(); return; }
      if (e.key === ',' || e.key === '[' || e.key === '.' || e.key === ']') {
        const alive = s.agents.filter((a) => a.alive);
        if (!alive.length) return;
        const i = alive.findIndex((a) => a.id === s.selected);
        const step = e.key === ',' || e.key === '[' ? -1 : 1;
        const next = alive[(i < 0 ? 0 : i + step + alive.length) % alive.length];
        store.set({ selected: next.id, follow: true });
        return;
      }
      if (e.key === 'h' || e.key === 'H' || e.key === 'l' || e.key === 'L') {
        const o = e.key.toLowerCase() === 'h' ? 'health' : 'labels';
        const n = new Set(s.overlays); if (n.has(o)) n.delete(o); else n.add(o);
        store.set({ overlays: n });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
