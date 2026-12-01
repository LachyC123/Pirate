import path from 'node:path';
import { ExperimentDB, EXPERIMENTS_DIR } from '../persist/db';
import type { Experiment } from '../experiment';
import * as V from '../views';
import { itemValue } from '../../shared/catalog';

/**
 * Exports never include API keys (they are never stored) and, by default, omit raw prompts
 * to keep files small; parsed decisions, thoughts and outcomes are included for auditing.
 */
export function exportJson(id: string, live: Experiment | null) {
  const db = live?.id === id ? live.db : new ExperimentDB(path.join(EXPERIMENTS_DIR, id));
  try {
    const snap = live ? { state: live.saveState() } : db.loadSnapshot();
    const state: any = snap?.state ?? {};
    const config = db.getMeta('config');
    return {
      exportedAt: new Date().toISOString(),
      experiment: { id, config, created: db.getMeta('created'), ended: db.getMeta('ended') ?? null, branchedFrom: db.getMeta('branchedFrom') ?? null },
      summary: live ? { ...V.summaryStats(live.sim), models: V.modelAnalytics(live.sim, live.cognition.stats), counters: live.sim.counters, interventions: live.sim.interventions } : { tick: state.tick, counters: state.counters, interventions: state.interventions },
      agents: (state.agents ?? []).map((a: any) => ({
        id: a.id, name: a.name, modelGroup: a.modelGroupId, controller: a.controller, provider: a.provider, model: a.model, memoryProfile: a.memoryProfile,
        alive: a.alive, deathTick: a.deathTick, causeOfDeath: a.causeOfDeath, background: a.background, personality: a.personality, skills: a.skills,
        health: a.health, satiety: a.satiety, hydration: a.hydration, inventory: a.inventory, wealth: itemValue(a.inventory ?? {}), groupId: a.groupId,
        stats: a.stats, decisions: a.decisionCount, invalidDecisions: a.invalidDecisions, failedActions: a.failedActions, completedActions: a.completedActions,
        longTermGoal: a.longTermGoal, beliefs: a.beliefs,
      })),
      groups: state.groups ?? [],
      agreements: state.agreements ?? [],
      settlements: state.settlements ?? [],
      metrics: db.metrics(),
      events: db.allEvents().map((e: any) => ({ ...e, actors: JSON.parse(e.actors), data: e.data ? JSON.parse(e.data) : null })),
      decisions: db.decisionTable().map((d: any) => ({ ...d, triggers: JSON.parse(d.triggers ?? '[]'), parsed: d.parsed ? JSON.parse(d.parsed) : null })),
    };
  } finally { if (!live || live.id !== id) db.close(); }
}

function csv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const cols = Array.from(rows.reduce((s, r) => { Object.keys(r).forEach((k) => { if (r[k] !== undefined) s.add(k); }); return s; }, new Set<string>()));
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return '';
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
}

export function exportCsv(id: string, table: string, live: Experiment | null): string {
  const j = exportJson(id, live);
  switch (table) {
    case 'metrics': return csv(j.metrics.map((m: any) => { const { produced, consumed, api, perGroupAlive, ...rest } = m; return { ...rest, ...Object.fromEntries(Object.entries(api ?? {}).map(([k, v]) => ['api_' + k, v])), ...Object.fromEntries(Object.entries(perGroupAlive ?? {}).map(([k, v]) => ['alive_' + k, v])) }; }));
    case 'agents': return csv(j.agents.map((a: any) => ({ ...a, personality: undefined, skills: undefined, inventory: undefined, stats: undefined, beliefs: undefined, ...Object.fromEntries(Object.entries(a.personality ?? {}).map(([k, v]) => ['trait_' + k, v])), ...Object.fromEntries(Object.entries(a.stats ?? {}).filter(([, v]) => typeof v === 'number').map(([k, v]) => ['stat_' + k, v])) })));
    case 'events': return csv(j.events.map((e: any) => ({ id: e.id, tick: e.tick, day: e.day, type: e.type, importance: e.importance, actors: (e.actors ?? []).join(' '), x: e.x, y: e.y, text: e.text })));
    case 'decisions': return csv(j.decisions.map((d: any) => ({ agent: d.agent_id, tick: d.tick, kind: d.kind, controller: d.controller, provider: d.provider, model: d.model, served_model: d.served_model, status: d.status, latency_ms: d.latency_ms, input_tokens: d.input_tokens, output_tokens: d.output_tokens, cache_read: d.cache_read, cost_usd: d.cost_usd, triggers: (d.triggers ?? []).join(' '), action: d.parsed?.action?.type ?? '', thought: d.parsed?.thought ?? '', error: d.error ?? '' })));
    case 'models': return csv(Object.entries((j.summary as any).models ?? {}).map(([id, m]: any) => ({ id, ...m, deathsByCause: JSON.stringify(m.deathsByCause) })));
  }
  throw new Error('Unknown table. Use metrics, agents, events, decisions or models.');
}
