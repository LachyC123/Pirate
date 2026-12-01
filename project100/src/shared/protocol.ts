/**
 * Wire types between the authoritative server and the spectator client.
 * The client only ever receives observer-side data; it can never write simulation state
 * except through the explicit control endpoints.
 */
import type { ExperimentConfig, ControllerKind } from './config';

export interface WorldStatic {
  width: number;
  height: number;
  seed: string;
  /** base64 Uint8Array of terrain codes, row-major. */
  terrain: string;
  regions: { id: number; name: string; cx: number; cy: number }[];
  /** base64 Uint8Array of region ids per tile. */
  regionMap: string;
  landmarks: LandmarkView[];
  ruins: RuinView[];
}

export interface LandmarkView { id: string; name: string; kind: string; x: number; y: number; desc: string }
export interface RuinView { id: string; kind: string; x: number; y: number; w: number; h: number; door: [number, number]; name: string }

export interface NodeView { id: number; k: string; x: number; y: number; a: number; m: number }
export interface StructureView {
  id: string; type: string; x: number; y: number; w: number; h: number;
  complete: boolean; progress: number; hp: number; maxHp: number;
  owner: string | null; group: string | null; label?: string; lit?: boolean; crop?: number;
  tier?: number; locked?: boolean;
}
export interface ContainerView { id: string; x: number; y: number; kind: string; empty: boolean; drop?: boolean }

/** Compact per-agent frame used for rendering (sent ~5 times a second). */
export interface AgentFrame {
  id: string;
  x: number; y: number;
  f: number;          // facing 0=down 1=left 2=right 3=up
  a: string;          // animation: idle|walk|work|attack|sleep|dead|talk|build|eat
  w?: string;         // weapon or tool in hand
  ar?: string;        // body armour worn
  hd?: string;        // head armour worn
  sh?: string;        // shield carried in the off hand
  h: number;          // health
  g?: string;         // group id
  s?: number;         // status flags bitmask (see FLAG_*)
  tx?: number; ty?: number; // current destination
}
export const FLAG_PENDING = 1, FLAG_BLEEDING = 2, FLAG_ILL = 4, FLAG_FIGHTING = 8, FLAG_TALKING = 16, FLAG_BUILDING = 32, FLAG_LEADER = 64, FLAG_FALLBACK = 128, FLAG_SURRENDERED = 256, FLAG_HIDDEN = 512;

/** Smoke cloud or flare on the ground. */
export interface ZoneView { k: 'smoke' | 'flare'; x: number; y: number; r: number; left: number }

export interface AnimalFrame { id: string; k: string; x: number; y: number; f: number; a: string }
export interface CorpseView { id: string; agentId: string; name: string; x: number; y: number; diedTick: number }

export interface AgentSummary {
  id: string; name: string; alive: boolean; groupLabel: string; controller: ControllerKind; model: string;
  provider: string; groupId: string | null; groupName: string | null; isLeader: boolean;
  health: number; satiety: number; hydration: number; energy: number;
  action: string; emotion: string; thought: string; status: 'thinking' | 'acting' | 'idle' | 'dead' | 'fallback';
  appearance: Appearance; fighting: boolean; talking: boolean; building: boolean; injured: boolean; playstyle: string | null;
}

export interface Appearance { skin: number; hair: number; hairStyle: number; shirt: number; pants: number; build: number; accessory: number }

export interface GroupView {
  id: string; name: string; description: string; color: string; leaderId: string | null; founderId: string;
  members: { id: string; role: string }[]; decisionRule: string; admissionPolicy: string;
  rules: { id: string; text: string; adoptedTick: number }[]; relations: Record<string, string>;
  createdTick: number; dissolved: boolean; currency?: string | null;
}

export interface SettlementView { id: string; name: string; x: number; y: number; structures: number; groupId: string | null; residents: number }

export interface WorldEventView {
  id: number; tick: number; type: string; text: string; importance: number;
  actors: string[]; x?: number; y?: number; data?: Record<string, unknown>;
}

export interface StatsView {
  tick: number; timeLabel: string; day: number; darkness: number; weather: string;
  alive: number; dead: number; factions: number; settlements: number; structures: number;
  running: boolean; speed: number; timeMode: string; blockedOnCognition: number;
  api: { requests: number; inFlight: number; queued: number; failures: number; invalid: number; inputTokens: number; outputTokens: number; costUsd: number; reservedUsd: number; budgetUsd: number; status: string; avgLatencyMs: number };
  ended: string | null; pausedReason: string | null; zone?: { x: number; y: number; r: number; active?: boolean; startsIn?: number; finalR?: number; endsIn?: number } | null;
  sandbox: boolean; interventions: number;
  season?: { season: string; dayOfSeason: number; daysLeft: number } | null;
}

export type ServerMessage =
  | { t: 'hello'; experimentId: string | null; config: ExperimentConfig | null }
  | { t: 'static'; world: WorldStatic; nodes: NodeView[]; containers: ContainerView[] }
  | { t: 'frame'; tick: number; agents: AgentFrame[]; animals: AnimalFrame[]; zones?: ZoneView[] }
  | { t: 'structures'; structures: StructureView[]; corpses: CorpseView[]; settlements: SettlementView[] }
  | { t: 'nodes'; nodes: NodeView[] }
  | { t: 'containers'; containers: ContainerView[] }
  | { t: 'events'; events: WorldEventView[] }
  | { t: 'chat'; lines: { agentId: string; to: string | null; conv: string; text: string; tick: number; heard: number }[] }
  | { t: 'speech'; agentId: string; text: string; tick: number; kind: 'say' | 'think'; to?: string | null; conv?: string; heard?: number }
  | { t: 'fx'; kind: 'arrow' | 'bullet' | 'hit' | 'death' | 'explosion' | 'throw' | 'rocket' | 'fire'; x: number; y: number; x2?: number; y2?: number }
  | { t: 'stats'; stats: StatsView }
  | { t: 'agents'; agents: AgentSummary[] }
  | { t: 'groups'; groups: GroupView[] }
  | { t: 'territory'; w: number; h: number; cell: number; owners: (string | null)[] };
