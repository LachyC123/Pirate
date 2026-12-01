import fs from 'node:fs';
import path from 'node:path';
import type { Usage } from './providers/base';

export interface Price { input: number; output: number; cacheRead: number; cacheWrite: number }

let table: Record<string, Price> | null = null;

function load(): Record<string, Price> {
  if (table) return table;
  try {
    const raw = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'config/pricing.json'), 'utf8'));
    table = Object.fromEntries(Object.entries(raw).filter(([k]) => !k.startsWith('_'))) as Record<string, Price>;
  } catch {
    table = { default: { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 }, local: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
  }
  return table;
}

export function priceFor(provider: string, model: string): { price: Price; known: boolean } {
  const t = load();
  if (provider === 'local') return { price: t.local ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, known: true };
  const key = Object.keys(t).find((k) => k === model) ?? Object.keys(t).find((k) => k !== 'default' && model.endsWith(k)) ?? Object.keys(t).find((k) => k !== 'default' && k !== 'local' && model.includes(k));
  if (key) return { price: t[key], known: true };
  return { price: t.default, known: false };
}

/** Cost from actual reported usage. `input` excludes cached tokens (Anthropic semantics); for other providers cached tokens are a subset of input. */
export function costOf(provider: string, model: string, u: Usage): number {
  const { price } = priceFor(provider, model);
  const uncachedInput = provider === 'anthropic' ? u.input : Math.max(0, u.input - u.cacheRead);
  return (uncachedInput * price.input + u.output * price.output + u.cacheRead * price.cacheRead + u.cacheWrite * price.cacheWrite) / 1e6;
}

/** Worst-case estimate used for budget reservations: full prompt uncached, full max output. */
export function estimateMaxCost(provider: string, model: string, promptChars: number, maxOutputTokens: number): number {
  const { price } = priceFor(provider, model);
  const inputTokens = Math.ceil(promptChars / 3.2);
  return (inputTokens * Math.max(price.input, price.cacheWrite) + maxOutputTokens * price.output) / 1e6;
}
