import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase, setupDatabase, signedIn, teardownDatabase, validCourse } from './helpers.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

// A published course plus a learner who has started it: the only state in which a review is allowed.
async function publishedCourse() {
  const { client } = await signedIn('teacher');
  const draft = await client.post('/api/instructor/courses');
  const saved = await client.put(`/api/instructor/courses/${draft.body.course.id}`).send({ course: validCourse, version: 0 });
  const published = await client.post(`/api/instructor/courses/${saved.body.course.id}/publish`);
  expect(published.status).toBe(200);
  return published.body.course;
}

async function startedLearner(course, overrides = {}) {
  const { client, user } = await signedIn('learner', overrides);
  const lesson = await client.post('/api/me/lessons').send({ courseId: course.id, lessonTitle: course.lessons[0].title });
  expect(lesson.status).toBe(200);
  return { client, user };
}

describe('course reviews', () => {
  it('only lets a learner review a course they have started', async () => {
    const course = await publishedCourse();
    const { client } = await signedIn('learner');
    const early = await client.put(`/api/courses/${course.id}/review`).send({ rating: 5, comment: 'Looks great' });
    expect(early.status).toBe(403);
    expect(early.body.error.message).toMatch(/Start the course/i);

    await client.post('/api/me/lessons').send({ courseId: course.id, lessonTitle: course.lessons[0].title });
    expect((await client.put(`/api/courses/${course.id}/review`).send({ rating: 5 })).status).toBe(200);
  });

  it('keeps one review per learner and replaces it on a second save', async () => {
    const course = await publishedCourse();
    const { client, user } = await startedLearner(course);

    const first = await client.put(`/api/courses/${course.id}/review`).send({ rating: 5, comment: 'Clear and quick' });
    expect(first.status).toBe(200);
    expect(first.body.review).toMatchObject({ rating: 5, comment: 'Clear and quick' });
    expect(first.body.review.author).toEqual({ id: user.id, name: 'Sam Learner' });
    expect(first.body.summary).toEqual({ count: 1, average: 5 });

    const second = await client.put(`/api/courses/${course.id}/review`).send({ rating: 3, comment: 'Still useful' });
    expect(second.body.summary).toEqual({ count: 1, average: 3 });
    expect(second.body.review.comment).toBe('Still useful');

    const list = await client.get(`/api/courses/${course.id}/reviews`);
    expect(list.body.reviews).toHaveLength(1);
    expect(list.body.mine).toMatchObject({ rating: 3, comment: 'Still useful' });
  });

  it('averages every learner’s rating', async () => {
    const course = await publishedCourse();
    const { client: first } = await startedLearner(course);
    const { client: second } = await startedLearner(course, { email: 'other@example.com' });

    await first.put(`/api/courses/${course.id}/review`).send({ rating: 5 });
    const { body } = await second.put(`/api/courses/${course.id}/review`).send({ rating: 4, comment: 'Good pace' });
    expect(body.summary).toEqual({ count: 2, average: 4.5 });

    const list = await second.get(`/api/courses/${course.id}/reviews`);
    expect(list.body.reviews.map(review => review.author.name).sort()).toEqual(['Sam Learner', 'Sam Learner']);
    expect(list.body.mine.rating).toBe(4);
  });

  it('refuses a review from the teacher who wrote the course', async () => {
    const course = await publishedCourse();
    const { client } = await signedIn('teacher', { email: 'another-teacher@example.com' });
    const ownCourse = await client.post('/api/instructor/courses');
    const saved = await client.put(`/api/instructor/courses/${ownCourse.body.course.id}`).send({ course: validCourse, version: 0 });
    const published = await client.post(`/api/instructor/courses/${saved.body.course.id}/publish`);
    await client.post('/api/me/lessons').send({ courseId: published.body.course.id, lessonTitle: published.body.course.lessons[0].title });

    const mine = await client.put(`/api/courses/${published.body.course.id}/review`).send({ rating: 5 });
    expect(mine.status).toBe(403);
    expect(mine.body.error.message).toMatch(/course you teach/i);
    expect(course.id).not.toBe(published.body.course.id);
  });

  it('validates the rating and can delete a review', async () => {
    const course = await publishedCourse();
    const { client } = await startedLearner(course);

    expect((await client.put(`/api/courses/${course.id}/review`).send({ rating: 0 })).status).toBe(400);
    expect((await client.put(`/api/courses/${course.id}/review`).send({ rating: 6 })).status).toBe(400);
    expect((await client.put(`/api/courses/${course.id}/review`).send({ rating: 4, comment: 'x'.repeat(601) })).status).toBe(400);

    await client.put(`/api/courses/${course.id}/review`).send({ rating: 4, comment: 'Nice' });
    const removed = await client.delete(`/api/courses/${course.id}/review`);
    expect(removed.status).toBe(200);
    expect(removed.body.summary).toEqual({ count: 0, average: null });

    const list = await client.get(`/api/courses/${course.id}/reviews`);
    expect(list.body.reviews).toHaveLength(0);
    expect(list.body.mine).toBeNull();
  });

  it('404s for a course that does not exist', async () => {
    const { client } = await signedIn('learner');
    const response = await client.get('/api/courses/6b08afb5a6f0c6d21d1cc0ea/reviews');
    expect(response.status).toBe(404);
  });
});
