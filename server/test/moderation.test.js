import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase, setupDatabase, signedIn, teardownDatabase, validCourse } from './helpers.js';
import { Question } from '../src/models/Question.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

async function published(teacher) {
  const draft = await teacher.post('/api/instructor/courses');
  const saved = await teacher.put(`/api/instructor/courses/${draft.body.course.id}`).send({ course: validCourse, version: 0 });
  const response = await teacher.post(`/api/instructor/courses/${saved.body.course.id}/publish`);
  expect(response.status).toBe(200);
  return response.body.course;
}

describe('content reports', () => {
  it('queues a reported question for the course teacher and removes it', async () => {
    const teacher = await signedIn('teacher');
    const course = await published(teacher.client);
    const asker = await signedIn('learner');
    const reporter = await signedIn('learner', { email: 'reporter@example.com' });
    await asker.client.post(`/api/courses/${course.id}/enroll`);
    const asked = await asker.client.post(`/api/courses/${course.id}/questions`).send({ lesson: 'Your first test', body: 'Is this answer key correct?' });
    expect(asked.status).toBe(201);

    const report = await reporter.client.post('/api/reports').send({ targetType: 'question', targetId: asked.body.question.id, reason: 'misleading', details: 'I think the answer is wrong.' });
    expect(report.status).toBe(201);
    expect((await reporter.client.post('/api/reports').send({ targetType: 'question', targetId: asked.body.question.id, reason: 'spam' })).status).toBe(409);

    const queue = await teacher.client.get('/api/instructor/reports');
    expect(queue.body.reports[0]).toMatchObject({ targetType: 'question', reason: 'misleading', status: 'open' });
    const learnerQueue = await reporter.client.get('/api/instructor/reports');
    expect(learnerQueue.status).toBe(403);

    const removed = await teacher.client.delete(`/api/instructor/reports/${queue.body.reports[0].id}/content`);
    expect(removed.status).toBe(200);
    expect(await Question.countDocuments()).toBe(0);
    const after = await teacher.client.get('/api/instructor/reports');
    expect(after.body.reports).toEqual([]);
  });

  it('prevents self-reporting and lets a teacher dismiss a course report', async () => {
    const teacher = await signedIn('teacher');
    const course = await published(teacher.client);
    const learner = await signedIn('learner');
    expect((await learner.client.post('/api/reports').send({ targetType: 'course', targetId: course.id, reason: 'other' })).status).toBe(201);
    expect((await teacher.client.post('/api/reports').send({ targetType: 'course', targetId: course.id, reason: 'other' })).status).toBe(403);

    const queue = await teacher.client.get('/api/instructor/reports');
    const dismissed = await teacher.client.patch(`/api/instructor/reports/${queue.body.reports[0].id}`).send({ status: 'dismissed', note: 'No issue found.' });
    expect(dismissed.status).toBe(200);
    expect(dismissed.body.report.status).toBe('dismissed');
    expect((await teacher.client.get('/api/instructor/reports?status=dismissed')).body.reports).toHaveLength(1);
  });
});
