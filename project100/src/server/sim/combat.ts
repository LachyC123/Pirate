import { ITEMS, ANIMALS } from '../../shared/catalog';
import type { Simulation } from './simulation';
import type { Agent, Animal, Structure } from './types';
import { onAggression } from './social';
import { armorOf, ammoOptions, weaponMods, bestOf } from './gear';

export interface WeaponInfo {
  id: string | null; damage: number; range: number; ranged: boolean;
  /** The ammunition family and the specific round that will be fired. */
  ammo?: string; round?: string;
  pierce: number; structMul: number; incendiary: boolean; hit: number; quiet: boolean;
}

export function weaponOf(sim: Simulation, a: Agent): WeaponInfo {
  const w = a.equipped.weapon;
  if (w && a.inventory[w]) {
    const d = ITEMS[w];
    if (d.ammo) {
      const round = ammoOptions(a, d.ammo)[0];
      if (!round) return { id: w, damage: 5, range: 1.3, ranged: false, pierce: 0, structMul: 1, incendiary: false, hit: 0, quiet: false }; // bludgeon with an empty gun
      const r = ITEMS[round], mods = weaponMods(a);
      const ranged = (d.range ?? 1) > 3;
      return {
        id: w, damage: d.damage! * (r.ammoMul ?? 1), range: (d.range ?? 1.3) * (ranged ? mods.range : 1), ranged, ammo: d.ammo, round,
        pierce: 1 - (1 - (d.pierce ?? 0)) * (1 - (r.pierce ?? 0)), structMul: Math.max(d.structMul ?? 1, r.structMul ?? 1),
        incendiary: !!(d.incendiary || r.incendiary), hit: ranged ? mods.hit : 0, quiet: mods.quiet && d.ammo !== 'arrows' && d.ammo !== 'stone',
      };
    }
    if (d.damage) return { id: w, damage: d.damage, range: d.range ?? 1.3, ranged: (d.range ?? 1) > 3, pierce: d.pierce ?? 0, structMul: d.structMul ?? 1, incendiary: !!d.incendiary, hit: 0, quiet: false };
  }
  return { id: null, damage: 4, range: 1.2, ranged: false, pierce: 0, structMul: 1, incendiary: false, hit: 0, quiet: false };
}

/** Uses up one round of the weapon's ammunition. */
export function spendRound(sim: Simulation, a: Agent, wpn: WeaponInfo) {
  if (wpn.round) { sim.removeItem(a.inventory, wpn.round, 1); sim.consumed(wpn.round, 1); }
}

export function shotFx(sim: Simulation, wpn: WeaponInfo, x0: number, y0: number, x1: number, y1: number) {
  const k = fxFor(wpn);
  if (k === 'fire') sim.listeners.fx?.('fire', x1, y1);
  else sim.listeners.fx?.(k === 'rocket' ? 'bullet' : k, x0, y0, x1, y1);
}

export function fxFor(wpn: WeaponInfo): 'arrow' | 'bullet' | 'rocket' | 'fire' {
  return wpn.ammo === 'arrows' || wpn.ammo === 'stone' ? 'arrow' : wpn.ammo === 'rockets' || wpn.ammo === 'launcher_grenade' ? 'rocket' : wpn.ammo === 'low_grade_fuel' ? 'fire' : 'bullet';
}

/** One attack attempt. Returns true if the target is now dead or gone. */
export function attackAgent(sim: Simulation, a: Agent, t: Agent): boolean {
  const wpn = weaponOf(sim, a);
  // decided before the attacker moves: a strike from cover the target cannot see
  const ambush = !t.sleeping && !sim.canSee(t, a);
  spendRound(sim, a, wpn);
  a.anim = 'attack';
  a.combatTarget = t.id;
  faceTowards(a, t.x, t.y);
  const dist = Math.hypot(t.x - a.x, t.y - a.y);
  const ex = wpn.id ? ITEMS[wpn.id].explosive : undefined;
  if (ex && wpn.ammo) {
    // rockets: the blast does the damage, a near miss still hurts
    const off = Math.max(0, dist - 3) * 0.1 * (1 - a.skills.combat / 150);
    const x = t.x + (sim.rng.next() - 0.5) * 2 * off, y = t.y + (sim.rng.next() - 0.5) * 2 * off;
    sim.listeners.fx?.('rocket', a.x, a.y, x, y);
    sim.explosions.push({ x, y, at: sim.tick + 1, target: null, by: a.id, item: wpn.id! });
    sim.skillUp(a, 'combat', 0.3);
    return false;
  }
  let hit = 0.68 + (a.skills.combat - t.skills.combat) / 250;
  if (wpn.ranged) {
    const cover = sim.world.obstruction(a.x, a.y, t.x, t.y);
    hit -= Math.min(0.5, cover * 0.3) + Math.max(0, dist - 4) * 0.03 * (wpn.hit > 0 ? 0.5 : 1);
    hit += wpn.hit;
    if (sim.inSmoke(a.x, a.y) || sim.inSmoke(t.x, t.y) || sim.inSmoke((a.x + t.x) / 2, (a.y + t.y) / 2)) hit -= 0.35;
    shotFx(sim, wpn, a.x, a.y, t.x, t.y);
    if (wpn.id && ITEMS[wpn.id].cooldown === 1 && wpn.ammo !== 'low_grade_fuel') hit -= 0.06; // automatic fire is less accurate per shot
  }
  if (t.sleeping || t.surrenderedTo) hit += 0.25;
  if (ambush) hit += 0.2; // an attacker the target cannot see gets a free, better-aimed strike
  sim.skillUp(a, 'combat', 0.3);
  if (!sim.rng.chance(Math.max(0.08, Math.min(0.97, hit)))) return false;
  let dmg = (ambush ? 1.3 : 1) * wpn.damage * sim.config.combatLethality * (0.75 + sim.rng.next() * 0.5) * (1 + a.skills.combat / 250);
  if (wpn.ammo === 'shells') dmg *= Math.max(0.25, 1 - Math.max(0, dist - 1.5) / wpn.range * (wpn.round === 'slug_shells' ? 0.25 : 0.8)); // spread
  const armor = armorOf(t) * (1 - wpn.pierce);
  dmg *= 1 - armor;
  if (wpn.incendiary && sim.rng.chance(0.4)) t.bleeding = Math.min(3, t.bleeding + 1); // burns
  a.stats.damageDealt += dmg;
  sim.listeners.fx?.('hit', t.x, t.y);
  damageAgent(sim, t, dmg, a, wpn.id, undefined, wpn.quiet, ambush);
  return !t.alive;
}

export function damageAgent(sim: Simulation, t: Agent, dmg: number, attacker: Agent | null, weapon: string | null, cause?: string, quiet = false, unseen = false) {
  t.health -= dmg;
  t.stats.damageTaken = (t.stats.damageTaken ?? 0) + dmg;
  const wd = weapon ? ITEMS[weapon] : undefined;
  const gun = !!wd?.ammo && wd.ammo !== 'arrows';
  const bladed = weapon && (gun || wd?.ammo === 'arrows' || ['knife', 'bone_knife', 'stone_knife', 'combat_knife', 'machete', 'cleaver', 'sword', 'longsword', 'spear', 'bone_spear', 'pitchfork', 'axe', 'metal_axe', 'battle_axe', 'spiked_club', 'chainsaw'].includes(weapon));
  if (bladed && sim.rng.chance(gun ? 0.6 : 0.3)) t.bleeding = Math.min(3, t.bleeding + 1);
  if (t.sleeping) {
    t.sleeping = false; t.sleepingIn = null; t.anim = 'idle';
    sim.feedback(t, 'You were woken by an attack!', 'event');
  }
  if (attacker) {
    const firstBlow = t.lastAttackedBy !== attacker.id || sim.tick - t.lastAttackedTick > 30;
    t.lastAttackedBy = attacker.id; t.lastAttackedTick = sim.tick;
    // the victim learns the attacker's face (not necessarily their name) only once they can see them
    const knowsAttacker = !unseen;
    if (knowsAttacker && !t.knownAgents[attacker.id]) t.knownAgents[attacker.id] = { id: attacker.id, nameKnown: false, name: '', lastSeenTick: sim.tick, x: attacker.x, y: attacker.y, groupName: null, lastSeenDoing: 'attacking you' };
    if (knowsAttacker && t.knownAgents[attacker.id]?.lastSeenDoing !== 'attacking you' && !firstBlow) {
      t.knownAgents[attacker.id].lastSeenDoing = 'attacking you';
      sim.feedback(t, `Now you can see who is attacking you: ${sim.nameFor(t, attacker.id)}.`, 'event');
      sim.adjustRel(t, attacker.id, { fear: 15, resentment: 25, trust: -35, affinity: -20 }, `${attacker.name} attacked me`);
    }
    if (firstBlow) {
      sim.counters.attacks++;
      onAggression(sim, attacker, t);
      const dir = compass(attacker.x - t.x, attacker.y - t.y);
      if (knowsAttacker) {
        sim.adjustRel(t, attacker.id, { fear: 15, resentment: 25, trust: -35, affinity: -20 }, `${attacker.name} attacked me`);
        sim.remember(t, 'episodic', `${sim.nameFor(t, attacker.id)} attacked me${weapon ? ` with a ${ITEMS[weapon].name.toLowerCase()}` : ''}.`, 8, 'witnessed', [attacker.id]);
        sim.feedback(t, `You are being attacked by ${sim.nameFor(t, attacker.id)}!`, 'event');
      } else {
        sim.remember(t, 'episodic', `Someone I could not see attacked me from the ${dir}${weapon ? ` with a ${ITEMS[weapon].name.toLowerCase()}` : ''} at (${Math.round(t.x)},${Math.round(t.y)}).`, 8, 'witnessed');
        sim.feedback(t, `Someone you cannot see attacked you from the ${dir}!`, 'event');
      }
      sim.trigger(t, 'attacked');
      sim.emit({
        type: 'attack', text: `${attacker.name} attacked ${t.name}${weapon ? ` with a ${ITEMS[weapon].name.toLowerCase()}` : ''}.`, importance: 6,
        actors: [attacker.id, t.id], x: t.x, y: t.y, radius: quiet ? 4 : 10, wtext: '{0} attacked {1}.', witnessImportance: 6, witnessTrigger: 'immediate_threat',
      });
      reflexOnAttack(sim, t, attacker, !knowsAttacker);
    }
  }
  if (t.health <= 0) sim.kill(t, attacker ? 'combat' : cause ?? 'injuries', attacker?.id ?? null);
}

/** Physical-layer reflex while the cognitive layer is reconsidering: follows the agent's chosen combat stance. */
export function reflexOnAttack(sim: Simulation, t: Agent, attacker: Agent, unseen = false) {
  if (!t.alive) return;
  const busyFighting = t.task?.type === 'attack' && t.task.action.target === attacker.id;
  if (busyFighting) return;
  const stance = t.combatStance;
  if (stance === 'hold') return;
  if (stance === 'surrender') {
    if (!t.surrenderedTo) {
      t.surrenderedTo = attacker.id; t.surrenderTick = sim.tick;
      sim.emit({ type: 'surrender', text: `${t.name} surrendered to ${attacker.name}.`, importance: 5, actors: [t.id, attacker.id], x: t.x, y: t.y, radius: 8, wtext: '{0} surrendered to {1}.' });
      sim.feedback(attacker, `${sim.nameFor(attacker, t.id)} surrendered to you.`, 'event');
      sim.trigger(attacker, 'immediate_threat');
    }
    return;
  }
  const action = stance === 'fight' && !unseen // you cannot fight back against someone you cannot see: run for it
    ? { type: 'attack' as const, target: attacker.id, mode: 'until_surrender' }
    : { type: 'flee' as const, target: attacker.id };
  sim.reflexAction(t, action);
}

export function attackAnimal(sim: Simulation, a: Agent, an: Animal): boolean {
  const wpn = weaponOf(sim, a);
  if (wpn.round) { spendRound(sim, a, wpn); shotFx(sim, wpn, a.x, a.y, an.x, an.y); }
  a.anim = 'attack';
  faceTowards(a, an.x, an.y);
  const hit = 0.55 + a.skills.hunting / 200 + (wpn.ranged ? 0.05 : 0) + (sim.cover(a).factor < 0.7 ? 0.1 : 0); // stalking from cover
  sim.skillUp(a, 'hunting', 0.3);
  if (!sim.rng.chance(hit)) { an.fleeFrom = a.id; return false; }
  an.hp -= wpn.damage * (1 + a.skills.hunting / 200);
  an.fleeFrom = a.id;
  if (ANIMALS[an.kind].aggressive || an.kind === 'boar') an.targetAgent = a.id;
  if (an.hp <= 0) return true;
  return false;
}

export function damageStructure(sim: Simulation, a: Agent, s: Structure): boolean {
  const wpn = weaponOf(sim, a);
  const tool = Math.max(1, bestOf(a, 'breakMul').v);
  // fire only bites on wood; explosive rounds chew through anything
  const burn = wpn.incendiary ? ((s.tier ?? 0) === 0 ? 1 : (s.tier ?? 0) === 1 ? 0.15 : 0.02) : 1;
  if (wpn.round) { spendRound(sim, a, wpn); shotFx(sim, wpn, a.x, a.y, s.x + s.w / 2, s.y + s.h / 2); }
  const base = wpn.ranged || wpn.ammo === 'low_grade_fuel' ? 2 * wpn.structMul * burn : wpn.damage * tool;
  const dmg = base * (0.8 + sim.rng.next() * 0.4) / (1 + (s.tier ?? 0) * 0.5);
  a.anim = 'attack';
  faceTowards(a, s.x + s.w / 2, s.y + s.h / 2);
  s.hp -= dmg;
  sim.dirty.structures = true;
  if (s.hp <= 0) return true;
  return false;
}

export function faceTowards(a: { x: number; y: number; facing: number }, tx: number, ty: number) {
  const dx = tx - a.x, dy = ty - a.y;
  if (Math.abs(dx) > Math.abs(dy)) a.facing = dx < 0 ? 1 : 2;
  else a.facing = dy < 0 ? 3 : 0;
}

function compass(dx: number, dy: number): string {
  const a = Math.atan2(dy, dx) * 180 / Math.PI;
  const names = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
  return names[(Math.round(a / 45) + 8) % 8];
}
