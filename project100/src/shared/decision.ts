import { z } from 'zod';

/**
 * The structured decision every cognitive controller (language model, traditional AI or mock)
 * must return. The simulation validates it with this schema and then validates each action
 * against world state before anything happens.
 */

export const ACTION_TYPES = [
  // movement
  'move_to', 'explore', 'follow', 'flee', 'wait', 'guard', 'hide', 'continue',
  // survival & items
  'gather', 'drink', 'collect_water', 'eat', 'hunt', 'fish', 'sleep', 'craft', 'treat', 'search',
  'pick_up', 'loot', 'drop', 'equip', 'store', 'take', 'plant', 'harvest', 'add_fuel',
  // social
  'talk', 'say', 'end_conversation', 'give', 'pay', 'offer_trade', 'propose_agreement', 'respond',
  'share_location', 'steal',
  // organisations
  'create_group', 'join_group', 'invite_to_group', 'leave_group', 'group_propose', 'vote',
  // construction
  'build', 'contribute', 'repair', 'upgrade', 'lock',
  // conflict
  'attack', 'attack_structure', 'throw', 'force_open', 'blast', 'surrender',
] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

/** Social actions that do not replace the current physical plan; the previous plan resumes afterwards. */
export const QUICK_ACTIONS: ReadonlySet<string> = new Set([
  'say', 'end_conversation', 'respond', 'vote', 'create_group', 'leave_group', 'group_propose', 'equip', 'eat', 'pay', 'continue', 'drop',
]);

export const DIRECTIONS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'] as const;

const ItemQty = z.object({ item: z.string().max(60), quantity: z.number().int().min(1).max(999) });
export type ItemQty = z.infer<typeof ItemQty>;

const str = (n: number) => z.string().max(n);

export const ActionSchema = z.object({
  type: z.enum(ACTION_TYPES),
  target: str(80).optional().nullable(),
  x: z.number().optional().nullable(),
  y: z.number().optional().nullable(),
  x2: z.number().optional().nullable(),
  y2: z.number().optional().nullable(),
  landmark: str(80).optional().nullable(),
  direction: z.enum(DIRECTIONS).optional().nullable(),
  resource: str(40).optional().nullable(),
  item: str(60).optional().nullable(),
  quantity: z.number().int().min(0).max(999).optional().nullable(),
  items: z.array(ItemQty).max(12).optional().nullable(),
  give: z.array(ItemQty).max(12).optional().nullable(),
  receive: z.array(ItemQty).max(12).optional().nullable(),
  message: str(600).optional().nullable(),
  terms: str(600).optional().nullable(),
  obligation: z.object({
    type: z.enum(['give_items', 'pay', 'non_aggression', 'none']),
    items: z.array(ItemQty).max(8).optional().nullable(),
    currency: str(40).optional().nullable(),
    amount: z.number().min(0).max(1e6).optional().nullable(),
    dueInDays: z.number().min(0).max(60).optional().nullable(),
  }).optional().nullable(),
  proposalId: str(40).optional().nullable(),
  accept: z.boolean().optional().nullable(),
  vote: z.enum(['yes', 'no']).optional().nullable(),
  structure: str(40).optional().nullable(),
  text: str(400).optional().nullable(),
  name: str(60).optional().nullable(),
  kind: str(40).optional().nullable(),
  value: str(80).optional().nullable(),
  role: str(40).optional().nullable(),
  mode: str(30).optional().nullable(),
  minutes: z.number().min(1).max(720).optional().nullable(),
  forGroup: z.boolean().optional().nullable(),
});
export type Action = z.infer<typeof ActionSchema>;

export const RECONSIDER_KEYS = [
  'task_completed', 'task_failed', 'conversation_completed', 'message_received', 'immediate_threat', 'attacked',
  'critical_hunger', 'critical_thirst', 'low_health', 'exhausted', 'new_agent_nearby', 'proposal_received',
  'nightfall', 'morning', 'item_received', 'ally_in_danger', 'death_witnessed', 'supply_drop', 'season_change', 'zone_closing',
] as const;

export const DecisionSchema = z.object({
  thought: z.string().max(1200),
  emotion: z.string().max(40),
  shortTermGoal: z.string().max(300),
  longTermGoal: z.string().max(300),
  action: ActionSchema,
  then: z.array(ActionSchema).max(4).optional().nullable(),
  reconsiderWhen: z.array(z.string().max(40)).max(10).optional().nullable(),
  combatStance: z.enum(['fight', 'flee', 'surrender', 'hold']).optional().nullable(),
  relationshipNotes: z.array(z.object({
    agentId: z.string().max(20),
    trust: z.number().min(-20).max(20).optional().nullable(),
    affinity: z.number().min(-20).max(20).optional().nullable(),
    note: z.string().max(200).optional().nullable(),
  })).max(6).optional().nullable(),
  remember: z.string().max(400).optional().nullable(),
});
export type Decision = z.infer<typeof DecisionSchema>;

/** Reflection returned once per in-world day by agents with full memory. */
export const ReflectionSchema = z.object({
  summary: z.string().max(1500),
  beliefs: z.array(z.string().max(300)).max(8),
  longTermGoal: z.string().max(300),
  selfImage: z.string().max(400),
  impressions: z.array(z.object({ agentId: z.string().max(20), note: z.string().max(200) })).max(8).optional().nullable(),
});
export type Reflection = z.infer<typeof ReflectionSchema>;

/** JSON Schema of the decision, given to providers that support constrained output. */
export function decisionJsonSchema(): Record<string, unknown> {
  const itemQty = {
    type: 'object', additionalProperties: false,
    properties: { item: { type: 'string' }, quantity: { type: 'integer' } }, required: ['item', 'quantity'],
  };
  const action = {
    type: 'object', additionalProperties: false,
    properties: {
      type: { type: 'string', enum: [...ACTION_TYPES] },
      target: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, x2: { type: 'number' }, y2: { type: 'number' },
      landmark: { type: 'string' }, direction: { type: 'string', enum: [...DIRECTIONS] },
      resource: { type: 'string' }, item: { type: 'string' }, quantity: { type: 'integer' },
      items: { type: 'array', items: itemQty }, give: { type: 'array', items: itemQty }, receive: { type: 'array', items: itemQty },
      message: { type: 'string' }, terms: { type: 'string' },
      obligation: {
        type: 'object', additionalProperties: false,
        properties: {
          type: { type: 'string', enum: ['give_items', 'pay', 'non_aggression', 'none'] },
          items: { type: 'array', items: itemQty }, currency: { type: 'string' }, amount: { type: 'number' }, dueInDays: { type: 'number' },
        },
        required: ['type'],
      },
      proposalId: { type: 'string' }, accept: { type: 'boolean' }, vote: { type: 'string', enum: ['yes', 'no'] },
      structure: { type: 'string' }, text: { type: 'string' }, name: { type: 'string' }, kind: { type: 'string' },
      value: { type: 'string' }, role: { type: 'string' }, mode: { type: 'string' }, minutes: { type: 'number' }, forGroup: { type: 'boolean' },
    },
    required: ['type'],
  };
  return {
    type: 'object', additionalProperties: false,
    properties: {
      thought: { type: 'string' }, emotion: { type: 'string' },
      shortTermGoal: { type: 'string' }, longTermGoal: { type: 'string' },
      action, then: { type: 'array', items: action },
      reconsiderWhen: { type: 'array', items: { type: 'string' } },
      combatStance: { type: 'string', enum: ['fight', 'flee', 'surrender', 'hold'] },
      relationshipNotes: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false,
          properties: { agentId: { type: 'string' }, trust: { type: 'number' }, affinity: { type: 'number' }, note: { type: 'string' } },
          required: ['agentId'],
        },
      },
      remember: { type: 'string' },
    },
    required: ['thought', 'emotion', 'shortTermGoal', 'longTermGoal', 'action'],
  };
}

/** Extracts and validates a decision from raw model text. Never throws. */
export function parseDecisionText(raw: string): { ok: true; decision: Decision } | { ok: false; error: string } {
  const json = extractJson(raw);
  if (json === undefined) return { ok: false, error: 'Response contained no JSON object.' };
  const res = DecisionSchema.safeParse(normaliseDecision(json));
  if (!res.success) {
    const issues = res.error.issues.slice(0, 4).map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
    return { ok: false, error: 'Schema validation failed: ' + issues };
  }
  return { ok: true, decision: res.data };
}

export function parseReflectionText(raw: string): { ok: true; reflection: Reflection } | { ok: false; error: string } {
  const json = extractJson(raw);
  if (json === undefined) return { ok: false, error: 'Response contained no JSON object.' };
  const res = ReflectionSchema.safeParse(json);
  if (!res.success) return { ok: false, error: 'Reflection schema validation failed: ' + res.error.issues[0]?.message };
  return { ok: true, reflection: res.data };
}

/** Light, lossless normalisation of common model formatting slips (numbers as strings, clamping ranges). */
function normaliseDecision(j: any): any {
  if (!j || typeof j !== 'object') return j;
  const fixAction = (a: any) => {
    if (!a || typeof a !== 'object') return a;
    for (const k of ['x', 'y', 'x2', 'y2', 'quantity', 'minutes']) {
      if (typeof a[k] === 'string' && a[k].trim() !== '' && !isNaN(Number(a[k]))) a[k] = Number(a[k]);
    }
    if (typeof a.quantity === 'number') a.quantity = Math.max(0, Math.min(999, Math.round(a.quantity)));
    if (typeof a.type === 'string') a.type = a.type.trim().toLowerCase();
    for (const list of ['items', 'give', 'receive']) {
      if (Array.isArray(a[list])) {
        a[list] = a[list].map((iq: any) => ({ ...iq, quantity: Math.max(1, Math.round(Number(iq?.quantity ?? 1))) }));
      }
    }
    return a;
  };
  j.action = fixAction(j.action);
  if (Array.isArray(j.then)) j.then = j.then.slice(0, 4).map(fixAction);
  if (Array.isArray(j.relationshipNotes)) {
    j.relationshipNotes = j.relationshipNotes.slice(0, 6).map((r: any) => ({
      ...r,
      trust: typeof r?.trust === 'number' ? Math.max(-20, Math.min(20, r.trust)) : r?.trust,
      affinity: typeof r?.affinity === 'number' ? Math.max(-20, Math.min(20, r.affinity)) : r?.affinity,
    }));
  }
  for (const k of ['thought', 'shortTermGoal', 'longTermGoal']) if (typeof j[k] === 'string') j[k] = j[k].slice(0, 1200);
  if (typeof j.emotion === 'string') j.emotion = j.emotion.slice(0, 40);
  return j;
}

export function extractJson(raw: string): unknown | undefined {
  if (!raw) return undefined;
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) text = fence[1].trim();
  try { return JSON.parse(text); } catch { /* fall through */ }
  const start = text.indexOf('{');
  if (start < 0) return undefined;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) {
        try { return JSON.parse(text.slice(start, i + 1)); } catch { return undefined; }
      }
    }
  }
  return undefined;
}
