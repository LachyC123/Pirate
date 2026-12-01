import type { ProviderId } from '../../../shared/config';

export interface CompletionRequest {
  model: string;
  system: string;
  user: string;
  maxTokens: number;
  effort: 'low' | 'medium' | 'high';
  /** JSON schema for constrained output, when the provider supports it. */
  jsonSchema?: Record<string, unknown>;
  timeoutMs: number;
  signal?: AbortSignal;
}

export interface Usage { input: number; output: number; cacheRead: number; cacheWrite: number }

export interface CompletionResponse {
  text: string;
  usage: Usage;
  /** Model that actually served the request (may differ, e.g. after a refusal fallback). */
  servedModel: string;
  stopReason: string | null;
  note?: string;
}

export class ProviderError extends Error {
  constructor(message: string, public status: number | null, public retryable: boolean, public retryAfterMs: number | null = null) {
    super(message);
  }
}

export interface Provider {
  id: ProviderId;
  label: string;
  /** True if credentials / endpoint are configured on the server. Never exposes the key itself. */
  configured(): boolean;
  complete(req: CompletionRequest): Promise<CompletionResponse>;
  defaultModels: string[];
}

/** Strips anything that looks like a credential from error text before it is logged or shown. */
export function scrubSecrets(text: string): string {
  return text
    .replace(/sk-[A-Za-z0-9_\-]{8,}/g, 'sk-***')
    .replace(/AIza[0-9A-Za-z_\-]{10,}/g, 'AIza***')
    .replace(/(key=)[^&\s"]+/gi, '$1***')
    .replace(/(Bearer\s+)[A-Za-z0-9._\-]+/gi, '$1***');
}

export async function fetchJson(url: string, init: RequestInit & { timeoutMs: number; signal?: AbortSignal }): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), init.timeoutMs);
  const onAbort = () => ctrl.abort();
  init.signal?.addEventListener('abort', onAbort);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    const text = await res.text();
    if (!res.ok) {
      const ra = res.headers.get('retry-after');
      const retryAfterMs = ra ? (isNaN(Number(ra)) ? null : Number(ra) * 1000) : null;
      const retryable = res.status === 429 || res.status >= 500 || res.status === 408;
      throw new ProviderError(`HTTP ${res.status}: ${scrubSecrets(text.slice(0, 400))}`, res.status, retryable, retryAfterMs);
    }
    try { return JSON.parse(text); } catch { throw new ProviderError('Provider returned non-JSON body', res.status, false); }
  } catch (e: any) {
    if (e instanceof ProviderError) throw e;
    if (e?.name === 'AbortError') throw new ProviderError('Request timed out or was aborted', null, true);
    throw new ProviderError('Network error: ' + scrubSecrets(String(e?.message ?? e)), null, true);
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', onAbort);
  }
}
