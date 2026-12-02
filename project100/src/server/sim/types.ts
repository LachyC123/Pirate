import type { Appearance } from '../../shared/protocol';
import type { ControllerKind, ProviderId } from '../../shared/config';
import type { Action, Decision } from '../../shared/decision';
import type { AnimalKind, NodeKind, Skill, Trait } from '../../shared/catalog';

export type Inventory = Record<string, number>;

export interface ResourceNode {
  id: number;
  kind: NodeKind;
  x: number; y: number;
  amount: number;
  max: number;
  /** Units regained per in-world day. */
  regen: number;
}

export interface Container {
  id: string;
  kind: string;
  x: number; y: number;
  ruinId: string;
  inventory: Inventory;
  searchedBy: string[];
  /** Loot table to refill from; defaults to the ruin's kind. */
  loot?: string;
  /** In-world minutes after being emptied before it refills; absent = never refills. */
  refillMinutes?: number;
  /** Tick it was found empty (refill countdown), or null/absent while it holds something. */
  emptiedTick?: number | null;
}

export type MonumentKind = 'scrapyard' | 'radio_station' | 'military_outpost';

/** A walled compound with refilling crates; harder monuments hold better loot and are guarded. */
export interface Monument {
  id: string;
  kind: MonumentKind;
  name: string;
  /** 1 easy, 2 medium, 3 hard. */
  tier: number;
  x: number; y: number; w: number; h: number;
  cx: number; cy: number;
  recycler: [number, number] | null;
  turrets: [number, number][];
}

export interface Ruin {
  id: string;
  kind: 'house' | 'hospital' | 'warehouse' | 'factory' | 'police' | 'farmstead' | 'store';
  name: string;
  townId: string;
  x: number; y: number; w: number; h: number;
  door: [number, number];
}

export interface Landmark {
  id: string;
  name: string;
  kind: 'town' | 'lake' | 'forest' | 'mountains' | 'bridge' | 'hospital' | 'warehouse' | 'factory' | 'police' | 'farm' | 'coast' | 'hills' | 'settlement' | 'monument' | 'custom';
  x: number; y: number;
  desc: string;
}

export interface Structure {
  id: string;
  type: string;
  x: number; y: number; w: number; h: number;
  ownerId: string | null;
  groupId: string | null;
  complete: boolean;
  labor: number;
  delivered: Inventory;
  hp: number;
  maxHp: number;
  inventory: Inventory;
  label?: string;
  createdTick: number;
  completedTick?: number;
  /** campfire: tick until which it burns. */
  litUntil?: number;
  /** farm: planted tick, or null. */
  plantedTick?: number | null;
  cropReadyTick?: number | null;
  /** watchtower / guard. */
  occupant?: string | null;
  contributors: Record<string, number>;
  /** 0 wood, 1 stone, 2 metal */
  tier?: number;
  locked?: boolean;
  lockHp?: number;
  lockMaxHp?: number;
  thefts?: { tick: number; items: string; thief: string | null }[];
  /** Part of a monument (recycler, guard turret): ownerless, rebuilt by the world. */
  monumentId?: string;
}

export interface Animal {
  id: string;
  kind: AnimalKind;
  x: number; y: number;
  hp: number;
  facing: number;
  anim: string;
  tx: number; ty: number;
  fleeFrom?: string | null;
  targetAgent?: string | null;
  homeX: number; homeY: number;
  cooldown: number;
}

export interface Corpse {
  id: string;
  agentId: string;
  name: string;
  x: number; y: number;
  diedTick: number;
  inventory: Inventory;
  buried: boolean;
}

export interface GroundItem { id: string; x: number; y: number; inventory: Inventory; droppedTick: number; droppedBy: string | null }

export interface Relationship {
  trust: number;        // -100..100
  affinity: number;     // friendship, -100..100
  fear: number;         // 0..100
  respect: number;      // -100..100
  loyalty: number;      // 0..100
  suspicion: number;    // 0..100
  gratitude: number;    // 0..100
  resentment: number;   // 0..100
  familiarity: number;  // 0..100
  notes: string[];
  lastInteractionTick: number;
  interactions: number;
}

export interface KnownAgent {
  id: string;
  nameKnown: boolean;
  name: string;
  lastSeenTick: number;
  x: number; y: number;
  groupName: string | null;
  lastSeenDoing: string;
  /** Believed dead, and how they know. */
  believedDead?: string;
}

export interface KnownPlace {
  id: string;
  name: string;
  kind: string;
  x: number; y: number;
  source: string; // 'seen' | 'told:<agentId>'
  tick: number;
  note?: string;
}

export interface Task {
  type: string;
  action: Action;
  phase: number;
  startedTick: number;
  data: Record<string, any>;
  /** Social actions are 'quick': the previous plan resumes afterwards. */
  quick?: boolean;
}

export interface Feedback { tick: number; text: string; kind: 'result' | 'failure' | 'event' | 'message' }

export interface Agent {
  id: string;
  index: number;
  name: string;
  alive: boolean;
  bornTick: number;
  deathTick: number | null;
  causeOfDeath: string | null;
  background: string;
  appearance: Appearance;
  personality: Record<Trait, number>;
  skills: Record<Skill, number>;
  modelGroupId: string;
  controller: ControllerKind;
  provider: ProviderId | null;
  model: string | null;
  memoryProfile: 'full' | 'short' | 'none';
  effort: 'low' | 'medium' | 'high';
  /** Set while a genuine model is unavailable and the observer explicitly enabled the traditional fallback. */
  fallbackActive: boolean;

  x: number; y: number;
  facing: number;
  anim: string;
  path: [number, number][] | null;
  pathIndex: number;
  pathGoal: [number, number] | null;

  health: number;
  satiety: number;
  hydration: number;
  energy: number;
  bleeding: number;
  illness: number;
  cold: number;
  sleeping: boolean;
  sleepingIn: string | null;
  surrenderedTo: string | null;
  surrenderTick: number;

  inventory: Inventory;
  equipped: { weapon: string | null; armor: string | null; head?: string | null };
  currency: Record<string, number>;

  // cognition
  thought: string;
  emotion: string;
  shortTermGoal: string;
  longTermGoal: string;
  beliefs: string[];
  selfImage: string;
  combatStance: 'fight' | 'flee' | 'surrender' | 'hold';
  reconsiderWhen: string[];
  task: Task | null;
  queue: Action[];
  suspendedQueue: Action[] | null;
  feedback: Feedback[];
  triggers: string[];
  pending: boolean;
  pendingSince: number;
  lastDecisionTick: number;
  decisionCount: number;
  invalidDecisions: number;
  failedActions: number;
  completedActions: number;
  lastReflectionDay: number;
  lastDecision: Decision | null;
  awaitingReplyFrom: string | null;
  lastAttackedBy: string | null;
  lastAttackedTick: number;
  combatTarget: string | null;

  // knowledge
  explored: Uint8Array; // per 8x8 chunk
  knownPlaces: Record<string, KnownPlace>;
  knownAgents: Record<string, KnownAgent>;
  knownNodes: Record<number, { k: NodeKind; x: number; y: number; seen: number; a: number }>;
  knownStructures: Record<string, { type: string; x: number; y: number; owner: string | null; group: string | null; seen: number; complete: boolean }>;
  relationships: Record<string, Relationship>;
  groupId: string | null;
  conversationId: string | null;

  stats: { foodEaten: number; gathered: Record<string, number>; given: number; received: number; damageDealt: number; kills: number; treated: number; built: number; conversations: number; stolen: number; trades?: number; raids?: number; farmed?: number; searched?: number; crafted?: Record<string, number>; damageTaken?: number };
}

export interface Message { tick: number; speakerId: string; text: string; addressee: string | null; hearers: string[] }

export interface Conversation {
  id: string;
  participants: string[];
  messages: Message[];
  startedTick: number;
  lastTick: number;
  x: number; y: number;
  active: boolean;
}

export type ProposalKind = 'trade' | 'agreement' | 'group_invite' | 'group';

export interface Proposal {
  id: string;
  kind: ProposalKind;
  fromId: string;
  toId: string | null;
  groupId: string | null;
  createdTick: number;
  expiresTick: number;
  status: 'pending' | 'accepted' | 'rejected' | 'expired' | 'failed' | 'passed';
  give?: { item: string; quantity: number }[];
  receive?: { item: string; quantity: number }[];
  terms?: string;
  obligation?: Action['obligation'];
  groupAction?: { kind: string; target?: string | null; text?: string | null; value?: string | null; role?: string | null; amount?: number | null };
  votes: Record<string, 'yes' | 'no'>;
  resolution?: string;
}

export interface Agreement {
  id: string;
  proposalId: string;
  parties: string[];
  terms: string;
  createdTick: number;
  obligation: { type: string; from: string; to: string; items: { item: string; quantity: number }[]; currency?: string | null; amount?: number | null; dueTick: number | null; delivered: Record<string, number>; deliveredAmount: number } | null;
  nonAggression: boolean;
  status: 'active' | 'fulfilled' | 'broken';
  brokenBy?: string | null;
}

export interface GroupProposalRecord { id: string; tick: number; kind: string; summary: string; status: string }

export interface Group {
  id: string;
  name: string;
  description: string;
  color: string;
  founderId: string;
  leaderId: string | null;
  members: Record<string, { role: string; joinedTick: number }>;
  decisionRule: 'leader' | 'majority' | 'consensus';
  admissionPolicy: 'open' | 'any_member' | 'leader' | 'vote';
  rules: { id: string; text: string; proposedBy: string; adoptedTick: number }[];
  relations: Record<string, 'allied' | 'neutral' | 'hostile' | 'truce' | 'trade_partners'>;
  createdTick: number;
  dissolved: boolean;
  history: GroupProposalRecord[];
  currency: string | null;
  treasury?: number;
}

export interface Settlement { id: string; name: string; x: number; y: number; structureIds: string[]; groupId: string | null; foundedTick: number; residents: number }

export interface WorldEvent {
  id: number;
  tick: number;
  type: string;
  text: string;
  importance: number;
  actors: string[];
  x?: number; y?: number;
  data?: Record<string, unknown>;
  /** Witness radius in tiles; 0 = private to actors; -1 = not witnessable (observer/archive only). */
  radius: number;
}

export type { Action, Decision, AnimalKind };
