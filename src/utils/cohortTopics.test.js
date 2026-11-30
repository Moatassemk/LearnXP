import { describe, expect, it } from 'vitest';
import { cohortWeakTopics } from './cohortTopics.js';

const topic = (score) => ({ score, attempts: 1, correct: 0 });

describe('cohort weak topics', () => {
  it('withholds a topic until two learners have a score for it', () => {
    expect(cohortWeakTopics([{ Basics: topic(0.3) }], ['Basics'])).toEqual([]);
    expect(cohortWeakTopics([{ Basics: topic(0.3) }, { Basics: topic(0.7) }], ['Basics']))
      .toEqual([{ topic: 'Basics', score: 0.5, learners: 2 }]);
  });

  it('clamps scores into 0–1, ignores unusable values and rounds the average', () => {
    const rows = cohortWeakTopics([
      { Basics: topic(-2), Hooks: topic(5) },
      { Basics: topic(1.5), Hooks: topic(1.2) },
      { Basics: topic(0.25), Hooks: topic(Number.NaN) },
      { Basics: topic('0.9') },
    ], ['Basics', 'Hooks']);

    expect(rows).toEqual([
      { topic: 'Basics', score: 0.42, learners: 3 },   // (0 + 1 + 0.25) / 3, the string is ignored
      { topic: 'Hooks', score: 1, learners: 2 },       // (1 + 1.2) / 2
    ]);
  });

  it('limits the summary to the course topics, normalising blank ones to General', () => {
    const rows = cohortWeakTopics([
      { Basics: topic(0.6), General: topic(0.2), Joins: topic(0.1) },
      { Basics: topic(0.8), General: topic(0.4), Joins: topic(0.2) },
    ], ['Basics', '']);

    expect(rows.map(row => row.topic)).toEqual(['General', 'Basics']);
    expect(rows.find(row => row.topic === 'General')).toMatchObject({ score: 0.3, learners: 2 });
  });

  it('orders weakest first, then by sample size and topic name', () => {
    const rows = cohortWeakTopics([
      { Beta: topic(0.4), Alpha: topic(0.4), Zulu: topic(0.4), Basics: topic(0.2) },
      { Beta: topic(0.4), Alpha: topic(0.4), Zulu: topic(0.4), Basics: topic(0.6) },
      { Beta: topic(0.4), Basics: topic(0.2) },
    ], ['Basics', 'Beta', 'Alpha', 'Zulu']);

    expect(rows.map(row => row.topic)).toEqual(['Basics', 'Beta', 'Alpha', 'Zulu']);
    expect(rows[0]).toEqual({ topic: 'Basics', score: 0.33, learners: 3 });
    expect(rows[1]).toEqual({ topic: 'Beta', score: 0.4, learners: 3 });
    expect(rows[2]).toEqual({ topic: 'Alpha', score: 0.4, learners: 2 });
  });
});
