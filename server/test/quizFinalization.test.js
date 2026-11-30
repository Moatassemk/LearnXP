import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// A failure after the grade is computed is exactly the case that used to leave an attempt submitted with no result,
// locking the learner out. The mock lets the test fail that step deterministically.
vi.mock('../src/lib/reviewSchedule.js', () => ({ scheduleAttempt: vi.fn(), dueReviewItems: vi.fn() }));

import { resetDatabase, setupDatabase, signedIn, startAttempt, teardownDatabase, validCourse } from './helpers.js';
import { scheduleAttempt } from '../src/lib/reviewSchedule.js';
import { QuizAttempt } from '../src/models/QuizAttempt.js';

beforeAll(setupDatabase);
beforeEach(async () => {
  await resetDatabase();
  scheduleAttempt.mockReset();
});
afterAll(teardownDatabase);

async function publishedCourse() {
  const { client } = await signedIn('teacher');
  const draft = await client.post('/api/instructor/courses');
  await client.put(`/api/instructor/courses/${draft.body.course.id}`).send({ course: validCourse, version: 0 });
  const published = await client.post(`/api/instructor/courses/${draft.body.course.id}/publish`);
  expect(published.status).toBe(200);
  return published.body.course;
}

const submit = (client, course, attemptId) => client.post(`/api/courses/${course.id}/quiz/attempt`).send({
  attemptId,
  answers: course.quiz.map(question => ({ id: question.id, selected: question.correct })),
});

describe('quiz finalization', () => {
  it('does not mark an attempt submitted when grading fails, and lets the learner retry', async () => {
    const course = await publishedCourse();
    const { client } = await signedIn('learner');
    const started = await startAttempt(client, course.id);

    scheduleAttempt.mockRejectedValueOnce(new Error('Review scheduling is unavailable.'));
    const failed = await submit(client, course, started.attemptId);
    expect(failed.status).toBe(500);

    const stored = await QuizAttempt.findById(started.attemptId);
    expect(stored.submittedAt).toBeNull();
    expect(stored.result).toBeNull();
    expect(stored.claim).toBeNull();                                    // the claim was released, not left held
    // The first grade did award its XP; the retry must not award it a second time.
    expect((await client.get('/api/me/progress')).body.progress.xp).toBe(300);

    const retry = await submit(client, course, started.attemptId);
    expect(retry.status).toBe(200);
    expect(retry.body).toMatchObject({ score: 3, total: 3, passed: true });

    const finished = await QuizAttempt.findById(started.attemptId);
    expect(finished.submittedAt).toBeTruthy();
    expect(finished.result).toMatchObject({ score: 3, total: 3 });
    expect((await client.get('/api/me/progress')).body.progress.xp).toBe(300);
  });

  it('reports an in-flight grade instead of grading the same attempt twice', async () => {
    const course = await publishedCourse();
    const { client } = await signedIn('learner');
    const started = await startAttempt(client, course.id);
    await QuizAttempt.updateOne({ _id: started.attemptId }, { $set: { claim: 'in-flight', claimedAt: new Date() } });

    const blocked = await submit(client, course, started.attemptId);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.message).toMatch(/already being graded/);
    expect((await QuizAttempt.findById(started.attemptId)).result).toBeNull();
  });
});
