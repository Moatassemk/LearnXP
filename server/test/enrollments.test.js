import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { agent, resetDatabase, setupDatabase, signedIn, teardownDatabase } from './helpers.js';
import { Enrollment } from '../src/models/Enrollment.js';
import { Notification } from '../src/models/Notification.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

describe('enrollments', () => {
  it('records one server-owned enrollment and completes a repeat enroll idempotently', async () => {
    const { client, user } = await signedIn('learner');
    const first = await client.post('/api/courses/react/enroll');
    expect(first.status).toBe(201);
    expect(first.body.enrollment).toMatchObject({ courseId: 'react', courseTitle: 'React Fundamentals' });

    // Enrolling again is the same enrollment, not a second one: same body, no new record, no second notification.
    const again = await client.post('/api/courses/react/enroll');
    expect(again.status).toBe(200);
    expect(again.body.enrollment).toEqual(first.body.enrollment);
    expect(await Enrollment.countDocuments({ courseId: 'react' })).toBe(1);
    expect(await Notification.countDocuments({ user: user.id, type: 'enrollment' })).toBe(1);

    const list = await client.get('/api/me/enrollments');
    expect(list.status).toBe(200);
    expect(list.body.enrollments).toHaveLength(1);
    expect(list.body.enrollments[0]).toMatchObject({ courseId: 'react' });
  });

  it('lets an enrolled learner review without a forged progress enrollment field', async () => {
    const { client } = await signedIn('learner');
    expect((await client.put('/api/courses/react/review').send({ rating: 4 })).status).toBe(403);

    await client.post('/api/courses/react/enroll');
    const review = await client.put('/api/courses/react/review').send({ rating: 4, comment: 'Useful.' });
    expect(review.status).toBe(200);
  });

  it('requires a session', async () => {
    expect((await agent().post('/api/courses/react/enroll')).status).toBe(401);
    expect((await agent().get('/api/me/enrollments')).status).toBe(401);
  });
});
