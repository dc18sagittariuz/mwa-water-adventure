import { describe, expect, it } from 'vitest';
import { cinematicFile } from '../Cinematic';

describe('cinematic file per player character', () => {
  it('finale follows the chosen character', () => {
    expect(cinematicFile('finale', 'player_female')).toBe('finale_female');
    expect(cinematicFile('finale', 'player')).toBe('finale');
    expect(cinematicFile('finale')).toBe('finale');
  });
  it('other cinematics are shared', () => {
    expect(cinematicFile('ending', 'player_female')).toBe('ending');
  });
});
