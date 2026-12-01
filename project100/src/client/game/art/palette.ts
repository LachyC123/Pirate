/**
 * Shared palette. Warm, slightly muted post-collapse tones; each material has a small ramp
 * (deep shadow -> highlight). Light comes from the top-left everywhere.
 */
import { dk, lt, mix } from './px';

export type Ramp3 = { hi: string; base: string; sh: string; deep: string };

function r3(hi: string, base: string, sh: string, deep: string): Ramp3 {
  return { hi, base, sh, deep };
}
function auto(base: string, hiT = 0.25, shT = 0.3): Ramp3 {
  return { hi: lt(base, hiT), base, sh: dk(base, shT), deep: dk(base, shT * 1.9) };
}

// ------------------------------------------------------------------ people

export const SKIN: Ramp3[] = [
  r3('#fde4d0', '#f3caa9', '#d9a384', '#b98066'),
  r3('#f7d3ad', '#e9b68c', '#ca906b', '#a87055'),
  r3('#e8bc8f', '#d39f6f', '#b17b52', '#8e5d3d'),
  r3('#cc976b', '#b27c52', '#8e5e3c', '#6d452c'),
  r3('#a06e4b', '#875938', '#694128', '#4f2f1e'),
  r3('#7a543d', '#61402d', '#49301f', '#352217'),
];

export const HAIR: Ramp3[] = [
  r3('#4c4250', '#2c2529', '#1c171c', '#120e12'), // black
  r3('#6e4c36', '#4b3226', '#33221a', '#231710'), // dark brown
  r3('#9a6a44', '#744c30', '#553621', '#3b2416'), // brown
  r3('#b85a36', '#8f3f27', '#6a2c1e', '#4a1e16'), // auburn
  r3('#e69046', '#c46a32', '#984c24', '#6e341a'), // ginger
  r3('#f2d58e', '#d9b36a', '#b08a4a', '#866634'), // blonde
  r3('#c4c0ba', '#9d9a96', '#76737a', '#56535c'), // grey
  r3('#f6f3ec', '#e0dbd2', '#b8b2b0', '#908a90'), // white
];

const SHIRT_BASE = [
  '#b0473c', // red
  '#c27a3a', // rust orange
  '#cfa84a', // mustard
  '#7a8a3e', // olive
  '#4f8a4f', // green
  '#3f8a88', // teal
  '#4a74a8', // blue
  '#3a4a74', // navy
  '#7a5296', // purple
  '#843c4c', // maroon
  '#7d8086', // grey
  '#d6cbb0', // cream
];
export const SHIRT: Ramp3[] = SHIRT_BASE.map((b) => auto(b, 0.24, 0.28));

const PANTS_BASE = ['#4a6288', '#2f3850', '#a08c62', '#6a4a32', '#5a6240', '#3c3a40'];
export const PANTS: Ramp3[] = PANTS_BASE.map((b) => auto(b, 0.2, 0.3));

export const SHOE = r3('#6a4e3a', '#4a3428', '#33231c', '#22160f');
export const EYE = '#251a20';
export const BELT = '#4b3426';
export const BUCKLE = '#c9a456';

export const CAP: Ramp3[] = [auto('#7a5236'), auto('#5c6c3a'), auto('#a44a3a'), auto('#3e5c7e')];
export const SCARF: Ramp3[] = [auto('#b2463a'), auto('#3f6e92'), auto('#c8a03c'), auto('#55723e')];
export const PACK = auto('#7a6b46', 0.22, 0.3);
export const PACK_STRAP = '#4a3a26';
export const BEDROLL = auto('#8a4a3a');
export const BLANKET = auto('#5a6a8c', 0.22, 0.3);

// ------------------------------------------------------------------ materials

export const WOOD = r3('#c49058', '#9c683c', '#704628', '#4a2d1b');
export const WOOD_DARK = r3('#8c6440', '#6a4a30', '#4c3322', '#332217');
export const BARK = r3('#8a6a4a', '#6a4c34', '#4c3424', '#34221a');
export const STONE = r3('#c2bcae', '#99938a', '#706c66', '#4c4a48');
export const STONE_WARM = r3('#c8b89c', '#a08e74', '#786852', '#54483a');
export const METAL = r3('#d6dade', '#9aa1a8', '#68707a', '#454b54');
export const RUST = r3('#d2823e', '#a85a2e', '#7a3e24', '#522a1a');
export const CLOTH = r3('#f0e6cc', '#d6c8a6', '#ab9c7c', '#7c705a');
export const CANVAS = r3('#c8ba8a', '#a8986a', '#7e714e', '#5a5038');
export const WHITE_CLOTH = r3('#fbf8f0', '#e6e1d4', '#bdb6a8', '#8e887c');
export const THATCH = r3('#d8b868', '#b8944a', '#8a6a34', '#5e4824');
export const ROOF = r3('#b4624a', '#8e4636', '#68302a', '#45201e');
export const ROOF_SLATE = r3('#7a8290', '#5a6270', '#424856', '#2c303c');
export const SOIL = r3('#8a6444', '#6c4a30', '#523622', '#3a2618');
export const LEAF = r3('#a8c860', '#7aa648', '#55803a', '#365a2c');
export const FIRE = { white: '#fff6d0', yellow: '#ffd75a', orange: '#f59a32', red: '#d4502a', deep: '#8a2a1e' };
export const ASH = r3('#a8a29a', '#7e7872', '#5a5550', '#3c3834');
export const RED_CROSS = '#c8302c';
export const GOLD = r3('#ffe9a0', '#e6b84a', '#b0842c', '#7a5a1e');
export const BLOOD = '#7a1e1e';

/** Group / faction accent ramp from a CSS colour (falls back to a neutral cloth). */
export function accent(color: string | undefined, fallback = '#b0544a'): Ramp3 {
  const c = color && /^#?[0-9a-fA-F]{3,8}$/.test(color) ? (color.startsWith('#') ? color : '#' + color) : fallback;
  return { hi: lt(c, 0.3), base: c, sh: dk(c, 0.3), deep: dk(c, 0.55) };
}

export { mix, lt, dk };
