import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase, setupDatabase, signedIn, teardownDatabase, validCourse } from './helpers.js';
import { Progress } from '../src/models/Progress.js';
import { Cohort } from '../src/models/Cohort.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

async function publishedCourse(quiz = validCourse.quiz) {
  const { client } = await signedIn('teacher');
  const draft = await client.post('/api/instructor/courses');
  const saved = await client.put(`/api/instructor/courses/${draft.body.course.id}`).send({ course: { ...validCourse, quiz }, version: 0 });
  const published = await client.post(`/api/instructor/courses/${saved.body.course.id}/publish`);
  expect(published.status).toBe(200);
  return { course: published.body.course, teacher: client };
}

async function cohortWith(course, teacher) {
  const created = await teacher.post('/api/cohorts').send({ name: 'Morning group', courseId: course.id });
  expect(created.status).toBe(201);
  return created.body.cohort;
}

async function joinedLearner(code, overrides = {}) {
  const { client, user } = await signedIn('learner', overrides);
  expect((await client.post('/api/cohorts/join').send({ code })).status).toBe(200);
  return { client, user };
}

const seedMastery = (user, topicMastery) => Progress.create({ user: user.id, data: { topicMastery }, version: 1 });

describe('cohort weak topics', () => {
  it('averages each course topic across the group and lists the weakest first', async () => {
    const quiz = validCourse.quiz.map((question, index) => ({ ...question, topic: index === 1 ? 'Hooks' : 'Basics' }));
    const { course, teacher } = await publishedCourse(quiz);
    const cohort = await cohortWith(course, teacher);
    const first = await joinedLearner(cohort.code, { email: 'first@example.com' });
    const second = await joinedLearner(cohort.code, { email: 'second@example.com' });
    await seedMastery(first.user, {
      Basics: { score: 0.4, attempts: 3, correct: 1 },
      Hooks: { score: 0.9, attempts: 2, correct: 2 },
      Joins: { score: 0.1, attempts: 2, correct: 0 },      // from another course: not this cohort's topic
    });
    await seedMastery(second.user, {
      Basics: { score: 0.6, attempts: 2, correct: 1 },
      Hooks: { score: 0.5, attempts: 4, correct: 2 },
    });

    const list = await teacher.get('/api/cohorts');
    expect(list.status).toBe(200);
    const view = list.body.cohorts.find(item => item.id === cohort.id);
    expect(view.weakTopics).toEqual([
      { topic: 'Basics', score: 0.5, learners: 2 },
      { topic: 'Hooks', score: 0.7, learners: 2 },
    ]);

    // Only the group average leaves the server: no learner ids, emails or per-person scores.
    const wire = JSON.stringify(view);
    expect(wire).not.toContain(first.user.id);
    expect(wire).not.toContain('first@example.com');
    expect(view.weakTopics.every(item => Object.keys(item).sort().join(',') === 'learners,score,topic')).toBe(true);
  });

  it('hides a topic until at least two learners have answered it', async () => {
    const { course, teacher } = await publishedCourse();
    const cohort = await cohortWith(course, teacher);
    const only = await joinedLearner(cohort.code);
    await seedMastery(only.user, { Basics: { score: 0.3, attempts: 1, correct: 0 } });
    // The same learner listed twice must not pass the two-learner floor on their own.
    await Cohort.updateOne({ _id: cohort.id }, { $push: { members: only.user.id } });

    const view = (await teacher.get('/api/cohorts')).body.cohorts[0];
    expect(view.members).toBe(1);
    expect(view.weakTopics).toEqual([]);
  });

  it('keeps the report to the cohort owner and never to learners', async () => {
    const { course, teacher } = await publishedCourse();
    await cohortWith(course, teacher);
    const otherTeacher = await signedIn('teacher', { email: 'other@example.com' });
    expect((await otherTeacher.client.get('/api/cohorts')).body.cohorts).toEqual([]);

    const learner = await signedIn('learner', { email: 'nosy@example.com' });
    expect((await learner.client.get('/api/cohorts')).status).toBe(403);
  });
});
