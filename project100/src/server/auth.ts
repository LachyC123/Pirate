/**
 * Optional password protection for running Project 100 on a server that other people could reach
 * (a cloud host, or a shared network). When P100_PASSWORD is set, every page, API call and live
 * connection needs a signed login cookie. Without it, behaviour is unchanged (local use).
 */
import crypto from 'node:crypto';
import type http from 'node:http';
import type express from 'express';
import { saveSettings } from './settings';

const COOKIE = 'p100auth';
const MAX_AGE_S = 60 * 60 * 24 * 30;

export function passwordEnabled(): boolean { return !!process.env.P100_PASSWORD; }
/** Cloud mode never trusts "local" connections: on a host, a proxy may connect from 127.0.0.1. */
export function cloudMode(): boolean { return process.env.P100_CLOUD === '1'; }

function secret(): string {
  // A random per-install secret signs cookies; changing the password also invalidates them.
  let s = process.env.P100_AUTH_SECRET;
  if (!s) {
    s = crypto.randomBytes(32).toString('hex');
    try { saveSettings({ P100_AUTH_SECRET: s }); } catch { process.env.P100_AUTH_SECRET = s; }
  }
  return s;
}

function token(): string {
  return crypto.createHmac('sha256', secret()).update('p100:' + (process.env.P100_PASSWORD ?? '')).digest('hex');
}

function cookieValue(header: string | undefined): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return decodeURIComponent(v.join('='));
  }
  return null;
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function isAuthed(req: http.IncomingMessage): boolean {
  if (!passwordEnabled()) return true;
  const v = cookieValue(req.headers.cookie);
  return !!v && safeEqual(v, token());
}

const attempts = new Map<string, { n: number; since: number }>();

function loginPage(error = ''): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Project 100 · sign in</title>
<style>
:root{color-scheme:dark}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0f1216;color:#e8e6e1;font:16px/1.4 system-ui,sans-serif}
form{background:#171b21;border:1px solid #2a3038;border-radius:14px;padding:28px;width:min(340px,calc(100vw - 32px));box-sizing:border-box}
h1{font-size:20px;margin:0 0 4px;letter-spacing:.06em}p{color:#9aa3ad;margin:0 0 18px;font-size:14px}
input{width:100%;box-sizing:border-box;padding:12px;border-radius:9px;border:1px solid #3a424d;background:#0f1216;color:inherit;font-size:16px}
button{margin-top:14px;width:100%;padding:12px;border:0;border-radius:9px;background:#f0b44c;color:#1a1306;font-weight:700;font-size:16px}
.err{color:#ff8a7a;margin-top:10px;font-size:14px}
</style></head><body>
<form method="post" action="/login"><h1>PROJECT 100</h1><p>Enter the password to watch.</p>
<input type="password" name="password" autocomplete="current-password" autofocus aria-label="Password" required>
<button type="submit">Sign in</button>${error ? `<div class="err" role="alert">${error}</div>` : ''}</form></body></html>`;
}

/** Installs /login, /logout and the guard. Call before any other route. */
export function installAuth(app: express.Express, urlencoded: () => express.RequestHandler) {
  app.post('/login', urlencoded(), (req, res) => {
    if (!passwordEnabled()) return res.redirect('/');
    const ip = req.socket.remoteAddress ?? '?';
    const a = attempts.get(ip);
    const now = Date.now();
    if (a && now - a.since < 60_000 && a.n >= 6) return res.status(429).send(loginPage('Too many attempts. Wait a minute and try again.'));
    const given = String((req.body as any)?.password ?? '');
    if (!safeEqual(crypto.createHash('sha256').update(given).digest('hex'), crypto.createHash('sha256').update(process.env.P100_PASSWORD!).digest('hex'))) {
      attempts.set(ip, a && now - a.since < 60_000 ? { n: a.n + 1, since: a.since } : { n: 1, since: now });
      return res.status(401).send(loginPage('Wrong password.'));
    }
    attempts.delete(ip);
    const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.setHeader('set-cookie', `${COOKIE}=${token()}; Path=/; Max-Age=${MAX_AGE_S}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`);
    res.redirect('/');
  });
  app.get('/logout', (_req, res) => {
    res.setHeader('set-cookie', `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
    res.redirect('/');
  });
  // hosting platforms poll this to check the server is up; it reveals nothing
  app.get('/healthz', (_req, res) => { res.type('text').send('ok'); });
  app.use((req, res, next) => {
    if (isAuthed(req)) return next();
    if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Sign in required.' });
    if (req.method === 'GET' && (req.path === '/' || req.path.endsWith('.html') || !req.path.includes('.'))) return res.status(401).send(loginPage());
    res.status(401).end();
  });
}
