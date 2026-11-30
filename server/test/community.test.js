import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase, setupDatabase, signedIn, teardownDatabase, validCourse } from './helpers.js';
import { Post } from '../src/models/Post.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

async function published(teacher) {
  const draft = await teacher.post('/api/instructor/courses');
  const saved = await teacher.put(`/api/instructor/courses/${draft.body.course.id}`).send({ course: validCourse, version: 0 });
  return (await teacher.post(`/api/instructor/courses/${saved.body.course.id}/publish`)).body.course;
}

describe('community feed', () => {
  it('posts, likes, comments and pages the feed', async () => {
    const first = await signedIn('learner');
    const second = await signedIn('learner', { email: 'second@example.com' });
    for (let n = 1; n <= 3; n += 1) {
      const created = await first.client.post('/api/community').send({ body: `Study note ${n}` });
      expect(created.status).toBe(201);
    }
    const page = await second.client.get('/api/community?page=1&pageSize=2');
    expect(page.status).toBe(200);
    expect(page.body.posts).toHaveLength(2);
    expect(page.body.total).toBe(3);
    expect(page.body.hasMore).toBe(true);
    const next = await second.client.get('/api/community?page=2&pageSize=2');
    expect(next.body.posts).toHaveLength(1);
    expect(next.body.hasMore).toBe(false);

    const post = page.body.posts[0];
    const liked = await second.client.put(`/api/community/${post.id}/like`).send({});
    expect(liked.body.post.likes).toBe(1);
    expect(liked.body.post.liked).toBe(true);
    expect((await second.client.put(`/api/community/${post.id}/like`).send({})).body.post.likes).toBe(0);

    const comment = await second.client.post(`/api/community/${post.id}/comments`).send({ body: 'This helped me.' });
    expect(comment.status).toBe(201);
    expect((await first.client.get(`/api/community/${post.id}/comments`)).body.comments).toHaveLength(1);
  });

  it('notifies the author and lets comment authors delete their reply', async () => {
    const author = await signedIn('learner');
    const commenter = await signedIn('learner', { email: 'commenter@example.com' });
    const post = (await author.client.post('/api/community').send({ body: 'Anyone else on chapter 4?' })).body.post;
    const comment = (await commenter.client.post(`/api/community/${post.id}/comments`).send({ body: 'I am, let us compare notes.' })).body.comment;
    const inbox = await author.client.get('/api/me/notifications');
    expect(inbox.body.notifications.some(item => item.type === 'community-comment')).toBe(true);
    expect((await commenter.client.delete(`/api/community/${post.id}/comments/${comment.id}`)).status).toBe(204);
    expect((await author.client.get(`/api/community/${post.id}/comments`)).body.comments).toEqual([]);
  });

  it('only lets the author delete a post, and removes its comments with it', async () => {
    const author = await signedIn('learner');
    const other = await signedIn('learner', { email: 'other@example.com' });
    const post = (await author.client.post('/api/community').send({ body: 'A post to delete' })).body.post;
    await other.client.post(`/api/community/${post.id}/comments`).send({ body: 'A comment that should go too.' });
    expect((await other.client.delete(`/api/community/${post.id}`)).status).toBe(403);
    expect((await author.client.delete(`/api/community/${post.id}`)).status).toBe(204);
    expect(await Post.countDocuments()).toBe(0);
  });
});

describe('community moderation', () => {
  it('reports a course post and lets the teacher remove it', async () => {
    const teacher = await signedIn('teacher');
    const course = await published(teacher.client);
    const author = await signedIn('learner');
    const reporter = await signedIn('learner', { email: 'reporter@example.com' });
    const post = (await author.client.post('/api/community').send({ body: 'Buy my unrelated thing', courseId: course.id })).body.post;
    const report = await reporter.client.post('/api/reports').send({ targetType: 'post', targetId: post.id, reason: 'spam', details: 'Not course related' });
    expect(report.status).toBe(201);

    const queue = await teacher.client.get('/api/instructor/reports');
    expect(queue.status).toBe(200);
    expect(queue.body.reports).toHaveLength(1);
    expect(queue.body.reports[0]).toMatchObject({ targetType: 'post', reason: 'spam' });
    const removed = await teacher.client.delete(`/api/instructor/reports/${queue.body.reports[0].id}/content`);
    expect(removed.status).toBe(200);
    expect(await Post.countDocuments()).toBe(0);
  });
});
