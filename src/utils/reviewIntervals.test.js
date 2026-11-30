import { describe, expect, it } from 'vitest';
import { REVIEW_INTERVALS, reviewStep } from './reviewIntervals.js';

describe('review intervals', () => {
  it('follows 1, 3, 7, 21, 45 days and then stays at 45', () => {
    expect(REVIEW_INTERVALS).toEqual([1, 3, 7, 21, 45]);
    let streak = 0;
    const days = [];
    for (let answer = 0; answer < 6; answer += 1) {
      const step = reviewStep(streak, true);
      streak = step.streak;
      days.push(step.interval);
    }
    expect(days).toEqual([1, 3, 7, 21, 45, 45]);
  });

  it('drops a wrong answer straight back to tomorrow', () => {
    expect(reviewStep(3, false)).toEqual({ streak: 0, interval: 1 });
  });
});
