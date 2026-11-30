import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase, setupDatabase, signedIn, startAttempt, teardownDatabase, validCourse } from './helpers.js';
import { Course } from '../src/models/Course.js';
import { QuizAttempt } from '../src/models/QuizAttempt.js';
import { QUIZ_EXPIRY_MS } from '../../src/utils/quizTiming.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

async function publishedCourse(settings = {}) {
  const { client } = await signedIn('teacher');
  const draft = await client.post('/api/instructor/courses');
  await client.put(`/api/instructor/courses/${draft.body.course.id}`).send({
    course: { ...validCourse, settings: { ...validCourse.settings, ...settings } },
    version: 0,
  });
  const published = await client.post(`/api/instructor/courses/${draft.body.course.id}/publish`);
  expect(published.status).toBe(200);
  return published.body.course;
}

const submit = (client, course, attemptId) => client.post(`/api/courses/${course.id}/quiz/attempt`).send({
  attemptId,
  answers: course.quiz.map(question => ({ id: question.id, selected: question.correct })),
});

const save = (client, course, attemptId, answers) => client.put(`/api/courses/${course.id}/quiz/attempt`).send({ attemptId, answers });
const expire = (client, course, attemptId) => client.post(`/api/courses/${course.id}/quiz/expire`).send({ attemptId });

describe('quiz attempts', () => {
  it('issues a timed deadline and grades exactly one submission', async () => {
    const course = await publishedCourse({ quizTimer: true });
    const { client } = await signedIn('learner');
    const started = await startAttempt(client, course.id);
    expect(started.deadline).toBeTruthy();
    expect(new Date(started.deadline).getTime()).toBeGreaterThan(Date.now());
    expect(started.remainingMs).toBeGreaterThan(0);
    const stored = await QuizAttempt.findById(started.attemptId);
    expect(stored.deadline.toISOString()).toBe(started.deadline);

    const first = await submit(client, course, started.attemptId);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ score: 3, total: 3, passed: true });
    expect(first.body.progress.xp).toBe(300);

    const duplicate = await submit(client, course, started.attemptId);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.message).toMatch(/already submitted/);
    expect((await client.get('/api/me/progress')).body.progress.xp).toBe(300);
  });

  it('rejects a timed attempt once its server deadline has passed', async () => {
    const course = await publishedCourse({ quizTimer: true });
    const { client } = await signedIn('learner');
    const started = await startAttempt(client, course.id);
    await QuizAttempt.updateOne({ _id: started.attemptId }, { $set: { deadline: new Date(Date.now() - 1_000) } });

    const late = await submit(client, course, started.attemptId);
    expect(late.status).toBe(409);
    expect(late.body.error.message).toMatch(/Time ran out/);
    const progress = (await client.get('/api/me/progress')).body.progress;
    expect(progress?.xp || 0).toBe(0);
    expect(progress?.completedQuizzes || []).toEqual([]);
  });

  it('grades the answers already selected when a timed attempt expires', async () => {
    const course = await publishedCourse({ quizTimer: true });
    const { client } = await signedIn('learner');
    const started = await startAttempt(client, course.id);
    const answers = course.quiz.slice(0, 2).map(question => ({ id: question.id, selected: question.correct }));

    const early = await expire(client, course, started.attemptId);
    expect(early.status).toBe(409);
    expect((await QuizAttempt.findById(started.attemptId)).submittedAt).toBeNull();
    await QuizAttempt.updateOne({ _id: started.attemptId }, { $set: { deadline: new Date(Date.now() - 1_000) } });
    // A retry after the clock reaches zero still has the bounded finalization window to persist the selection.
    expect((await save(client, course, started.attemptId, answers)).status).toBe(200);
    const graded = await expire(client, course, started.attemptId);
    expect(graded.status).toBe(200);
    expect(graded.body).toMatchObject({ score: 2, total: 3, passed: true, xpEarned: 200 });
    expect(graded.body.answerReview.map(item => item.isCorrect)).toEqual([true, true, false]);
    expect((await QuizAttempt.findById(started.attemptId)).submittedAt).toBeTruthy();

    const replay = await expire(client, course, started.attemptId);
    expect(replay.status).toBe(200);
    expect(replay.body).toMatchObject({ score: 2, total: 3, passed: true });
  });

  it('keeps submitted attempt results in the learner history', async () => {
    const course = await publishedCourse();
    const { client } = await signedIn('learner');
    const started = await startAttempt(client, course.id);
    await submit(client, course, started.attemptId);

    const history = await client.get('/api/me/quiz-attempts');
    expect(history.status).toBe(200);
    expect(history.body.attempts[0]).toMatchObject({
      courseId: course.id, courseTitle: course.title, score: 3, total: 3, passed: true,
    });
    expect(history.body.attempts[0].answerReview).toHaveLength(3);
  });

  it('keeps submitted attempts in history beyond the abandoned-attempt TTL window', async () => {
    const course = await publishedCourse();
    const { client } = await signedIn('learner');
    const started = await startAttempt(client, course.id);
    await submit(client, course, started.attemptId);

    // Simulate an old submitted attempt. The retention guarantee is that the TTL is partial, so this one is not
    // eligible for cleanup while an abandoned attempt of the same age is.
    await QuizAttempt.collection.updateOne(
      { _id: started.attemptId },
      { $set: { createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) } },
    );
    const history = await client.get('/api/me/quiz-attempts');
    expect(history.status).toBe(200);
    expect(history.body.attempts[0]).toMatchObject({ courseId: course.id, score: 3, total: 3 });

    const indexes = await QuizAttempt.collection.indexes();
    const ttl = indexes.find(index => index.name === 'abandoned_attempt_ttl');
    expect(ttl).toMatchObject({ expireAfterSeconds: 86_400, partialFilterExpression: { submittedAt: null } });
  });

  it('refuses to grade an expired attempt after the finalization window', async () => {
    const course = await publishedCourse({ quizTimer: true });
    const { client } = await signedIn('learner');
    const started = await startAttempt(client, course.id);
    await QuizAttempt.updateOne({
      _id: started.attemptId,
      $set: { deadline: new Date(Date.now() - QUIZ_EXPIRY_MS - 1_000) },
    });

    const late = await expire(client, course, started.attemptId);
    expect(late.status).toBe(409);
    expect((await save(client, course, started.attemptId, course.quiz.map(question => ({ id: question.id, selected: question.correct })))).status).toBe(409);
    expect(late.body.error.message).toMatch(/deadline for this attempt has passed/i);
    expect((await QuizAttempt.findById(started.attemptId)).submittedAt).toBeNull();
    expect((await client.get('/api/me/progress')).body.progress?.xp || 0).toBe(0);
  });

  it('needs a started attempt that belongs to this learner and course', async () => {
    const course = await publishedCourse();
    const first = await signedIn('learner', { email: 'first@example.com' });
    const started = await startAttempt(first.client, course.id);

    const other = await signedIn('learner', { email: 'other@example.com' });
    expect((await submit(other.client, course, started.attemptId)).status).toBe(404);
    expect((await expire(other.client, course, started.attemptId)).status).toBe(404);
    expect((await submit(first.client, course, 'a'.repeat(24))).status).toBe(404);
  });

  it('only checks an answer inside an open attempt', async () => {
    const course = await publishedCourse();
    const { client } = await signedIn('learner');
    const question = course.quiz[0];
    const check = (attemptId) => client.post(`/api/courses/${course.id}/quiz/check`).send({ attemptId, questionId: question.id, selected: question.correct });

    // Without an attempt there is nothing to protect the key behind: the old route answered this with the right option.
    const withoutAttempt = await check(undefined);
    expect(withoutAttempt.status).toBe(409);
    expect(withoutAttempt.body.error.message).toMatch(/Start the quiz/);

    const started = await startAttempt(client, course.id);
    const allowed = await check(started.attemptId);
    expect(allowed.status).toBe(200);
    expect(allowed.body).toMatchObject({ correct: true, correctIndex: question.correct });

    expect((await submit(client, course, started.attemptId)).status).toBe(200);
    const afterSubmit = await check(started.attemptId);
    expect(afterSubmit.status).toBe(409);
    expect(afterSubmit.body.error.message).toMatch(/open attempt/);
  });

  it('only reviews answers after a graded attempt', async () => {
    const course = await publishedCourse();
    const { client } = await signedIn('learner');
    const question = course.quiz[0];
    const review = () => client.post(`/api/courses/${course.id}/quiz/review`).send({ questionId: question.id, selected: question.correct });

    const early = await review();
    expect(early.status).toBe(409);
    expect(early.body.error.message).toMatch(/Finish the quiz once/);

    const started = await startAttempt(client, course.id);
    expect((await submit(client, course, started.attemptId)).status).toBe(200);
    const later = await review();
    expect(later.status).toBe(200);
    expect(later.body).toMatchObject({ correct: true, correctIndex: question.correct });
  });

  it('takes the timing policy from the course, not the request body', async () => {
    const course = await publishedCourse({ quizTimer: true });
    const { client } = await signedIn('learner');

    const timed = await client.post(`/api/courses/${course.id}/quiz/start`).send({ timed: false });
    expect(timed.status).toBe(201);
    expect(timed.body.deadline).toBeTruthy();

    await Course.updateOne({ _id: course.id }, { $set: { 'settings.quizTimer': false } });
    const untimed = await client.post(`/api/courses/${course.id}/quiz/start`).send({ timed: true });
    expect(untimed.status).toBe(201);
    expect(untimed.body.deadline).toBeNull();
  });

  it('extends the server deadline for an account with extra time', async () => {
    const course = await publishedCourse({ quizTimer: true });
    const { client } = await signedIn('learner');
    const standard = await startAttempt(client, course.id);
    await client.patch('/api/auth/me/preferences').send({ extraTimePercent: 50 });
    const extended = await startAttempt(client, course.id);
    expect(extended.remainingMs).toBeGreaterThan(standard.remainingMs * 1.4);
  });

  it('leaves untimed attempts open but still one-shot', async () => {
    const course = await publishedCourse();
    const { client } = await signedIn('learner');
    const started = await startAttempt(client, course.id);
    expect(started.deadline).toBeNull();
    expect((await expire(client, course, started.attemptId)).status).toBe(409);

    expect((await submit(client, course, started.attemptId)).status).toBe(200);
    expect((await submit(client, course, started.attemptId)).status).toBe(409);
  });
});
