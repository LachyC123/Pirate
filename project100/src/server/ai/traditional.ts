/**
 * Traditional (programmed) AI baseline: a transparent utility-based controller.
 * It reads only the agent's own knowledge — the same information a language model would get —
 * and returns the same structured Decision, which goes through the same validation.
 * It is clearly labelled everywhere and never presented as language-model intelligence.
 */
import type { Decision, Action } from '../../shared/decision';
import { ITEMS, NODES, STRUCTURES, LOCKABLE, RECIPES, darkness, itemWeight } from '../../shared/catalog';
import type { Simulation } from '../sim/simulation';
import type { Agent } from '../sim/types';
import { Rng } from '../../shared/rng';
import { bestWeapon, bestArmor, hasToolFor } from '../sim/gear';
import { monumentRun, raidPlan, fortify, monumentAt, safeToSearch, turretResponse } from './ambition';

/** The baseline answers a given person at most once every two hours, to avoid endless politeness loops. */
const lastReply = new Map<string, number>();
const lastInvite = new Map<string, number>();
const FOODS = ['stew', 'cooked_meat', 'bread', 'cooked_fish', 'canned_food', 'vegetables', 'berries', 'wheat'];

export function traditionalDecide(sim: Simulation, a: Agent, rng = new Rng(`trad:${a.id}:${sim.tick}`)): Decision {
  nowTick = sim.tick;
  const P = a.personality;
  const d = (action: Action, thought: string, stg: string, emotion = 'focused', then?: Action[]): Decision => ({
    thought, emotion, shortTermGoal: stg, longTermGoal: a.groupId ? 'Keep my group fed and safe' : 'Stay alive and secure food, water and shelter',
    action, then: then ?? null, reconsiderWhen: ['task_completed', 'attacked', 'message_received', 'critical_thirst', 'critical_hunger'],
    combatStance: P.courage + P.aggression > 110 ? 'fight' : P.courage < 30 ? 'surrender' : 'flee',
  });
  const visible = (id: string) => { const o = sim.agentById.get(id); return o && o.alive && Math.hypot(o.x - a.x, o.y - a.y) <= sim.visionRadius(a) ? o : null; };

  // 0. a closing safe zone: get inside well before the edge reaches you
  if (sim.zone) {
    const z = sim.zone, dz = Math.hypot(a.x - z.x, a.y - z.y);
    const left = (z.startTick ?? 0) - sim.tick;
    const target = left > 0 ? (left < 1440 ? Math.max(z.finalR ?? 10, z.r * 0.5) : Infinity) : z.r - 4;
    if (dz > target && !(a.task?.type === 'move_to' && a.task.data.label === 'the safe zone')) {
      const ang = Math.atan2(a.y - z.y, a.x - z.x), rr = Math.max(2, Math.min((z.finalR ?? 10) * 0.6, target * 0.6));
      const p = sim.world.nearestPassable(Math.round(z.x + Math.cos(ang) * rr), Math.round(z.y + Math.sin(ang) * rr), 6) ?? sim.world.nearestPassable(Math.round(z.x), Math.round(z.y), 8);
      if (p) return d({ type: 'move_to', x: p[0], y: p[1] }, 'The safe zone is closing; get inside before it reaches me.', 'Reach the safe zone', 'anxious');
    }
  }
  // 1. threats
  const turret = turretResponse(sim, a, d);
  if (turret) return turret;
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
    const cont = Object.values(a.knownPlaces).find((p) => p.kind === 'container' && !p.name.includes('empty') && safeToSearch(sim, a, p.x, p.y));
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
  // keep the pack from clogging: stash bulky materials in my own storage
  if (sim.carryRoom(a) < 5) {
    const keep: Record<string, number> = { wood: 10, stone: 8, metal: 12, metal_ore: 6, cloth: 6, leather: 6, sulfur_ore: 4, scrap: 30, hq_metal: 10 };
    const bulky = Object.entries(a.inventory).filter(([k, v]) => ITEMS[k]?.category === 'material' && v > (keep[k] ?? 0)).map(([k, v]) => ({ item: k, quantity: v - (keep[k] ?? 0) }));
    const mineS = Object.entries(a.knownStructures).map(([id]) => sim.world.structures.get(id)).filter((st) => st && STRUCTURES[st.type].storage && (st.ownerId === a.id || (st.groupId && st.groupId === a.groupId)) && Math.hypot(st.x - a.x, st.y - a.y) < 50);
    const chest = mineS.find((st) => st!.complete && itemWeight(st!.inventory) < STRUCTURES[st!.type].storage! - 8);
    if (chest && bulky.length) return d({ type: 'store', target: chest.id, items: bulky.slice(0, 6) }, 'My pack is too heavy; store materials.', 'Store materials');
    if (!chest && !mineS.some((st) => !st!.complete) && (a.inventory.wood ?? 0) >= 6) return d({ type: 'build', structure: 'storage_chest' }, 'I need somewhere to keep my things.', 'Build storage');
    const heavy = bulky.sort((p, q) => (ITEMS[q.item].weight * q.quantity) - (ITEMS[p.item].weight * p.quantity))[0];
    if (heavy) return d({ type: 'drop', item: heavy.item, quantity: Math.ceil(heavy.quantity / 2) }, 'Too much to carry; leave some behind.', 'Lighten my load');
  }
  if (!owns('campfire') && (a.inventory.wood ?? 0) >= 3 && (a.inventory.stone ?? 0) >= 2) return d({ type: 'build', structure: 'campfire' }, 'A campfire will keep me warm and let me cook.', 'Build a campfire');
  if (!owns('tent') && !owns('shelter') && !owns('house')) {
    if ((a.inventory.wood ?? 0) >= 8) return d({ type: 'build', structure: 'shelter' }, 'Build a shelter for the nights.', 'Build shelter');
    if ((a.inventory.wood ?? 0) >= 3 && (a.inventory.cloth ?? 0) >= 3) return d({ type: 'build', structure: 'tent' }, 'Pitch a tent.', 'Build shelter');
  }
  const site = Object.entries(a.knownStructures).find(([id, s]) => !s.complete && s.owner === a.id && sim.world.structures.has(id));
  if (site) {
    const st = sim.world.structures.get(site[0])!;
    const missing = Object.entries(STRUCTURES[st.type].materials).find(([k, v]) => (st.delivered[k] ?? 0) < v && (a.inventory[k] ?? 0) === 0);
    if (missing) {
      const need = missing[1] - (st.delivered[missing[0]] ?? 0);
      const store = Object.entries(a.knownStructures).map(([id]) => sim.world.structures.get(id)).find((x) => x && x.complete && STRUCTURES[x.type].storage && (x.ownerId === a.id || (x.groupId && x.groupId === a.groupId)) && (x.inventory[missing[0]] ?? 0) > 0 && Math.hypot(x.x - a.x, x.y - a.y) < 50);
      if (store) return d({ type: 'take', target: store.id, items: [{ item: missing[0], quantity: Math.min(need, store.inventory[missing[0]], Math.floor(sim.carryRoom(a) / (ITEMS[missing[0]].weight || 1))) }] }, `Fetch ${missing[0]} from my storage.`, 'Fetch materials', 'determined', [{ type: 'contribute', target: site[0] }]);
    }
    if (missing && ['wood', 'stone'].includes(missing[0]) && knows(a, missing[0])) return d({ type: 'gather', resource: missing[0], quantity: Math.min(12, missing[1] - (st.delivered[missing[0]] ?? 0)) }, `Need ${missing[0]} for my construction.`, 'Gather materials', 'determined', [{ type: 'contribute', target: site[0] }]);
    if (!missing) return d({ type: 'contribute', target: site[0] }, 'Continue construction.', 'Build');
  }
  // longer-term drives once the basics are in place: monuments, defence, raids
  const settled = owns('campfire') && (owns('tent') || owns('shelter') || owns('house'));
  const built = (type: string) => Object.entries(a.knownStructures).some(([id, ks]) => ks.type === type && (ks.owner === a.id || (ks.group && ks.group === a.groupId)) && sim.world.structures.get(id)?.complete);
  if (settled || monumentAt(sim, a.x, a.y)) {
    const drive = monumentRun(sim, a, d, rng, owns) ?? fortify(sim, a, d) ?? raidPlan(sim, a, d, (t) => built(t) || (t === 'workshop' && (built('advanced_workshop') || built('engineering_bench'))), (r) => knows(a, r));
    if (drive) return drive;
  }
  const foodStock = FOODS.reduce((s, f) => s + (a.inventory[f] ?? 0), 0);
  if (foodStock < 6 && knows(a, 'berries')) return d({ type: 'gather', resource: 'berries', quantity: 10 }, 'Stock up on food.', 'Gather food');
  if ((a.inventory.wood ?? 0) < 8 && knows(a, 'wood')) return d({ type: 'gather', resource: 'wood', quantity: 10 }, 'Collect wood for building.', 'Gather wood');
  if ((a.inventory.stone ?? 0) < 2 && knows(a, 'stone') && !owns('campfire')) return d({ type: 'gather', resource: 'stone', quantity: 3 }, 'Collect stone for a fire pit.', 'Gather stone');
  const gear = progression(sim, a, d, owns);
  if (gear) return gear;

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
  const cont = Object.values(a.knownPlaces).find((p) => p.kind === 'container' && !p.name.includes('empty') && Math.hypot(p.x - a.x, p.y - a.y) < 40 && safeToSearch(sim, a, p.x, p.y));
  if (cont) return d({ type: 'search', target: cont.id }, 'Search for supplies.', 'Scavenge');
  if (rng.chance(0.3 + P.curiosity / 200)) return d({ type: 'explore' }, 'See what lies beyond.', 'Explore', 'curious');
  if (knows(a, 'wood') && (a.inventory.wood ?? 0) < 15) return d({ type: 'gather', resource: 'wood', quantity: 6 }, 'Keep busy collecting wood.', 'Gather wood');
  return d({ type: 'wait', minutes: 30 }, 'Rest a while.', 'Rest', 'calm');
}

type Mk = (action: Action, thought: string, stg: string, emotion?: string, then?: Action[]) => Decision;

/** Climbs the technology ladder one sensible step at a time: tools, furnace, metal, workshop, better gear. */
function progression(sim: Simulation, a: Agent, d: Mk, owns: (type: string) => boolean): Decision | null {
  const P = a.personality, inv = a.inventory;
  const has = (k: string, n = 1) => (inv[k] ?? 0) >= n;
  const dmg = (id: string | null) => (id ? ITEMS[id]?.damage ?? 0 : 0) / (id ? ITEMS[id]?.cooldown ?? 2 : 2) * (id && (ITEMS[id]?.range ?? 1) > 3 ? 1.3 : 1);
  // wield and wear the best things carried
  const bw = bestWeapon(a);
  if (bw && bw !== a.equipped.weapon && dmg(bw) > dmg(a.equipped.weapon)) return d({ type: 'equip', item: bw }, `The ${ITEMS[bw].name.toLowerCase()} is the best weapon I have.`, 'Arm myself');
  for (const slot of ['body', 'head'] as const) {
    const best = bestArmor(a, slot), cur = slot === 'body' ? a.equipped.armor : a.equipped.head;
    if (best && best !== cur && (ITEMS[best].armor ?? 0) + (ITEMS[best].warmth ?? 0) * 0.3 > (cur ? (ITEMS[cur].armor ?? 0) + (ITEMS[cur].warmth ?? 0) * 0.3 : 0)) return d({ type: 'equip', item: best }, `Put on the ${ITEMS[best].name.toLowerCase()}.`, 'Protect myself');
  }
  // primitive tools
  if (!hasToolFor(a, 'metal_ore', 'pickaxe') && has('wood', 2) && has('stone', 3)) return d({ type: 'craft', item: 'pickaxe' }, 'A stone pickaxe will let me mine ore.', 'Make tools');
  if (!Object.keys(inv).some((k) => (ITEMS[k]?.gatherMul?.wood ?? 0) >= 2) && has('wood', 2) && has('stone', 2)) return d({ type: 'craft', item: 'axe' }, 'An axe will make woodcutting faster.', 'Make tools');
  if (dmg(a.equipped.weapon) < 5 && has('wood', 2) && has('stone', 1)) return d({ type: 'craft', item: 'spear' }, 'A spear for hunting and defence.', 'Craft a spear');
  if (!has('canteen') && has('leather', 2)) return d({ type: 'craft', item: 'canteen' }, 'Make a canteen.', 'Craft');
  if (!a.equipped.head && has('leather', 3) && !has('leather', 8)) return d({ type: 'craft', item: 'hide_hood' }, 'A hood against the cold.', 'Make clothing');
  if (!has('torch') && has('wood') && has('cloth') && has('animal_fat')) return d({ type: 'craft', item: 'torch' }, 'A torch for the nights.', 'Make a torch');
  if (sim.tick < 1440 * 0.5 || P.ambition + P.curiosity + P.conscientiousness < 90) return null;
  // furnace and metal (sites are placed early; materials are then delivered in loads, see "site" above)
  const done = (type: string) => Object.entries(a.knownStructures).some(([id, ks]) => ks.type === type && (ks.owner === a.id || (ks.group && ks.group === a.groupId)) && sim.world.structures.get(id)?.complete);
  const furnace = done('furnace');
  if (!owns('furnace') && owns('campfire')) {
    if (has('stone', 5) && has('wood', 4)) return d({ type: 'build', structure: 'furnace' }, 'A furnace will turn ore into metal.', 'Build a furnace');
    if (!has('stone', 5) && knows(a, 'stone')) return d({ type: 'gather', resource: 'stone', quantity: 6 }, 'I need stone for a furnace.', 'Gather stone');
    return null;
  }
  if (!furnace) return null;
  const smelt = (ore: string, out: string): Decision | null => {
    const n = Math.min(Math.floor((inv[ore] ?? 0) / 2), inv.wood ?? 0);
    if (n >= 1) return d({ type: 'craft', item: out, quantity: n }, `Smelt my ${ore.replace('_', ' ')}.`, 'Smelt ore');
    return null;
  };
  const sm = smelt('metal_ore', 'metal') ?? smelt('sulfur_ore', 'sulfur');
  if (sm) return sm;
  if (has('hq_ore') && has('wood', 2)) return d({ type: 'craft', item: 'hq_metal', quantity: Math.min(inv.hq_ore, Math.floor(inv.wood / 2)) }, 'Refine the high-grade ore.', 'Smelt ore');
  const canMine = hasToolFor(a, 'metal_ore', 'pickaxe');
  const workshop = done('workshop') || done('advanced_workshop') || done('engineering_bench');
  // count what is stashed in my own storage too, so I do not mine forever
  const stores = Object.keys(a.knownStructures).map((id) => sim.world.structures.get(id)).filter((st) => st && st.complete && STRUCTURES[st.type].storage && (st.ownerId === a.id || (st.groupId && st.groupId === a.groupId)) && Math.hypot(st.x - a.x, st.y - a.y) < 50);
  const stock = (k: string) => (inv[k] ?? 0) + stores.reduce((sum, st) => sum + (st!.inventory[k] ?? 0), 0);
  const metalGoal = workshop ? 12 : 4;
  if (stock('metal') < metalGoal && canMine && knows(a, 'metal_ore') && !has('metal_ore', 8)) return d({ type: 'gather', resource: 'metal_ore', quantity: 8 - (inv.metal_ore ?? 0) }, 'Mine metal ore to smelt.', 'Mine ore', 'determined');
  if (!workshop) {
    if (!owns('workshop') && has('metal', 4) && has('wood', 6)) return d({ type: 'build', structure: 'workshop' }, 'A workshop to make metal goods.', 'Build a workshop');
    return null;
  }
  // workshop goods
  const want: [string, string, () => boolean][] = [
    ['metal_pickaxe', 'A metal pickaxe mines far faster.', () => !hasToolFor(a, 'hq_ore', 'metal_pickaxe')],
    ['metal_axe', 'A metal axe cuts far faster.', () => !Object.keys(inv).some((k) => (ITEMS[k]?.gatherMul?.wood ?? 0) >= 3)],
    ['metal_helmet', 'A helmet could save my life.', () => (ITEMS[a.equipped.head ?? '']?.armor ?? 0) < 0.15],
    ['wooden_armor', 'Wooden armour for protection.', () => (ITEMS[a.equipped.armor ?? '']?.armor ?? 0) < 0.25 && P.courage + P.aggression > 90],
    ['winter_coat', 'A warm coat for the cold.', () => sim.config.seasons && (ITEMS[a.equipped.armor ?? '']?.warmth ?? 0) < 0.5],
    ['crossbow', 'A crossbow to hunt and defend myself.', () => dmg(a.equipped.weapon) < 6 && P.aggression + P.courage > 100],
    ['machete', 'A machete for close fighting.', () => dmg(a.equipped.weapon) < 6],
    ['lock', 'A lock for my storage.', () => !has('lock') && Object.values(a.knownStructures).some((s) => s.owner === a.id && LOCKABLE.has(s.type))],
  ];
  for (const [item, why, need] of want) {
    if (!need() || has(item)) continue;
    const r = RECIPES[item];
    const missing = Object.entries(r.inputs).find(([k, q]) => (inv[k] ?? 0) < q);
    if (!missing) return d({ type: 'craft', item }, why, 'Craft better gear');
    if (missing[0] === 'wood' && knows(a, 'wood')) return d({ type: 'gather', resource: 'wood', quantity: Math.max(4, r.inputs.wood - (inv.wood ?? 0)) }, `Wood for a ${ITEMS[item].name.toLowerCase()}.`, 'Gather materials');
    if (missing[0] === 'metal') continue; // keeps mining above
  }
  if (P.aggression > 55 && has('crossbow') && !has('arrows', 12) && has('wood') && has('stone')) return d({ type: 'craft', item: 'arrows', quantity: 3 }, 'Bolts for the crossbow.', 'Make ammunition');
  // the next bench: guns and grenades need an advanced workshop (metal, high-grade metal from mountain ore)
  const advanced = done('advanced_workshop') || done('engineering_bench');
  if (!advanced) {
    if (owns('advanced_workshop')) return null; // site placed; materials are delivered above
    const need = STRUCTURES.advanced_workshop.materials;
    // stored materials count: the building site fetches them from storage
    const enough = (k: string) => stock(k) >= need[k];
    // place the site once the rare parts are in hand; wood, stone and metal are then delivered in loads
    if (has('hq_metal', need.hq_metal) && enough('metal')) return d({ type: 'build', structure: 'advanced_workshop' }, 'With an advanced workshop I can make guns and better armour.', 'Build an advanced workshop', 'ambitious');
    if (!has('hq_metal', need.hq_metal) && has('hq_ore')) return null; // smelted above
    if (!has('hq_metal', need.hq_metal) && hasToolFor(a, 'hq_ore', 'metal_pickaxe') && knows(a, 'hq_ore')) return d({ type: 'gather', resource: 'hq_ore', quantity: need.hq_metal - (inv.hq_metal ?? 0) }, 'High-grade ore from the mountains, for an advanced workshop.', 'Mine high-grade ore', 'determined');
    if (!enough('metal') && canMine && knows(a, 'metal_ore') && !has('metal_ore', 12)) return d({ type: 'gather', resource: 'metal_ore', quantity: 12 }, 'Much more metal for an advanced workshop.', 'Mine ore', 'determined');
    return null;
  }
  // guns: they need springs and pipes (recycled from scrap at monuments, or made from metal)
  const gunWant: [string, string, () => boolean][] = [
    ['revolver', 'A revolver: a real gun at last.', () => dmg(a.equipped.weapon) < dmg('revolver')],
    ['hunting_rifle', 'A hunting rifle to hit from range.', () => dmg(a.equipped.weapon) < dmg('hunting_rifle') && P.aggression + P.courage > 90],
    ['bullets', 'Rounds for my revolver.', () => a.equipped.weapon === 'revolver' && !has('bullets', 12)],
    ['rifle_rounds', 'Rounds for my rifle.', () => a.equipped.weapon === 'hunting_rifle' && !has('rifle_rounds', 9)],
  ];
  for (const [item, why, need] of gunWant) {
    if (!need() || (ITEMS[item].category !== 'ammo' && has(item))) continue;
    const r = RECIPES[item];
    if (Object.entries(r.inputs).every(([k, q]) => has(k, q))) return d({ type: 'craft', item }, why, 'Make better weapons', 'determined');
    if (!has('pipes') && has('metal', 12)) return d({ type: 'craft', item: 'pipes' }, 'Pipes for a gun barrel.', 'Make gun parts');
    if (r.inputs.gunpowder && !has('gunpowder', r.inputs.gunpowder) && has('charcoal', 3) && has('sulfur', 2)) return d({ type: 'craft', item: 'gunpowder', quantity: 2 }, 'Gunpowder for ammunition.', 'Make ammunition');
  }
  return null;
}

/** Tick of the decision being made: places worked out long ago may have grown back. */
let nowTick = 0;
function knows(a: Agent, resource: string): boolean {
  // same rule as the gather action: a source seen empty is worth another look after ten hours
  for (const kn of Object.values(a.knownNodes)) if (NODES[kn.k].resource === resource && (kn.a >= 1 || nowTick - kn.seen >= 600)) return true;
  return false;
}
