import { describe, expect, it } from 'vitest';
import { playerPath } from '@/utils/playerHistory';

describe('playerPath', () => {
  it("is the player's page, by their id", () => {
    expect(playerPath('f5JqeT4vzmH2nxtnR')).toBe('/player/f5JqeT4vzmH2nxtnR');
    expect(playerPath('a/b')).toBe('/player/a%2Fb');
  });
});
