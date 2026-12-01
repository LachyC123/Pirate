/**
 * Coverage check for the item art: lists every catalogue item that would fall back to generic art.
 *
 *   icon    no dedicated 16x16 inventory icon (drawItemIcon would show the generic sack)
 *   held    something a person visibly holds (any weapon; a tool with damage, gatherMul, guard,
 *           light, vision or fishMul) without a held sprite
 *   armour  an armour item without a worn overlay sheet
 *
 * Pure table lookups: no canvas needed, so it also runs under node (tests, scripts).
 */
import { ITEMS, ITEM_IDS, type ItemDef } from '../../../shared/catalog';
import { HELD, ICONS } from './items';
import { ARMOR_BODY, ARMOR_HEAD } from './armor';

/** Whether an item is shown in the hand when carried as the active weapon / tool. */
export function needsHeldSprite(d: ItemDef): boolean {
  if (d.category === 'weapon') return true;
  if (d.category === 'tool') return !!(d.damage || d.gatherMul || d.guard || d.light || d.vision || d.fishMul);
  return false;
}

/** `id: what` for every gap; empty when every item has its own art. */
export function missingIcons(): string[] {
  const armour = new Set([...ARMOR_BODY, ...ARMOR_HEAD]);
  const out: string[] = [];
  for (const id of ITEM_IDS) {
    const d = ITEMS[id];
    if (!ICONS[id] && !HELD[id]) out.push(`${id}: icon`);
    if (needsHeldSprite(d) && !HELD[id]) out.push(`${id}: held`);
    if (d.category === 'armor' && !armour.has(id)) out.push(`${id}: armour`);
  }
  return out;
}
