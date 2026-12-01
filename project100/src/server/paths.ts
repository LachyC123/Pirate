/**
 * Where the app keeps its files. In development (npm start) everything lives in the project
 * folder. The packaged single-file app (Project100.exe) keeps settings and experiments in a
 * per-user folder so it works from anywhere, e.g. %LOCALAPPDATA%\Project100 on Windows.
 */
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

declare const __P100_BUNDLED__: boolean | undefined;

export const BUNDLED = typeof __P100_BUNDLED__ !== 'undefined' && !!__P100_BUNDLED__;

export const IS_SEA: boolean = (() => {
  if (!BUNDLED || typeof require === 'undefined') return false;
  try { return !!require('node:sea').isSea(); } catch { return false; }
})();

function defaultHome(): string {
  if (!IS_SEA) return process.cwd();
  if (process.platform === 'win32') return path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local'), 'Project100');
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'Project100');
  return path.join(os.homedir(), '.project100');
}

export const APP_HOME = path.resolve(process.env.P100_HOME ?? defaultHome());
fs.mkdirSync(APP_HOME, { recursive: true });
export const ENV_FILE = path.join(APP_HOME, '.env');
