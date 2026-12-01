import { handleMessage, store } from './store';
import type { ServerMessage } from '../shared/protocol';

let ws: WebSocket | null = null;
let retry = 500;

export function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}/ws`);
  ws.onopen = () => { retry = 500; store.set({ connected: true }); };
  ws.onmessage = (e) => { try { handleMessage(JSON.parse(e.data) as ServerMessage); } catch (err) { console.error(err); } };
  ws.onclose = () => {
    store.set({ connected: false });
    setTimeout(connect, retry);
    retry = Math.min(8000, retry * 2);
  };
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers: opts.body ? { 'content-type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error ?? `HTTP ${res.status}`);
  return j as T;
}

export const control = (action: string, value?: unknown, label?: string) => api('/control', { body: { action, value, label } });
