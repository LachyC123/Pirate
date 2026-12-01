/**
 * Contract between the procedural art module (art/*.ts) and the world renderer.
 * All art is generated in code with Canvas 2D at runtime: no external image assets.
 * Pixel scale: 1 world tile = 16 x 16 source pixels. The renderer may zoom; art must be
 * crisp pixel art (no anti-aliased curves: draw with fillRect on integer coordinates).
 */
import type { Appearance } from '../../../shared/protocol';

export const TILE = 16;

/** Character sprite sheet layout. */
export const CHAR_W = 24;
export const CHAR_H = 28;
/** Columns: 0 idle, 1 walkA, 2 walkB, 3 workA, 4 workB, 5 attackA, 6 attackB, 7 sleep (lying down), 8 dead (lying, greyed) */
export const CHAR_COLS = 9;
/** Rows by facing code: 0 down (toward viewer), 1 left, 2 right, 3 up (away). */
export const CHAR_ROWS = 4;

export const ANIMAL_FRAME = 20;
/** Animal sheet columns: 0 idle, 1 walkA, 2 walkB, 3 attack; rows: facing 0 down, 1 left, 2 right, 3 up. */
export const ANIMAL_COLS = 4;

export interface StructureArtOptions {
  complete: boolean;
  /** 0..1 construction progress (used when !complete). */
  progress: number;
  /** campfire and furnace: burning (glowing mouth, flicker animated with `frame`) */
  lit?: boolean;
  /** farm_plot only: -1 empty soil, 0..1 crop growth (1 = ready to harvest) */
  crop?: number;
  /** owning group's colour (CSS hex) or undefined */
  color?: string;
  /** animation frame index 0..3 (campfire / furnace flames, banner flutter, auto_turret status light, engineering_bench LEDs) */
  frame?: number;
}

export interface ArtModule {
  /** Sheet of CHAR_COLS*CHAR_W x CHAR_ROWS*CHAR_H. Feet at bottom-centre of each frame (x = CHAR_W/2, y = CHAR_H - 2). */
  drawCharacterSheet(a: Appearance): HTMLCanvasElement;
  /**
   * Worn-armour overlay with exactly the drawCharacterSheet layout (same size, same frames
   * `${row}_${col}`): draw it on top of the body sprite with the same frame and origin.
   * Body items: cloth_wraps leather_armor wooden_armor scrap_armor winter_coat riot_vest plate_armor
   * bone_armor fur_cloak padded_jacket road_sign_vest ghillie_suit chainmail hazmat_suit tactical_vest
   * juggernaut_armor (hazmat_suit and ghillie_suit also hood the head; ghillie strips and the fur cloak
   * hang a little past the silhouette).
   * Head items: hide_hood metal_helmet riot_helmet heavy_helmet bone_helmet bucket_helmet gas_mask
   * kevlar_helmet night_vision. Returns null for any other id (every armour id in the catalogue has one).
   * `a` (the wearer's appearance) is optional; pass it for a pixel-exact fit (torso width follows
   * build, helmets cover the hair style / cap), otherwise a medium build with short hair is assumed.
   * Layer body armour first, then head armour.
   */
  drawArmorSheet(item: string, a?: Partial<Appearance>): HTMLCanvasElement | null;
  /** Head-and-shoulders portrait, size x size. */
  drawPortrait(a: Appearance, size: number): HTMLCanvasElement;
  /**
   * Small held item sprite (~14x14) drawn pointing up-right (guns point right), or null for nothing.
   * 16x16, or 20x20 for long guns / launchers / long blades and bows; centre the canvas on the hand in both
   * cases. Every weapon and every tool with damage, gatherMul, guard, light, vision or fishMul has one.
   * Shields are drawn face-on (held at the side), lights lit (torch, flare, lantern, flashlight).
   */
  drawHeldItem(item: string): HTMLCanvasElement | null;
  /** Sheet ANIMAL_COLS*ANIMAL_FRAME x 4*ANIMAL_FRAME for rabbit | deer | boar | wolf. */
  drawAnimalSheet(kind: string): HTMLCanvasElement;
  /**
   * Resource node sprite, anchored bottom-centre at the bottom-centre of its tile.
   * kind: tree | pine | berry_bush | herb | rock | ore (metal ore) | sulfur_ore | hq_ore | wild_wheat | scrap_heap.
   * state: full | partial | empty (tree empty = stump).
   */
  drawNode(kind: string, state: 'full' | 'partial' | 'empty', variant: number): HTMLCanvasElement;
  /**
   * Structure sprite. Width = w*TILE. The footprint occupies the bottom h*TILE pixels; tall parts
   * (roofs, towers, flags) extend above. Anchored bottom-left of the footprint.
   * Types: campfire tent shelter house storage_chest storehouse farm_plot workshop well fence wall gate watchtower medical_tent meeting_area grave banner
   * furnace (1x2, uses `lit` + `frame`) advanced_workshop (3x2) engineering_bench (3x2) rain_collector spike_trap auto_turret (uses `frame`).
   */
  drawStructure(type: string, w: number, h: number, o: StructureArtOptions): HTMLCanvasElement;
  /** Container prop inside ruins (16x16). */
  drawContainer(kind: string, empty: boolean): HTMLCanvasElement;
  /** 16x16 inventory icon for any item id in the catalogue. */
  drawItemIcon(item: string): HTMLCanvasElement;
  /** Draws terrain tiles [tx0, tx0+tilesW) x [ty0, ty0+tilesH) into ctx at origin, 16 px per tile, with transitions and detail. */
  renderTerrainChunk(ctx: CanvasRenderingContext2D, terrain: Uint8Array, worldW: number, worldH: number, tx0: number, ty0: number, tilesW: number, tilesH: number, seed: number): void;
  /** Animated water sparkle (8x8), frame 0..3. */
  drawWaterGlint(frame: number): HTMLCanvasElement;
}
