import { ITEMS, MINUTES_PER_DAY } from '../../shared/catalog';
import type { Simulation } from './simulation';
import type { Agent, Conversation, Proposal } from './types';
import { joinGroupDirect } from './groups';

export const TALK_RANGE = 3.5;

export function hearingRange(sim: Simulation, a: Agent): number {
  return sim.nearStructure(a, 'meeting_area', 1.5, true) ? 10 : Math.min(sim.config.communicationRange, 8);
}

/**
 * Delivers spoken words physically: everyone awake within hearing range hears them.
 * The addressee (if any) is prompted to make its own independent decision.
 */
export function deliverSpeech(sim: Simulation, speaker: Agent, text: string, addresseeId: string | null): Conversation {
  const range = hearingRange(sim, speaker);
  let conv = speaker.conversationId ? sim.conversations.get(speaker.conversationId) : undefined;
  const addressee = addresseeId ? sim.agentById.get(addresseeId) : undefined;
  if (conv && (!conv.active || (addressee && !conv.participants.includes(addressee.id) && addressee.conversationId && addressee.conversationId !== conv.id))) conv = undefined;
  if (!conv && addressee?.conversationId) {
    const c2 = sim.conversations.get(addressee.conversationId);
    if (c2?.active) conv = c2;
  }
  if (!conv) {
    conv = { id: sim.newId('conv'), participants: [speaker.id], messages: [], startedTick: sim.tick, lastTick: sim.tick, x: speaker.x, y: speaker.y, active: true };
    sim.conversations.set(conv.id, conv);
    sim.counters.conversations++;
    speaker.stats.conversations++;
  }
  if (!conv.participants.includes(speaker.id)) conv.participants.push(speaker.id);
  if (addressee && !conv.participants.includes(addressee.id)) { conv.participants.push(addressee.id); addressee.stats.conversations++; }
  speaker.conversationId = conv.id;
  if (addressee) addressee.conversationId = conv.id;
  conv.lastTick = sim.tick; conv.x = speaker.x; conv.y = speaker.y;

  const hearers: string[] = [];
  for (const id of sim.world.agentsNear(speaker.x, speaker.y, range)) {
    if (id === speaker.id) continue;
    const h = sim.agentById.get(id)!;
    if (!h.alive || Math.hypot(h.x - speaker.x, h.y - speaker.y) > range) continue;
    if (h.sleeping && h.id !== addresseeId) continue;
    hearers.push(id);
    // speaking reveals your name to listeners (people introduce themselves / are addressed)
    const k = h.knownAgents[speaker.id];
    if (k) { k.nameKnown = true; k.name = speaker.name; }
    else h.knownAgents[speaker.id] = { id: speaker.id, nameKnown: true, name: speaker.name, lastSeenTick: sim.tick, x: speaker.x, y: speaker.y, groupName: null, lastSeenDoing: 'talking' };
    const isAddressee = id === addresseeId;
    const isParticipant = conv.participants.includes(id);
    const prefix = isAddressee ? `${speaker.name} [${speaker.id}] says to you` : addressee ? `${speaker.name} [${speaker.id}] says to ${sim.nameFor(h, addressee.id)}` : `${speaker.name} [${speaker.id}] says aloud`;
    sim.feedback(h, `${prefix}: "${text}"`, 'message');
    sim.adjustRel(h, speaker.id, { familiarity: isAddressee ? 3 : 1 });
    if (isAddressee || (isParticipant && !addressee) || (!addressee && Math.hypot(h.x - speaker.x, h.y - speaker.y) < 4)) {
      sim.trigger(h, 'message_received');
      if (h.sleeping && isAddressee) { h.sleeping = false; h.sleepingIn = null; }
      // pause physical movement briefly so a conversation partner is not walked away from
      if (h.task && (h.task.type === 'move_to' || h.task.type === 'explore' || h.task.type === 'gather' || h.task.type === 'wait')) h.task.data.holdUntil = sim.tick + 12;
      if (!conv.participants.includes(id) && (isAddressee || !addressee)) { conv.participants.push(id); h.conversationId = conv.id; }
    } else {
      sim.remember(h, 'episodic', `I overheard ${speaker.name} say to ${addressee ? sim.nameFor(h, addressee.id) : 'everyone'}: "${text.slice(0, 200)}"`, 3, 'witnessed', [speaker.id, ...(addressee ? [addressee.id] : [])]);
    }
  }
  if (addressee && !hearers.includes(addressee.id)) {
    sim.feedback(speaker, `${sim.nameFor(speaker, addressee.id)} was too far away to hear you.`, 'failure');
  }
  const msg = { tick: sim.tick, speakerId: speaker.id, text, addressee: addresseeId, hearers };
  conv.messages.push(msg);
  if (conv.messages.length > 60) conv.messages.splice(0, conv.messages.length - 60);
  sim.counters.messages++;
  sim.remember(speaker, 'episodic', `I said to ${addressee ? sim.nameFor(speaker, addressee.id) : 'those nearby'}: "${text.slice(0, 200)}"`, 3, 'self', addressee ? [addressee.id] : hearers.slice(0, 5));
  if (addressee) for (const id of [speaker.id]) sim.adjustRel(sim.agentById.get(id)!, addressee.id, { familiarity: 3 });
  sim.say(speaker, text, { to: addresseeId, conv: conv.id, heard: hearers.length });
  sim.listeners.message?.(conv.id, msg);
  if (addresseeId && hearers.includes(addresseeId)) speaker.awaitingReplyFrom = addresseeId;
  for (const h of hearers) if (sim.agentById.get(h)?.awaitingReplyFrom === speaker.id) sim.agentById.get(h)!.awaitingReplyFrom = null;
  return conv;
}

export function leaveConversation(sim: Simulation, a: Agent) {
  const c = a.conversationId ? sim.conversations.get(a.conversationId) : undefined;
  a.conversationId = null;
  a.awaitingReplyFrom = null;
  if (!c) return;
  c.participants = c.participants.filter((p) => p !== a.id);
  for (const p of c.participants) {
    const o = sim.agentById.get(p);
    if (o && o.alive) { sim.feedback(o, `${sim.nameFor(o, a.id)} left the conversation.`, 'event'); if (o.reconsiderWhen.includes('conversation_completed')) sim.trigger(o, 'conversation_completed'); }
  }
  if (c.participants.length < 2) closeConversation(sim, c);
}

function closeConversation(sim: Simulation, c: Conversation) {
  if (!c.active) return;
  c.active = false;
  for (const p of c.participants) {
    const o = sim.agentById.get(p);
    if (o && o.conversationId === c.id) { o.conversationId = null; o.awaitingReplyFrom = null; if (o.alive && o.reconsiderWhen.includes('conversation_completed')) sim.trigger(o, 'conversation_completed'); }
  }
}

// ------------------------------------------------------------------ proposals

export function describeItems(items: { item: string; quantity: number }[] | undefined): string {
  if (!items || !items.length) return 'nothing';
  return items.map((i) => `${i.quantity} ${isCurrency(i.item) ? i.item.slice(9) + ' (currency)' : ITEMS[i.item]?.name.toLowerCase() ?? i.item}`).join(', ');
}

export const isCurrency = (item: string) => item.startsWith('currency:');

export function hasItems(a: Agent, items: { item: string; quantity: number }[]): string | null {
  for (const { item, quantity } of items) {
    if (isCurrency(item)) {
      if ((a.currency[item.slice(9)] ?? 0) < quantity) return `${a.name} does not have ${quantity} ${item.slice(9)}`;
    } else if (!ITEMS[item]) return `"${item}" is not a real item`;
    else if ((a.inventory[item] ?? 0) < quantity) return `${a.name} does not have ${quantity} ${ITEMS[item].name.toLowerCase()}`;
  }
  return null;
}

export function transfer(sim: Simulation, from: Agent, to: Agent, items: { item: string; quantity: number }[]) {
  for (const { item, quantity } of items) {
    if (isCurrency(item)) {
      const c = item.slice(9);
      from.currency[c] = (from.currency[c] ?? 0) - quantity;
      to.currency[c] = (to.currency[c] ?? 0) + quantity;
    } else {
      sim.removeItem(from.inventory, item, quantity);
      sim.addItem(to.inventory, item, quantity);
    }
  }
  sim.ensureEquipValid(from);
  trackObligations(sim, from, to, items);
}

export function createProposal(sim: Simulation, p: Omit<Proposal, 'id' | 'createdTick' | 'status' | 'votes'>): Proposal {
  const prop: Proposal = { ...p, id: sim.newId('prop'), createdTick: sim.tick, status: 'pending', votes: {} };
  sim.proposals.set(prop.id, prop);
  return prop;
}

export function respondToProposal(sim: Simulation, a: Agent, prop: Proposal, accept: boolean, message?: string | null): string | null {
  if (prop.status !== 'pending') return `Proposal ${prop.id} is no longer open (${prop.status}).`;
  if (prop.toId !== a.id) return `Proposal ${prop.id} was not addressed to you.`;
  const from = sim.agentById.get(prop.fromId);
  if (!from || !from.alive) { prop.status = 'expired'; return 'The proposer is no longer alive.'; }
  if (message) deliverSpeech(sim, a, message, from.id);
  if (!accept) {
    prop.status = 'rejected';
    sim.counters.proposalsRejected++;
    sim.feedback(from, `${sim.nameFor(from, a.id)} rejected your ${prop.kind === 'trade' ? 'trade offer' : prop.kind === 'group_invite' ? 'invitation' : 'proposal'}.`, 'event');
    sim.remember(from, 'social', `${sim.nameFor(from, a.id)} rejected my ${prop.kind} proposal${prop.terms ? `: "${prop.terms.slice(0, 120)}"` : ''}.`, 4, 'witnessed', [a.id]);
    sim.remember(a, 'social', `I rejected ${sim.nameFor(a, from.id)}'s ${prop.kind} proposal.`, 3, 'self', [from.id]);
    sim.trigger(from, 'proposal_received');
    sim.emit({ type: 'proposal_rejected', text: `${a.name} rejected ${from.name}'s ${prop.kind} proposal.`, importance: 2, actors: [a.id, from.id], x: a.x, y: a.y, radius: 0 });
    return null;
  }
  if (prop.kind === 'trade') {
    if (Math.hypot(from.x - a.x, from.y - a.y) > 4) { prop.status = 'failed'; return 'You are too far apart to exchange goods. Meet in person first.'; }
    const e1 = hasItems(from, prop.give ?? []);
    const e2 = hasItems(a, prop.receive ?? []);
    if (e1 || e2) { prop.status = 'failed'; sim.feedback(from, `Trade with ${sim.nameFor(from, a.id)} failed: ${e1 ?? e2}.`, 'failure'); return `The trade could not be completed: ${e1 ?? e2}.`; }
    transfer(sim, from, a, prop.give ?? []);
    transfer(sim, a, from, prop.receive ?? []);
    prop.status = 'accepted';
    sim.counters.trades++; sim.counters.proposalsAccepted++;
    from.stats.trades = (from.stats.trades ?? 0) + 1; a.stats.trades = (a.stats.trades ?? 0) + 1;
    const desc = `${from.name} traded ${describeItems(prop.give)} to ${a.name} for ${describeItems(prop.receive)}.`;
    sim.emit({ type: 'trade', text: desc, importance: 4, actors: [from.id, a.id], x: a.x, y: a.y, radius: 6, wtext: '{0} and {1} traded goods.', data: { give: prop.give, receive: prop.receive } });
    sim.remember(from, 'social', `I traded ${describeItems(prop.give)} to ${sim.nameFor(from, a.id)} for ${describeItems(prop.receive)}.`, 5, 'self', [a.id]);
    sim.remember(a, 'social', `I traded ${describeItems(prop.receive)} to ${sim.nameFor(a, from.id)} for ${describeItems(prop.give)}.`, 5, 'self', [from.id]);
    sim.adjustRel(from, a.id, { trust: 6, respect: 3, familiarity: 4 }, 'completed a trade');
    sim.adjustRel(a, from.id, { trust: 6, respect: 3, familiarity: 4 }, 'completed a trade');
    sim.feedback(from, `${sim.nameFor(from, a.id)} accepted your trade: you gave ${describeItems(prop.give)} and received ${describeItems(prop.receive)}.`, 'event');
    sim.trigger(from, 'proposal_received');
    return null;
  }
  if (prop.kind === 'agreement') {
    prop.status = 'accepted';
    sim.counters.agreements++; sim.counters.proposalsAccepted++;
    const ob = prop.obligation && prop.obligation.type !== 'none' ? prop.obligation : null;
    const dueTick = ob?.dueInDays != null ? sim.tick + Math.round(ob.dueInDays * MINUTES_PER_DAY) : null;
    const ag = {
      id: sim.newId('agr'), proposalId: prop.id, parties: [from.id, a.id], terms: prop.terms ?? '', createdTick: sim.tick,
      obligation: ob && (ob.type === 'give_items' || ob.type === 'pay') ? {
        type: ob.type, from: from.id, to: a.id, items: ob.items ?? [], currency: ob.currency ?? null, amount: ob.amount ?? null, dueTick, delivered: {}, deliveredAmount: 0,
      } : null,
      nonAggression: ob?.type === 'non_aggression' || /non.?aggression|not (to )?attack|peace|truce/i.test(prop.terms ?? ''),
      status: 'active' as const,
    };
    sim.agreements.set(ag.id, ag);
    const t = `"${(prop.terms ?? '').slice(0, 300)}"`;
    sim.remember(from, 'commitment', `${sim.nameFor(from, a.id)} agreed to my proposal ${t} (agreement ${ag.id}).`, 8, 'self', [a.id]);
    sim.remember(a, 'commitment', `I agreed to ${sim.nameFor(a, from.id)}'s proposal ${t} (agreement ${ag.id}).`, 8, 'self', [from.id]);
    sim.adjustRel(from, a.id, { trust: 5, affinity: 3 });
    sim.adjustRel(a, from.id, { trust: 4, affinity: 3 });
    sim.feedback(from, `${sim.nameFor(from, a.id)} accepted your proposal (agreement ${ag.id}).`, 'event');
    sim.trigger(from, 'proposal_received');
    sim.emit({ type: 'agreement', text: `${from.name} and ${a.name} made an agreement: ${t}`, importance: 5, actors: [from.id, a.id], x: a.x, y: a.y, radius: 5, wtext: '{0} and {1} shook hands on an agreement.', data: { agreement: ag.id, terms: prop.terms } });
    return null;
  }
  if (prop.kind === 'group_invite') {
    const g = prop.groupId ? sim.groups.get(prop.groupId) : undefined;
    if (!g || g.dissolved) { prop.status = 'failed'; return 'That group no longer exists.'; }
    prop.status = 'accepted';
    sim.counters.proposalsAccepted++;
    joinGroupDirect(sim, a, g, `accepted an invitation from ${from.name}`);
    sim.feedback(from, `${sim.nameFor(from, a.id)} accepted your invitation and joined ${g.name}.`, 'event');
    return null;
  }
  return 'This proposal cannot be answered with "respond"; group proposals are decided with "vote".';
}

// ------------------------------------------------------------------ agreements & obligations

function trackObligations(sim: Simulation, from: Agent, to: Agent, items: { item: string; quantity: number }[]) {
  for (const ag of sim.agreements.values()) {
    if (ag.status !== 'active' || !ag.obligation) continue;
    const ob = ag.obligation;
    if (ob.from !== from.id || ob.to !== to.id) continue;
    for (const { item, quantity } of items) {
      if (isCurrency(item) && ob.type === 'pay' && ob.currency === item.slice(9)) ob.deliveredAmount += quantity;
      else ob.delivered[item] = (ob.delivered[item] ?? 0) + quantity;
    }
    const itemsDone = ob.items.every((i) => (ob.delivered[i.item] ?? 0) >= i.quantity);
    const payDone = ob.type !== 'pay' || !ob.amount || ob.deliveredAmount >= ob.amount;
    if (itemsDone && payDone) {
      ag.status = 'fulfilled';
      sim.counters.agreementsFulfilled++;
      sim.remember(to, 'social', `${sim.nameFor(to, from.id)} fulfilled their promise to me (agreement ${ag.id}).`, 7, 'witnessed', [from.id]);
      sim.remember(from, 'social', `I fulfilled my obligation to ${sim.nameFor(from, to.id)} (agreement ${ag.id}).`, 5, 'self', [to.id]);
      sim.adjustRel(to, from.id, { trust: 15, respect: 8, gratitude: 5 }, 'kept their word');
      sim.emit({ type: 'agreement_fulfilled', text: `${from.name} fulfilled an agreement with ${to.name}: "${ag.terms.slice(0, 140)}"`, importance: 4, actors: [from.id, to.id], x: to.x, y: to.y, radius: 0 });
    }
  }
}

export function onAggression(sim: Simulation, attacker: Agent, victim: Agent) {
  for (const ag of sim.agreements.values()) {
    if (ag.status !== 'active' || !ag.nonAggression) continue;
    if (!ag.parties.includes(attacker.id) || !ag.parties.includes(victim.id)) continue;
    ag.status = 'broken'; ag.brokenBy = attacker.id;
    sim.counters.betrayals++;
    sim.remember(victim, 'social', `${sim.nameFor(victim, attacker.id)} broke our non-aggression agreement by attacking me.`, 9, 'witnessed', [attacker.id]);
    sim.adjustRel(victim, attacker.id, { trust: -40, resentment: 30 }, 'betrayed our peace agreement');
    sim.emit({ type: 'betrayal', text: `${attacker.name} broke a non-aggression agreement with ${victim.name} by attacking them.`, importance: 8, actors: [attacker.id, victim.id], x: victim.x, y: victim.y, radius: 0, data: { agreement: ag.id } });
  }
  // group-level: attacking an allied or truce group member
  if (attacker.groupId && victim.groupId && attacker.groupId !== victim.groupId) {
    const ga = sim.groups.get(attacker.groupId), gv = sim.groups.get(victim.groupId);
    const rel = gv?.relations[attacker.groupId];
    if (ga && gv && (rel === 'allied' || rel === 'truce')) {
      sim.counters.betrayals++;
      sim.emit({ type: 'betrayal', text: `${attacker.name} of ${ga.name} attacked ${victim.name} of ${gv.name} despite their ${rel === 'allied' ? 'alliance' : 'truce'}.`, importance: 8, actors: [attacker.id, victim.id], x: victim.x, y: victim.y, radius: 0, data: { groups: [ga.id, gv.id] } });
    }
  }
  if (attacker.groupId && attacker.groupId === victim.groupId) {
    const g = sim.groups.get(attacker.groupId);
    if (g) sim.emit({ type: 'infighting', text: `${attacker.name} attacked fellow ${g.name} member ${victim.name}.`, importance: 7, actors: [attacker.id, victim.id], x: victim.x, y: victim.y, radius: 0 });
  }
}

export function socialUpkeep(sim: Simulation) {
  // conversation timeouts and physical separation
  if (sim.tick % 3 === 0) {
    for (const c of sim.conversations.values()) {
      if (!c.active) continue;
      if (sim.tick - c.lastTick > 30) { closeConversation(sim, c); continue; }
      for (const p of [...c.participants]) {
        const a = sim.agentById.get(p);
        if (!a || !a.alive) { c.participants = c.participants.filter((x) => x !== p); continue; }
        const others = c.participants.filter((x) => x !== p).map((x) => sim.agentById.get(x)!).filter(Boolean);
        if (others.length && others.every((o) => Math.hypot(o.x - a.x, o.y - a.y) > 12)) {
          c.participants = c.participants.filter((x) => x !== p);
          if (a.conversationId === c.id) a.conversationId = null;
        }
      }
      if (c.participants.length < 2 && sim.tick - c.lastTick > 5) closeConversation(sim, c);
    }
  }
  // proposals expiry
  if (sim.tick % 10 === 0) {
    for (const p of sim.proposals.values()) {
      if (p.status !== 'pending' || p.kind === 'group') continue;
      if (sim.tick > p.expiresTick) {
        p.status = 'expired';
        const from = sim.agentById.get(p.fromId);
        if (from?.alive) sim.feedback(from, `Your ${p.kind} proposal to ${p.toId ? sim.nameFor(from, p.toId) : 'the group'} expired without an answer.`, 'event');
      }
    }
    // agreement deadlines
    for (const ag of sim.agreements.values()) {
      if (ag.status !== 'active' || !ag.obligation?.dueTick || sim.tick < ag.obligation.dueTick) continue;
      ag.status = 'broken'; ag.brokenBy = ag.obligation.from;
      sim.counters.betrayals++;
      const from = sim.agentById.get(ag.obligation.from), to = sim.agentById.get(ag.obligation.to);
      if (to?.alive && from) {
        sim.remember(to, 'social', `${sim.nameFor(to, from.id)} failed to deliver what they promised by the deadline (agreement ${ag.id}: "${ag.terms.slice(0, 120)}").`, 8, 'witnessed', [from.id]);
        sim.feedback(to, `${sim.nameFor(to, from.id)} missed the deadline of agreement ${ag.id}.`, 'event');
        sim.adjustRel(to, from.id, { trust: -30, resentment: 20 }, 'broke a promise');
        sim.trigger(to, 'proposal_received');
      }
      if (from?.alive) sim.feedback(from, `You missed the deadline of agreement ${ag.id} with ${to ? sim.nameFor(from, to.id) : 'someone'}.`, 'event');
      sim.emit({ type: 'promise_broken', text: `${from?.name ?? '?'} broke a promise to ${to?.name ?? '?'}: "${ag.terms.slice(0, 140)}"`, importance: 6, actors: [ag.obligation.from, ag.obligation.to], radius: 0 });
    }
  }
}
