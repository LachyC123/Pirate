/**
 * Reads and writes the server-side settings file (.env). API keys entered in the browser are
 * written here and into process.env of this server only; they are never sent back to any page.
 */
import fs from 'node:fs';
import dotenv from 'dotenv';
import { ENV_FILE } from './paths';

export function loadSettings() {
  if (fs.existsSync(ENV_FILE)) dotenv.config({ path: ENV_FILE, quiet: true } as any);
}

/** Sets (or, with null/empty, removes) variables in the .env file and in this process. */
export function saveSettings(values: Record<string, string | null>) {
  const lines = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/) : [];
  for (const [key, value] of Object.entries(values)) {
    if (!/^[A-Z0-9_]+$/.test(key)) throw new Error('Invalid setting name.');
    const clean = value?.replace(/[\r\n]/g, '').trim() ?? '';
    const i = lines.findIndex((l) => new RegExp(`^\\s*#?\\s*${key}\\s*=`).test(l));
    const line = clean ? `${key}=${/[\s#"']/.test(clean) ? JSON.stringify(clean) : clean}` : `${key}=`;
    if (i >= 0) lines[i] = line; else lines.push(line);
    if (clean) process.env[key] = clean; else delete process.env[key];
  }
  fs.writeFileSync(ENV_FILE, lines.join('\n').replace(/\n*$/, '\n'), { mode: 0o600 });
}

export function hasSettingsFile() { return fs.existsSync(ENV_FILE); }
