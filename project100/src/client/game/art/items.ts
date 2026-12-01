import { Spr } from './px';
export function drawHeldItem(item: string): HTMLCanvasElement | null { void item; return null; }
export function drawItemIcon(item: string): HTMLCanvasElement { void item; return new Spr(16, 16).toCanvas(); }
export function drawContainer(kind: string, empty: boolean): HTMLCanvasElement { void kind; void empty; return new Spr(16, 16).toCanvas(); }
