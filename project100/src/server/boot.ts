// Imported first by main.ts: loads saved settings (.env in the app folder) before anything reads them.
import { loadSettings } from './settings';

// node:sqlite prints an "experimental" warning on every start; it is stable enough for this app.
const emit = process.emitWarning.bind(process);
process.emitWarning = ((warning: string | Error, ...rest: any[]) => {
  const text = typeof warning === 'string' ? warning : warning?.message;
  if (text && /SQLite is an experimental feature/.test(text)) return;
  return (emit as any)(warning, ...rest);
}) as typeof process.emitWarning;

loadSettings();
