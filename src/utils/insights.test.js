import { describe, expect, it } from 'vitest';
import { calibrationSummary, confidenceRows, masteryTopics } from './insights.js';

describe('calibration', () => {
  const stats = { low: { attempts: 4, correct: 1 }, medium: { attempts: 4, correct: 2 }, high: { attempts: 10, correct: 6 } };

  it('reports accuracy per confidence level and counts every rated answer', () => {
    const summary = calibrationSummary(stats);
    expect(summary.total).toBe(18);
    expect(summary.rows.map(row => [row.label, row.accuracy])).toEqual([['Certain', 60], ['Fairly sure', 50], ['Guessing', 25]]);
    expect(summary.overconfident).toBe(true);
  });

  it('does not call a learner overconfident when they are usually right when certain', () => {
    expect(calibrationSummary({ high: { attempts: 5, correct: 5 } }).overconfident).toBe(false);
    expect(calibrationSummary({}).overconfident).toBe(false);
  });

  it('shows an em dash until a level has answers', () => {
    expect(confidenceRows({ low: { attempts: 0, correct: 0 } })[2]).toMatchObject({ attempts: 0, accuracy: null });
  });
});

describe('mastery topics', () => {
  it('orders the weakest topic first and rounds the percentage', () => {
    const topics = masteryTopics({ Hooks: { score: 0.8, attempts: 5, correct: 4 }, SQL: { score: 0.24, attempts: 4, correct: 1 }, CSS: { score: 0.5, attempts: 2, correct: 1 } });
    expect(topics.map(topic => topic.topic)).toEqual(['SQL', 'CSS', 'Hooks']);
    expect(topics[0].percent).toBe(24);
  });

  it('ignores anything without a usable score', () => {
    expect(masteryTopics({ Broken: { score: 'high' }, Fine: { score: 0.4 } }).map(topic => topic.topic)).toEqual(['Fine']);
    expect(masteryTopics(null)).toEqual([]);
  });
});
