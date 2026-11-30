import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase, setupDatabase, signedIn, teardownDatabase, validCourse } from './helpers.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

const LESSON = validCourse.lessons[0].title;
const askPath = (courseId) => `/api/courses/${courseId}/questions`;

// A published course and the teacher who wrote it.
async function publishedCourse() {
  const teacher = await signedIn('teacher');
  const draft = await teacher.client.post('/api/instructor/courses');
  const saved = await teacher.client.put(`/api/instructor/courses/${draft.body.course.id}`).send({ course: validCourse, version: 0 });
  const published = await teacher.client.post(`/api/instructor/courses/${saved.body.course.id}/publish`);
  expect(published.status).toBe(200);
  return { course: published.body.course, teacher: teacher.client };
}

async function startedLearner(course, overrides = {}) {
  const { client, user } = await signedIn('learner', overrides);
  const lesson = await client.post('/api/me/lessons').send({ courseId: course.id, lessonTitle: LESSON });
  expect(lesson.status).toBe(200);
  return { client, user };
}

const ask = (client, course, body = 'How do I read a failing assertion?') => client.post(askPath(course.id)).send({ lesson: LESSON, body });

describe('lesson Q&A', () => {
  it('keeps the discussion closed until the learner starts the course', async () => {
    const { course } = await publishedCourse();
    const { client } = await signedIn('learner');

    const list = await client.get(`${askPath(course.id)}?lesson=${encodeURIComponent(LESSON)}`);
    expect(list.status).toBe(200);
    expect(list.body.canPost).toBe(false);
    expect(list.body.reason).toMatch(/Start this course/i);
    expect(list.body.questions).toEqual([]);

    const early = await ask(client, course);
    expect(early.status).toBe(403);
    expect(early.body.error.message).toMatch(/Start this course/i);
  });

  it('refuses a lesson that is not part of the course', async () => {
    const { course } = await publishedCourse();
    const { client } = await startedLearner(course);

    const list = await client.get(`${askPath(course.id)}?lesson=${encodeURIComponent('A lesson that does not exist')}`);
    expect(list.status).toBe(404);

    const posted = await client.post(askPath(course.id)).send({ lesson: 'A lesson that does not exist', body: 'Where does this go?' });
    expect(posted.status).toBe(404);
  });

  it('lets learners ask and answer, and marks the instructor', async () => {
    const { course, teacher } = await publishedCourse();
    const { client: learner, user } = await startedLearner(course);

    const asked = await ask(learner, course);
    expect(asked.status).toBe(201);
    expect(asked.body.question).toMatchObject({ body: 'How do I read a failing assertion?', instructor: false });
    expect(asked.body.question.author).toEqual({ id: user.id, name: 'Sam Learner', role: 'learner' });

    const { client: peer } = await startedLearner(course, { email: 'peer@example.com' });
    const peerAnswer = await peer.post(`/api/questions/${asked.body.question.id}/answers`).send({ body: 'Read the diff from the bottom up.' });
    expect(peerAnswer.status).toBe(201);
    expect(peerAnswer.body.answer.instructor).toBe(false);

    const teacherAnswer = await teacher.post(`/api/questions/${asked.body.question.id}/answers`).send({ body: 'Start with the expected value, then the received one.' });
    expect(teacherAnswer.status).toBe(201);
    expect(teacherAnswer.body.answer).toMatchObject({ instructor: true, upvotes: 0 });
    expect(teacherAnswer.body.answer.author).toEqual({ id: expect.any(String), name: 'Dana Teacher', role: 'instructor' });

    const list = await learner.get(`${askPath(course.id)}?lesson=${encodeURIComponent(LESSON)}`);
    expect(list.body.canPost).toBe(true);
    expect(list.body.questions).toHaveLength(1);
    expect(list.body.questions[0].answers).toHaveLength(2);
    expect(list.body.questions[0].answers.filter(answer => answer.instructor)).toHaveLength(1);
  });

  it('counts upvotes on the server, toggles one vote per account and orders answers by them', async () => {
    const { course, teacher } = await publishedCourse();
    const { client: learner } = await startedLearner(course);
    const asked = await ask(learner, course);
    const first = await teacher.post(`/api/questions/${asked.body.question.id}/answers`).send({ body: 'Try the smaller example first.' });
    const second = await teacher.post(`/api/questions/${asked.body.question.id}/answers`).send({ body: 'The newer answer.' });
    const answerId = second.body.answer.id;

    const voted = await learner.put(`/api/answers/${answerId}/vote`).send({ upvotes: 99 });
    expect(voted.status).toBe(200);
    expect(voted.body.answer).toMatchObject({ upvotes: 1, voted: true });

    const list = await learner.get(`${askPath(course.id)}?lesson=${encodeURIComponent(LESSON)}`);
    expect(list.body.questions[0].answers.map(answer => answer.id)).toEqual([answerId, first.body.answer.id]);
    expect(list.body.questions[0].answers[0]).toMatchObject({ upvotes: 1, voted: true });

    const removed = await learner.put(`/api/answers/${answerId}/vote`).send({});
    expect(removed.body.answer).toMatchObject({ upvotes: 0, voted: false });
  });

  it('refuses to upvote your own answer', async () => {
    const { course } = await publishedCourse();
    const { client } = await startedLearner(course);
    const asked = await ask(client, course);
    const answered = await client.post(`/api/questions/${asked.body.question.id}/answers`).send({ body: 'I found the answer in the docs.' });

    const vote = await client.put(`/api/answers/${answered.body.answer.id}/vote`).send({});
    expect(vote.status).toBe(403);
    expect(vote.body.error.message).toMatch(/your own answer/i);
  });

  it('lets only the course instructor or the asker accept an answer', async () => {
    const { course, teacher } = await publishedCourse();
    const { client: asker } = await startedLearner(course);
    const { client: peer } = await startedLearner(course, { email: 'peer@example.com' });
    const asked = await ask(asker, course);
    const first = await peer.post(`/api/questions/${asked.body.question.id}/answers`).send({ body: 'Read the docs page first.' });

    // An instructor who does not own this course may answer, but not choose the solution.
    const otherTeacher = await signedIn('teacher', { email: 'other.teacher@example.com' });
    const outsider = await otherTeacher.client.put(`/api/answers/${first.body.answer.id}/accept`).send({});
    expect(outsider.status).toBe(403);
    expect(outsider.body.error.message).toMatch(/this course’s instructor/i);

    const listed = await otherTeacher.client.get(`${askPath(course.id)}?lesson=${encodeURIComponent(LESSON)}`);
    expect(listed.body.questions[0].canAccept).toBe(false);

    const accepted = await teacher.put(`/api/answers/${first.body.answer.id}/accept`).send({});
    expect(accepted.status).toBe(200);
    expect(accepted.body.question.answers.find(answer => answer.id === first.body.answer.id).accepted).toBe(true);

    // The learner who asked may choose a different solution, which clears the earlier one.
    const second = await peer.post(`/api/questions/${asked.body.question.id}/answers`).send({ body: 'Start from the expected value.' });
    const byAsker = await asker.put(`/api/answers/${second.body.answer.id}/accept`).send({});
    expect(byAsker.status).toBe(200);
    expect(byAsker.body.question.answers.find(answer => answer.id === second.body.answer.id).accepted).toBe(true);
    expect(byAsker.body.question.answers.find(answer => answer.id === first.body.answer.id).accepted).toBe(false);
  });

  it('validates the text and unknown ids', async () => {
    const { course, teacher } = await publishedCourse();
    const { client } = await startedLearner(course);

    expect((await ask(client, course, 'Why?')).status).toBe(400);
    expect((await ask(client, course, 'x'.repeat(801))).status).toBe(400);

    const asked = await ask(client, course);
    expect((await client.post(`/api/questions/${asked.body.question.id}/answers`).send({ body: '' })).status).toBe(400);
    expect((await client.post(`/api/questions/${asked.body.question.id}/answers`).send({ body: 'x'.repeat(801) })).status).toBe(400);

    expect((await client.post('/api/questions/6b08afb5a6f0c6d21d1cc0ea/answers').send({ body: 'Anyone there?' })).status).toBe(404);
    expect((await client.put('/api/answers/6b08afb5a6f0c6d21d1cc0ea/vote').send({})).status).toBe(404);

    const missing = await teacher.get(`${askPath('6b08afb5a6f0c6d21d1cc0ea')}?lesson=${encodeURIComponent(LESSON)}`);
    expect(missing.status).toBe(404);
  });
});
