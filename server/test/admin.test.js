import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase, setupDatabase, signedIn, signedInAdmin, teardownDatabase, validCourse } from './helpers.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

async function published(client) {
  const draft = await client.post('/api/instructor/courses');
  const saved = await client.put(`/api/instructor/courses/${draft.body.course.id}`).send({ course: validCourse, version: 0 });
  return (await client.post(`/api/instructor/courses/${saved.body.course.id}/publish`)).body.course;
}

describe('platform administration', () => {
  it('restricts the account directory to administrators', async () => {
    const learner = await signedIn();
    expect((await learner.client.get('/api/admin/users')).status).toBe(403);
    const admin = await signedInAdmin();
    const list = await admin.client.get('/api/admin/users?search=sam');
    expect(list.status).toBe(200);
    expect(list.body.users.map(user => user.email)).toContain('sam@example.com');
    expect(list.body.users[0].passwordHash).toBeUndefined();
  });

  it('suspends and restores an account, and cannot suspend the current administrator', async () => {
    const admin = await signedInAdmin();
    const learner = await signedIn();
    const suspended = await admin.client.patch(`/api/admin/users/${learner.user.id}`).send({ suspended: true });
    expect(suspended.status).toBe(200);
    expect(suspended.body.user.suspended).toBe(true);
    expect((await learner.client.get('/api/auth/me')).status).toBe(403);
    expect((await admin.client.patch(`/api/admin/users/${admin.user.id}`).send({ suspended: true })).status).toBe(400);
    expect((await admin.client.patch(`/api/admin/users/${learner.user.id}`).send({ suspended: false })).status).toBe(200);
  });

  it('removes a reported general community post, which has no course owner', async () => {
    const author = await signedIn('learner');
    const reporter = await signedIn('learner', { email: 'reporter@example.com' });
    const post = (await author.client.post('/api/community').send({ body: 'Unrelated promotion' })).body.post;
    await reporter.client.post('/api/reports').send({ targetType: 'post', targetId: post.id, reason: 'spam' });
    const admin = await signedInAdmin();
    const queue = await admin.client.get('/api/instructor/reports');
    expect((await admin.client.delete(`/api/instructor/reports/${queue.body.reports[0].id}/content`)).status).toBe(200);
    expect((await reporter.client.get('/api/community')).body.posts).toEqual([]);
  });

  it('lets an administrator moderate a report outside their own courses', async () => {
    const teacher = await signedIn('teacher');
    const course = await published(teacher.client);
    const author = await signedIn('learner');
    const reporter = await signedIn('learner', { email: 'reporter@example.com' });
    const post = (await author.client.post('/api/community').send({ body: 'Off-topic promotion', courseId: course.id })).body.post;
    await reporter.client.post('/api/reports').send({ targetType: 'post', targetId: post.id, reason: 'spam' });

    const admin = await signedInAdmin();
    const queue = await admin.client.get('/api/instructor/reports');
    expect(queue.status).toBe(200);
    expect(queue.body.reports).toHaveLength(1);
    const removed = await admin.client.delete(`/api/instructor/reports/${queue.body.reports[0].id}/content`);
    expect(removed.status).toBe(200);
  });
});
