import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { AnthropicProvider } from '../src/server/ai/providers/anthropic';
import { OpenAICompatibleProvider } from '../src/server/ai/providers/openai';
import { GeminiProvider } from '../src/server/ai/providers/gemini';
import { decisionJsonSchema, parseDecisionText } from '../src/shared/decision';

/** A fake HTTP endpoint capturing requests, so provider wire formats are tested without real keys. */
let server: http.Server;
let base = '';
const seen: { url: string; headers: http.IncomingHttpHeaders; body: any }[] = [];
let respond: (url: string, body: any) => { status: number; json: any; headers?: Record<string, string> } = () => ({ status: 200, json: {} });

const DECISION = { thought: 'I am thirsty.', emotion: 'worried', shortTermGoal: 'Drink', longTermGoal: 'Survive', action: { type: 'drink' } };

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => {
      const body = data ? JSON.parse(data) : null;
      seen.push({ url: req.url ?? '', headers: req.headers, body });
      const r = respond(req.url ?? '', body);
      res.writeHead(r.status, { 'content-type': 'application/json', ...(r.headers ?? {}) });
      res.end(JSON.stringify(r.json));
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

const req = (over: object = {}) => ({ model: 'claude-opus-5-5', system: 'SYS', user: 'USER', maxTokens: 1000, effort: 'low' as const, jsonSchema: decisionJsonSchema(), timeoutMs: 5000, ...over });

describe('Anthropic provider (official SDK)', () => {
  it('sends a cached system prompt, schema output, effort and refusal fallback, and parses usage', async () => {
    process.env.ANTHROPIC_API_KEY = 'sk-ant-test-key-123456789';
    process.env.ANTHROPIC_BASE_URL = base;
    seen.length = 0;
    respond = () => ({ status: 200, json: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: JSON.stringify(DECISION) }], usage: { input_tokens: 1200, output_tokens: 300, cache_read_input_tokens: 2800, cache_creation_input_tokens: 0 } } });
    const p = new AnthropicProvider();
    const out = await p.complete(req());
    const r = seen[0];
    expect(r.url).toContain('/v1/messages');
    expect(String(r.headers['x-api-key'] ?? r.headers.authorization)).toContain('sk-ant-test-key-123456789');
    expect(String(r.headers['anthropic-beta'])).toContain('server-side-fallback-2026-07-01');
    expect(r.body.model).toBe('claude-opus-5-5');
    expect(r.body.system[0]).toMatchObject({ type: 'text', text: 'SYS', cache_control: { type: 'ephemeral' } });
    expect(r.body.messages).toEqual([{ role: 'user', content: 'USER' }]);
    expect(r.body.output_config.effort).toBe('low');
    expect(r.body.output_config.format.type).toBe('json_schema');
    expect(r.body.fallbacks).toBe('default');
    expect(r.body.thinking).toBeUndefined();
    expect(r.body.temperature).toBeUndefined();
    expect(out.usage).toEqual({ input: 1200, output: 300, cacheRead: 2800, cacheWrite: 0 });
    expect(parseDecisionText(out.text).ok).toBe(true);
  });

  it('drops an optional feature a model rejects and retries once', async () => {
    seen.length = 0;
    let n = 0;
    respond = (_u, body) => {
      n++;
      if (body.fallbacks) return { status: 400, json: { type: 'error', error: { type: 'invalid_request_error', message: 'fallbacks is not supported for this model' } } };
      return { status: 200, json: { id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-4-5', stop_reason: 'end_turn', content: [{ type: 'text', text: '{}' }], usage: { input_tokens: 1, output_tokens: 1 } } };
    };
    const out = await new AnthropicProvider().complete(req({ model: 'claude-haiku-4-5' }));
    expect(n).toBe(2);
    expect(seen[1].body.fallbacks).toBeUndefined();
    expect(out.servedModel).toBe('claude-haiku-4-5');
  });

  it('when a schema is rejected, every concurrent request retries without it (none fails)', async () => {
    seen.length = 0;
    const MSG = 'Schemas contains too many optional parameters (72), which would make grammar compilation inefficient. Reduce the number of optional parameters in your tool schemas (limit: 24).';
    respond = (_u, body) => body.output_config?.format
      ? { status: 400, json: { type: 'error', error: { type: 'invalid_request_error', message: MSG } } }
      : { status: 200, json: { id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(DECISION) }], usage: { input_tokens: 1, output_tokens: 1 } } };
    const p = new AnthropicProvider();
    const outs = await Promise.all(Array.from({ length: 8 }, () => p.complete(req({ model: 'claude-haiku-5-5' }))));
    expect(outs.every((o) => parseDecisionText(o.text).ok)).toBe(true);
    // later requests no longer send the schema at all
    seen.length = 0;
    await p.complete(req({ model: 'claude-haiku-5-5' }));
    expect(seen[0].body.output_config?.format).toBeUndefined();
  });

  it('the decision schema sent by the app would exceed the optional-parameter limit, so decisions are sent without it', () => {
    const count = (node: any): number => {
      if (!node || typeof node !== 'object') return 0;
      let n = 0;
      if (node.type === 'object' && node.properties) n += Object.keys(node.properties).filter((k) => !(node.required ?? []).includes(k)).length;
      for (const v of Object.values(node)) n += typeof v === 'object' ? count(v) : 0;
      return n;
    };
    expect(count(decisionJsonSchema())).toBeGreaterThan(24);
  });

  it('classifies rate limits as retryable and never leaks the key in errors', async () => {
    respond = () => ({ status: 429, json: { type: 'error', error: { type: 'rate_limit_error', message: 'slow down sk-ant-test-key-123456789' } }, headers: { 'retry-after': '3' } });
    const err: any = await new AnthropicProvider().complete(req()).catch((e) => e);
    expect(err.retryable).toBe(true);
    expect(err.status).toBe(429);
    expect(err.retryAfterMs).toBe(3000);
    expect(String(err.message)).not.toContain('test-key-123456789');
  });
});

describe('OpenAI-compatible and Gemini providers', () => {
  it('OpenAI: JSON mode, reasoning effort, bearer auth, usage', async () => {
    process.env.OPENAI_API_KEY = 'sk-openai-secret-abcdef';
    process.env.OPENAI_BASE_URL = base + '/v1';
    seen.length = 0;
    respond = () => ({ status: 200, json: { model: 'gpt-5-mini', choices: [{ message: { content: JSON.stringify(DECISION) }, finish_reason: 'stop' }], usage: { prompt_tokens: 3000, completion_tokens: 200, prompt_tokens_details: { cached_tokens: 2000 } } } });
    const p = new OpenAICompatibleProvider('openai', 'OpenAI', 'OPENAI_BASE_URL', 'x', 'OPENAI_API_KEY', []);
    const out = await p.complete(req({ model: 'gpt-5-mini' }));
    const r = seen[0];
    expect(r.url).toBe('/v1/chat/completions');
    expect(r.headers.authorization).toBe('Bearer sk-openai-secret-abcdef');
    expect(r.body.response_format).toEqual({ type: 'json_object' });
    expect(r.body.reasoning_effort).toBe('low');
    expect(r.body.max_completion_tokens).toBe(1000);
    expect(r.body.messages[0]).toEqual({ role: 'system', content: 'SYS' });
    expect(out.usage.cacheRead).toBe(2000);
  });

  it('Local server: no key required, configured by base URL', async () => {
    process.env.LOCAL_LLM_BASE_URL = base + '/v1';
    seen.length = 0;
    respond = () => ({ status: 200, json: { choices: [{ message: { content: JSON.stringify(DECISION) } }], usage: {} } });
    const p = new OpenAICompatibleProvider('local', 'Local', 'LOCAL_LLM_BASE_URL', 'x', null, []);
    expect(p.configured()).toBe(true);
    const out = await p.complete(req({ model: 'llama3.1:8b' }));
    expect(seen[0].headers.authorization).toBeUndefined();
    expect(parseDecisionText(out.text).ok).toBe(true);
  });

  it('Gemini: key in header (not URL), JSON response mode', async () => {
    process.env.GEMINI_API_KEY = 'AIzaSecretKey1234567890';
    process.env.GEMINI_BASE_URL = base + '/v1beta';
    seen.length = 0;
    respond = () => ({ status: 200, json: { modelVersion: 'gemini-2.5-flash', candidates: [{ content: { parts: [{ text: JSON.stringify(DECISION) }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 4000, candidatesTokenCount: 150, thoughtsTokenCount: 50 } } });
    const out = await new GeminiProvider().complete(req({ model: 'gemini-2.5-flash' }));
    const r = seen[0];
    expect(r.url).toBe('/v1beta/models/gemini-2.5-flash:generateContent');
    expect(r.url).not.toContain('AIza');
    expect(r.headers['x-goog-api-key']).toBe('AIzaSecretKey1234567890');
    expect(r.body.generationConfig.responseMimeType).toBe('application/json');
    expect(r.body.systemInstruction.parts[0].text).toBe('SYS');
    expect(out.usage.output).toBe(200);
  });
});
