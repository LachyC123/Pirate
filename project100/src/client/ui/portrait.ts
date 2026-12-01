import { art } from '../game/art';
import type { Appearance } from '../../shared/protocol';

const cache = new Map<string, string>();
export function portraitUrl(a: Appearance | undefined, size = 48): string {
  if (!a) return '';
  const key = `${a.skin}${a.hair}${a.hairStyle}_${a.shirt}_${a.pants}${a.build}${a.accessory}_${size}`;
  let url = cache.get(key);
  if (!url) { url = art.drawPortrait(a, size).toDataURL(); cache.set(key, url); }
  return url;
}

const icons = new Map<string, string>();
export function itemIconUrl(item: string): string {
  let url = icons.get(item);
  if (!url) { url = art.drawItemIcon(item).toDataURL(); icons.set(item, url); }
  return url;
}
