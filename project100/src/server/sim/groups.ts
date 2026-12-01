import type { Simulation } from './simulation';
import type { Agent, Group, Proposal } from './types';
import { createProposal } from './social';
import { MINUTES_PER_DAY } from '../../shared/catalog';

export const GROUP_PROPOSAL_KINDS = [
  'rule', 'repeal_rule', 'set_leader', 'expel', 'admit', 'assign_role', 'decision_rule', 'admission_policy', 'describe', 'rename',
  'relation', 'issue_currency', 'grant_currency', 'dissolve',
] as const;

const DECISION_RULES = ['leader', 'majority', 'consensus'] as const;
const ADMISSION = ['open', 'any_member', 'leader', 'vote'] as const;
const RELATIONS = ['allied', 'neutral', 'hostile', 'truce', 'trade_partners'] as const;

export function createGroup(sim: Simulation, a: Agent, name: string, description: string, decisionRule?: string | null, admission?: string | null): string | null {
  name = name.trim().slice(0, 50);
  if (!name) return 'A group needs a name.';
  if ([...sim.groups.values()].some((g) => !g.dissolved && g.name.toLowerCase() === name.toLowerCase())) return `A group named "${name}" already exists.`;
  if (a.groupId) leaveGroup(sim, a, 'to found a new group');
  const rule = (DECISION_RULES as readonly string[]).includes(decisionRule ?? '') ? decisionRule as Group['decisionRule'] : 'majority';
  const adm = (ADMISSION as readonly string[]).includes(admission ?? '') ? admission as Group['admissionPolicy'] : 'any_member';
  const g: Group = {
    id: sim.newId('grp'), name, description: description.slice(0, 400), color: sim.groupColor(), founderId: a.id,
    leaderId: rule === 'leader' ? a.id : null, members: { [a.id]: { role: 'founder', joinedTick: sim.tick } },
    decisionRule: rule, admissionPolicy: adm, rules: [], relations: {}, createdTick: sim.tick, dissolved: false, history: [], currency: null,
  };
  sim.groups.set(g.id, g);
  a.groupId = g.id;
  sim.counters.groupsFounded++;
  sim.dirty.groups = true;
  sim.remember(a, 'semantic', `I founded a group called "${name}" (${g.id}). Decisions: ${rule}; admission: ${adm}. Purpose: ${description.slice(0, 200)}`, 8, 'self');
  sim.emit({ type: 'group_founded', text: `${a.name} founded ${name}: "${description.slice(0, 160)}"`, importance: 8, actors: [a.id], x: a.x, y: a.y, radius: 8, wtext: `{0} declared the founding of a group called "${name}".`, data: { group: g.id, decisionRule: rule, admission: adm } });
  return null;
}

export function joinGroupDirect(sim: Simulation, a: Agent, g: Group, how: string) {
  if (a.groupId === g.id) return;
  if (a.groupId) leaveGroup(sim, a, `to join ${g.name}`);
  g.members[a.id] = { role: 'member', joinedTick: sim.tick };
  a.groupId = g.id;
  sim.dirty.groups = true;
  sim.remember(a, 'semantic', `I joined the group "${g.name}" (${g.id}); I ${how}.`, 8, 'self');
  for (const m of Object.keys(g.members)) {
    if (m === a.id) continue;
    const o = sim.agentById.get(m);
    if (o?.alive) { sim.feedback(o, `${sim.nameFor(o, a.id)} joined ${g.name}.`, 'event'); sim.adjustRel(o, a.id, { loyalty: 5, familiarity: 3 }); sim.adjustRel(a, m, { loyalty: 8 }); }
  }
  sim.emit({ type: 'group_joined', text: `${a.name} joined ${g.name}.`, importance: 5, actors: [a.id], x: a.x, y: a.y, radius: 6, wtext: `{0} joined ${g.name}.`, data: { group: g.id } });
}

export function leaveGroup(sim: Simulation, a: Agent, why = ''): string | null {
  const g = a.groupId ? sim.groups.get(a.groupId) : undefined;
  if (!g) return 'You are not in a group.';
  delete g.members[a.id];
  a.groupId = null;
  sim.dirty.groups = true;
  if (g.leaderId === a.id) { g.leaderId = null; sim.counters.leadershipChanges++; }
  sim.remember(a, 'semantic', `I left the group "${g.name}"${why ? ' ' + why : ''}.`, 7, 'self');
  for (const m of Object.keys(g.members)) { const o = sim.agentById.get(m); if (o?.alive) { sim.feedback(o, `${sim.nameFor(o, a.id)} left ${g.name}.`, 'event'); sim.adjustRel(o, a.id, { loyalty: -10 }); } }
  sim.emit({ type: 'group_left', text: `${a.name} left ${g.name}${why ? ' ' + why : ''}.`, importance: 5, actors: [a.id], x: a.x, y: a.y, radius: 5, wtext: `{0} announced they are leaving ${g.name}.`, data: { group: g.id } });
  if (Object.keys(g.members).length === 0) {
    g.dissolved = true;
    sim.emit({ type: 'group_dissolved', text: `${g.name} dissolved when its last member left.`, importance: 7, actors: [], radius: -1, data: { group: g.id } });
  }
  return null;
}

/** Submits a group proposal; resolution follows the group's own decision rule. */
export function groupPropose(sim: Simulation, a: Agent, kind: string, opts: { target?: string | null; text?: string | null; value?: string | null; role?: string | null; amount?: number | null }, groupIdOverride?: string): string | null {
  const g = sim.groups.get(groupIdOverride ?? a.groupId ?? '');
  if (!g || g.dissolved) return 'You are not a member of any group.';
  if (!(GROUP_PROPOSAL_KINDS as readonly string[]).includes(kind)) return `Unknown group proposal kind "${kind}". Valid kinds: ${GROUP_PROPOSAL_KINDS.join(', ')}.`;
  const invalid = validateGroupAction(sim, g, kind, opts);
  if (invalid) return invalid;
  const p = createProposal(sim, { kind: 'group', fromId: a.id, toId: null, groupId: g.id, expiresTick: sim.tick + MINUTES_PER_DAY / 2, groupAction: { kind, ...opts } });
  p.votes[a.id] = 'yes';
  const summary = summarizeGroupAction(sim, g, p);
  g.history.push({ id: p.id, tick: sim.tick, kind, summary, status: 'pending' });
  if (g.history.length > 60) g.history.shift();
  sim.remember(a, 'semantic', `I proposed to ${g.name}: ${summary} (${p.id}).`, 5, 'self');
  if (!tryResolve(sim, g, p)) {
    for (const m of Object.keys(g.members)) {
      if (m === a.id) continue;
      const o = sim.agentById.get(m);
      if (!o?.alive) continue;
      sim.feedback(o, `New ${g.name} proposal ${p.id} from ${sim.nameFor(o, a.id)}: ${summary}. Decision rule: ${g.decisionRule}${g.decisionRule === 'leader' ? ` (leader ${g.leaderId ? sim.nameFor(o, g.leaderId) : 'none'} decides)` : ''}. Use "vote".`, 'message');
      if (g.decisionRule !== 'leader' || g.leaderId === m) sim.trigger(o, 'proposal_received');
    }
  }
  sim.dirty.groups = true;
  return null;
}

function validateGroupAction(sim: Simulation, g: Group, kind: string, o: { target?: string | null; text?: string | null; value?: string | null; role?: string | null; amount?: number | null }): string | null {
  switch (kind) {
    case 'rule': return o.text ? null : 'A rule proposal needs "text".';
    case 'repeal_rule': return g.rules.some((r) => r.id === o.target) ? null : `No rule with id "${o.target}". Current rules: ${g.rules.map((r) => r.id).join(', ') || 'none'}.`;
    case 'set_leader': return !o.target || o.target === 'none' || g.members[o.target] ? null : 'The proposed leader must be a member (or "none").';
    case 'expel': case 'assign_role': return o.target && g.members[o.target] ? (kind === 'assign_role' && !o.role ? 'assign_role needs "role".' : null) : 'Target must be a current member.';
    case 'admit': return o.target && sim.agentById.get(o.target)?.alive ? (g.members[o.target] ? 'Already a member.' : null) : 'Unknown or dead agent.';
    case 'decision_rule': return (DECISION_RULES as readonly string[]).includes(o.value ?? '') ? null : `value must be one of ${DECISION_RULES.join(', ')}.`;
    case 'admission_policy': return (ADMISSION as readonly string[]).includes(o.value ?? '') ? null : `value must be one of ${ADMISSION.join(', ')}.`;
    case 'describe': case 'rename': return o.text ? null : 'Needs "text".';
    case 'relation': {
      if (!(RELATIONS as readonly string[]).includes(o.value ?? '')) return `value must be one of ${RELATIONS.join(', ')}.`;
      const og = o.target ? sim.groups.get(o.target) : undefined;
      return og && !og.dissolved && og.id !== g.id ? null : 'target must be another existing group id.';
    }
    case 'issue_currency': return o.value && o.amount && o.amount > 0 && o.amount <= 100000 ? (g.currency && g.currency !== o.value ? `${g.name} already issues "${g.currency}".` : null) : 'issue_currency needs value (currency name) and amount.';
    case 'grant_currency': return g.currency && o.target && g.members[o.target] && o.amount && o.amount > 0 ? null : 'grant_currency needs an existing group currency, a member target and amount.';
    case 'dissolve': return null;
  }
  return null;
}

function summarizeGroupAction(sim: Simulation, g: Group, p: Proposal): string {
  const o = p.groupAction!;
  const n = (id?: string | null) => (id ? sim.agentById.get(id)?.name ?? id : 'none');
  switch (o.kind) {
    case 'rule': return `adopt rule "${o.text}"`;
    case 'repeal_rule': return `repeal rule ${o.target} ("${g.rules.find((r) => r.id === o.target)?.text ?? ''}")`;
    case 'set_leader': return o.target && o.target !== 'none' ? `make ${n(o.target)} leader` : 'have no leader';
    case 'expel': return `expel ${n(o.target)}`;
    case 'admit': return `admit ${n(o.target)}`;
    case 'assign_role': return `give ${n(o.target)} the role "${o.role}"`;
    case 'decision_rule': return `change decision-making to "${o.value}"`;
    case 'admission_policy': return `change admission policy to "${o.value}"`;
    case 'describe': return `change the group's purpose to "${o.text}"`;
    case 'rename': return `rename the group to "${o.text}"`;
    case 'relation': return `declare ${o.value} relations with ${sim.groups.get(o.target!)?.name}`;
    case 'issue_currency': return `issue ${o.amount} units of a recorded currency called "${o.value}" into the group treasury`;
    case 'grant_currency': return `pay ${o.amount} ${g.currency} from the treasury to ${n(o.target)}`;
    case 'dissolve': return 'dissolve the group';
  }
  return o.kind;
}

export function castVote(sim: Simulation, a: Agent, p: Proposal, vote: 'yes' | 'no'): string | null {
  if (p.kind !== 'group' || p.status !== 'pending') return `Proposal ${p.id} is not an open group proposal.`;
  const g = sim.groups.get(p.groupId!);
  if (!g || !g.members[a.id]) return 'You are not a member of that group.';
  p.votes[a.id] = vote;
  sim.counters.votes++;
  sim.remember(a, 'semantic', `I voted ${vote} on ${g.name} proposal ${p.id}: ${summarizeGroupAction(sim, g, p)}.`, 4, 'self');
  tryResolve(sim, g, p);
  return null;
}

function tryResolve(sim: Simulation, g: Group, p: Proposal, deadline = false): boolean {
  const members = Object.keys(g.members);
  const yes = members.filter((m) => p.votes[m] === 'yes').length;
  const no = members.filter((m) => p.votes[m] === 'no').length;
  let outcome: 'passed' | 'rejected' | null = null;
  if (g.decisionRule === 'leader') {
    if (!g.leaderId) {
      // leaderless "leader" group falls back to majority
      if (yes > members.length / 2) outcome = 'passed'; else if (no >= members.length / 2) outcome = 'rejected';
    } else if (p.votes[g.leaderId]) outcome = p.votes[g.leaderId] === 'yes' ? 'passed' : 'rejected';
  } else if (g.decisionRule === 'majority') {
    if (yes > members.length / 2) outcome = 'passed';
    else if (no >= members.length / 2) outcome = 'rejected';
    else if (deadline) outcome = yes > no ? 'passed' : 'rejected';
  } else {
    if (no > 0) outcome = 'rejected';
    else if (yes === members.length) outcome = 'passed';
    else if (deadline) outcome = 'rejected';
  }
  if (members.length === 1 && yes === 1) outcome = 'passed';
  if (!outcome) return false;
  p.status = outcome === 'passed' ? 'passed' : 'rejected';
  const rec = g.history.find((h) => h.id === p.id);
  if (rec) rec.status = p.status;
  const summary = summarizeGroupAction(sim, g, p);
  if (outcome === 'passed') applyGroupAction(sim, g, p);
  sim.emit({ type: outcome === 'passed' ? 'group_decision' : 'group_proposal_rejected', text: `${g.name} ${outcome === 'passed' ? 'decided to' : 'rejected a proposal to'} ${summary} (${yes} for, ${no} against).`, importance: outcome === 'passed' ? 5 : 3, actors: [p.fromId], radius: -1, data: { group: g.id, proposal: p.id, kind: p.groupAction?.kind, votes: p.votes } });
  for (const m of Object.keys(g.members)) {
    const o = sim.agentById.get(m);
    if (o?.alive) sim.remember(o, 'semantic', `${g.name} ${outcome === 'passed' ? 'adopted' : 'rejected'} the proposal to ${summary} (${yes} for, ${no} against).`, outcome === 'passed' ? 6 : 4, 'witnessed');
  }
  sim.dirty.groups = true;
  return true;
}

function applyGroupAction(sim: Simulation, g: Group, p: Proposal) {
  const o = p.groupAction!;
  switch (o.kind) {
    case 'rule': g.rules.push({ id: `rule_${g.rules.length + 1}`, text: o.text!.slice(0, 300), proposedBy: p.fromId, adoptedTick: sim.tick }); break;
    case 'repeal_rule': g.rules = g.rules.filter((r) => r.id !== o.target); break;
    case 'set_leader': {
      const prev = g.leaderId;
      g.leaderId = o.target && o.target !== 'none' ? o.target : null;
      if (prev !== g.leaderId) {
        sim.counters.leadershipChanges++;
        if (g.leaderId) g.members[g.leaderId].role = 'leader';
        if (prev && g.members[prev] && g.members[prev].role === 'leader') g.members[prev].role = 'member';
        sim.emit({ type: 'leadership', text: g.leaderId ? `${sim.agentById.get(g.leaderId)?.name} became leader of ${g.name}${prev ? `, replacing ${sim.agentById.get(prev)?.name}` : ''}.` : `${g.name} removed ${sim.agentById.get(prev!)?.name} as leader.`, importance: 8, actors: [g.leaderId ?? prev!].filter(Boolean) as string[], radius: -1, data: { group: g.id, prev } });
      }
      break;
    }
    case 'expel': {
      const t = sim.agentById.get(o.target!);
      if (t) {
        delete g.members[t.id]; t.groupId = null;
        if (g.leaderId === t.id) g.leaderId = null;
        sim.remember(t, 'social', `I was expelled from ${g.name}.`, 9, 'witnessed');
        sim.feedback(t, `You have been expelled from ${g.name}.`, 'event');
        sim.trigger(t, 'proposal_received');
        sim.emit({ type: 'expulsion', text: `${t.name} was expelled from ${g.name}.`, importance: 7, actors: [t.id], radius: -1, data: { group: g.id } });
      }
      break;
    }
    case 'admit': {
      const t = sim.agentById.get(o.target!);
      if (t?.alive) {
        const inv = createProposal(sim, { kind: 'group_invite', fromId: p.fromId, toId: t.id, groupId: g.id, expiresTick: sim.tick + MINUTES_PER_DAY, terms: `Join ${g.name}` });
        sim.feedback(t, `${g.name} has voted to admit you. Invitation ${inv.id}: respond to accept or decline.`, 'message');
        sim.trigger(t, 'proposal_received');
      }
      break;
    }
    case 'assign_role': if (g.members[o.target!]) g.members[o.target!].role = o.role!.slice(0, 30); break;
    case 'decision_rule': g.decisionRule = o.value as Group['decisionRule']; if (g.decisionRule === 'leader' && !g.leaderId) g.leaderId = p.fromId; break;
    case 'admission_policy': g.admissionPolicy = o.value as Group['admissionPolicy']; break;
    case 'describe': g.description = o.text!.slice(0, 400); break;
    case 'rename': g.name = o.text!.slice(0, 50); break;
    case 'relation': {
      const og = sim.groups.get(o.target!);
      if (og) {
        const prev = g.relations[og.id] ?? 'neutral';
        g.relations[og.id] = o.value as any;
        if (o.value === 'allied' && og.relations[g.id] === 'allied') sim.counters.alliances++;
        sim.emit({ type: 'diplomacy', text: `${g.name} declared ${o.value} relations with ${og.name} (previously ${prev}).`, importance: o.value === 'hostile' ? 8 : 6, actors: [p.fromId], radius: -1, data: { group: g.id, other: og.id, stance: o.value } });
        for (const m of Object.keys(og.members)) {
          const oa = sim.agentById.get(m);
          if (oa?.alive) { sim.feedback(oa, `News: ${g.name} has declared ${o.value} relations with your group ${og.name}.`, 'message'); sim.remember(oa, 'semantic', `${g.name} declared ${o.value} relations with ${og.name}.`, 7, 'told:' + p.fromId); }
        }
      }
      break;
    }
    case 'issue_currency': {
      g.currency = o.value!.slice(0, 30);
      g.treasury = (g.treasury ?? 0) + (o.amount ?? 0);
      sim.emit({ type: 'currency', text: `${g.name} issued ${o.amount} units of a recorded currency, "${g.currency}".`, importance: 7, actors: [p.fromId], radius: -1, data: { group: g.id } });
      break;
    }
    case 'grant_currency': {
      const t = sim.agentById.get(o.target!);
      const bal = g.treasury ?? 0;
      const amt = Math.min(bal, o.amount ?? 0);
      if (t && amt > 0 && g.currency) {
        g.treasury = bal - amt;
        t.currency[g.currency] = (t.currency[g.currency] ?? 0) + amt;
        sim.feedback(t, `You received ${amt} ${g.currency} from the ${g.name} treasury.`, 'event');
      }
      break;
    }
    case 'dissolve': {
      g.dissolved = true;
      for (const m of Object.keys(g.members)) { const a = sim.agentById.get(m); if (a) a.groupId = null; }
      g.members = {};
      sim.emit({ type: 'group_dissolved', text: `${g.name} voted to dissolve itself.`, importance: 7, actors: [p.fromId], radius: -1, data: { group: g.id } });
      break;
    }
  }
}


export function groupUpkeep(sim: Simulation) {
  for (const p of sim.proposals.values()) {
    if (p.kind !== 'group' || p.status !== 'pending') continue;
    const g = sim.groups.get(p.groupId!);
    if (!g || g.dissolved) { p.status = 'expired'; continue; }
    if (sim.tick >= p.expiresTick) {
      if (!tryResolve(sim, g, p, true)) { p.status = 'expired'; const rec = g.history.find((h) => h.id === p.id); if (rec) rec.status = 'expired'; }
    }
  }
}

/** Invitation path depending on admission policy. */
export function inviteToGroup(sim: Simulation, a: Agent, t: Agent): string | null {
  const g = a.groupId ? sim.groups.get(a.groupId) : undefined;
  if (!g) return 'You are not in a group.';
  if (g.members[t.id]) return `${t.name} is already a member.`;
  const canInviteDirectly = g.admissionPolicy === 'open' || g.admissionPolicy === 'any_member' || (g.admissionPolicy === 'leader' && g.leaderId === a.id) || Object.keys(g.members).length === 1;
  if (canInviteDirectly) {
    const p = createProposal(sim, { kind: 'group_invite', fromId: a.id, toId: t.id, groupId: g.id, expiresTick: sim.tick + 240, terms: `Join ${g.name}: ${g.description.slice(0, 160)}` });
    sim.feedback(t, `${sim.nameFor(t, a.id)} invites you to join their group "${g.name}" (${g.description.slice(0, 160)}). Invitation ${p.id}: use respond to accept or decline.`, 'message');
    sim.trigger(t, 'proposal_received');
    sim.emit({ type: 'invitation', text: `${a.name} invited ${t.name} to join ${g.name}.`, importance: 3, actors: [a.id, t.id], x: a.x, y: a.y, radius: 4, wtext: `{0} invited {1} to join ${g.name}.` });
    return null;
  }
  return groupPropose(sim, a, 'admit', { target: t.id });
}

export function requestJoin(sim: Simulation, a: Agent, g: Group): string | null {
  if (g.dissolved) return 'That group no longer exists.';
  if (g.members[a.id]) return 'You are already a member.';
  if (g.admissionPolicy === 'open') { joinGroupDirect(sim, a, g, 'joined freely (open membership)'); return null; }
  const sponsor = Object.keys(g.members).map((m) => sim.agentById.get(m)!).find((m) => m.alive && Math.hypot(m.x - a.x, m.y - a.y) < 6);
  if (!sponsor) return `${g.name} does not have open membership; you must ask a member in person (none within earshot).`;
  const p = createProposal(sim, { kind: 'group', fromId: a.id, toId: null, groupId: g.id, expiresTick: sim.tick + MINUTES_PER_DAY / 2, groupAction: { kind: 'admit', target: a.id } });
  const summary = summarizeGroupAction(sim, g, p);
  g.history.push({ id: p.id, tick: sim.tick, kind: 'admit', summary: `${a.name} asked to join`, status: 'pending' });
  for (const m of Object.keys(g.members)) {
    const o = sim.agentById.get(m);
    if (o?.alive) { sim.feedback(o, `${sim.nameFor(o, a.id)} asked to join ${g.name} (proposal ${p.id}: ${summary}). Use "vote".`, 'message'); if (g.decisionRule !== 'leader' || g.leaderId === m) sim.trigger(o, 'proposal_received'); }
  }
  sim.dirty.groups = true;
  return null;
}
