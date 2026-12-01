import { Spr } from './px';
import type { StructureArtOptions } from './contract';
export function drawStructure(type: string, w: number, h: number, o: StructureArtOptions): HTMLCanvasElement { void type; void o; return new Spr(w * 16, h * 16).toCanvas(); }
