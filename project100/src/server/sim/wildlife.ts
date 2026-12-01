import { ANIMALS, MINUTES_PER_DAY, T, darkness } from '../../shared/catalog';
import { armorOf, carriesLight } from './gear';
import type { Simulation } from './simulation';
import type { Animal } from './types';
import { damageAgent, faceTowards } from './combat';

function stepToward(sim: Simulation, an: Animal, tx: number, ty: number, speed: number): boolean {
  const dx = tx - an.x, dy = ty - an.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.1) return true;
  const s = Math.min(speed, d);
  const nx = an.x + (dx / d) * s, ny = an.y + (dy / d) * s;
  if (sim.world.passable(Math.floor(nx), Math.floor(ny)) && sim.world.terrainAt(nx, ny) !== T.FLOOR) { an.x = nx; an.y = ny; faceTowards(an, tx, ty); an.anim = 'walk'; return false; }
  // try sliding along an axis
  if (sim.world.passable(Math.floor(nx), Math.floor(an.y))) { an.x = nx; an.anim = 'walk'; return false; }
  if (sim.world.passable(Math.floor(an.x), Math.floor(ny))) { an.y = ny; an.anim = 'walk'; return false; }
  return true;
}

export function updateAnimals(sim: Simulation) {
  const night = darkness(sim.tick) > 0.6;
  const aggressionDay = sim.config.difficulty === 'harsh';
  for (const an of sim.world.animals) {
    const def = ANIMALS[an.kind];
    if (an.hp <= 0) {
      const respawnAt = (an as any).respawnAt as number | undefined;
      if (respawnAt === undefined) { (an as any).respawnAt = sim.tick + Math.round(MINUTES_PER_DAY * (1 + sim.rng.next()) / Math.max(0.2, sim.config.regeneration)); an.anim = 'dead'; continue; }
      if (sim.config.regeneration > 0 && sim.tick >= respawnAt) {
        // respawn at home if nobody is near
        if (sim.world.agentsNear(an.homeX, an.homeY, 10).length === 0) {
          an.hp = def.hp; an.x = an.homeX + 0.5; an.y = an.homeY + 0.5; an.anim = 'idle'; an.fleeFrom = null; an.targetAgent = null;
          delete (an as any).respawnAt;
        } else (an as any).respawnAt = sim.tick + 120;
      }
      continue;
    }
    an.cooldown = Math.max(0, an.cooldown - 1);
    // flee
    if (an.fleeFrom && !(def.aggressive && an.hp > def.hp * 0.4) && !(an.kind === 'boar' && an.targetAgent)) {
      const f = sim.agentById.get(an.fleeFrom);
      if (f && f.alive && Math.hypot(f.x - an.x, f.y - an.y) < 12) {
        const dx = an.x - f.x, dy = an.y - f.y, d = Math.hypot(dx, dy) || 1;
        stepToward(sim, an, an.x + (dx / d) * 3, an.y + (dy / d) * 3, def.speed * 0.95);
        continue;
      }
      an.fleeFrom = null;
    }
    // predators
    if (def.aggressive && (night || aggressionDay) && !an.targetAgent && sim.tick % 5 === 0 && sim.tick >= ((an as any).restUntil ?? 0)) {
      let best: string | null = null, bd = 7;
      for (const id of sim.world.agentsNear(an.x, an.y, 7)) {
        const a = sim.agentById.get(id)!;
        if (!a.alive) continue;
        if (sim.nearLitFire(a.x, a.y, 3) || carriesLight(a)) continue; // fire (or a torch) deters wolves
        if (sim.cover(a).factor < 0.5 && sim.rng.chance(0.7)) continue; // well hidden: the wolf misses them
        const d = Math.hypot(a.x - an.x, a.y - an.y);
        if (d < bd) { bd = d; best = id; }
      }
      if (best && sim.rng.chance(sim.config.difficulty === 'harsh' ? 0.35 : sim.config.difficulty === 'gentle' ? 0.05 : 0.15)) { an.targetAgent = best; (an as any).dealt = 0; }
    }
    if (an.targetAgent) {
      const a = sim.agentById.get(an.targetAgent);
      const giveUp = def.aggressive && ((an as any).dealt ?? 0) > (sim.config.difficulty === 'harsh' ? 45 : 22);
      if (!a || !a.alive || giveUp || Math.hypot(a.x - an.x, a.y - an.y) > 14 || (an.hp < def.hp * 0.6) || (!night && def.aggressive && !aggressionDay && sim.rng.chance(0.02))) {
        an.targetAgent = null;
        (an as any).restUntil = sim.tick + 300;
        if (a && an.hp < def.hp * 0.6) an.fleeFrom = a.id;
        continue;
      }
      const d = Math.hypot(a.x - an.x, a.y - an.y);
      if (d > 1.1) { stepToward(sim, an, a.x, a.y, def.speed); continue; }
      an.anim = 'attack';
      faceTowards(an, a.x, a.y);
      if (an.cooldown === 0) {
        an.cooldown = 3;
        if (sim.rng.chance(0.6)) {
          if (a.health > 0 && sim.tick - a.lastAttackedTick > 30) {
            sim.feedback(a, `A ${an.kind} is attacking you!`, 'event');
            sim.trigger(a, 'attacked');
            sim.remember(a, 'episodic', `A ${an.kind} attacked me.`, 6, 'witnessed');
            a.lastAttackedTick = sim.tick;
            if (a.combatStance === 'fight' || a.equipped.weapon) sim.reflexAction(a, { type: 'attack', target: an.id });
            else sim.reflexAction(a, { type: 'flee' });
          }
          const dmg = def.damage * (0.7 + sim.rng.next() * 0.6) * sim.config.combatLethality * (1 - armorOf(a));
          (an as any).dealt = ((an as any).dealt ?? 0) + dmg;
          damageAgent(sim, a, dmg, null, null, `${an.kind} attack`);
          if (!a.alive) an.targetAgent = null;
        }
      }
      continue;
    }
    // wander
    if (sim.tick % 4 !== (an.homeX % 4)) continue;
    if (Math.hypot(an.tx + 0.5 - an.x, an.ty + 0.5 - an.y) < 0.6 || sim.rng.chance(0.01)) {
      if (sim.rng.chance(0.3)) {
        an.tx = Math.max(1, Math.min(sim.world.w - 2, an.homeX + sim.rng.int(-12, 12)));
        an.ty = Math.max(1, Math.min(sim.world.h - 2, an.homeY + sim.rng.int(-12, 12)));
      } else { an.anim = 'idle'; continue; }
    }
    if (stepToward(sim, an, an.tx + 0.5, an.ty + 0.5, def.speed * 0.35 * 4)) { an.tx = Math.floor(an.x); an.ty = Math.floor(an.y); an.anim = 'idle'; }
  }
}
