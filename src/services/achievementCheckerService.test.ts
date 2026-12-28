import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, toUnlockedAchievement } from './achievementCheckerService';

describe('toUnlockedAchievement', () => {
  it('has a value for every field, because Firestore rejects undefined', () => {
    for (const achievement of ACHIEVEMENTS) {
      const unlocked = toUnlockedAchievement(achievement);
      expect(unlocked.iconName, achievement.id).not.toBe('');
      expect(Object.values(unlocked)).not.toContain(undefined);
    }
  });
});
