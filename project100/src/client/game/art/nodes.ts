import { Spr } from './px';
export function drawNode(kind: string, state: 'full' | 'partial' | 'empty', variant: number): HTMLCanvasElement { void kind; void state; void variant; return new Spr(16, 16).toCanvas(); }
