import { fetchJson, ProviderError, type CompletionRequest, type CompletionResponse, type Provider } from './base';

/** Google Gemini via the Generative Language REST API. The key is sent in a header, never in the URL. */
export class GeminiProvider implements Provider {
  id = 'gemini' as const;
  label = 'Google Gemini';
  defaultModels = ['gemini-2.5-flash', 'gemini-2.5-pro'];
  configured() { return !!process.env.GEMINI_API_KEY; }

  async complete(req: CompletionRequest): Promise<CompletionResponse> {
    if (!this.configured()) throw new ProviderError('GEMINI_API_KEY is not set on the server.', null, false);
    const base = (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
    const body = {
      systemInstruction: { parts: [{ text: req.system }] },
      contents: [{ role: 'user', parts: [{ text: req.user }] }],
      generationConfig: { maxOutputTokens: req.maxTokens, responseMimeType: 'application/json' },
    };
    const j = await fetchJson(`${base}/models/${encodeURIComponent(req.model)}:generateContent`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! }, body: JSON.stringify(body), timeoutMs: req.timeoutMs, signal: req.signal,
    });
    const cand = j.candidates?.[0];
    const text = (cand?.content?.parts ?? []).map((p: any) => p.text ?? '').join('');
    const u = j.usageMetadata ?? {};
    return {
      text,
      usage: { input: u.promptTokenCount ?? 0, output: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0), cacheRead: u.cachedContentTokenCount ?? 0, cacheWrite: 0 },
      servedModel: j.modelVersion ?? req.model,
      stopReason: cand?.finishReason ?? null,
      note: cand?.finishReason && cand.finishReason !== 'STOP' ? `Finish reason ${cand.finishReason}` : undefined,
    };
  }
}
