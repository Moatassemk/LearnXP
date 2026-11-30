import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDatabase, setupDatabase, signedIn, teardownDatabase } from './helpers.js';
import { config } from '../src/config.js';
import { AiUsage } from '../src/models/AiUsage.js';
import { Course } from '../src/models/Course.js';

const originalAi = { ...config.ai };
const answer = { choices: [{ message: { content: 'Trace the loop one step at a time.' } }] };

beforeAll(setupDatabase);
beforeEach(async () => {
  await resetDatabase();
  Object.assign(config.ai, {
    apiKey: 'test-key', model: 'test-model', models: ['test-model'],
    freeDailyLimit: 1, premiumDailyLimit: 1,
  });
});
afterEach(() => { vi.unstubAllGlobals(); });
afterAll(async () => {
  Object.assign(config.ai, originalAi);
  await teardownDatabase();
});

const ask = (client) => client.post('/api/ai/tutor').send({
  courseId: 'react', lessonTitle: 'Introduction to React', question: 'Why does this component render twice?',
});

describe('AI tutor route', () => {
  it('returns a setup state without calling a provider when no key is configured', async () => {
    config.ai.apiKey = '';
    const learner = await signedIn();
    const response = await ask(learner.client);
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('AI_SETUP');
  });

  it('reserves one slot atomically and refuses a second request at the limit', async () => {
    const learner = await signedIn();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => answer })));
    const first = await ask(learner.client);
    expect(first.status).toBe(200);
    expect(first.body.remaining).toBe(0);
    const second = await ask(learner.client);
    expect(second.status).toBe(429);
    expect(second.body.error.code).toBe('AI_LIMIT');
    expect(await AiUsage.countDocuments({ user: learner.user.id })).toBe(1);
    expect(await AiUsage.findOne({ user: learner.user.id })).toMatchObject({ count: 1 });
  });

  it('drafts reviewable questions for a lesson the teacher owns', async () => {
    const teacher = await signedIn('teacher');
    const course = await Course.create({
      instructor: teacher.user.id, instructorName: teacher.user.name, title: 'Loop Drafts', slug: 'loop-drafts', status: 'draft',
      lessons: [{ title: 'Loops', lead: 'Loops repeat work.', sections: [{ heading: 'For', text: 'A for loop repeats a block.' }] }],
      quiz: [],
    });
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ choices: [{ message: { content: JSON.stringify({ questions: [
        { question: 'Which loop repeats a block?', options: ['for', 'const'], correct: 0, explanation: 'A for loop repeats.', topic: 'Loops' },
        { question: 'Broken question with one option', options: ['only'], correct: 0 },
      ] }) } }] }),
    })));

    const response = await teacher.client.post('/api/ai/draft-questions').send({ courseId: String(course._id), lessonTitle: 'Loops', count: 3 });
    expect(response.status).toBe(200);
    expect(response.body.questions).toHaveLength(1);                 // unusable suggestions never reach the studio
    expect(response.body.questions[0]).toMatchObject({ question: 'Which loop repeats a block?', correct: 0 });
  });

  it('refuses to draft questions for someone else’s course', async () => {
    const teacher = await signedIn('teacher');
    const course = await Course.create({
      instructor: teacher.user.id, instructorName: teacher.user.name, title: 'Private Drafts', slug: 'private-drafts', status: 'draft',
      lessons: [{ title: 'Loops', lead: 'Loops repeat work.' }], quiz: [],
    });
    const other = await signedIn('learner', { email: 'other@example.com' });
    const response = await other.client.post('/api/ai/draft-questions').send({ courseId: String(course._id), lessonTitle: 'Loops' });
    expect(response.status).toBe(403);
  });

  it('releases the reservation when the provider fails', async () => {
    const learner = await signedIn();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('provider down'); }));
    expect((await ask(learner.client)).status).toBe(502);
    expect((await AiUsage.findOne({ user: learner.user.id })).count).toBe(0);

    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => answer })));
    expect((await ask(learner.client)).status).toBe(200);
  });
});
