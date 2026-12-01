/**
 * Traditional (programmed) AI baseline: a transparent utility-based controller.
 * It reads only the agent's own knowledge — the same information a language model would get —
 * and returns the same structured Decision, which goes through the same validation.
 * It is clearly labelled everywhere and never presented as language-model intelligence.
 */
import type { Decision, Action } from '../../shared/decision';
import { ITEMS, NODES, STRUCTURES, LOCKABLE, darkness } from '../../shared/catalog';
import type { Simulation } from '../sim/simulation';
import type { Agent } from '../sim/types';
import { Rng } from '../../shared/rng';

/** The baseline answers a given person at most once every two hours, to avoid endless politeness loops. */
const lastReply = new Map<string, number>();
const lastInvite = new Map<string, number>();
const FOODS = ['stew', 'cooked_meat', 'bread', 'cooked_fish', 'canned_food', 'vegetables', 'berries', 'wheat'];

export function traditionalDecide(sim: Simulation, a: Agent, rng = new Rng(`trad:${a.id}:${sim.tick}`)): Decision {
  const P = a.personality;
  const d = (action: Action, thought: string, stg: string, emotion = 'focused', then?: Action[]): Decision => ({
    thought, emotion, shortTermGoal: stg, longTermGoal: a.groupId ? 'Keep my group fed and safe' : 'Stay alive and secure food, water and shelter',
    action, then: then ?? null, reconsiderWhen: ['task_completed', 'attacked', 'message_received', 'critical_thirst', 'critical_hunger'],
    combatStance: P.courage + P.aggression > 110 ? 'fight' : P.courage < 30 ? 'surrender' : 'flee',
  });
  const visible = (id: string) => { const o = sim.agentById.get(id); return o && o.alive && Math.hypot(o.x - a.x, o.y - a.y) <= sim.visionRadius(a) ? o : null; };

  // 1. threats
  if (a.triggers.includes('attacked') && a.lastAttackedBy && sim.tick - a.lastAttackedTick < 20) {
    const att = visible(a.lastAttackedBy);
    if (att) {
      const strong = a.health > 55 && (a.equipped.weapon || P.aggression > 65);
      return strong ? d({ type: 'attack', target: att.id, mode: 'until_surrender' }, 'I am under attack and I can fight back.', 'Defend myself', 'angry')
        : d({ type: 'flee', target: att.id }, 'I am under attack and should get away.', 'Escape', 'afraid');
    }
  }
  if (a.bleeding && (a.inventory.bandage)) return d({ type: 'treat', target: 'self', item: 'bandage' }, 'I am bleeding; I must bandage it.', 'Stop the bleeding', 'worried');
  if (a.illness > 30 && a.inventory.medicine) return d({ type: 'treat', target: 'self', item: 'medicine' }, 'I feel sick; take medicine.', 'Recover', 'unwell');

  // 2. proposals addressed to me
  for (const p of sim.proposals.values()) {
    if (p.status !== 'pending' || p.toId !== a.id) continue;
    const from = sim.agentById.get(p.fromId);
    const trust = a.relationships[p.fromId]?.trust ?? 0;
    if (p.kind === 'trade') {
      const val = (l: typeof p.give) => (l ?? []).reduce((s, i) => s + (ITEMS[i.item]?.value ?? 1) * i.quantity, 0);
      const have = (p.receive ?? []).every((i) => (a.inventory[i.item] ?? 0) >= i.quantity);
      const accept = have && val(p.give) >= val(p.receive) * (1 - P.generosity / 250);
      return d({ type: 'respond', proposalId: p.id, accept, message: accept ? 'Deal.' : 'No, that does not work for me.' }, `Evaluating a trade from ${from?.name}.`, 'Answer the trade offer');
    }
    if (p.kind === 'group_invite') {
      const accept = !a.groupId && P.sociability + trust > 35;
      return d({ type: 'respond', proposalId: p.id, accept, message: accept ? 'I will join you.' : 'I prefer to stay on my own for now.' }, 'Deciding on a group invitation.', 'Answer the invitation');
    }
    if (p.kind === 'agreement') {
      const accept = trust >= -5 && rng.chance(0.4 + P.empathy / 200);
      return d({ type: 'respond', proposalId: p.id, accept, message: accept ? 'Agreed.' : 'I cannot agree to that.' }, 'Considering an agreement.', 'Answer the proposal');
    }
  }
  if (a.groupId) {
    for (const p of sim.proposals.values()) {
      if (p.kind === 'group' && p.groupId === a.groupId && p.status === 'pending' && !p.votes[a.id]) {
        const trust = a.relationships[p.fromId]?.trust ?? 0;
        const kind = p.groupAction?.kind;
        const vote = kind === 'expel' && p.groupAction?.target === a.id ? 'no' : trust > -10 || P.loyalty > 60 ? 'yes' : 'no';
        return d({ type: 'vote', proposalId: p.id, vote }, 'Voting on a group proposal.', 'Vote', 'thoughtful');
      }
    }
  }

  // 3. reply to direct speech
  const lastMsg = [...a.feedback].reverse().find((f) => f.kind === 'message' && f.tick >= a.lastDecisionTick && f.text.includes('says to you'));
  if (lastMsg) {
    const m = lastMsg.text.match(/\[(agent_\d+)\]/);
    const replied = lastReply.get(a.id + (m?.[1] ?? ''));
    if (m && visible(m[1]) && !(replied !== undefined && sim.tick - replied < 120)) {
      lastReply.set(a.id + m[1], sim.tick);
      const lower = lastMsg.text.toLowerCase();
      let reply = 'Hello. I am trying to survive like everyone else.';
      if (/food|hungry|starv/.test(lower)) reply = FOODS.some((f) => (a.inventory[f] ?? 0) > 3) && P.generosity > 50 ? 'I can spare a little food.' : 'Food is scarce for me too.';
      else if (/water|thirst/.test(lower)) reply = 'There is fresh water if you look near rivers and lakes.';
      else if (/join|group|together/.test(lower)) reply = P.sociability > 50 ? 'Working together could help us both.' : 'I prefer to manage on my own.';
      else if (/help/.test(lower)) reply = P.empathy > 55 ? 'I will help if I can.' : 'I have my own problems.';
      const give = /food|hungry|starv/.test(lower) && P.generosity > 50 ? FOODS.find((f) => (a.inventory[f] ?? 0) > 3) : undefined;
      if (give) return d({ type: 'give', target: m[1], items: [{ item: give, quantity: 2 }], message: reply }, 'They asked for food; I can share a little.', 'Help someone in need', 'kind');
      return d({ type: 'talk', target: m[1], message: reply }, 'Someone spoke to me; I should answer.', 'Reply', 'neutral');
    }
  }

  // 4. needs
  const knowWater = Object.values(a.knownPlaces).some((p) => p.kind === 'water') || Object.values(a.knownStructures).some((s) => s.type === 'well' && s.complete);
  if (a.hydration < 40) {
    if (a.inventory.water && a.hydration < 30) return d({ type: 'drink' }, 'Drink from my canteen.', 'Drink');
    if (knowWater || sim.world.drinkableNear(a.x, a.y)) return d({ type: 'drink' }, 'I am thirsty; go to water.', 'Drink water', 'thirsty', a.inventory.canteen ? [{ type: 'collect_water' }] : undefined);
    return d({ type: 'explore' }, 'I need to find fresh water.', 'Find water', 'anxious');
  }
  if (a.satiety < 45) {
    const food = FOODS.find((f) => a.inventory[f] && !(f === 'wheat' && a.inventory.wheat < 3));
    if (food) return d({ type: 'eat', item: food, quantity: a.satiety < 25 ? 2 : 1 }, 'Eat something.', 'Eat');
    const raw = ['raw_meat', 'raw_fish'].find((f) => a.inventory[f]);
    if (raw) {
      const fire = Object.entries(a.knownStructures).some(([id, s]) => s.type === 'campfire' && (sim.world.structures.get(id)?.litUntil ?? 0) > sim.tick);
      if (fire) return d({ type: 'craft', item: raw === 'raw_meat' ? 'cooked_meat' : 'cooked_fish', quantity: a.inventory[raw] }, 'Cook my catch.', 'Cook food');
      if (a.satiety < 20) return d({ type: 'eat', item: raw }, 'No fire; eat it raw.', 'Eat');
    }
    const animal = sim.world.animals.find((an) => an.hp > 0 && an.kind !== 'wolf' && Math.hypot(an.x - a.x, an.y - a.y) < sim.visionRadius(a));
    if (animal && (a.equipped.weapon || animal.kind === 'rabbit')) return d({ type: 'hunt', target: animal.id }, `Hunt the ${animal.kind}.`, 'Hunt');
    if (knows(a, 'berries')) return d({ type: 'gather', resource: 'berries', quantity: 8 }, 'Gather berries.', 'Find food');
    if (knows(a, 'wheat')) return d({ type: 'gather', resource: 'wheat', quantity: 6 }, 'Gather wheat.', 'Find food');
    const cont = Object.values(a.knownPlaces).find((p) => p.kind === 'container' && !p.name.includes('empty'));
    if (cont) return d({ type: 'search', target: cont.id }, 'Search the ruins for food.', 'Scavenge');
    if (Object.values(a.knownPlaces).some((p) => p.kind === 'water' || p.kind === 'sea')) return d({ type: 'fish', minutes: 90 }, 'Try fishing.', 'Catch fish');
    return d({ type: 'explore' }, 'Look for food.', 'Find food', 'hungry');
  }
  const night = darkness(sim.tick) > 0.6;
  if (a.cold > 40) {
    const fire = Object.entries(a.knownStructures).map(([id]) => sim.world.structures.get(id)).find((st) => st && st.type === 'campfire' && (st.litUntil ?? 0) > sim.tick && Math.hypot(st.x - a.x, st.y - a.y) < 40);
    if (fire && Math.hypot(fire.x - a.x, fire.y - a.y) > 2) return d({ type: 'move_to', target: fire.id }, 'I am freezing; get to the fire.', 'Get warm', 'cold');
    const shelter = Object.entries(a.knownStructures).find(([id, st]) => st.complete && STRUCTURES[st.type].shelter && sim.world.structures.has(id) && Math.hypot(st.x - a.x, st.y - a.y) < 40);
    if (shelter) return d({ type: 'sleep', target: shelter[0] }, 'Shelter from the cold.', 'Get warm', 'cold');
    if ((a.inventory.wood ?? 0) >= 3 && (a.inventory.stone ?? 0) >= 2) return d({ type: 'build', structure: 'campfire' }, 'Light a fire before I freeze.', 'Get warm', 'cold');
  }
  if (a.energy < 25 || (night && a.energy < 70)) {
    const shelter = Object.entries(a.knownStructures).find(([id, s]) => s.complete && STRUCTURES[s.type].shelter && (s.owner === a.id || (s.group && s.group === a.groupId)) && sim.world.structures.has(id));
    return d({ type: 'sleep', target: shelter?.[0] ?? null }, 'Time to rest.', 'Sleep', 'tired');
  }

  // 4b. opportunities and threats specific to harsher worlds
  const foodStock0 = FOODS.reduce((sum, f) => sum + (a.inventory[f] ?? 0), 0);
  const drop = Object.values(a.knownPlaces).find((p) => p.kind === 'supply_drop' && sim.tick - p.tick < 1440 && Math.hypot(p.x - a.x, p.y - a.y) < 60 && !a.knownPlaces['cont:' + p.id]?.name.includes('empty'));
  if (drop && P.courage + P.riskTolerance > 90) return d({ type: 'search', target: drop.id }, 'A supply crate! Get there before anyone else.', 'Reach the supply drop', 'excited');
  if (a.inventory.lock) {
    const mine = Object.keys(a.knownStructures).map((id) => sim.world.structures.get(id)).find((st) => st && st.complete && !st.locked && st.ownerId === a.id && LOCKABLE.has(st.type));
    if (mine) return d({ type: 'lock', target: mine.id }, 'Lock up my things.', 'Secure my storage');
  }
  if (P.aggression > 65 && P.honesty < 40 && foodStock0 < 2 && a.satiety < 50) {
    const loot = Object.keys(a.knownStructures).map((id) => sim.world.structures.get(id)).find((st) => st && st.complete && STRUCTURES[st.type].storage && st.ownerId !== a.id && !(st.groupId && st.groupId === a.groupId) && Math.hypot(st.x - a.x, st.y - a.y) < 30);
    if (loot) {
      if (loot.locked) {
        if (a.inventory.satchel_charge) return d({ type: 'blast', target: loot.id }, 'Blow it open and take what I need.', 'Raid a storehouse', 'ruthless');
        if (a.equipped.weapon) return d({ type: 'force_open', target: loot.id }, 'Break the lock; I need food more than they do.', 'Raid a storehouse', 'desperate');
      } else return d({ type: 'take', target: loot.id }, 'Nobody is watching this storage.', 'Steal supplies', 'desperate');
    }
  }
  if (sim.season() === 'autumn' && foodStock0 < 10 && knows(a, 'berries')) return d({ type: 'gather', resource: 'berries', quantity: 14 }, 'Winter is coming; stockpile food.', 'Stockpile for winter', 'worried');

  // 5. basic infrastructure
  const owns = (type: string) => Object.values(a.knownStructures).some((s) => s.type === type && (s.owner === a.id || (s.group && s.group === a.groupId)));
  if (!owns('campfire') && (a.inventory.wood ?? 0) >= 3 && (a.inventory.stone ?? 0) >= 2) return d({ type: 'build', structure: 'campfire' }, 'A campfire will keep me warm and let me cook.', 'Build a campfire');
  if (!owns('tent') && !owns('shelter') && !owns('house')) {
    if ((a.inventory.wood ?? 0) >= 8) return d({ type: 'build', structure: 'shelter' }, 'Build a shelter for the nights.', 'Build shelter');
    if ((a.inventory.wood ?? 0) >= 3 && (a.inventory.cloth ?? 0) >= 3) return d({ type: 'build', structure: 'tent' }, 'Pitch a tent.', 'Build shelter');
  }
  const site = Object.entries(a.knownStructures).find(([id, s]) => !s.complete && s.owner === a.id && sim.world.structures.has(id));
  if (site) {
    const st = sim.world.structures.get(site[0])!;
    const missing = Object.entries(STRUCTURES[st.type].materials).find(([k, v]) => (st.delivered[k] ?? 0) < v && (a.inventory[k] ?? 0) === 0);
    if (missing && ['wood', 'stone'].includes(missing[0]) && knows(a, missing[0])) return d({ type: 'gather', resource: missing[0], quantity: Math.min(12, missing[1] - (st.delivered[missing[0]] ?? 0)) }, `Need ${missing[0]} for my construction.`, 'Gather materials', 'determined', [{ type: 'contribute', target: site[0] }]);
    if (!missing) return d({ type: 'contribute', target: site[0] }, 'Continue construction.', 'Build');
  }
  const foodStock = FOODS.reduce((s, f) => s + (a.inventory[f] ?? 0), 0);
  if (foodStock < 6 && knows(a, 'berries')) return d({ type: 'gather', resource: 'berries', quantity: 10 }, 'Stock up on food.', 'Gather food');
  if ((a.inventory.wood ?? 0) < 8 && knows(a, 'wood')) return d({ type: 'gather', resource: 'wood', quantity: 10 }, 'Collect wood for building.', 'Gather wood');
  if ((a.inventory.stone ?? 0) < 2 && knows(a, 'stone') && !owns('campfire')) return d({ type: 'gather', resource: 'stone', quantity: 3 }, 'Collect stone for a fire pit.', 'Gather stone');
  if (!a.equipped.weapon && (a.inventory.wood ?? 0) >= 2 && (a.inventory.stone ?? 0) >= 1) return d({ type: 'craft', item: 'spear' }, 'A spear for hunting and defence.', 'Craft a spear');
  if (!a.inventory.canteen && (a.inventory.leather ?? 0) >= 2) return d({ type: 'craft', item: 'canteen' }, 'Make a canteen.', 'Craft');

  // 6. social behaviour driven by traits
  const others = sim.world.agentsNear(a.x, a.y, 7).filter((id) => id !== a.id && sim.agentById.get(id)!.alive);
  if (others.length && rng.chance(P.sociability / 160)) {
    const t = rng.pick(others);
    const rel = a.relationships[t];
    if (!a.groupId && P.authority + P.sociability > 120 && sim.tick > 1440 && (rel?.familiarity ?? 0) > 5) {
      return d({ type: 'create_group', name: `${a.name}'s Band`, text: 'Survivors who share food and protect each other.', value: 'leader', kind: 'any_member' }, 'People are stronger together; I will organise them.', 'Found a group', 'hopeful');
    }
    const invited = lastInvite.get(a.id + t);
    if (a.groupId && !sim.agentById.get(t)!.groupId && (rel?.trust ?? 0) >= 0 && !(invited !== undefined && sim.tick - invited < 1440)) { lastInvite.set(a.id + t, sim.tick); return d({ type: 'invite_to_group', target: t, message: 'Join us. We look after our own.' }, 'Recruit a new member.', 'Grow the group', 'hopeful'); }
    if (!rel || rel.familiarity < 10) return d({ type: 'talk', target: t, message: `Hello, I'm ${a.name}. How are you managing out here?` }, 'Introduce myself.', 'Meet people', 'curious');
  }
  const cont = Object.values(a.knownPlaces).find((p) => p.kind === 'container' && !p.name.includes('empty') && Math.hypot(p.x - a.x, p.y - a.y) < 40);
  if (cont) return d({ type: 'search', target: cont.id }, 'Search for supplies.', 'Scavenge');
  if (rng.chance(0.3 + P.curiosity / 200)) return d({ type: 'explore' }, 'See what lies beyond.', 'Explore', 'curious');
  if (knows(a, 'wood')) return d({ type: 'gather', resource: 'wood', quantity: 6 }, 'Keep busy collecting wood.', 'Gather wood');
  return d({ type: 'wait', minutes: 30 }, 'Rest a while.', 'Rest', 'calm');
}

function knows(a: Agent, resource: string): boolean {
  for (const kn of Object.values(a.knownNodes)) if (NODES[kn.k].resource === resource && kn.a >= 1) return true;
  return false;
}
