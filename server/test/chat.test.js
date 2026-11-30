import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { agent, resetDatabase, setupDatabase, signedIn, teardownDatabase, validCourse } from './helpers.js';
import { ChatMessage } from '../src/models/ChatMessage.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

async function published(client) {
  const draft = await client.post('/api/instructor/courses');
  const saved = await client.put(`/api/instructor/courses/${draft.body.course.id}`).send({ course: validCourse, version: 0 });
  return (await client.post(`/api/instructor/courses/${saved.body.course.id}/publish`)).body.course;
}

describe('chat', () => {
  it('posts and pages community messages without leaking a password', async () => {
    const first = await signedIn('learner');
    const second = await signedIn('learner', { email: 'second@example.com' });
    for (let n = 1; n <= 3; n += 1) {
      const sent = await first.client.post('/api/chat/community/messages').send({ body: `Study note ${n}` });
      expect(sent.status).toBe(201);
      expect(sent.body.message.author.name).toBe(first.user.name);
    }
    const page = await second.client.get('/api/chat/community/messages?page=1&pageSize=2');
    expect(page.status).toBe(200);
    expect(page.body.messages).toHaveLength(2);
    expect(page.body.total).toBe(3);
    expect(page.body.hasMore).toBe(true);
    expect(page.body.messages[0].body).toBe('Study note 2');
    const next = await second.client.get('/api/chat/community/messages?page=2&pageSize=2');
    expect(next.body.messages.map(message => message.body)).toEqual(['Study note 1']);
    expect(next.body.hasMore).toBe(false);
  });

  it('requires a signed-in account and rejects an unknown room', async () => {
    expect((await agent().get('/api/chat/community/messages')).status).toBe(401);
    const { client } = await signedIn();
    expect((await client.get('/api/chat/not-a-course/messages')).status).toBe(404);
    expect((await client.post('/api/chat/not-a-course/messages').send({ body: 'Hello' })).status).toBe(404);
  });

  it('keeps a course room tied to the published course', async () => {
    const teacher = await signedIn('teacher');
    const course = await published(teacher.client);
    const learner = await signedIn();
    const sent = await learner.client.post(`/api/chat/${course.id}/messages`).send({ body: 'When is the next office hour?' });
    expect(sent.status).toBe(201);
    expect(sent.body.message.room).toBe(course.id);
    const history = await teacher.client.get(`/api/chat/${course.id}/messages`);
    expect(history.body.room.title).toBe(course.title);
    expect(history.body.messages).toHaveLength(1);
    expect(await ChatMessage.countDocuments({ room: course.id })).toBe(1);
  });

  it('validates message length at the server', async () => {
    const { client } = await signedIn();
    expect((await client.post('/api/chat/community/messages').send({ body: '   ' })).status).toBe(400);
    expect((await client.post('/api/chat/community/messages').send({ body: 'x'.repeat(1001) })).status).toBe(400);
  });
});
