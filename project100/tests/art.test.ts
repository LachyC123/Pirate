import { describe, it, expect } from 'vitest';
import { missingIcons } from '../src/client/game/art/check';

describe('item art coverage', () => {
  it('every item has its own icon, held sprite (if held) and worn overlay (if armour)', () => {
    expect(missingIcons()).toEqual([]);
  });
});
