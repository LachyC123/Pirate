import Anthropic from '@anthropic-ai/sdk';
import { ProviderError, scrubSecrets, type CompletionRequest, type CompletionResponse, type Provider } from './base';

/**
 * Claude via the official Anthropic SDK.
 * - The static system prompt is marked for prompt caching (shared across all agents).
 * - Structured output (output_config.format) constrains the reply to the decision schema.
 * - Server-side refusal fallback is requested ("default"); the model that actually served each
 *   request is recorded so analytics stay attributable. Set ANTHROPIC_REFUSAL_FALLBACK=off to disable.
 */
export class AnthropicProvider implements Provider {
  id = 'anthropic' as const;
  label = 'Anthropic Claude';
  defaultModels = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'];
  private client: Anthropic | null = null;
  private noSchema = new Set<string>();
  private noEffort = new Set<string>();
  private noFallback = new Set<string>();

  configured() { return !!process.env.ANTHROPIC_API_KEY; }

  private getClient(): Anthropic {
    if (!this.client) this.client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 0, baseURL: process.env.ANTHROPIC_BASE_URL || undefined });
    return this.client;
  }

  async complete(req: CompletionRequest, degraded: Set<string> = new Set()): Promise<CompletionResponse> {
    if (!this.configured()) throw new ProviderError('ANTHROPIC_API_KEY is not set on the server.', null, false);
    const client = this.getClient();
    const useFallback = process.env.ANTHROPIC_REFUSAL_FALLBACK !== 'off' && !this.noFallback.has(req.model);
    const output_config: Record<string, unknown> = {};
    if (!this.noEffort.has(req.model) && /opus-(5|4-[678])|sonnet-5|haiku-5|fable|mythos/.test(req.model)) output_config.effort = req.effort;
    if (req.jsonSchema && !this.noSchema.has(req.model)) output_config.format = { type: 'json_schema', schema: req.jsonSchema };
    const params: any = {
      model: req.model,
      max_tokens: req.maxTokens,
      system: [{ type: 'text', text: req.system, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: req.user }],
      ...(Object.keys(output_config).length ? { output_config } : {}),
    };
    try {
      let msg: any;
      if (useFallback) {
        msg = await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, { timeout: req.timeoutMs, signal: req.signal });
      } else {
        msg = await client.messages.create(params, { timeout: req.timeoutMs, signal: req.signal });
      }
      const text = (msg.content as any[]).filter((b) => b.type === 'text').map((b) => b.text).join('');
      const u = msg.usage ?? {};
      let note: string | undefined;
      if (msg.stop_reason === 'refusal') note = `Model declined (${msg.stop_details?.category ?? 'unspecified'}).`;
      else if (msg.stop_reason === 'max_tokens') note = 'Output hit max_tokens and may be truncated.';
      return {
        text,
        usage: { input: u.input_tokens ?? 0, output: u.output_tokens ?? 0, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 },
        servedModel: msg.model ?? req.model,
        stopReason: msg.stop_reason ?? null,
        note,
      };
    } catch (e: any) {
      if (e instanceof Anthropic.BadRequestError) {
        const m = String(e.message ?? '');
        // Degrade gracefully on models that reject an optional feature, then retry. Each request
        // retries once per feature even if a concurrent request already switched it off.
        const retry = (feature: string, set: Set<string>) => { set.add(req.model); degraded.add(feature); return this.complete(req, degraded); };
        if (/fallback/i.test(m) && !degraded.has('fallback')) return retry('fallback', this.noFallback);
        if (/effort/i.test(m) && !degraded.has('effort')) return retry('effort', this.noEffort);
        if (/(output_config|format|schema|grammar)/i.test(m) && req.jsonSchema && !degraded.has('schema')) return retry('schema', this.noSchema);
        throw new ProviderError('Bad request: ' + scrubSecrets(m), 400, false);
      }
      if (e instanceof Anthropic.AuthenticationError) throw new ProviderError('Authentication failed: check ANTHROPIC_API_KEY.', 401, false);
      if (e instanceof Anthropic.PermissionDeniedError) throw new ProviderError('Permission denied for this model or key.', 403, false);
      if (e instanceof Anthropic.NotFoundError) throw new ProviderError(`Model "${req.model}" not found.`, 404, false);
      if (e instanceof Anthropic.RateLimitError) {
        const ra = Number(e.headers?.get?.('retry-after'));
        throw new ProviderError('Rate limited by Anthropic.', 429, true, isFinite(ra) && ra > 0 ? ra * 1000 : null);
      }
      if (e instanceof Anthropic.APIConnectionTimeoutError) throw new ProviderError('Request timed out.', null, true);
      if (e instanceof Anthropic.APIConnectionError) throw new ProviderError('Connection error: ' + scrubSecrets(String(e.message)), null, true);
      if (e instanceof Anthropic.APIError) throw new ProviderError(`API error ${e.status}: ${scrubSecrets(String(e.message))}`, e.status ?? null, (e.status ?? 500) >= 500);
      if (e?.name === 'AbortError' || e instanceof Anthropic.APIUserAbortError) throw new ProviderError('Request aborted.', null, true);
      throw new ProviderError(scrubSecrets(String(e?.message ?? e)), null, true);
    }
  }
}
