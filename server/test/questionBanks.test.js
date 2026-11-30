import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase, setupDatabase, signedIn, teardownDatabase, validCourse } from './helpers.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

const bank = {
  title: 'React warm-ups',
  description: 'Five-minute checks',
  questions: validCourse.quiz,
};

describe('question banks', () => {
  it('creates, lists and updates a bank for its owner', async () => {
    const { client } = await signedIn('teacher');
    const created = await client.post('/api/instructor/question-banks').send(bank);
    expect(created.status).toBe(201);
    expect(created.body.bank).toMatchObject({ title: bank.title, description: bank.description });
    expect(created.body.bank.questions).toHaveLength(3);

    const listed = await client.get('/api/instructor/question-banks');
    expect(listed.status).toBe(200);
    expect(listed.body.banks.map(item => item.title)).toEqual([bank.title]);

    const updated = await client.put(`/api/instructor/question-banks/${created.body.bank.id}`).send({ ...bank, title: 'React review', questions: [validCourse.quiz[0]] });
    expect(updated.status).toBe(200);
    expect(updated.body.bank.questions).toHaveLength(1);
    expect(updated.body.bank.title).toBe('React review');

    expect((await client.delete(`/api/instructor/question-banks/${created.body.bank.id}`)).status).toBe(204);
    expect((await client.get('/api/instructor/question-banks')).body.banks).toEqual([]);
  });

  it('keeps banks private and rejects duplicate titles', async () => {
    const owner = await signedIn('teacher');
    const created = await owner.client.post('/api/instructor/question-banks').send(bank);
    expect(created.status).toBe(201);
    expect((await owner.client.post('/api/instructor/question-banks').send(bank)).status).toBe(400);

    const other = await signedIn('teacher', { email: 'other@example.com' });
    expect((await other.client.get(`/api/instructor/question-banks/${created.body.bank.id}`)).status).toBe(404);
    expect((await other.client.get('/api/instructor/question-banks')).body.banks).toEqual([]);

    const learner = await signedIn('learner', { email: 'learner@example.com' });
    expect((await learner.client.get('/api/instructor/question-banks')).status).toBe(403);
  });
});

describe('lesson media', () => {
  it('persists image, video and link blocks through save and publish', async () => {
    const { client } = await signedIn('teacher');
    const draft = await client.post('/api/instructor/courses');
    const media = [
      { type: 'image', url: 'https://example.com/diagram.png', title: 'A diagram' },
      { type: 'video', url: 'https://example.com/walkthrough.mp4', title: 'Walkthrough' },
      { type: 'link', url: 'https://example.com/docs', title: 'Docs' },
    ];
    const course = { ...validCourse, lessons: [{ ...validCourse.lessons[0], media }] };
    const saved = await client.put(`/api/instructor/courses/${draft.body.course.id}`).send({ course, version: 0 });
    expect(saved.status).toBe(200);
    expect(saved.body.course.lessons[0].media).toEqual(media);
    expect((await client.post(`/api/instructor/courses/${draft.body.course.id}/publish`)).status).toBe(200);

    const learner = await signedIn('learner', { email: 'media-learner@example.com' });
    const detail = await learner.client.get(`/api/courses/${draft.body.course.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.course.lessons[0].media).toEqual(media);
  });

  it('rejects more than five media blocks', async () => {
    const { client } = await signedIn('teacher');
    const draft = await client.post('/api/instructor/courses');
    const media = Array.from({ length: 6 }, (_, index) => ({ type: 'link', url: `https://example.com/${index}`, title: `Link ${index}` }));
    const response = await client.put(`/api/instructor/courses/${draft.body.course.id}`).send({
      course: { ...validCourse, lessons: [{ ...validCourse.lessons[0], media }] }, version: 0,
    });
    expect(response.status).toBe(400);
  });
});
