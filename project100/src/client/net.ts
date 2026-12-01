import { handleMessage, store } from './store';
import type { ServerMessage } from '../shared/protocol';

let ws: WebSocket | null = null;
let retry = 500;

export function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}/ws`);
  ws.onopen = () => { retry = 500; store.set({ connected: true }); sendVisibility(); };
  ws.onmessage = (e) => { try { handleMessage(JSON.parse(e.data) as ServerMessage); } catch (err) { console.error(err); } };
  ws.onclose = (e) => {
    store.set({ connected: false });
    if (e.code === 4401) { location.reload(); return; } // signed out: show the sign-in page
    setTimeout(connect, retry);
    retry = Math.min(8000, retry * 2);
  };
}

/** Tells the server whether this page is actually being looked at (hidden tabs and locked phones are not). */
function sendVisibility() {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'visibility', visible: document.visibilityState === 'visible' }));
}
document.addEventListener('visibilitychange', sendVisibility);
window.addEventListener('pagehide', () => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'visibility', visible: false })); });

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers: opts.body ? { 'content-type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const j = await res.json().catch(() => ({}));
  if (res.status === 401) { location.reload(); throw new Error('Sign in required.'); }
  if (!res.ok) throw new Error(j.error ?? `HTTP ${res.status}`);
  return j as T;
}

export const control = (action: string, value?: unknown, label?: string) => api('/control', { body: { action, value, label } });
