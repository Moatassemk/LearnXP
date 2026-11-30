import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase, setupDatabase, signedIn, startAttempt, teardownDatabase, validCourse } from './helpers.js';
import { Enrollment } from '../src/models/Enrollment.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

async function publish(teacher, title = validCourse.title) {
  const draft = await teacher.post('/api/instructor/courses');
  const saved = await teacher.put(`/api/instructor/courses/${draft.body.course.id}`).send({ course: { ...validCourse, title }, version: 0 });
  const response = await teacher.post(`/api/instructor/courses/${saved.body.course.id}/publish`);
  expect(response.status).toBe(200);
  return response.body.course;
}

describe('analytics 2.0', () => {
  it('reports activity, progress, pass rate, topics and a 14-day trend', async () => {
    const teacher = await signedIn('teacher');
    const course = await publish(teacher.client);
    const learner = await signedIn('learner');
    await learner.client.post(`/api/courses/${course.id}/enroll`);
    const attempt = await startAttempt(learner.client, course.id);
    const answers = course.quiz.map(question => ({ id: question.id, selected: question.correct }));
    expect((await learner.client.post(`/api/courses/${course.id}/quiz/attempt`).send({ attemptId: attempt.attemptId, answers })).status).toBe(200);

    const stats = (await teacher.client.get(`/api/instructor/courses/${course.id}/stats`)).body.stats;
    expect(stats).toMatchObject({ enrolled: 1, activeLearners: 1, passRate: 100, dropOffRate: 100 });
    expect(stats.avgProgress).toBeGreaterThan(0);
    expect(stats.enrollmentTrend).toHaveLength(14);
    expect(stats.enrollmentTrend.reduce((sum, day) => sum + day.count, 0)).toBe(1);
    expect(stats.topicAccuracy).toEqual([{ topic: 'Basics', attempts: 3, correctPct: 100 }]);
  });
});

describe('analytics enrollment source', () => {
  it('counts a learner who enrolled but has no progress yet', async () => {
    const teacher = await signedIn('teacher');
    const course = await publish(teacher.client);
    const learner = await signedIn('learner');
    expect((await learner.client.post(`/api/courses/${course.id}/enroll`)).status).toBe(201);

    const stats = (await teacher.client.get(`/api/instructor/courses/${course.id}/stats`)).body.stats;
    expect(stats).toMatchObject({ enrolled: 1, activeLearners: 1, avgProgress: 0, completionRate: 0, passRate: 0 });
    expect(stats.learners).toEqual([{ id: expect.any(String), name: 'Sam Learner', percent: 0, done: false, lastSeen: expect.any(String), inactive: false }]);
    expect(stats.enrollmentTrend.reduce((sum, day) => sum + day.count, 0)).toBe(1);
  });

  it('marks an enrollment that has gone quiet as inactive', async () => {
    const teacher = await signedIn('teacher');
    const course = await publish(teacher.client);
    const learner = await signedIn('learner');
    expect((await learner.client.post(`/api/courses/${course.id}/enroll`)).status).toBe(201);
    const longAgo = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000);
    await Enrollment.updateOne({ courseId: course.id }, { enrolledAt: longAgo, lastActivityAt: longAgo });

    const stats = (await teacher.client.get(`/api/instructor/courses/${course.id}/stats`)).body.stats;
    expect(stats).toMatchObject({ enrolled: 1, activeLearners: 0, inactiveLearners: 1 });
    expect(stats.learners[0]).toMatchObject({ inactive: true, done: false });
  });
});

describe('server-side search and pagination', () => {
  it('returns page metadata and filters by search and level', async () => {
    const teacher = await signedIn('teacher');
    for (const title of ['Alpha course', 'Beta course', 'Gamma course']) await publish(teacher.client, title);
    const learner = await signedIn('learner');

    const first = await learner.client.get('/api/courses?page=1&pageSize=2');
    expect(first.body).toMatchObject({ total: 3, page: 1, pageSize: 2, hasMore: true });
    expect(first.body.courses).toHaveLength(2);
    const second = await learner.client.get('/api/courses?page=2&pageSize=2');
    expect(second.body.courses).toHaveLength(1);
    expect(second.body.hasMore).toBe(false);

    const searched = await learner.client.get('/api/courses?search=beta');
    expect(searched.body.total).toBe(1);
    expect(searched.body.courses[0].title).toBe('Beta course');

    const filtered = await learner.client.get('/api/courses?level=Advanced');
    expect(filtered.body.total).toBe(0);
  });
});
