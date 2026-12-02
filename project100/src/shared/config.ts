import { z } from 'zod';

export const PROVIDER_IDS = ['anthropic', 'openai', 'gemini', 'openrouter', 'local'] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

/**
 * How an agent's cognitive layer is powered.
 * - llm: a genuine language model behind a configured provider.
 * - traditional: the programmed utility-AI baseline (no API calls).
 * - mock: the deterministic mock "LLM" used for development and tests. Never genuine intelligence.
 */
export const CONTROLLERS = ['llm', 'traditional', 'mock'] as const;
export type ControllerKind = (typeof CONTROLLERS)[number];

export const ModelGroupSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().min(1).max(60),
  count: z.number().int().min(0).max(100),
  controller: z.enum(CONTROLLERS),
  provider: z.enum(PROVIDER_IDS).optional(),
  model: z.string().max(120).optional(),
  /** full = episodic + long-term memory and nightly reflection; short = last day only; none = working memory only. */
  memory: z.enum(['full', 'short', 'none']).default('full'),
  effort: z.enum(['low', 'medium', 'high']).default('low'),
});
export type ModelGroup = z.infer<typeof ModelGroupSchema>;

export const ExperimentConfigSchema = z.object({
  name: z.string().min(1).max(80),
  preset: z.string().max(40).default('custom'),
  seed: z.string().min(1).max(40),
  mapSize: z.enum(['small', 'medium', 'large']).default('medium'),
  groups: z.array(ModelGroupSchema).min(1).max(8),
  personality: z.enum(['random', 'identical', 'moderate']).default('random'),
  resourceAbundance: z.number().min(0.2).max(3).default(1),
  regeneration: z.number().min(0).max(3).default(1),
  startingEquipment: z.enum(['none', 'basic', 'random']).default('basic'),
  difficulty: z.enum(['gentle', 'normal', 'harsh']).default('normal'),
  combatLethality: z.number().min(0.25).max(3).default(1),
  /** Real seconds one in-world day lasts at 1x speed. */
  dayLengthSeconds: z.number().min(60).max(3600).default(360),
  /** Longest an agent goes without a fresh cognitive decision, in in-world minutes. */
  decisionIntervalMinutes: z.number().min(15).max(720).default(150),
  /** Minimum in-world minutes between two decisions of the same agent (except urgent ones). */
  minDecisionGapMinutes: z.number().min(0).max(240).default(10),
  /** Multiplier on how readily agents notice and can start conversations. */
  communicationRange: z.number().min(3).max(12).default(6),
  spawn: z.enum(['scattered', 'clustered', 'coast', 'center']).default('scattered'),
  memoryCapacity: z.number().int().min(4).max(60).default(18),
  reflection: z.boolean().default(true),
  budgetUsd: z.number().min(0).max(100000).default(10),
  maxDays: z.number().min(0).max(10000).default(0),
  victory: z.enum(['none', 'last_individual', 'last_group']).default('none'),
  timeMode: z.enum(['realtime', 'fair']).default('fair'),
  concurrency: z.number().int().min(1).max(64).default(8),
  requestsPerMinute: z.number().int().min(1).max(4000).default(120),
  requestTimeoutSec: z.number().min(5).max(600).default(90),
  maxOutputTokens: z.number().int().min(256).max(32000).default(3000),
  onUnavailable: z.enum(['pause', 'fallback_traditional', 'wait']).default('pause'),
  sandbox: z.boolean().default(false),
  shrinkingZone: z.boolean().default(false),
  /** Endgame: after normal play, a safe zone closes in until one person or group is left. */
  endgame: z.boolean().default(false),
  endgameStartDay: z.number().min(0.25).max(365).default(8),
  endgameDays: z.number().min(0.25).max(60).default(4),
  storePrompts: z.boolean().default(true),
  autosaveMinutes: z.number().min(30).max(2880).default(240),
  wildlife: z.boolean().default(true),
  /** Seasons change every N days; winter is cold and plants stop growing. */
  seasons: z.boolean().default(false),
  seasonLengthDays: z.number().min(1).max(60).default(5),
  /** Supply crates dropped from the sky at random places, marked by red smoke. */
  supplyDrops: z.enum(['off', 'rare', 'frequent']).default('off'),
  /**
   * Monuments: walled compounds with refilling crates, recyclers and guard turrets.
   * Left unset by worlds created before monuments existed, so their maps stay unchanged.
   */
  monuments: z.boolean().optional(),
});
export type ExperimentConfig = z.infer<typeof ExperimentConfigSchema>;

export function totalAgents(c: Pick<ExperimentConfig, 'groups'>): number {
  return c.groups.reduce((s, g) => s + g.count, 0);
}

const DEFAULT_MODEL = { provider: 'anthropic' as const, model: 'claude-opus-5-5' };

function base(name: string, preset: string): ExperimentConfig {
  return ExperimentConfigSchema.parse({
    name, preset, seed: 'genesis-' + Math.floor(Math.random() * 1e6), monuments: true,
    groups: [{ id: 'g1', label: 'Claude', count: 100, controller: 'llm', ...DEFAULT_MODEL }],
  });
}

export interface PresetInfo { id: string; title: string; summary: string; build: () => ExperimentConfig }

export const PRESETS: PresetInfo[] = [
  {
    id: 'standard', title: 'Standard civilization',
    summary: '100 agents, moderate resources, no factions. The baseline experiment.',
    build: () => base('Standard civilization', 'standard'),
  },
  {
    id: 'scarcity', title: 'Extreme scarcity',
    summary: 'Food, water sources and medicine are sharply limited; harsher nights.',
    build: () => ({ ...base('Extreme scarcity', 'scarcity'), resourceAbundance: 0.35, regeneration: 0.4, difficulty: 'harsh', startingEquipment: 'none' }),
  },
  {
    id: 'model_competition', title: 'AI model competition',
    summary: 'Four groups of 25 agents on different models share one world.',
    build: () => ({
      ...base('AI model competition', 'model_competition'),
      groups: [
        { id: 'claude', label: 'Claude Opus 5.5', count: 25, controller: 'llm', provider: 'anthropic', model: 'claude-opus-5-5', memory: 'full', effort: 'low' },
        { id: 'claude-sonnet', label: 'Claude Sonnet 5.5', count: 25, controller: 'llm', provider: 'anthropic', model: 'claude-sonnet-5-5', memory: 'full', effort: 'low' },
        { id: 'gpt', label: 'OpenAI', count: 25, controller: 'llm', provider: 'openai', model: 'gpt-5-mini', memory: 'full', effort: 'low' },
        { id: 'gemini', label: 'Gemini', count: 25, controller: 'llm', provider: 'gemini', model: 'gemini-2.5-flash', memory: 'full', effort: 'low' },
      ],
    }),
  },
  {
    id: 'identical_minds', title: 'Identical minds',
    summary: 'Every agent starts with exactly the same personality; only experience differs.',
    build: () => ({ ...base('Identical minds', 'identical_minds'), personality: 'identical' }),
  },
  {
    id: 'memory_experiment', title: 'Memory experiment',
    summary: 'Equal groups with full memory, one day of memory, and working memory only.',
    build: () => ({
      ...base('Memory experiment', 'memory_experiment'),
      groups: [
        { id: 'full', label: 'Full memory', count: 34, controller: 'llm', ...DEFAULT_MODEL, memory: 'full', effort: 'low' },
        { id: 'short', label: 'One-day memory', count: 33, controller: 'llm', ...DEFAULT_MODEL, memory: 'short', effort: 'low' },
        { id: 'none', label: 'No memory', count: 33, controller: 'llm', ...DEFAULT_MODEL, memory: 'none', effort: 'low' },
      ],
    }),
  },
  {
    id: 'trad_vs_llm', title: 'Traditional AI versus LLM',
    summary: '50 programmed utility-AI agents and 50 language-model agents.',
    build: () => ({
      ...base('Traditional AI versus LLM', 'trad_vs_llm'),
      groups: [
        { id: 'llm', label: 'Language model', count: 50, controller: 'llm', ...DEFAULT_MODEL, memory: 'full', effort: 'low' },
        { id: 'trad', label: 'Traditional AI', count: 50, controller: 'traditional', memory: 'full', effort: 'low' },
      ],
    }),
  },
  {
    id: 'battle_royale', title: 'One-life battle royale',
    summary: 'A safe zone shrinks each day. Last survivor wins; alliances remain possible.',
    build: () => ({ ...base('One-life battle royale', 'battle_royale'), shrinkingZone: true, victory: 'last_individual', startingEquipment: 'random', mapSize: 'small' }),
  },
  {
    id: 'wasteland', title: 'Wasteland (Rust-like)',
    summary: 'Harsh world with seasons and brutal winters, frequent supply drops, locks and raiding. Every play style has a payoff; nobody is told which to choose.',
    build: () => ({
      ...base('Wasteland', 'wasteland'), difficulty: 'normal', resourceAbundance: 0.75, regeneration: 0.75, startingEquipment: 'random',
      combatLethality: 1.2, seasons: true, seasonLengthDays: 4, supplyDrops: 'frequent',
    }),
  },
  {
    id: 'mock_demo', title: 'Offline demo (mock AI)',
    summary: 'No API key needed. 40 agents driven by the deterministic MOCK provider. Not genuine intelligence.',
    build: () => ({
      ...base('Offline demo (mock AI)', 'mock_demo'),
      groups: [
        { id: 'mock', label: 'Mock LLM', count: 25, controller: 'mock', memory: 'full', effort: 'low' },
        { id: 'trad', label: 'Traditional AI', count: 15, controller: 'traditional', memory: 'full', effort: 'low' },
      ],
      budgetUsd: 0, timeMode: 'realtime',
    }),
  },
];

export const MAP_SIZES = { small: [128, 96], medium: [192, 144], large: [256, 192] } as const;
