import { ITEMS, ANIMALS } from '../../shared/catalog';
import type { Simulation } from './simulation';
import type { Agent, Animal, Structure } from './types';
import { onAggression } from './social';
import { armorOf } from './gear';

export function weaponOf(sim: Simulation, a: Agent): { id: string | null; damage: number; range: number; ammo?: string; ranged: boolean } {
  const w = a.equipped.weapon;
  if (w && a.inventory[w]) {
    const d = ITEMS[w];
    if (d.ammo && !a.inventory[d.ammo]) return { id: w, damage: 5, range: 1.3, ranged: false }; // bludgeon with an empty bow/pistol
    if (d.damage) return { id: w, damage: d.damage, range: d.range ?? 1.3, ammo: d.ammo, ranged: (d.range ?? 1) > 3 };
  }
  return { id: null, damage: 4, range: 1.2, ranged: false };
}

/** One attack attempt. Returns true if the target is now dead or gone. */
export function attackAgent(sim: Simulation, a: Agent, t: Agent): boolean {
  const wpn = weaponOf(sim, a);
  if (wpn.ammo) { sim.removeItem(a.inventory, wpn.ammo, 1); sim.consumed(wpn.ammo, 1); }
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
    hit -= Math.min(0.5, cover * 0.3) + Math.max(0, dist - 4) * 0.03;
    sim.listeners.fx?.(wpn.ammo === 'arrows' ? 'arrow' : 'bullet', a.x, a.y, t.x, t.y);
    if (wpn.id && ITEMS[wpn.id].cooldown === 1) hit -= 0.06; // automatic fire is less accurate per shot
  }
  if (t.sleeping || t.surrenderedTo) hit += 0.25;
  sim.skillUp(a, 'combat', 0.3);
  if (!sim.rng.chance(Math.max(0.08, Math.min(0.97, hit)))) return false;
  let dmg = wpn.damage * sim.config.combatLethality * (0.75 + sim.rng.next() * 0.5) * (1 + a.skills.combat / 250);
  if (wpn.ammo === 'shells') dmg *= Math.max(0.25, 1 - Math.max(0, dist - 1.5) / wpn.range * 0.8); // spread
  let armor = armorOf(t);
  if (wpn.id === 'war_hammer') armor *= 0.6; // crushes through armour
  if (wpn.ammo === 'rifle_rounds') armor *= 0.8;
  dmg *= 1 - armor;
  a.stats.damageDealt += dmg;
  sim.listeners.fx?.('hit', t.x, t.y);
  damageAgent(sim, t, dmg, a, wpn.id);
  return !t.alive;
}

export function damageAgent(sim: Simulation, t: Agent, dmg: number, attacker: Agent | null, weapon: string | null, cause?: string) {
  t.health -= dmg;
  const wd = weapon ? ITEMS[weapon] : undefined;
  const gun = !!wd?.ammo && wd.ammo !== 'arrows';
  const bladed = weapon && (gun || wd?.ammo === 'arrows' || ['knife', 'bone_knife', 'machete', 'sword', 'spear', 'axe', 'metal_axe', 'chainsaw'].includes(weapon));
  if (bladed && sim.rng.chance(gun ? 0.6 : 0.3)) t.bleeding = Math.min(3, t.bleeding + 1);
  if (t.sleeping) {
    t.sleeping = false; t.sleepingIn = null; t.anim = 'idle';
    sim.feedback(t, 'You were woken by an attack!', 'event');
  }
  if (attacker) {
    const firstBlow = t.lastAttackedBy !== attacker.id || sim.tick - t.lastAttackedTick > 30;
    t.lastAttackedBy = attacker.id; t.lastAttackedTick = sim.tick;
    if (firstBlow) {
      sim.counters.attacks++;
      onAggression(sim, attacker, t);
      sim.adjustRel(t, attacker.id, { fear: 15, resentment: 25, trust: -35, affinity: -20 }, `${attacker.name} attacked me`);
      // the victim learns the attacker's face, not necessarily their name
      if (!t.knownAgents[attacker.id]) t.knownAgents[attacker.id] = { id: attacker.id, nameKnown: false, name: '', lastSeenTick: sim.tick, x: attacker.x, y: attacker.y, groupName: null, lastSeenDoing: 'attacking you' };
      sim.remember(t, 'episodic', `${sim.nameFor(t, attacker.id)} attacked me${weapon ? ` with a ${ITEMS[weapon].name.toLowerCase()}` : ''}.`, 8, 'witnessed', [attacker.id]);
      sim.feedback(t, `You are being attacked by ${sim.nameFor(t, attacker.id)}!`, 'event');
      sim.trigger(t, 'attacked');
      sim.emit({
        type: 'attack', text: `${attacker.name} attacked ${t.name}${weapon ? ` with a ${ITEMS[weapon].name.toLowerCase()}` : ''}.`, importance: 6,
        actors: [attacker.id, t.id], x: t.x, y: t.y, radius: 10, wtext: '{0} attacked {1}.', witnessImportance: 6, witnessTrigger: 'immediate_threat',
      });
      reflexOnAttack(sim, t, attacker);
    }
  }
  if (t.health <= 0) sim.kill(t, attacker ? 'combat' : cause ?? 'injuries', attacker?.id ?? null);
}

/** Physical-layer reflex while the cognitive layer is reconsidering: follows the agent's chosen combat stance. */
export function reflexOnAttack(sim: Simulation, t: Agent, attacker: Agent) {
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
  const action = stance === 'fight'
    ? { type: 'attack' as const, target: attacker.id, mode: 'until_surrender' }
    : { type: 'flee' as const, target: attacker.id };
  sim.reflexAction(t, action);
}

export function attackAnimal(sim: Simulation, a: Agent, an: Animal): boolean {
  const wpn = weaponOf(sim, a);
  if (wpn.ammo) { sim.removeItem(a.inventory, wpn.ammo, 1); sim.consumed(wpn.ammo, 1); sim.listeners.fx?.(wpn.ammo === 'arrows' ? 'arrow' : wpn.ammo === 'rockets' ? 'rocket' : 'bullet', a.x, a.y, an.x, an.y); }
  a.anim = 'attack';
  faceTowards(a, an.x, an.y);
  const hit = 0.55 + a.skills.hunting / 200 + (wpn.ranged ? 0.05 : 0);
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
  const inv = a.inventory;
  const tool = inv.jackhammer || inv.chainsaw ? 4 : inv.war_hammer ? 3 : inv.axe || inv.metal_axe || inv.hammer || inv.pickaxe || inv.metal_pickaxe ? 2 : 1;
  const dmg = (wpn.ranged ? 2 : wpn.damage) * tool * (0.8 + sim.rng.next() * 0.4) / (1 + (s.tier ?? 0) * 0.5);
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
