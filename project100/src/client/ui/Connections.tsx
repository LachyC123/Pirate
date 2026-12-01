import { useEffect, useState } from 'react';
import { api } from '../net';

export interface ProviderInfo { id: string; label: string; configured: boolean; models: string[]; keyHint: string | null }
interface SystemInfo { version: string; packaged: boolean; dataDir: string; canAdmin: boolean; allowLan: boolean; lanUrls: string[]; port: number; cloud?: boolean; passwordSet?: boolean; watchOnly?: boolean; watchers?: number }

const WHERE: Record<string, { url: string; hint: string }> = {
  anthropic: { url: 'https://console.anthropic.com/settings/keys', hint: 'starts with sk-ant-' },
  openai: { url: 'https://platform.openai.com/api-keys', hint: 'starts with sk-' },
  gemini: { url: 'https://aistudio.google.com/apikey', hint: 'starts with AIza' },
  openrouter: { url: 'https://openrouter.ai/keys', hint: 'starts with sk-or-' },
  local: { url: 'https://ollama.com', hint: 'e.g. http://localhost:11434/v1 for Ollama' },
};

/** Lets the observer paste API keys. Keys go to the server's settings file only and are never sent back. */
export function ProviderKeys({ providers, onChange }: { providers: ProviderInfo[]; onChange: (p: ProviderInfo[]) => void }) {
  const [sys, setSys] = useState<SystemInfo | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [models, setModels] = useState('');
  const [msg, setMsg] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { api<SystemInfo>('/system').then(setSys); }, []);
  const save = async (id: string, remove = false) => {
    setBusy(id);
    try {
      const body: Record<string, unknown> = { provider: id };
      if (id === 'local') { body.baseUrl = remove ? '' : draft[id]; if (models) body.models = models; }
      else body.key = remove ? '' : draft[id];
      const p = await api<ProviderInfo[]>('/settings/provider', { body });
      onChange(p);
      setDraft((d) => ({ ...d, [id]: '' }));
      setMsg((m) => ({ ...m, [id]: remove ? 'Removed.' : 'Saved. Press Test next to a model to check it works.' }));
    } catch (e: any) { setMsg((m) => ({ ...m, [id]: e.message })); }
    setBusy(null);
  };
  return (
    <>
      {providers.map((p) => {
        const w = WHERE[p.id];
        return (
          <div key={p.id} className="provider" style={{ flexWrap: 'wrap' }}>
            <span className="dot" style={{ background: p.configured ? 'var(--good)' : 'var(--dim)' }} />
            <b style={{ width: 190 }}>{p.label}</b>
            <span className="dim" style={{ width: 150, fontSize: 12 }}>{p.configured ? `connected ${p.keyHint ?? ''}` : 'not connected'}</span>
            {sys?.canAdmin ? (
              <>
                <input className="input" style={{ flex: '1 1 220px', maxWidth: 380 }} type={p.id === 'local' ? 'text' : 'password'} autoComplete="off"
                  placeholder={p.id === 'local' ? 'Server address — ' + w.hint : `Paste API key (${w.hint})`} value={draft[p.id] ?? ''} onChange={(e) => setDraft({ ...draft, [p.id]: e.target.value })} />
                {p.id === 'local' && <input className="input" style={{ width: 200 }} placeholder="Model names, comma-separated" value={models} onChange={(e) => setModels(e.target.value)} />}
                <button className="btn sm primary" disabled={!draft[p.id] || busy === p.id} onClick={() => save(p.id)}>Save</button>
                {p.configured && <button className="btn sm ghost" onClick={() => save(p.id, true)}>Remove</button>}
                <a className="dim" style={{ fontSize: 12 }} href={w.url} target="_blank" rel="noreferrer">{p.id === 'local' ? 'about local models' : 'get a key ↗'}</a>
              </>
            ) : <span className="dim" style={{ fontSize: 12 }}>Keys can only be entered on the computer running Project 100.</span>}
            {msg[p.id] && <div style={{ flexBasis: '100%', fontSize: 12, paddingLeft: 18 }} className={msg[p.id].startsWith('Saved') || msg[p.id] === 'Removed.' ? 'muted' : 'neg'}>{msg[p.id]}</div>}
          </div>
        );
      })}
      <div className="note" style={{ marginTop: 8 }}>Keys are stored only on this computer{sys ? <> (in <code>{sys.dataDir}</code>)</> : ''}. They are never shown again in this page, never put into prompts, logs or exports, and only used to call the provider you choose.</div>
    </>
  );
}

/** Lets other devices on the same Wi-Fi (e.g. a phone) open the observer. */
export function PhoneAccess() {
  const [sys, setSys] = useState<SystemInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => api<SystemInfo>('/system').then(setSys);
  useEffect(() => { load(); }, []);
  if (!sys) return null;
  const toggle = async () => {
    setBusy(true);
    try { await api('/settings/network', { body: { allowLan: !sys.allowLan } }); } catch { /* reconnecting */ }
    setTimeout(() => { load().finally(() => setBusy(false)); }, 1200);
  };
  const setWatch = async (on: boolean) => { await api('/settings/watch', { body: { watchOnly: on } }); load(); };
  const watchBox = (
    <div className="box">
      <h2>Only run while someone is watching</h2>
      <div className="row">
        <button className={`btn ${sys.watchOnly ? 'active' : ''}`} disabled={!sys.canAdmin} onClick={() => setWatch(!sys.watchOnly)} aria-pressed={!!sys.watchOnly}>{sys.watchOnly ? '✓ On' : 'Off'}</button>
        <span className="muted">{sys.watchOnly ? `The world pauses and saves a few seconds after the last viewer closes or hides the page, and resumes when someone opens it. Watching now: ${sys.watchers ?? 0}.` : 'The world keeps running when nobody has the page open.'}</span>
      </div>
      <div className="dim" style={{ fontSize: 12, marginTop: 8 }}>No time passes and nothing is spent while paused. Useful on a cloud server or when you mostly watch on your phone.{sys.passwordSet ? ' Password protection is on (sign out at /logout).' : ''}</div>
    </div>
  );
  if (sys.cloud) return watchBox;
  return (
    <>
    {watchBox}
    <div className="box">
      <h2>Watch on your phone</h2>
      {sys.canAdmin ? (
        <div className="row">
          <button className={`btn ${sys.allowLan ? 'active' : ''}`} disabled={busy} onClick={toggle}>{sys.allowLan ? '✓ Phones on my Wi-Fi can watch' : 'Allow phones on my Wi-Fi to watch'}</button>
          {sys.allowLan && sys.lanUrls.length > 0 && <span>Open <b style={{ fontFamily: 'var(--mono)' }}>{sys.lanUrls[0]}</b> on your phone{sys.lanUrls.length > 1 ? <span className="dim"> (or {sys.lanUrls.slice(1).join(', ')})</span> : null}.</span>}
          {sys.allowLan && !sys.lanUrls.length && <span className="dim">No Wi-Fi/network address found on this computer.</span>}
        </div>
      ) : <div className="muted">You are watching from another device. Network settings can only be changed on the computer running Project 100.</div>}
      <div className="dim" style={{ fontSize: 12, marginTop: 8 }}>There is no password: anyone on the same network who knows the address can watch and use the controls (but cannot see or change API keys). Windows may ask whether to allow access through the firewall — choose “Private networks”. Turn this off on public Wi-Fi.</div>
    </div>
    </>
  );
}
