import { fetchJson, ProviderError, type CompletionRequest, type CompletionResponse, type Provider } from './base';
import type { ProviderId } from '../../../shared/config';

/**
 * OpenAI-compatible chat completions. Used for OpenAI itself, OpenRouter, and locally hosted
 * servers that speak the same protocol (Ollama, LM Studio, llama.cpp server, vLLM).
 */
export class OpenAICompatibleProvider implements Provider {
  defaultModels: string[];
  private noJsonMode = new Set<string>();
  private noEffort = new Set<string>();

  constructor(public id: ProviderId, public label: string, private baseUrlEnv: string, private defaultBase: string, private keyEnv: string | null, models: string[]) {
    this.defaultModels = models;
  }

  private base() { return (process.env[this.baseUrlEnv] || this.defaultBase).replace(/\/$/, ''); }

  configured() {
    if (this.keyEnv === null) return !!process.env[this.baseUrlEnv];
    return !!process.env[this.keyEnv];
  }

  async complete(req: CompletionRequest): Promise<CompletionResponse> {
    if (!this.configured()) throw new ProviderError(`${this.label} is not configured on the server.`, null, false);
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    const key = this.keyEnv ? process.env[this.keyEnv] : process.env.LOCAL_LLM_API_KEY;
    if (key) headers.authorization = `Bearer ${key}`;
    if (this.id === 'openrouter') { headers['x-title'] = 'Project 100'; }
    const body: Record<string, unknown> = {
      model: req.model,
      messages: [{ role: 'system', content: req.system }, { role: 'user', content: req.user }],
    };
    const isReasoning = this.id === 'openai' && /^(o\d|gpt-5)/.test(req.model);
    if (isReasoning) {
      body.max_completion_tokens = req.maxTokens;
      if (!this.noEffort.has(req.model)) body.reasoning_effort = req.effort;
    } else body.max_tokens = req.maxTokens;
    if (!this.noJsonMode.has(req.model)) body.response_format = { type: 'json_object' };
    try {
      const j = await fetchJson(`${this.base()}/chat/completions`, { method: 'POST', headers, body: JSON.stringify(body), timeoutMs: req.timeoutMs, signal: req.signal });
      const choice = j.choices?.[0];
      const text = choice?.message?.content ?? '';
      const u = j.usage ?? {};
      return {
        text: typeof text === 'string' ? text : JSON.stringify(text),
        usage: { input: u.prompt_tokens ?? 0, output: u.completion_tokens ?? 0, cacheRead: u.prompt_tokens_details?.cached_tokens ?? 0, cacheWrite: 0 },
        servedModel: j.model ?? req.model,
        stopReason: choice?.finish_reason ?? null,
        note: choice?.finish_reason === 'length' ? 'Output hit the token limit and may be truncated.' : undefined,
      };
    } catch (e) {
      if (e instanceof ProviderError && e.status === 400) {
        if (/response_format|json/i.test(e.message) && !this.noJsonMode.has(req.model)) { this.noJsonMode.add(req.model); return this.complete(req); }
        if (/reasoning_effort/i.test(e.message) && !this.noEffort.has(req.model)) { this.noEffort.add(req.model); return this.complete(req); }
      }
      throw e;
    }
  }
}
