import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ExperimentConfigSchema, type ExperimentConfig } from '../src/shared/config';
import { parseDecisionText, type Decision, type Action } from '../src/shared/decision';
import { Simulation } from '../src/server/sim/simulation';
import { buildContext } from '../src/server/ai/context';
import { Cognition } from '../src/server/ai/cognition';
import { Budget } from '../src/server/ai/budget';
import { getProviders } from '../src/server/ai/registry';
import { ProviderError } from '../src/server/ai/providers/base';
import type { Agent } from '../src/server/sim/types';

function cfg(over: Partial<ExperimentConfig> = {}, n = 6): ExperimentConfig {
  return ExperimentConfigSchema.parse({
    name: 'test', seed: 'test-seed', mapSize: 'small', budgetUsd: 0, wildlife: false, timeMode: 'realtime',
    groups: [{ id: 't', label: 'Trad', count: n, controller: 'traditional' }], ...over,
  });
}
const dec = (action: Action, extra: Partial<Decision> = {}): Decision => ({ thought: 't', emotion: 'calm', shortTermGoal: '', longTermGoal: '', action, ...extra });

/** Places agent b right next to agent a on a passable tile. */
function adjacent(sim: Simulation, a: Agent, b: Agent) {
  const p = sim.world.nearestPassable(a.x + 1, a.y, 4)!;
  b.x = p[0] + 0.5; b.y = p[1] + 0.5;
  sim.world.updateAgentCell(b.id, b.x, b.y);
  sim.perceive(a, false); sim.perceive(b, false);
}
function run(sim: Simulation, ticks: number) { for (let i = 0; i < ticks; i++) sim.step(); }

let tmp: string;
beforeAll(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'p100-')); process.env.P100_DATA_DIR = tmp; });

describe('knowledge boundaries', () => {
  it('an agent cannot access another agent\'s private memories', () => {
    const sim = new Simulation(cfg());
    const [a, b] = sim.agents;
    adjacent(sim, a, b);
    sim.remember(b, 'episodic', 'SECRET-PLAN-XYZ: I will betray everyone at dawn', 10, 'self', [a.id]);
    b.thought = 'PRIVATE-THOUGHT-QQQ';
    const ctx = buildContext(sim, a);
    expect(ctx.text).not.toContain('SECRET-PLAN-XYZ');
    expect(ctx.text).not.toContain('PRIVATE-THOUGHT-QQQ');
    expect(ctx.memories.every((m) => m.agentId === a.id)).toBe(true);
  });

  it('does not reveal distant events or unmet people\'s names', () => {
    const sim = new Simulation(cfg());
    const [a, b] = sim.agents;
    b.x = a.x > sim.world.w / 2 ? 2.5 : sim.world.w - 3.5; // far away
    sim.world.updateAgentCell(b.id, b.x, b.y);
    sim.kill(b, 'test', null);
    expect(a.knownAgents[b.id]).toBeUndefined();
    expect(buildContext(sim, a).text).not.toContain(b.name);
  });
});

describe('authoritative world', () => {
  it('an agent cannot invent inventory items', () => {
    const sim = new Simulation(cfg());
    const [a, b] = sim.agents;
    adjacent(sim, a, b);
    a.inventory = {};
    const before = JSON.stringify(b.inventory);
    sim.applyDecision(a, dec({ type: 'give', target: b.id, items: [{ item: 'medicine', quantity: 5 }] }));
    run(sim, 3);
    expect(JSON.stringify(b.inventory)).toBe(before);
    sim.applyDecision(a, dec({ type: 'give', target: b.id, items: [{ item: 'laser_rifle', quantity: 1 }] }));
    expect(a.feedback.some((f) => f.kind === 'failure' && f.text.includes('not a real item'))).toBe(true);
    sim.applyDecision(a, dec({ type: 'craft', item: 'sword' }));
    expect(a.inventory.sword).toBeUndefined();
  });

  it('an agent cannot teleport: movement is bounded per tick and follows paths', () => {
    const sim = new Simulation(cfg());
    const a = sim.agents[0];
    const start = { x: a.x, y: a.y };
    sim.applyDecision(a, dec({ type: 'move_to', x: sim.world.w - 5, y: sim.world.h - 5 }));
    let prev = { ...start };
    for (let i = 0; i < 20; i++) {
      sim.step();
      expect(Math.hypot(a.x - prev.x, a.y - prev.y)).toBeLessThanOrEqual(1.01);
      expect(sim.world.passable(Math.floor(a.x), Math.floor(a.y))).toBe(true);
      prev = { x: a.x, y: a.y };
    }
  });

  it('rejects malformed or unknown actions without crashing', () => {
    expect(parseDecisionText('').ok).toBe(false);
    expect(parseDecisionText('I think I will go north.').ok).toBe(false);
    expect(parseDecisionText('{"thought":"x","emotion":"y","shortTermGoal":"","longTermGoal":"","action":{"type":"teleport","x":1,"y":1}}').ok).toBe(false);
    const ok = parseDecisionText('Sure! ```json\n{"thought":"x","emotion":"calm","shortTermGoal":"a","longTermGoal":"b","action":{"type":"explore","direction":"north"}}\n```');
    expect(ok.ok).toBe(true);
  });

  it('a dead agent cannot make decisions', () => {
    const sim = new Simulation(cfg());
    const a = sim.agents[0];
    sim.kill(a, 'test', null);
    expect(sim.needsDecision(a)).toBe(false);
    expect(sim.applyDecision(a, dec({ type: 'explore' })).accepted).toBe(false);
    expect(a.task).toBeNull();
  });
});

describe('social mechanics', () => {
  it('conversations involve independent participants', () => {
    const sim = new Simulation(cfg());
    const [a, b] = sim.agents;
    adjacent(sim, a, b);
    b.triggers = [];
    sim.applyDecision(a, dec({ type: 'talk', target: b.id, message: 'Hello, do you have water?' }));
    run(sim, 2);
    // B has only been told what A said; B's reply must come from B's own decision
    expect(b.triggers).toContain('message_received');
    const conv = sim.conversations.get(a.conversationId!)!;
    expect(conv.messages.length).toBe(1);
    expect(conv.messages[0].speakerId).toBe(a.id);
    const ctxB = buildContext(sim, b);
    expect(ctxB.text).toContain('Hello, do you have water?');
    sim.applyDecision(b, dec({ type: 'talk', target: a.id, message: 'Only a little.' }));
    run(sim, 2);
    expect(conv.messages.map((m) => m.speakerId)).toEqual([a.id, b.id]);
  });

  it('agents can reject requests', () => {
    const sim = new Simulation(cfg());
    const [a, b] = sim.agents;
    adjacent(sim, a, b);
    a.inventory = { berries: 5 }; b.inventory = { wood: 5 };
    sim.applyDecision(a, dec({ type: 'offer_trade', target: b.id, give: [{ item: 'berries', quantity: 2 }], receive: [{ item: 'wood', quantity: 5 }] }));
    run(sim, 2);
    const prop = [...sim.proposals.values()].find((p) => p.kind === 'trade')!;
    sim.applyDecision(b, dec({ type: 'respond', proposalId: prop.id, accept: false }));
    expect(prop.status).toBe('rejected');
    expect(a.inventory).toEqual({ berries: 5 });
    expect(b.inventory).toEqual({ wood: 5 });
  });

  it('agents can exchange resources through an accepted trade', () => {
    const sim = new Simulation(cfg());
    const [a, b] = sim.agents;
    adjacent(sim, a, b);
    a.inventory = { berries: 5 }; b.inventory = { wood: 5 };
    sim.applyDecision(a, dec({ type: 'offer_trade', target: b.id, give: [{ item: 'berries', quantity: 2 }], receive: [{ item: 'wood', quantity: 3 }] }));
    run(sim, 2);
    const prop = [...sim.proposals.values()].find((p) => p.kind === 'trade')!;
    sim.applyDecision(b, dec({ type: 'respond', proposalId: prop.id, accept: true }));
    expect(a.inventory).toEqual({ berries: 3, wood: 3 });
    expect(b.inventory).toEqual({ berries: 2, wood: 2 });
    expect(sim.counters.trades).toBe(1);
  });

  it('agents can break promises, and broken promises are detected', () => {
    const sim = new Simulation(cfg());
    const [a, b] = sim.agents;
    adjacent(sim, a, b);
    a.inventory = { wood: 10 };
    sim.applyDecision(a, dec({ type: 'propose_agreement', target: b.id, terms: 'I will bring you 5 wood within the hour', obligation: { type: 'give_items', items: [{ item: 'wood', quantity: 5 }], dueInDays: 0.02 } }));
    run(sim, 2);
    const prop = [...sim.proposals.values()].find((p) => p.kind === 'agreement')!;
    sim.applyDecision(b, dec({ type: 'respond', proposalId: prop.id, accept: true }));
    const ag = [...sim.agreements.values()][0];
    expect(ag.status).toBe('active');
    run(sim, 60); // deadline passes, nothing delivered
    expect(ag.status).toBe('broken');
    expect(sim.counters.betrayals).toBeGreaterThan(0);
    expect(b.relationships[a.id].trust).toBeLessThan(0);
  });

  it('relationships change following actual interactions', () => {
    const sim = new Simulation(cfg());
    const [a, b] = sim.agents;
    adjacent(sim, a, b);
    a.inventory = { canned_food: 3 };
    b.inventory = {};
    b.satiety = 10;
    sim.applyDecision(a, dec({ type: 'give', target: b.id, items: [{ item: 'canned_food', quantity: 2 }] }));
    run(sim, 2);
    expect(b.inventory.canned_food).toBe(2);
    const r = b.relationships[a.id];
    expect(r.gratitude).toBeGreaterThan(10);
    expect(r.trust).toBeGreaterThan(0);
    expect(sim.memory.all(b.id).some((m) => m.kind === 'social' && m.about.includes(a.id))).toBe(true);
  });

  it('agents can establish a faction without human intervention', () => {
    const sim = new Simulation(cfg());
    const [a, b] = sim.agents;
    adjacent(sim, a, b);
    sim.applyDecision(a, dec({ type: 'create_group', name: 'River Collective', text: 'Share water and food', value: 'majority', kind: 'any_member' }));
    const g = [...sim.groups.values()][0];
    expect(g.name).toBe('River Collective');
    sim.applyDecision(a, dec({ type: 'invite_to_group', target: b.id }));
    run(sim, 2);
    const inv = [...sim.proposals.values()].find((p) => p.kind === 'group_invite')!;
    sim.applyDecision(b, dec({ type: 'respond', proposalId: inv.id, accept: true }));
    expect(Object.keys(g.members).sort()).toEqual([a.id, b.id].sort());
    // governance follows the group's own rule
    sim.applyDecision(a, dec({ type: 'group_propose', kind: 'rule', text: 'Stealing is prohibited' }));
    const p = [...sim.proposals.values()].find((x) => x.kind === 'group')!;
    expect(p.status).toBe('pending');
    sim.applyDecision(b, dec({ type: 'vote', proposalId: p.id, vote: 'yes' }));
    expect(g.rules.map((r) => r.text)).toContain('Stealing is prohibited');
  });

  it('agents can contribute to a shared construction project', () => {
    const sim = new Simulation(cfg());
    const [a, b] = sim.agents;
    adjacent(sim, a, b);
    a.inventory = { wood: 10 };
    b.inventory = { wood: 10 };
    sim.applyDecision(a, dec({ type: 'build', structure: 'shelter' }));
    const site = [...sim.world.structures.values()][0];
    run(sim, 3);
    sim.applyDecision(b, dec({ type: 'contribute', target: site.id }));
    run(sim, 200);
    expect(site.complete).toBe(true);
    expect(Object.keys(site.contributors)).toContain(b.id);
  });
});

describe('persistence', () => {
  it('agents retain memories after saving and loading, and the dead stay dead', async () => {
    const { Experiment } = await import('../src/server/experiment');
    const config = cfg({ name: 'persist' });
    const e1 = new Experiment('persist-test', config, () => {});
    const a = e1.sim.agents[0], dead = e1.sim.agents[1];
    e1.sim.remember(a, 'episodic', 'UNIQUE-MEMORY-777 Ava shared her food with me', 9, 'witnessed');
    e1.sim.kill(dead, 'test', null);
    for (let i = 0; i < 10; i++) e1.sim.step();
    e1.manualSave('test');
    const snap = e1.db.loadSnapshot()!;
    e1.dispose();
    const e2 = new Experiment('persist-test', config, () => {}, { state: snap.state, tick: snap.tick });
    const a2 = e2.sim.agentById.get(a.id)!;
    expect(e2.sim.memory.all(a2.id).some((m) => m.text.includes('UNIQUE-MEMORY-777'))).toBe(true);
    expect(e2.sim.agentById.get(dead.id)!.alive).toBe(false);
    expect(e2.sim.tick).toBe(snap.tick);
    // history accurately reflects the death
    e2.db.flush();
    const deaths = e2.db.queryEvents({ type: 'death', agent: dead.id });
    expect(deaths.length).toBe(1);
    expect(deaths[0].text).toContain(dead.name);
    e2.dispose();
  });
});

describe('cognition safety', () => {
  it('budget reservations cannot be exceeded by concurrent requests', () => {
    const b = new Budget(1);
    const r1 = b.reserve(0.4), r2 = b.reserve(0.4);
    expect(r1).not.toBeNull(); expect(r2).not.toBeNull();
    expect(b.reserve(0.4)).toBeNull();
    b.settle(r1!, 0.1);
    expect(b.reserve(0.4)).not.toBeNull();
    expect(b.spent + b.reserved).toBeLessThanOrEqual(1);
  });

  it('respects a zero budget: no request is sent', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key-not-real';
    const p = getProviders().anthropic;
    let calls = 0;
    const orig = p.complete;
    p.complete = async () => { calls++; throw new Error('should not be called'); };
    const config = cfg({ budgetUsd: 0, onUnavailable: 'wait', groups: [{ id: 'l', label: 'LLM', count: 3, controller: 'llm', provider: 'anthropic', model: 'claude-opus-5-5', memory: 'full', effort: 'low' }] });
    const sim = new Simulation(config);
    const cog = new Cognition(sim, config);
    cog.pump();
    await new Promise((r) => setTimeout(r, 30));
    expect(calls).toBe(0);
    expect(cog.unavailableReason).toMatch(/spending limit/);
    p.complete = orig;
  });

  it('API downtime and invalid responses do not corrupt world state', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key-not-real';
    const p = getProviders().anthropic;
    const orig = p.complete;
    let n = 0;
    p.complete = async () => {
      n++;
      if (n % 2) throw new ProviderError('Service unavailable', 401, false);
      return { text: 'not json at all {', usage: { input: 10, output: 5, cacheRead: 0, cacheWrite: 0 }, servedModel: 'claude-opus-5-5', stopReason: 'end_turn' };
    };
    const config = cfg({ budgetUsd: 5, onUnavailable: 'wait', groups: [{ id: 'l', label: 'LLM', count: 4, controller: 'llm', provider: 'anthropic', model: 'claude-opus-5-5', memory: 'full', effort: 'low' }] });
    const sim = new Simulation(config);
    const cog = new Cognition(sim, config);
    const snapshot = sim.agents.map((a) => ({ inv: JSON.stringify(a.inventory), alive: a.alive }));
    for (let i = 0; i < 40; i++) { cog.pump(); sim.step(); await new Promise((r) => setTimeout(r, 2)); }
    await new Promise((r) => setTimeout(r, 50));
    expect(n).toBeGreaterThan(0);
    sim.agents.forEach((a, i) => { expect(JSON.stringify(a.inventory)).toBe(snapshot[i].inv); expect(a.alive).toBe(snapshot[i].alive); expect(a.pending).toBe(false); });
    expect(cog.stats.failures + cog.stats.invalid).toBeGreaterThan(0);
    expect(cog.budget.reserved).toBe(0);
    p.complete = orig;
  });
});

describe('scale', () => {
  it('100 agents coexist without unacceptable performance problems', () => {
    const sim = new Simulation(cfg({ mapSize: 'medium', wildlife: true }, 100));
    // traditional brains decide directly to exercise the full action set
    const t0 = performance.now();
    let decisions = 0;
    const cog = new Cognition(sim, sim.config);
    for (let i = 0; i < 400; i++) { cog.pump(); sim.step(); }
    decisions = cog.stats.traditionalDecisions;
    const perTick = (performance.now() - t0) / 400;
    expect(sim.agents.length).toBe(100);
    expect(decisions).toBeGreaterThan(100);
    expect(perTick).toBeLessThan(25);
  }, 60000);
});
