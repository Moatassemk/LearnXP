import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { agent, resetDatabase, setupDatabase, signedIn, startAttempt, teardownDatabase, validCourse } from './helpers.js';
import { ReviewItem } from '../src/models/ReviewItem.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

const LESSON = validCourse.lessons[0].title;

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
  expect((await client.post('/api/me/lessons').send({ courseId: course.id, lessonTitle: LESSON })).status).toBe(200);
  return { client, user };
}

const allRight = (course, confidence = 'high') => course.quiz.map(question => ({ id: question.id, selected: 0, confidence }));
const takeQuiz = async (client, course, confidence = 'high') => {
  const { attemptId } = await startAttempt(client, course.id);
  return client.post(`/api/courses/${course.id}/quiz/attempt`).send({ attemptId, answers: allRight(course, confidence) });
};

describe('confidence and mastery', () => {
  it('records confidence and topic mastery from a graded attempt, never from the client', async () => {
    const { course } = await publishedCourse();
    const { client } = await startedLearner(course);

    const graded = await takeQuiz(client, course);
    expect(graded.status).toBe(200);
    expect(graded.body.progress.confidenceStats.high).toEqual({ attempts: 3, correct: 3 });
    expect(graded.body.progress.topicMastery.Basics.attempts).toBe(3);
    expect(graded.body.progress.topicMastery.Basics.score).toBeGreaterThan(0.5);

    // A crafted progress PUT cannot change either observation.
    await client.put('/api/me/progress').send({ progress: { confidenceStats: { high: { attempts: 0, correct: 0 } }, topicMastery: {} } });
    const progress = await client.get('/api/me/progress');
    expect(progress.body.progress.confidenceStats.high.attempts).toBe(3);
  });

  it('schedules a review per question and answers it without awarding XP', async () => {
    const { course } = await publishedCourse();
    const { client, user } = await startedLearner(course);
    await takeQuiz(client, course, 'low');
    const before = (await client.get('/api/me/progress')).body.progress.xp;
    const items = await ReviewItem.find({ user: user.id });
    expect(items).toHaveLength(3);
    expect(items[0].interval).toBe(1);

    await ReviewItem.updateMany({ user: user.id }, { $set: { dueAt: new Date(Date.now() - 1000) } });
    const queue = await client.get('/api/me/review-queue');
    expect(queue.status).toBe(200);
    expect(queue.body.due).toHaveLength(3);
    expect(queue.body.due[0]).toMatchObject({ courseId: course.id, courseTitle: 'Testing with Vitest', topic: 'Basics' });
    expect(queue.body.due[0].options).toHaveLength(4);
    expect(queue.body.due[0]).not.toHaveProperty('correct');

    const answered = await client.post(`/api/me/review-queue/${queue.body.due[0].id}`).send({ selected: 0 });
    expect(answered.status).toBe(200);
    expect(answered.body).toMatchObject({ correct: true, correctIndex: 0 });
    expect(answered.body.interval).toBe(3);
    expect(new Date(answered.body.nextDue).getTime()).toBeGreaterThan(Date.now());

    const after = (await client.get('/api/me/progress')).body.progress.xp;
    expect(after).toBe(before);
    expect((await client.get('/api/me/review-queue')).body.due).toHaveLength(2);
  });

  it('keeps review queues private', async () => {
    const { course } = await publishedCourse();
    const { client, user } = await startedLearner(course);
    await takeQuiz(client, course);
    await ReviewItem.updateMany({ user: user.id }, { $set: { dueAt: new Date(Date.now() - 1000) } });

    const { client: other } = await signedIn('learner', { email: 'other@example.com' });
    expect((await other.get('/api/me/review-queue')).body.due).toHaveLength(0);
    const item = await ReviewItem.findOne({ user: user.id });
    expect((await other.post(`/api/me/review-queue/${item._id}`).send({ selected: 0 })).status).toBe(404);
  });
});

describe('verifiable certificates', () => {
  it('issues a token only after completion, and verifies it publicly', async () => {
    const { course } = await publishedCourse();
    const { client } = await startedLearner(course);

    expect((await client.get(`/api/me/certificates/${course.id}`)).status).toBe(400);
    await takeQuiz(client, course);

    const issued = await client.get(`/api/me/certificates/${course.id}`);
    expect(issued.status).toBe(200);
    expect(issued.body.token.split('.')).toHaveLength(3);

    const verified = await agent().get(`/api/certificates/${issued.body.token}`);
    expect(verified.status).toBe(200);
    expect(verified.body.certificate).toMatchObject({ name: 'Sam Learner', courseTitle: 'Testing with Vitest', score: 100 });
    expect(verified.body.certificate.issuedAt).toBeTruthy();

    expect((await agent().get(`/api/certificates/${issued.body.token.slice(0, -1)}A`)).status).toBe(404);
  });

  it('verifies a bundled course certificate with its own quiz id', async () => {
    const { bundledCourse } = await import('../src/lib/catalog.js');
    const course = bundledCourse('react');
    const { client } = await signedIn('learner');
    for (const lessonTitle of course.lessonTitles) {
      await client.post('/api/me/lessons').send({ courseId: 'react', lessonTitle });
    }
    const answers = course.questions.map(question => ({ id: question.id, selected: question.correct }));
    const { attemptId } = await startAttempt(client, 'react');
    expect((await client.post('/api/courses/react/quiz/attempt').send({ attemptId, answers })).status).toBe(200);

    const issued = await client.get('/api/me/certificates/react');
    expect(issued.status).toBe(200);
    const verified = await agent().get(`/api/certificates/${issued.body.token}`);
    expect(verified.body.certificate).toMatchObject({ courseTitle: 'React Fundamentals', score: 100 });
  });
});

describe('cohorts', () => {
  it('lets a teacher create a cohort that learners join by code', async () => {
    const { course, teacher } = await publishedCourse();
    const created = await teacher.post('/api/cohorts').send({ name: 'Autumn group', courseId: course.id, dueAt: '2027-01-15' });
    expect(created.status).toBe(201);
    expect(created.body.cohort.code).toHaveLength(6);

    const { client: learner } = await startedLearner(course);
    const joined = await learner.post('/api/cohorts/join').send({ code: created.body.cohort.code.toLowerCase() });
    expect(joined.status).toBe(200);
    expect(joined.body.cohort.courseTitle).toBe('Testing with Vitest');

    // Joining twice is harmless.
    expect((await learner.post('/api/cohorts/join').send({ code: created.body.cohort.code })).status).toBe(200);

    const mine = await learner.get('/api/me/cohorts');
    expect(mine.body.cohorts).toHaveLength(1);
    expect(mine.body.cohorts[0]).toMatchObject({ name: 'Autumn group', teacher: 'Dana Teacher', completed: false });

    const list = await teacher.get('/api/cohorts');
    expect(list.body.cohorts[0]).toMatchObject({ members: 1, completed: 0, completionRate: 0 });
  });

  it('refuses bad codes, learners creating cohorts and other teachers deleting one', async () => {
    const { course, teacher } = await publishedCourse();
    const created = await teacher.post('/api/cohorts').send({ name: 'Spring group', courseId: course.id });

    const { client: learner } = await signedIn('learner');
    expect((await learner.post('/api/cohorts/join').send({ code: 'NOPE99' })).status).toBe(404);
    expect((await learner.post('/api/cohorts').send({ name: 'Mine', courseId: course.id })).status).toBe(403);

    const { client: otherTeacher } = await signedIn('teacher', { email: 'other-teacher@example.com' });
    expect((await otherTeacher.delete(`/api/cohorts/${created.body.cohort.id}`)).status).toBe(404);
    expect((await teacher.delete(`/api/cohorts/${created.body.cohort.id}`)).status).toBe(204);
  });
});

describe('accepted answers', () => {
  it('lets the asker accept one answer, and only that one stays accepted', async () => {
    const { course, teacher } = await publishedCourse();
    const { client: learner } = await startedLearner(course);
    const asked = await learner.post(`/api/courses/${course.id}/questions`).send({ lesson: LESSON, body: 'Why does this test pass?' });

    const { client: peer } = await startedLearner(course, { email: 'peer@example.com' });
    const first = await peer.post(`/api/questions/${asked.body.question.id}/answers`).send({ body: 'Because the value is cached.' });
    const second = await teacher.post(`/api/questions/${asked.body.question.id}/answers`).send({ body: 'Read it as a sentence about behaviour.' });

    // A peer cannot accept, but the asker can.
    expect((await peer.put(`/api/answers/${first.body.answer.id}/accept`)).status).toBe(403);
    const accepted = await learner.put(`/api/answers/${second.body.answer.id}/accept`);
    expect(accepted.status).toBe(200);
    expect(accepted.body.question.answers[0]).toMatchObject({ id: second.body.answer.id, accepted: true });

    const moved = await learner.put(`/api/answers/${first.body.answer.id}/accept`);
    expect(moved.body.question.answers.filter(answer => answer.accepted)).toHaveLength(1);
    expect(moved.body.question.answers[0].id).toBe(first.body.answer.id);

    const cleared = await learner.put(`/api/answers/${first.body.answer.id}/accept`);
    expect(cleared.body.question.answers.every(answer => !answer.accepted)).toBe(true);
  });

  it('lets an instructor accept an answer without being the asker', async () => {
    const { course, teacher } = await publishedCourse();
    const { client: learner } = await startedLearner(course);
    const asked = await learner.post(`/api/courses/${course.id}/questions`).send({ lesson: LESSON, body: 'Is this required?' });
    const answered = await learner.post(`/api/questions/${asked.body.question.id}/answers`).send({ body: 'Yes, it runs before the render.' });

    const accepted = await teacher.put(`/api/answers/${answered.body.answer.id}/accept`);
    expect(accepted.status).toBe(200);
    expect(accepted.body.question.answers[0].accepted).toBe(true);
  });
});
