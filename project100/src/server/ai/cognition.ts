/**
 * Layer B — cognitive scheduling. Decides which agents need a new decision, sends their
 * personalised context to the configured provider, validates the structured reply, and hands
 * it to the authoritative simulation. Runs on its own timer so that in fair-time mode the
 * world clock can wait for decisions without the dispatcher stalling.
 */
import type { Simulation } from '../sim/simulation';
import type { Agent } from '../sim/types';
import type { ExperimentConfig, ProviderId } from '../../shared/config';
import { decisionJsonSchema, parseDecisionText, parseReflectionText, type Decision } from '../../shared/decision';
import { buildContext, buildReflectionContext } from './context';
import { systemPrompt, reflectionSystemPrompt } from './prompt';
import { traditionalDecide } from './traditional';
import { getProviders } from './registry';
import { ProviderError, scrubSecrets, type Usage } from './providers/base';
import { Budget } from './budget';
import { costOf, estimateMaxCost } from './pricing';
import { Rng } from '../../shared/rng';
import { MINUTES_PER_DAY, timeOfDay } from '../../shared/catalog';

export interface DecisionRecord {
  agentId: string; tick: number; kind: 'decision' | 'reflection';
  controller: string; provider: string | null; model: string | null; servedModel: string | null;
  status: 'ok' | 'invalid' | 'error' | 'skipped';
  latencyMs: number; usage: Usage; costUsd: number;
  triggers: string[]; prompt: string | null; response: string | null; parsed: unknown; error: string | null;
}

interface ProviderState { cooldownUntil: number; consecutiveFailures: number; status: 'ok' | 'degraded' | 'down' | 'unconfigured'; recent: number[]; lastError: string | null }

export interface CognitionStats {
  requests: number; inFlight: number; failures: number; invalid: number; inputTokens: number; outputTokens: number; cacheRead: number; cacheWrite: number;
  costUsd: number; latencySum: number; latencyCount: number; traditionalDecisions: number; mockDecisions: number; reflections: number;
  perGroup: Record<string, { requests: number; ok: number; invalid: number; failures: number; inputTokens: number; outputTokens: number; costUsd: number; latencySum: number; latencyCount: number }>;
}

export class Cognition {
  budget: Budget;
  stats: CognitionStats = { requests: 0, inFlight: 0, failures: 0, invalid: 0, inputTokens: 0, outputTokens: 0, cacheRead: 0, cacheWrite: 0, costUsd: 0, latencySum: 0, latencyCount: 0, traditionalDecisions: 0, mockDecisions: 0, reflections: 0, perGroup: {} };
  providerState = new Map<string, ProviderState>();
  private inFlight = new Set<string>();
  private reflecting = new Set<string>();
  private aborter = new AbortController();
  private system: string;
  private reflectSystem = reflectionSystemPrompt();
  private schema = decisionJsonSchema();
  private mockRng: Rng;
  /** Called when the experiment should pause (provider down or budget reached and policy is "pause"). */
  onPauseRequest: ((reason: string) => void) | null = null;
  onRecord: ((r: DecisionRecord) => void) | null = null;
  unavailableReason: string | null = null;

  constructor(private sim: Simulation, private config: ExperimentConfig, spentSoFar = 0) {
    this.budget = new Budget(config.budgetUsd);
    this.budget.spent = spentSoFar;
    this.system = systemPrompt(sim.world.w, sim.world.h, { seasons: config.seasons, seasonLengthDays: config.seasonLengthDays, supplyDrops: config.supplyDrops, endgame: config.endgame && !config.shrinkingZone, endgameStartDay: config.endgameStartDay, endgameDays: config.endgameDays, shrinkingZone: config.shrinkingZone, monuments: config.monuments ?? false });
    this.mockRng = new Rng('mock:' + config.seed);
  }

  stop() { this.aborter.abort(); }

  status(): string {
    const states = [...this.providerState.values()];
    if (this.budget.exhausted) return 'budget reached';
    if (states.some((s) => s.status === 'down')) return 'provider down';
    if (states.some((s) => s.status === 'degraded')) return 'degraded';
    return this.inFlight.size ? 'active' : 'idle';
  }

  private group(a: Agent) {
    return (this.stats.perGroup[a.modelGroupId] ??= { requests: 0, ok: 0, invalid: 0, failures: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, latencySum: 0, latencyCount: 0 });
  }

  private pState(key: string): ProviderState {
    let s = this.providerState.get(key);
    if (!s) { s = { cooldownUntil: 0, consecutiveFailures: 0, status: 'ok', recent: [], lastError: null }; this.providerState.set(key, s); }
    return s;
  }

  /** Called frequently (every ~100 ms real time). Dispatches as many decisions as limits allow. */
  pump() {
    const sim = this.sim;
    const candidates = sim.agents.filter((a) => sim.needsDecision(a) && !this.inFlight.has(a.id));
    if (!candidates.length) { this.maybeReflect(); return; }
    candidates.sort((x, y) => sim.decisionPriority(y) - sim.decisionPriority(x));
    let syncBudget = 25; // traditional decisions per pump, to stagger CPU
    for (const a of candidates) {
      if (a.controller === 'traditional' || a.fallbackActive) {
        if (syncBudget-- <= 0) continue;
        this.decideTraditional(a, a.fallbackActive);
        continue;
      }
      if (a.controller === 'mock') {
        if (this.inFlight.size >= Math.max(this.config.concurrency, 16)) continue;
        this.decideMock(a);
        continue;
      }
      if (this.inFlight.size >= this.config.concurrency) break;
      this.decideLLM(a);
    }
    this.maybeReflect();
  }

  // ---------------------------------------------------------------- traditional & mock

  private decideTraditional(a: Agent, fallback: boolean) {
    const sim = this.sim;
    const triggers = a.triggers.slice();
    a.triggers = [];
    const t0 = performance.now();
    const d = traditionalDecide(sim, a);
    a.lastDecisionTick = sim.tick;
    a.decisionCount++;
    this.stats.traditionalDecisions++;
    sim.applyDecision(a, d);
    this.onRecord?.({ agentId: a.id, tick: sim.tick, kind: 'decision', controller: fallback ? 'traditional-fallback' : 'traditional', provider: null, model: 'utility-ai', servedModel: null, status: 'ok', latencyMs: Math.round(performance.now() - t0), usage: zeroUsage(), costUsd: 0, triggers, prompt: null, response: null, parsed: d, error: null });
  }

  /**
   * The MOCK provider exercises the complete language-model pipeline (context building, JSON
   * text, parsing, validation, latency, occasional malformed output) without any API call.
   * Its decisions come from deterministic heuristics and are never presented as genuine AI.
   */
  private decideMock(a: Agent) {
    const sim = this.sim;
    const triggers = a.triggers.slice();
    a.triggers = [];
    a.pending = true; a.pendingSince = sim.tick;
    this.inFlight.add(a.id);
    const ctx = buildContext(sim, a);
    a.lastDecisionTick = sim.tick;
    const latency = 80 + Math.floor(this.mockRng.next() * 400);
    const invalidRate = Number(process.env.MOCK_INVALID_RATE ?? 0.03);
    const d = traditionalDecide(sim, a, new Rng(`mock:${a.id}:${sim.tick}`));
    d.thought = `[MOCK] ${d.thought}`;
    let text = JSON.stringify(d);
    if (this.mockRng.chance(invalidRate)) text = this.mockRng.chance(0.5) ? text.slice(0, Math.floor(text.length / 2)) : JSON.stringify({ ...d, action: { type: 'teleport', x: 0, y: 0 } });
    const fakeUsage: Usage = { input: Math.ceil((this.system.length + ctx.text.length) / 4), output: Math.ceil(text.length / 4), cacheRead: 0, cacheWrite: 0 };
    setTimeout(() => {
      this.inFlight.delete(a.id);
      a.pending = false;
      this.stats.mockDecisions++;
      this.finish(a, triggers, text, fakeUsage, 0, latency, 'mock', null, 'mock-deterministic', 'mock-deterministic', this.config.storePrompts ? ctx.text : null);
    }, latency);
  }

  // ---------------------------------------------------------------- genuine language models

  private decideLLM(a: Agent) {
    const sim = this.sim;
    const provider = a.provider as ProviderId;
    const model = a.model ?? '';
    const key = `${provider}:${model}`;
    const ps = this.pState(key);
    const p = getProviders()[provider];
    if (!p || !p.configured()) {
      ps.status = 'unconfigured'; ps.lastError = `${provider} is not configured on the server`;
      this.handleUnavailable(a, `${provider} has no API key/endpoint configured`);
      return;
    }
    const now = Date.now();
    if (now < ps.cooldownUntil) return;
    ps.recent = ps.recent.filter((t) => now - t < 60000);
    if (ps.recent.length >= this.config.requestsPerMinute) return;
    if (ps.status === 'down' && this.config.onUnavailable !== 'wait') { this.handleUnavailable(a, `${provider} is unavailable: ${ps.lastError}`); return; }

    const ctx = buildContext(sim, a);
    const est = estimateMaxCost(provider, model, this.system.length + ctx.text.length, this.config.maxOutputTokens);
    const res = this.budget.reserve(est);
    if (res === null) { this.handleUnavailable(a, `spending limit of $${this.config.budgetUsd.toFixed(2)} reached`); return; }

    const triggers = a.triggers.slice();
    a.triggers = [];
    a.pending = true; a.pendingSince = sim.tick;
    a.lastDecisionTick = sim.tick;
    this.inFlight.add(a.id);
    ps.recent.push(now);
    this.stats.requests++;
    this.group(a).requests++;
    const t0 = Date.now();
    const run = async (attempt: number): Promise<void> => {
      try {
        const out = await p.complete({ model, system: this.system, user: ctx.text, maxTokens: this.config.maxOutputTokens, effort: a.effort, jsonSchema: undefined /* the decision schema exceeds Anthropic's optional-parameter limit; replies are parsed and validated instead */, timeoutMs: this.config.requestTimeoutSec * 1000, signal: this.aborter.signal });
        const cost = costOf(provider, out.servedModel || model, out.usage);
        this.budget.settle(res, cost);
        ps.consecutiveFailures = 0;
        if (ps.status !== 'ok') { ps.status = 'ok'; this.recovered(provider, model); }
        this.inFlight.delete(a.id);
        a.pending = false;
        this.finish(a, triggers, out.text, out.usage, cost, Date.now() - t0, 'llm', provider, model, out.servedModel, this.config.storePrompts ? ctx.text : null, out.note);
      } catch (e: any) {
        const err = e instanceof ProviderError ? e : new ProviderError(scrubSecrets(String(e?.message ?? e)), null, true);
        if (this.aborter.signal.aborted) { this.budget.release(res); this.inFlight.delete(a.id); a.pending = false; return; }
        if (err.retryable && attempt < 3) {
          const wait = err.retryAfterMs ?? Math.min(30000, 1000 * 2 ** attempt + Math.random() * 500);
          if (err.status === 429) ps.cooldownUntil = Date.now() + wait;
          await new Promise((r) => setTimeout(r, wait));
          return run(attempt + 1);
        }
        this.budget.release(res);
        this.inFlight.delete(a.id);
        a.pending = false;
        a.triggers = Array.from(new Set([...triggers, ...a.triggers]));
        ps.consecutiveFailures++; ps.lastError = err.message;
        this.stats.failures++; this.group(a).failures++;
        if (ps.consecutiveFailures >= 3 || !err.retryable) ps.status = ps.consecutiveFailures >= 5 || !err.retryable ? 'down' : 'degraded';
        ps.cooldownUntil = Date.now() + Math.min(60000, 2000 * 2 ** Math.min(ps.consecutiveFailures, 5));
        this.onRecord?.({ agentId: a.id, tick: sim.tick, kind: 'decision', controller: 'llm', provider, model, servedModel: null, status: 'error', latencyMs: Date.now() - t0, usage: zeroUsage(), costUsd: 0, triggers, prompt: this.config.storePrompts ? ctx.text : null, response: null, parsed: null, error: err.message });
        if (ps.status === 'down') this.handleUnavailable(a, `${provider} failed repeatedly: ${err.message}`);
      }
    };
    void run(0);
  }

  private finish(a: Agent, triggers: string[], text: string, usage: Usage, cost: number, latencyMs: number, controller: string, provider: string | null, model: string | null, servedModel: string | null, prompt: string | null, note?: string) {
    const sim = this.sim;
    const g = this.group(a);
    this.stats.inputTokens += usage.input; this.stats.outputTokens += usage.output; this.stats.cacheRead += usage.cacheRead; this.stats.cacheWrite += usage.cacheWrite;
    this.stats.costUsd += cost; this.stats.latencySum += latencyMs; this.stats.latencyCount++;
    g.inputTokens += usage.input; g.outputTokens += usage.output; g.costUsd += cost; g.latencySum += latencyMs; g.latencyCount++;
    if (controller === 'mock') g.requests++;
    a.decisionCount++;
    if (!a.alive) {
      this.onRecord?.({ agentId: a.id, tick: sim.tick, kind: 'decision', controller, provider, model, servedModel, status: 'skipped', latencyMs, usage, costUsd: cost, triggers, prompt, response: text, parsed: null, error: 'Agent died before the decision arrived; discarded.' });
      return;
    }
    const parsed = parseDecisionText(text);
    if (!parsed.ok) {
      a.invalidDecisions++;
      this.stats.invalid++; g.invalid++;
      const why = note ? `${parsed.error} (${note})` : parsed.error;
      sim.feedback(a, `Your previous response could not be used: ${why}. Reply with exactly one valid JSON object.`, 'failure');
      sim.trigger(a, 'task_failed');
      this.onRecord?.({ agentId: a.id, tick: sim.tick, kind: 'decision', controller, provider, model, servedModel, status: 'invalid', latencyMs, usage, costUsd: cost, triggers, prompt, response: text, parsed: null, error: why });
      return;
    }
    g.ok++;
    const res = sim.applyDecision(a, parsed.decision);
    this.onRecord?.({ agentId: a.id, tick: sim.tick, kind: 'decision', controller, provider, model, servedModel, status: 'ok', latencyMs, usage, costUsd: cost, triggers, prompt, response: text, parsed: parsed.decision, error: res.accepted ? null : res.error ?? null });
  }

  private handleUnavailable(a: Agent, reason: string) {
    this.unavailableReason = reason;
    if (this.config.onUnavailable === 'fallback_traditional') {
      for (const o of this.sim.agents) if (o.alive && o.controller === 'llm' && (o.provider === a.provider || this.budget.exhausted || reason.includes('spending'))) {
        if (!o.fallbackActive) {
          o.fallbackActive = true;
          this.sim.emit({ type: 'controller_fallback', text: `${o.name} switched to the traditional AI fallback (${reason}). Decisions from now on are NOT language-model decisions.`, importance: 3, actors: [o.id], radius: -1 });
        }
      }
    } else if (this.config.onUnavailable === 'pause') {
      this.onPauseRequest?.(reason);
    }
    // 'wait': agents simply idle until the provider returns
  }

  private recovered(provider: string, model: string) {
    this.unavailableReason = null;
    for (const o of this.sim.agents) if (o.fallbackActive && o.provider === provider && o.model === model && !this.budget.exhausted) {
      o.fallbackActive = false;
      this.sim.emit({ type: 'controller_restored', text: `${o.name} returned to language-model control (${provider}).`, importance: 2, actors: [o.id], radius: -1 });
    }
  }

  /** Lets the observer retry after an outage: clears "down" state so the next request probes the provider. */
  resetProviders() {
    for (const s of this.providerState.values()) { s.status = 'ok'; s.consecutiveFailures = 0; s.cooldownUntil = 0; }
    this.unavailableReason = null;
    if (!this.budget.exhausted) for (const o of this.sim.agents) if (o.fallbackActive) o.fallbackActive = false;
  }

  // ---------------------------------------------------------------- nightly reflection

  private maybeReflect() {
    if (!this.config.reflection) return;
    const sim = this.sim;
    const tod = timeOfDay(sim.tick);
    if (tod.hour < 21 && tod.hour >= 3) return;
    const day = tod.hour < 3 ? tod.day - 1 : tod.day;
    for (const a of sim.agents) {
      if (!a.alive || a.memoryProfile !== 'full' || a.lastReflectionDay >= day || this.reflecting.has(a.id) || a.pending) continue;
      if (sim.tick < MINUTES_PER_DAY * 0.6) continue;
      if (a.controller === 'llm' && !a.fallbackActive) {
        if (this.inFlight.size + this.reflecting.size >= this.config.concurrency) return;
        this.reflectLLM(a, day);
      } else {
        a.lastReflectionDay = day; // programmed agents do not reflect
      }
    }
  }

  private reflectLLM(a: Agent, day: number) {
    const sim = this.sim;
    const provider = a.provider as ProviderId;
    const model = a.model ?? '';
    const p = getProviders()[provider];
    const ps = this.pState(`${provider}:${model}`);
    if (!p?.configured() || ps.status === 'down' || Date.now() < ps.cooldownUntil) return;
    const user = buildReflectionContext(sim, a);
    const res = this.budget.reserve(estimateMaxCost(provider, model, this.reflectSystem.length + user.length, 1500));
    if (res === null) return;
    a.lastReflectionDay = day;
    this.reflecting.add(a.id);
    this.stats.requests++;
    const t0 = Date.now();
    p.complete({ model, system: this.reflectSystem, user, maxTokens: 2000, effort: a.effort, timeoutMs: this.config.requestTimeoutSec * 1000, signal: this.aborter.signal })
      .then((out) => {
        const cost = costOf(provider, out.servedModel || model, out.usage);
        this.budget.settle(res, cost);
        this.stats.costUsd += cost; this.stats.inputTokens += out.usage.input; this.stats.outputTokens += out.usage.output; this.stats.reflections++;
        const g = this.group(a); g.costUsd += cost; g.inputTokens += out.usage.input; g.outputTokens += out.usage.output;
        const parsed = parseReflectionText(out.text);
        if (parsed.ok && a.alive) {
          const r = parsed.reflection;
          a.beliefs = r.beliefs.slice(0, 8);
          a.selfImage = r.selfImage;
          if (r.longTermGoal) a.longTermGoal = r.longTermGoal;
          sim.remember(a, 'reflection', `Reflection on Day ${day}: ${r.summary}`, 8, 'self');
          for (const imp of r.impressions ?? []) {
            if (!a.knownAgents[imp.agentId]) continue;
            const rel = sim.rel(a, imp.agentId);
            rel.notes.push(`Day ${day} reflection: ${imp.note}`); if (rel.notes.length > 8) rel.notes.shift();
          }
        }
        this.onRecord?.({ agentId: a.id, tick: sim.tick, kind: 'reflection', controller: 'llm', provider, model, servedModel: out.servedModel, status: parsed.ok ? 'ok' : 'invalid', latencyMs: Date.now() - t0, usage: out.usage, costUsd: cost, triggers: ['nightly_reflection'], prompt: this.config.storePrompts ? user : null, response: out.text, parsed: parsed.ok ? parsed.reflection : null, error: parsed.ok ? null : parsed.error });
      })
      .catch((e) => {
        this.budget.release(res);
        this.onRecord?.({ agentId: a.id, tick: sim.tick, kind: 'reflection', controller: 'llm', provider, model, servedModel: null, status: 'error', latencyMs: Date.now() - t0, usage: zeroUsage(), costUsd: 0, triggers: ['nightly_reflection'], prompt: null, response: null, parsed: null, error: scrubSecrets(String(e?.message ?? e)) });
      })
      .finally(() => this.reflecting.delete(a.id));
  }

  inFlightCount() { return this.inFlight.size + this.reflecting.size; }
}

function zeroUsage(): Usage { return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }; }

export type { Decision };
