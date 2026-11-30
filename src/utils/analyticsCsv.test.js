import { describe, expect, it } from 'vitest';
import { insightsCsv } from './analyticsCsv.js';

describe('insights CSV', () => {
  it('exports learners, inactivity and per-question accuracy with safe quoting', () => {
    const csv = insightsCsv({ title: 'React, "Advanced"' }, {
      learners: [
        { name: 'Sam "Sammy" Learner', percent: 50, done: false, lastSeen: '2026-11-01T10:00:00.000Z', inactive: true },
        { name: 'Bea Done', percent: 100, done: true, lastSeen: '2026-11-28T10:00:00.000Z', inactive: false },
      ],
      questions: [{ question: 'What is JSX?', attempts: 4, correctPct: 75, discrimination: 0.4 }],
    });
    expect(csv).toContain('"React, ""Advanced"""');
    expect(csv).toContain('"Sam ""Sammy"" Learner","50","no","2026-11-01","yes"');
    expect(csv).toContain('"1. What is JSX?","4","75","0.4"');
  });
});
