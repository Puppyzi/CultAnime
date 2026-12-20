import { describe, expect, it } from 'vitest';
import { readPlayerNumber, resumeSecondsFromHistory } from '../../lib/player-preferences';

describe('player preferences', () => {
  it('resumes meaningful progress and ignores near-start positions', () => {
    expect(resumeSecondsFromHistory({ progress: 95 })).toBe(95);
    expect(resumeSecondsFromHistory({ progress: 3 })).toBe(0);
    expect(resumeSecondsFromHistory({ progress: 'invalid' })).toBe(0);
  });

  it('restarts completed episodes and resumes unfinished ones', () => {
    expect(resumeSecondsFromHistory({ completed: 1, progress: 1379 })).toBe(0);
    expect(resumeSecondsFromHistory({ completed: true, progress: 1380 })).toBe(0);
    expect(resumeSecondsFromHistory({ completed: 0, progress: 700 })).toBe(700);
  });

  it('uses the fallback when no numeric preference has been stored', () => {
    global.window = { localStorage: { getItem: () => null } };
    expect(readPlayerNumber('missing', 1, { min: 0.5, max: 2 })).toBe(1);
    delete global.window;
  });
});
