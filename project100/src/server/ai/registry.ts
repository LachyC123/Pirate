import type { ProviderId } from '../../shared/config';
import type { Provider } from './providers/base';
import { AnthropicProvider } from './providers/anthropic';
import { OpenAICompatibleProvider } from './providers/openai';
import { GeminiProvider } from './providers/gemini';

let providers: Record<ProviderId, Provider> | null = null;

export function getProviders(): Record<ProviderId, Provider> {
  if (providers) return providers;
  providers = {
    anthropic: new AnthropicProvider(),
    openai: new OpenAICompatibleProvider('openai', 'OpenAI', 'OPENAI_BASE_URL', 'https://api.openai.com/v1', 'OPENAI_API_KEY', ['gpt-5', 'gpt-5-mini', 'gpt-5-nano']),
    gemini: new GeminiProvider(),
    openrouter: new OpenAICompatibleProvider('openrouter', 'OpenRouter', 'OPENROUTER_BASE_URL', 'https://openrouter.ai/api/v1', 'OPENROUTER_API_KEY', ['anthropic/claude-sonnet-5.5', 'openai/gpt-5-mini', 'google/gemini-2.5-flash', 'meta-llama/llama-4-maverick']),
    local: new OpenAICompatibleProvider('local', 'Local (OpenAI-compatible)', 'LOCAL_LLM_BASE_URL', 'http://localhost:11434/v1', null, (process.env.LOCAL_LLM_MODELS ?? 'llama3.1:8b,qwen2.5:14b').split(',').map((s) => s.trim()).filter(Boolean)),
  };
  return providers;
}

/** Rebuilds provider clients after keys or endpoints change. */
export function resetProviders() { providers = null; }

/** Observer-safe description: never includes keys. */
export function describeProviders() {
  const p = getProviders();
  return Object.values(p).map((x) => ({ id: x.id, label: x.label, configured: x.configured(), models: x.defaultModels, keyHint: keyHint(x.id) }));
}

const KEY_VARS: Record<string, string> = { anthropic: 'ANTHROPIC_API_KEY', openai: 'OPENAI_API_KEY', gemini: 'GEMINI_API_KEY', openrouter: 'OPENROUTER_API_KEY', local: 'LOCAL_LLM_API_KEY' };
export function keyVarFor(provider: string): string | undefined { return KEY_VARS[provider]; }

/** Only the last four characters, so the observer can tell which key is in use without exposing it. */
function keyHint(provider: string): string | null {
  const v = process.env[KEY_VARS[provider] ?? ''];
  if (provider === 'local') return process.env.LOCAL_LLM_BASE_URL ?? null;
  return v && v.length > 8 ? `…${v.slice(-4)}` : null;
}
