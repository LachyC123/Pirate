/**
 * Procedural pixel-art module: every sprite and terrain tile in Project 100 is generated here
 * with Canvas 2D at runtime. See contract.ts for the interface and sheet layouts.
 */
import type { ArtModule } from './contract';
import { drawCharacterSheet, drawPortrait } from './characters';
import { drawArmorSheet } from './armor';
import { drawHeldItem, drawItemIcon, drawContainer } from './items';
import { drawAnimalSheet } from './animals';
import { drawNode } from './nodes';
import { drawStructure } from './structures';
import { renderTerrainChunk, drawWaterGlint } from './terrain';

export const art: ArtModule = {
  drawCharacterSheet,
  drawArmorSheet,
  drawPortrait,
  drawHeldItem,
  drawAnimalSheet,
  drawNode,
  drawStructure,
  drawContainer,
  drawItemIcon,
  renderTerrainChunk,
  drawWaterGlint,
};

export { drawArmorSheet };
/** Catalogue items without dedicated art (icon / held sprite / armour overlay); empty when complete. */
export { missingIcons, needsHeldSprite } from './check';
export default art;
