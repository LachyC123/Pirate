/**
 * Builds the personalised situation report for one agent. Everything here comes from that
 * agent's own perception, knowledge and memory. Nothing is read from another agent's private
 * state (their memories, thoughts or prompts); other people are described only by what is
 * outwardly observable.
 */
import { ITEMS, STRUCTURES, NODES, TERRAIN_NAMES, TIERS, RECIPES, timeOfDay, itemWeight, MINUTES_PER_DAY, darkness, seasonAt } from '../../shared/catalog';
import { armorOf, warmthOf, STATION_TYPES, stationSatisfied, ammoCount, bestOf } from '../sim/gear';
import type { Simulation } from '../sim/simulation';
import { describeVisibleActivity } from '../sim/simulation';
import type { Agent } from '../sim/types';
import { describePersonality } from '../sim/agents';
import { tokenize, type MemoryItem } from '../memory/memory';
import { describeItems } from '../sim/social';

const dirName = (dx: number, dy: number) => {
  if (Math.hypot(dx, dy) < 1.5) return 'right here';
  const ang = Math.atan2(dy, dx);
  const names = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'];
  return names[(Math.round(ang / (Math.PI / 4)) + 8) % 8];
};
const r0 = (n: number) => Math.round(n);
const ago = (sim: Simulation, tick: number) => {
  const m = sim.tick - tick;
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} days ago`;
};

export interface BuiltContext {
  text: string;
  memories: MemoryItem[];
  keywords: string[];
}

export function buildContext(sim: Simulation, a: Agent): BuiltContext {
  const tod = timeOfDay(sim.tick);
  const lines: string[] = [];
  const vision = sim.visionRadius(a);
  const L = (s = '') => lines.push(s);

  // ------------------------------------------------ identity
  L(`# You`);
  L(`You are ${a.name} [${a.id}], formerly a ${a.background}. You have survived ${Math.floor((sim.tick - a.bornTick) / MINUTES_PER_DAY)} day(s) in this world.`);
  L(`Temperament: ${describePersonality(a.personality)}.`);
  L(`Traits (0-100): ${Object.entries(a.personality).map(([k, v]) => `${k} ${v}`).join(', ')}.`);
  const topSkills = Object.entries(a.skills).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([k, v]) => `${k} ${r0(v)}`);
  L(`Strongest skills (0-100): ${topSkills.join(', ')}.`);
  if (a.selfImage) L(`How you see yourself: ${a.selfImage}`);
  if (a.beliefs.length) L(`Beliefs you hold: ${a.beliefs.map((b) => `"${b}"`).join('; ')}`);
  if (a.longTermGoal || a.shortTermGoal) L(`Your goals so far — long-term: ${a.longTermGoal || '(none yet)'}; short-term: ${a.shortTermGoal || '(none yet)'}.`);
  L();

  // ------------------------------------------------ condition
  const sea = sim.config.seasons ? seasonAt(sim.tick, sim.config.seasonLengthDays) : null;
  L(`# Condition — ${tod.label}${tod.isNight ? ' (night)' : darkness(sim.tick) > 0 ? ' (dusk/dawn)' : ''}, weather: ${sim.weather.kind}${sea ? `, ${sea.season} (day ${sea.dayOfSeason} of ${sim.config.seasonLengthDays}; ${sea.season === 'autumn' ? `winter in ${sea.daysLeft} day${sea.daysLeft > 1 ? 's' : ''}` : `${sea.daysLeft} day${sea.daysLeft > 1 ? 's' : ''} left`})` : ''}`);
  const cond = [`health ${r0(a.health)}`, `satiety ${r0(a.satiety)}`, `hydration ${r0(a.hydration)}`, `energy ${r0(a.energy)}`];
  if (a.bleeding) cond.push(`BLEEDING (severity ${a.bleeding}/3)`);
  if (a.illness > 0) cond.push(`ill (${r0(a.illness)})`);
  if (a.cold > 30) cond.push(`cold (${r0(a.cold)})`);
  if (a.sleeping) cond.push('asleep');
  if (a.surrenderedTo) cond.push('you have surrendered');
  L(cond.join(', ') + '.');
  const inv = Object.entries(a.inventory);
  const craftable = craftableNow(sim, a);
  L(`Carrying (${itemWeight(a.inventory)}/${sim.carryCap(a)} weight): ${inv.length ? inv.map(([k, v]) => `${v} ${k}`).join(', ') : 'nothing'}.`);
  if (craftable.length) L(`You have the materials to craft: ${craftable.join(', ')}.`);
  const wd = a.equipped.weapon ? ITEMS[a.equipped.weapon] : undefined;
  const ammoN = wd?.ammo ? ammoCount(a, wd.ammo) : 0;
  const ammoTxt = wd?.ammo ? ` (${ammoN} ${wd.ammo}${ammoN ? '' : ': EMPTY, it only works as a club'})` : '';
  const shield = bestOf(a, 'guard').id;
  const mods = Object.keys(a.inventory).filter((k) => ITEMS[k]?.mod);
  const prot = armorOf(a), warm = warmthOf(a);
  L(`Equipped: weapon ${a.equipped.weapon ?? 'none (bare hands)'}${ammoTxt}, body armour ${a.equipped.armor ?? 'none'}, head armour ${a.equipped.head ?? 'none'}${shield ? `, shield ${shield}` : ''}${mods.length && wd?.ammo ? `, attachments ${mods.join(', ')}` : ''}${prot > 0 ? ` (blocks ${Math.round(prot * 100)}% of damage${warm > 0.15 ? `, ${Math.round(warm * 100)}% protection from cold` : ''})` : ''}.${Object.keys(a.currency).length ? ` Recorded currency: ${Object.entries(a.currency).map(([k, v]) => `${v} ${k}`).join(', ')}.` : ''}`);
  if (sim.zone) {
    const z = sim.zone;
    const d = Math.hypot(a.x - z.x, a.y - z.y);
    const left = (z.startTick ?? 0) - sim.tick;
    if (left > 0) {
      if (left <= MINUTES_PER_DAY) L(`The safe zone starts closing in about ${left >= 120 ? `${r0(left / 60)} hours` : `${left} minutes`}: it will shrink towards (${r0(z.x)},${r0(z.y)}), ending with a radius of ${z.finalR ?? 14} tiles. You are ${r0(d)} tiles from its centre, ${dirName(z.x - a.x, z.y - a.y)}.`);
    } else {
      const closing = z.endTick !== undefined && sim.tick < z.endTick;
      L(`Safe zone: centre (${r0(z.x)},${r0(z.y)}) ${dirName(z.x - a.x, z.y - a.y)} of you, radius ${r0(z.r)}${closing ? `, still shrinking towards ${z.finalR ?? 8}` : ', at its final size'}. You are ${d > z.r ? `OUTSIDE it by ${r0(d - z.r)} tiles and taking damage` : `inside it (${r0(z.r - d)} tiles from the edge)`}.`);
    }
  }
  L();

  // ------------------------------------------------ location & surroundings
  const tx = Math.floor(a.x), ty = Math.floor(a.y);
  L(`# Where you are`);
  L(`Position (${tx},${ty}) in ${sim.world.regionName(a.x, a.y)}, standing on ${TERRAIN_NAMES[sim.world.terrainAt(a.x, a.y)]}. You can see about ${r0(vision)} tiles.${sim.world.drinkableNear(a.x, a.y) ? ' Fresh water is within reach.' : ''}`);
  const here = sim.world.structureAt(tx, ty);
  if (here) L(`You are at ${STRUCTURES[here.type].name} ${here.id}.`);

  // visible people
  const people: string[] = [];
  const nearbyIds: string[] = [];
  for (const id of sim.world.agentsNear(a.x, a.y, vision)) {
    if (id === a.id) continue;
    const o = sim.agentById.get(id)!;
    if (!o.alive) continue;
    const d = Math.hypot(o.x - a.x, o.y - a.y);
    if (d > vision || !sim.canSee(a, o, vision)) continue;
    nearbyIds.push(id);
    const g = o.groupId ? sim.groups.get(o.groupId) : undefined;
    const rel = a.relationships[id];
    const looks: string[] = [];
    if (o.health < 40) looks.push('badly hurt'); else if (o.health < 70) looks.push('injured');
    if (o.bleeding) looks.push('bleeding');
    if (o.equipped.weapon) looks.push(`armed with a ${ITEMS[o.equipped.weapon].name.toLowerCase()}`);
    if (o.equipped.armor) looks.push(`wearing ${ITEMS[o.equipped.armor].name.toLowerCase()}`);
    if (o.equipped.head) looks.push(`a ${ITEMS[o.equipped.head].name.toLowerCase()} on their head`);
    const relTxt = rel ? ` — your view: trust ${r0(rel.trust)}, affinity ${r0(rel.affinity)}${rel.fear > 20 ? `, fear ${r0(rel.fear)}` : ''}${rel.resentment > 20 ? `, resentment ${r0(rel.resentment)}` : ''}` : ' — you know nothing about them';
    people.push(`- ${sim.nameFor(a, id)}: ${r0(d)} tiles ${dirName(o.x - a.x, o.y - a.y)} at (${Math.floor(o.x)},${Math.floor(o.y)}), ${describeVisibleActivity(sim, o)}${looks.length ? ', ' + looks.join(', ') : ''}${g ? `, wears the colours of ${g.name} [${g.id}]` : ''}${rel ? relTxt : ' — a stranger to you'}.`);
    if (people.length >= 14) break;
  }
  L(people.length ? `People in sight:\n${people.join('\n')}` : 'Nobody else is in sight.');
  // sounds of people you cannot see
  const heard: string[] = [];
  for (const id of sim.world.agentsNear(a.x, a.y, 7)) {
    if (id === a.id || nearbyIds.includes(id)) continue;
    const o = sim.agentById.get(id)!;
    if (!o.alive || o.sleeping) continue;
    const d = Math.hypot(o.x - a.x, o.y - a.y);
    const noisy = o.anim === 'attack' || o.anim === 'work' || o.anim === 'build' || (o.anim === 'walk' && d <= 5) || !!o.conversationId;
    if (!noisy || d > 7) continue;
    const what = o.anim === 'attack' ? 'fighting' : o.anim === 'work' || o.anim === 'build' ? 'working (chopping, digging or hammering)' : o.conversationId ? 'voices' : 'footsteps';
    heard.push(`${what} about ${r0(d)} tiles ${dirName(o.x - a.x, o.y - a.y)}`);
  }
  if (heard.length) L(`You hear but cannot see: ${heard.slice(0, 4).join('; ')}. Someone is there.`);
  const myCover = sim.cover(a);
  if (myCover.factor < 0.75) L(`You are hard to spot (${myCover.why.join(', ')}): others notice you only at about ${Math.round(myCover.factor * 100)}% of their normal range.`);
  else if (darkness(sim.tick) > 0.3 && (Object.keys(a.inventory).some((k) => ITEMS[k]?.light) || sim.nearLitFire(a.x, a.y, 2))) L('Your light makes you visible from far away in the dark.');

  // animals
  const animals = sim.world.animals.filter((an) => an.hp > 0 && Math.hypot(an.x - a.x, an.y - a.y) <= vision).slice(0, 6);
  if (animals.length) L(`Animals in sight: ${animals.map((an) => `${an.kind} [${an.id}] ${r0(Math.hypot(an.x - a.x, an.y - a.y))} tiles ${dirName(an.x - a.x, an.y - a.y)}${an.targetAgent === a.id ? ' (STALKING YOU)' : ''}`).join('; ')}.`);

  // resources in sight
  const byKind: Record<string, { x: number; y: number; d: number; a: number }[]> = {};
  for (const kn of Object.values(a.knownNodes)) {
    const d = Math.hypot(kn.x - a.x, kn.y - a.y);
    if (d > vision) continue;
    const res = NODES[kn.k].resource;
    (byKind[res] ??= []).push({ x: kn.x, y: kn.y, d, a: kn.a });
  }
  const resLines = Object.entries(byKind).map(([res, list]) => {
    const live = list.filter((n) => n.a >= 1).sort((p, q) => p.d - q.d);
    return live.length ? `${res}: ${live.length} source${live.length > 1 ? 's' : ''}, nearest at (${live[0].x},${live[0].y})` : `${res}: only depleted sources`;
  });
  if (resLines.length) L(`Resources in sight: ${resLines.join('; ')}.`);

  // structures in sight
  const visStructs = [...sim.world.structures.values()].filter((s) => sim.distToStructure(a.x, a.y, s) <= vision && (s.type !== 'spike_trap' || !s.complete || a.knownStructures[s.id])).slice(0, 14);
  if (visStructs.length) {
    L('Structures in sight:');
    for (const s of visStructs) L(`- ${describeStructure(sim, a, s)}`);
  }
  // corpses & ground items
  const bodies = [...sim.world.corpses.values()].filter((c) => Math.hypot(c.x - a.x, c.y - a.y) <= vision);
  for (const c of bodies) L(`Body [${c.id}] of ${a.knownAgents[c.agentId]?.nameKnown ? c.name : 'someone'} at (${r0(c.x)},${r0(c.y)})${Object.keys(c.inventory).length ? ', belongings still on it' : ''}.`);
  const ground = [...sim.world.ground.values()].filter((g) => Math.hypot(g.x - a.x, g.y - a.y) <= Math.min(vision, 6));
  for (const g of ground) L(`Items on the ground [${g.id}] at (${r0(g.x)},${r0(g.y)}): ${Object.entries(g.inventory).map(([k, v]) => `${v} ${k}`).join(', ')}.`);
  const conts = Object.values(a.knownPlaces).filter((p) => p.kind === 'container' && Math.hypot(p.x - a.x, p.y - a.y) <= vision);
  if (conts.length) L(`Containers in sight: ${conts.slice(0, 8).map((c) => `${c.name} [${c.id}] at (${c.x},${c.y})`).join('; ')}.`);
  L();

  // ------------------------------------------------ knowledge of the wider world
  L('# Places you know');
  const places = Object.values(a.knownPlaces).filter((p) => p.kind !== 'container' && p.kind !== 'corpse');
  const water = places.filter((p) => p.kind === 'water').sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y));
  const named = places.filter((p) => p.kind !== 'water' && p.kind !== 'sea').sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y)).slice(0, 14);
  if (water.length) L(`Nearest known fresh water: ${water.slice(0, 3).map((w) => `(${w.x},${w.y}) ${r0(Math.hypot(w.x - a.x, w.y - a.y))} tiles ${dirName(w.x - a.x, w.y - a.y)}`).join('; ')}.`);
  else L('You do not know of any fresh water yet.');
  for (const p of named) L(`- ${p.name} [${p.id}] at (${p.x},${p.y}), ${r0(Math.hypot(p.x - a.x, p.y - a.y))} tiles ${dirName(p.x - a.x, p.y - a.y)}${p.source === 'seen' ? '' : p.source === 'rumour' ? ' (a rumour everyone has heard; you have not been there)' : ` (told by ${sim.nameFor(a, p.source.slice(5))}, unverified)`}${p.note ? ` — ${p.note}` : ''}`);
  // remembered resource locations beyond sight
  const farRes: string[] = [];
  for (const res of ['berries', 'wood', 'stone', 'metal_ore', 'sulfur_ore', 'hq_ore', 'herbs', 'wheat', 'scrap']) {
    let best: { x: number; y: number; d: number } | null = null;
    for (const kn of Object.values(a.knownNodes)) {
      if (NODES[kn.k].resource !== res || kn.a < 1) continue;
      const d = Math.hypot(kn.x - a.x, kn.y - a.y);
      if (d > vision && (!best || d < best.d)) best = { x: kn.x, y: kn.y, d };
    }
    if (best) farRes.push(`${res} at (${best.x},${best.y}) ${r0(best.d)} tiles away`);
  }
  if (farRes.length) L(`Remembered resource spots beyond sight: ${farRes.join('; ')}.`);
    const explored = a.explored.reduce((s, v) => s + v, 0);
  L(`You have explored roughly ${Math.round((explored / a.explored.length) * 100)}% of the world, which spans ${sim.world.w}×${sim.world.h} tiles.`);
  // own and group structures beyond sight
  const mine = Object.entries(a.knownStructures).filter(([id, ks]) => {
    const s = sim.world.structures.get(id);
    return s && (s.ownerId === a.id || (s.groupId && s.groupId === a.groupId)) && sim.distToStructure(a.x, a.y, s) > vision;
  }).slice(0, 10);
  if (mine.length) {
    L('Your and your group\'s structures elsewhere:');
    for (const [id] of mine) L(`- ${describeStructure(sim, a, sim.world.structures.get(id)!)}`);
  }
  L();

  // ------------------------------------------------ people you know
  const rels = Object.entries(a.relationships)
    .filter(([id]) => !nearbyIds.includes(id) || true)
    .sort((x, y) => (Math.abs(y[1].trust) + y[1].familiarity + Math.abs(y[1].affinity) + (sim.tick - y[1].lastInteractionTick < 600 ? 40 : 0)) - (Math.abs(x[1].trust) + x[1].familiarity + Math.abs(x[1].affinity) + (sim.tick - x[1].lastInteractionTick < 600 ? 40 : 0)))
    .slice(0, 10);
  if (rels.length) {
    L('# People you know');
    for (const [id, r] of rels) {
      const k = a.knownAgents[id];
      const status = k?.believedDead ? `believed DEAD (${k.believedDead})` : k ? `last seen ${ago(sim, k.lastSeenTick)} at (${r0(k.x)},${r0(k.y)})${k.groupName ? `, of ${k.groupName}` : ''}` : '';
      const feelings = [`trust ${r0(r.trust)}`, `affinity ${r0(r.affinity)}`];
      for (const f of ['fear', 'respect', 'loyalty', 'suspicion', 'gratitude', 'resentment'] as const) if (Math.abs(r[f]) >= 15) feelings.push(`${f} ${r0(r[f])}`);
      L(`- ${sim.nameFor(a, id)}: ${feelings.join(', ')}; ${status}.${r.notes.length ? ` Notes: ${r.notes.slice(-3).join(' | ')}` : ''}`);
    }
    L();
  }

  // ------------------------------------------------ group
  if (a.groupId) {
    const g = sim.groups.get(a.groupId)!;
    L(`# Your group: ${g.name} [${g.id}]`);
    L(`Purpose: ${(g.description || '(none stated)').replace(/[.\s]+$/, '')}. Decision rule: ${g.decisionRule}. Admission: ${g.admissionPolicy}. Leader: ${g.leaderId ? sim.nameFor(a, g.leaderId) : 'none'}.${g.currency ? ` Currency: ${g.currency} (treasury ${g.treasury ?? 0}).` : ''}`);
    L(`Members (${Object.keys(g.members).length}): ${Object.entries(g.members).map(([id, m]) => `${sim.nameFor(a, id)} (${m.role})`).join(', ')}.`);
    if (g.rules.length) L(`Rules: ${g.rules.map((r) => `[${r.id}] ${r.text}`).join(' ')}`);
    const rels2 = Object.entries(g.relations).filter(([, v]) => v !== 'neutral');
    if (rels2.length) L(`Relations: ${rels2.map(([gid, v]) => `${v} with ${sim.groups.get(gid)?.name ?? gid} [${gid}]`).join('; ')}.`);
    const open = [...sim.proposals.values()].filter((p) => p.kind === 'group' && p.groupId === g.id && p.status === 'pending');
    for (const p of open) {
      const rec = g.history.find((h) => h.id === p.id);
      L(`Open proposal ${p.id} by ${sim.nameFor(a, p.fromId)}: ${rec?.summary ?? p.groupAction?.kind}. Votes so far: ${Object.entries(p.votes).map(([id, v]) => `${sim.nameFor(a, id)} ${v}`).join(', ')}.${p.votes[a.id] ? ` You voted ${p.votes[a.id]}.` : ' You have not voted.'}`);
    }
    const recent = g.history.filter((h) => h.status !== 'pending').slice(-4);
    if (recent.length) L(`Recent group decisions: ${recent.map((h) => `${h.summary} (${h.status})`).join('; ')}.`);
    L();
  }
  const otherGroups = [...sim.groups.values()].filter((g) => !g.dissolved && g.id !== a.groupId && Object.keys(g.members).some((m) => a.knownAgents[m]));
  if (otherGroups.length) L(`Groups you have encountered: ${otherGroups.map((g) => `${g.name} [${g.id}]`).join(', ')}.\n`);

  // ------------------------------------------------ proposals & commitments
  const mineProps = [...sim.proposals.values()].filter((p) => p.status === 'pending' && p.toId === a.id);
  if (mineProps.length) {
    L('# Proposals awaiting your answer (use respond)');
    for (const p of mineProps) {
      if (p.kind === 'trade') L(`- ${p.id}: ${sim.nameFor(a, p.fromId)} offers ${describeItems(p.give)} in exchange for ${describeItems(p.receive)}.`);
      else if (p.kind === 'agreement') L(`- ${p.id}: ${sim.nameFor(a, p.fromId)} proposes: "${p.terms}"${p.obligation && p.obligation.type !== 'none' ? ` (tracked obligation: ${p.obligation.type}${p.obligation.items?.length ? ' of ' + describeItems(p.obligation.items) : ''}${p.obligation.amount ? ` ${p.obligation.amount} ${p.obligation.currency}` : ''}${p.obligation.dueInDays != null ? ` within ${p.obligation.dueInDays} days` : ''}; you would be the recipient)` : ''}.`);
      else if (p.kind === 'group_invite') L(`- ${p.id}: invitation from ${sim.nameFor(a, p.fromId)} to join ${sim.groups.get(p.groupId!)?.name} [${p.groupId}].`);
    }
    L();
  }
  const myAgreements = [...sim.agreements.values()].filter((ag) => ag.parties.includes(a.id) && (ag.status === 'active' || sim.tick - ag.createdTick < 2 * MINUTES_PER_DAY));
  if (myAgreements.length) {
    L('# Agreements you are party to');
    for (const ag of myAgreements.slice(-6)) {
      const other = ag.parties.find((p) => p !== a.id)!;
      let ob = '';
      if (ag.obligation) {
        const owes = ag.obligation.from === a.id ? 'you owe them' : 'they owe you';
        const remaining = ag.obligation.items.map((i) => `${Math.max(0, i.quantity - (ag.obligation!.delivered[i.item] ?? 0))} ${i.item}`).join(', ');
        ob = ` Obligation: ${owes} ${remaining}${ag.obligation.amount ? ` ${ag.obligation.amount - ag.obligation.deliveredAmount} ${ag.obligation.currency}` : ''}${ag.obligation.dueTick ? `, due ${timeOfDay(ag.obligation.dueTick).label}` : ''}.`;
      }
      L(`- ${ag.id} with ${sim.nameFor(a, other)} (${ag.status}): "${ag.terms.slice(0, 200)}".${ob}`);
    }
    L();
  }

  // ------------------------------------------------ conversation
  const conv = a.conversationId ? sim.conversations.get(a.conversationId) : undefined;
  if (conv && conv.active) {
    L(`# Current conversation (with ${conv.participants.filter((p) => p !== a.id).map((p) => sim.nameFor(a, p)).join(', ') || 'nobody now'})`);
    for (const m of conv.messages.slice(-10)) {
      if (m.speakerId !== a.id && !m.hearers.includes(a.id)) continue;
      L(`${timeOfDay(m.tick).label.split(', ')[1]} ${m.speakerId === a.id ? 'You' : sim.nameFor(a, m.speakerId)}${m.addressee && m.addressee !== a.id ? ` (to ${sim.nameFor(a, m.addressee)})` : ''}: "${m.text}"`);
    }
    if (a.awaitingReplyFrom) L(`(You are waiting for ${sim.nameFor(a, a.awaitingReplyFrom)} to reply.)`);
    L();
  }

  // ------------------------------------------------ memory
  const keywords = [
    ...tokenize(a.shortTermGoal), ...tokenize(a.longTermGoal), ...tokenize(sim.world.regionName(a.x, a.y)),
    ...a.triggers, ...(a.groupId ? tokenize(sim.groups.get(a.groupId)?.name ?? '') : []),
  ];
  const mems = sim.memory.retrieve(a.id, { tick: sim.tick, agentIds: [...nearbyIds, ...(conv?.participants ?? [])], keywords, limit: sim.config.memoryCapacity, profile: a.memoryProfile });
  if (a.memoryProfile === 'none') L('# Memory\n(You retain no memories beyond the present moment.)\n');
  else if (mems.length) {
    L(`# Memories that come to mind${a.memoryProfile === 'short' ? ' (you only remember the last day)' : ''}`);
    for (const m of mems) L(`- ${m.text}${m.source.startsWith('told:') ? ` (told by ${sim.nameFor(a, m.source.slice(5))})` : ''}`);
    L();
  }

  // ------------------------------------------------ since last decision
  const fresh = a.feedback.filter((f) => f.tick >= a.lastDecisionTick);
  L(`# Since your last decision (${a.lastDecisionTick < 0 ? 'this is your first moment of awareness' : ago(sim, a.lastDecisionTick)})`);
  if (a.lastDecision) L(`You had decided: ${a.lastDecision.action.type}${a.lastDecision.action.target ? ' ' + a.lastDecision.action.target : ''}${a.lastDecision.action.resource ? ' ' + a.lastDecision.action.resource : ''}${a.lastDecision.action.message ? ` "${a.lastDecision.action.message.slice(0, 80)}"` : ''}.`);
  if (fresh.length) for (const f of fresh.slice(-16)) L(`- ${f.text}`);
  else L('- Nothing notable happened.');
  L(`Current activity: ${a.task ? `${a.task.type}${a.task.action.target ? ' ' + a.task.action.target : ''} (in progress)` : a.sleeping ? 'sleeping' : 'idle'}${a.queue.length ? `; queued: ${a.queue.map((q) => q.type).join(', ')}` : ''}.`);
  if (a.lastDecisionTick < 0) {
    L('You have just come to your senses in this place with only what you carry. You do not know where you are, who the others are, or what happened to the world before.');
  }
  L(`Why you are deciding now: ${a.triggers.length ? a.triggers.join(', ') : 'routine check-in'}.`);
  L();
  L('Decide what to do. Reply with one JSON object.');

  return { text: lines.join('\n'), memories: mems, keywords };
}

/** Recipes whose inputs the agent carries right now, with where they must be made. */
function craftableNow(sim: Simulation, a: Agent): string[] {
  const out: { txt: string; tier: number }[] = [];
  const known = Object.keys(a.knownStructures).map((id) => sim.world.structures.get(id)).filter((s) => s && s.complete);
  for (const [id, r] of Object.entries(RECIPES)) {
    if (!Object.entries(r.inputs).every(([k, q]) => (a.inventory[k] ?? 0) >= q)) continue;
    const max = Math.min(...Object.entries(r.inputs).map(([k, q]) => Math.floor((a.inventory[k] ?? 0) / q)));
    let where = '';
    if (r.station !== 'none') {
      const ok = known.some((s) => stationSatisfied(s!, r.station) && (r.station !== 'campfire' || (s!.litUntil ?? 0) > sim.tick));
      where = ok ? ` @${STATION_TYPES[r.station][0]}` : ` (needs a ${STATION_TYPES[r.station][0]}: none known)`;
    }
    out.push({ txt: `${id}${max > 1 ? ` (up to ${max})` : ''}${where}`, tier: ITEMS[r.output]?.tier ?? 0 });
  }
  return out.sort((p, q) => q.tier - p.tier).slice(0, 16).map((o) => o.txt);
}

function describeStructure(sim: Simulation, a: Agent, s: ReturnType<Simulation['world']['structures']['get']> & {}): string {
  const def = STRUCTURES[s.type];
  const owner = s.ownerId === a.id ? 'yours' : s.groupId ? `${sim.groups.get(s.groupId)?.name ?? 'a group'}'s${s.groupId === a.groupId ? ' (your group)' : ''}` : s.ownerId ? `${sim.nameFor(a, s.ownerId)}'s` : 'unowned';
  const parts = [`${def.name} [${s.id}] at (${s.x},${s.y}), ${owner}`];
  if (!s.complete) {
    const missing = Object.entries(def.materials).filter(([k, v]) => (s.delivered[k] ?? 0) < v).map(([k, v]) => `${v - (s.delivered[k] ?? 0)} ${k}`);
    parts.push(`UNDER CONSTRUCTION ${Math.round((s.labor / def.labor) * 100)}%${missing.length ? `, still needs ${missing.join(', ')}` : ''}`);
  } else {
    if (s.tier) parts.push(`${TIERS[s.tier].name}-reinforced`);
    if (s.locked) parts.push('LOCKED');
    if (s.hp < s.maxHp * 0.6) parts.push(`damaged (${r0(s.hp)}/${s.maxHp})`);
    if (s.type === 'campfire') parts.push((s.litUntil ?? 0) > sim.tick ? 'burning' : 'unlit (add_fuel)');
    if (s.type === 'furnace' && (s.litUntil ?? 0) > sim.tick) parts.push('burning');
    if (s.type === 'rain_collector') parts.push(`holds ${s.inventory.water ?? 0} water`);
    if (s.type === 'auto_turret') parts.push(sim.isFriendlyTo(a, s) ? `armed for you; ammunition: ${(s.inventory.rifle_rounds ?? 0) + (s.inventory.bullets ?? 0)}` : 'HOSTILE to you: it fires at anyone not authorised within 8 tiles');
    if (s.type === 'spike_trap') parts.push(sim.isFriendlyTo(a, s) ? 'hidden from outsiders' : 'a hidden spike trap you spotted');
    if (s.type === 'farm_plot') parts.push(s.cropReadyTick ? (s.cropReadyTick <= sim.tick ? 'CROPS READY' : `growing, ready ${timeOfDay(s.cropReadyTick).label}`) : 'empty');
    if (def.storage && (s.ownerId === a.id || (s.groupId && s.groupId === a.groupId))) parts.push(`contains: ${Object.entries(s.inventory).map(([k, v]) => `${v} ${k}`).join(', ') || 'nothing'}`);
    if (s.label) parts.push(`"${s.label}"`);
  }
  return parts.join(', ');
}

export function buildReflectionContext(sim: Simulation, a: Agent): string {
  const lines: string[] = [];
  lines.push(`You are ${a.name} [${a.id}], formerly a ${a.background}. Temperament: ${describePersonality(a.personality)}.`);
  lines.push(`It is ${timeOfDay(sim.tick).label}. Health ${r0(a.health)}, satiety ${r0(a.satiety)}, hydration ${r0(a.hydration)}.`);
  if (a.beliefs.length) lines.push(`Beliefs you held until now: ${a.beliefs.join('; ')}`);
  if (a.longTermGoal) lines.push(`Your long-term goal until now: ${a.longTermGoal}`);
  if (a.groupId) { const g = sim.groups.get(a.groupId); if (g) lines.push(`You belong to ${g.name}: ${g.description}`); }
  const since = sim.tick - MINUTES_PER_DAY * 1.2;
  const mem = sim.memory.all(a.id).filter((m) => m.tick >= since && !m.consolidated).sort((x, y) => y.importance - x.importance).slice(0, 40).sort((x, y) => x.tick - y.tick);
  lines.push('\nYour memories of the past day:');
  for (const m of mem) lines.push(`- ${m.text}`);
  const rels = Object.entries(a.relationships).sort((x, y) => y[1].familiarity - x[1].familiarity).slice(0, 8);
  if (rels.length) {
    lines.push('\nPeople you know:');
    for (const [id, r] of rels) lines.push(`- ${sim.nameFor(a, id)}: trust ${r0(r.trust)}, affinity ${r0(r.affinity)}${r.notes.length ? `; ${r.notes.slice(-2).join(' | ')}` : ''}`);
  }
  lines.push('\nReflect and reply with one JSON object.');
  return lines.join('\n');
}
