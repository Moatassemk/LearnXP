import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { agent, learner, resetDatabase, setupDatabase, signedIn, startAttempt, teardownDatabase, validCourse } from './helpers.js';
import { Course } from '../src/models/Course.js';
import { Progress } from '../src/models/Progress.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

async function draftCourse(client) {
  const created = await client.post('/api/instructor/courses');
  expect(created.status).toBe(201);
  return created.body.course;
}

describe('instructor authoring', () => {
  it('only teachers can create courses', async () => {
    const { client } = await signedIn('learner');
    expect((await client.post('/api/instructor/courses')).status).toBe(403);
    expect((await client.get('/api/instructor/courses')).status).toBe(403);
  });

  it('creates an empty draft with one lesson and three questions', async () => {
    const { client } = await signedIn('teacher');
    const course = await draftCourse(client);
    expect(course).toMatchObject({ status: 'draft', version: 0 });
    expect(course.lessons).toHaveLength(1);
    expect(course.quiz).toHaveLength(3);
    expect(course.counts.lessons).toBe(1);
  });

  it('saves a full course and bumps the version', async () => {
    const { client } = await signedIn('teacher');
    const draft = await draftCourse(client);
    const saved = await client.put(`/api/instructor/courses/${draft.id}`).send({ course: validCourse, version: draft.version });
    expect(saved.status).toBe(200);
    expect(saved.body.course.title).toBe(validCourse.title);
    expect(saved.body.course.version).toBe(1);
    expect(saved.body.course.lessons[0].sections[0].heading).toBe('Arrange, act, assert');
    expect(saved.body.course.slug).toBe('testing-with-vitest');
  });

  it('refuses a stale version so two tabs cannot overwrite each other', async () => {
    const { client } = await signedIn('teacher');
    const draft = await draftCourse(client);
    const first = await client.put(`/api/instructor/courses/${draft.id}`).send({ course: validCourse, version: draft.version });
    const stale = await client.put(`/api/instructor/courses/${draft.id}`).send({ course: { ...validCourse, title: 'Older copy' }, version: draft.version });
    expect(stale.status).toBe(409);
    expect(stale.body.error.course.title).toBe(validCourse.title);
    expect(first.body.course.version).toBe(1);
  });

  it('refuses duplicate titles within one teacher, but not across teachers', async () => {
    const { client } = await signedIn('teacher');
    const draft = await draftCourse(client);
    await client.put(`/api/instructor/courses/${draft.id}`).send({ course: validCourse, version: 0 });
    const second = await draftCourse(client);
    const clash = await client.put(`/api/instructor/courses/${second.id}`).send({ course: { ...validCourse, lessons: [] }, version: 0 });
    expect(clash.status).toBe(409);
    expect(clash.body.error.fields[0].path).toBe('title');

    const other = await signedIn('teacher', { email: 'other.teacher@example.com' });
    await other.client.put('/api/auth/me').send({ name: 'Other Teacher' });
    const otherDraft = await draftCourse(other.client);
    const ok = await other.client.put(`/api/instructor/courses/${otherDraft.id}`).send({ course: validCourse, version: 0 });
    expect(ok.status).toBe(200);
  });

  it('keeps courses private to their author', async () => {
    const author = await signedIn('teacher');
    const draft = await draftCourse(author.client);

    const intruder = await signedIn('teacher', { email: 'intruder@example.com' });
    expect((await intruder.client.get(`/api/instructor/courses/${draft.id}`)).status).toBe(404);
    expect((await intruder.client.put(`/api/instructor/courses/${draft.id}`).send({ course: validCourse, version: 0 })).status).toBe(404);
    expect((await intruder.client.delete(`/api/instructor/courses/${draft.id}`)).status).toBe(404);
    expect((await intruder.client.get('/api/instructor/courses')).body.courses).toHaveLength(0);
  });

  it('explains exactly what blocks publishing', async () => {
    const { client } = await signedIn('teacher');
    const draft = await draftCourse(client);
    const publish = await client.post(`/api/instructor/courses/${draft.id}/publish`);
    expect(publish.status).toBe(400);
    const paths = publish.body.error.fields.map(field => field.path);
    expect(paths).toEqual(expect.arrayContaining(['title', 'description', 'lessons.0.title', 'lessons.0.lead', 'quiz.0.question']));

    const partial = {
      ...validCourse,
      quiz: [validCourse.quiz[0], validCourse.quiz[1]],
    };
    const saved = await client.put(`/api/instructor/courses/${draft.id}`).send({ course: partial, version: 0 });
    const stillBlocked = await client.post(`/api/instructor/courses/${draft.id}/publish`);
    expect(stillBlocked.status).toBe(400);
    expect(stillBlocked.body.error.fields).toEqual([{ path: 'quiz', message: 'Add at least 3 quiz questions.' }]);
    expect(saved.status).toBe(200);
  });

  it('publishes, appears for learners, and unpublishes', async () => {
    const teacherAccount = await signedIn('teacher');
    const draft = await draftCourse(teacherAccount.client);
    await teacherAccount.client.put(`/api/instructor/courses/${draft.id}`).send({ course: validCourse, version: 0 });

    const learnerAccount = await signedIn('learner');
    expect((await learnerAccount.client.get('/api/courses')).body.courses).toHaveLength(0);

    const published = await teacherAccount.client.post(`/api/instructor/courses/${draft.id}/publish`);
    expect(published.status).toBe(200);
    expect(published.body.course.status).toBe('published');
    expect(published.body.course.publishedAt).toBeTruthy();

    const listed = await learnerAccount.client.get(`/api/courses?search=vitest`);
    expect(listed.body.courses).toHaveLength(1);
    expect(listed.body.courses[0].lessons).toHaveLength(1);

    const detail = await learnerAccount.client.get(`/api/courses/${published.body.course.slug}`);
    expect(detail.status).toBe(200);
    expect(detail.body.course.quiz).toHaveLength(3);

    await teacherAccount.client.post(`/api/instructor/courses/${draft.id}/unpublish`);
    expect((await learnerAccount.client.get(`/api/courses/${draft.id}`)).status).toBe(404);
  });

  it('locks lesson titles of a live course so learner progress stays valid', async () => {
    const { client } = await signedIn('teacher');
    const draft = await draftCourse(client);
    await client.put(`/api/instructor/courses/${draft.id}`).send({ course: validCourse, version: 0 });
    await client.post(`/api/instructor/courses/${draft.id}/publish`);
    // Publishing bumps the version, so re-read before the next save.
    const live = await client.get(`/api/instructor/courses/${draft.id}`);

    const renamed = { ...validCourse, lessons: [{ ...validCourse.lessons[0], title: 'A brand new title' }] };
    const blocked = await client.put(`/api/instructor/courses/${draft.id}`).send({ course: renamed, version: live.body.course.version });
    expect(blocked.status).toBe(400);
    expect(blocked.body.error.fields[0].message).toMatch(/cannot be renamed or removed while the course is live/i);

    const appended = { ...validCourse, lessons: [...validCourse.lessons, { ...validCourse.lessons[0], title: 'Brand new lesson' }] };
    const allowed = await client.put(`/api/instructor/courses/${draft.id}`).send({ course: appended, version: live.body.course.version });
    expect(allowed.status).toBe(200);
  });

  it('duplicates and deletes a course', async () => {
    const { client } = await signedIn('teacher');
    const draft = await draftCourse(client);
    await client.put(`/api/instructor/courses/${draft.id}`).send({ course: validCourse, version: 0 });
    await client.post(`/api/instructor/courses/${draft.id}/publish`);

    const copy = await client.post(`/api/instructor/courses/${draft.id}/duplicate`);
    expect(copy.status).toBe(201);
    expect(copy.body.course.title).toBe(`${validCourse.title} (copy)`);
    expect(copy.body.course.status).toBe('draft');
    expect(copy.body.course.lessons).toHaveLength(1);

    expect((await client.delete(`/api/instructor/courses/${draft.id}`)).status).toBe(204);
    expect((await client.get(`/api/instructor/courses/${draft.id}`)).status).toBe(404);
  });
});

describe('course limit', () => {
  it('applies to duplicating, not just creating', async () => {
    const { client, user } = await signedIn('teacher');
    const draft = await draftCourse(client);
    await client.put(`/api/instructor/courses/${draft.id}`).send({ course: validCourse, version: 0 });

    const filler = Array.from({ length: 49 }, (_, i) => ({
      instructor: user.id,
      instructorName: 'Dana Teacher',
      title: `Filler ${i}`,
      titleLower: `filler ${i}`,
      slug: `filler-${i}`,
    }));
    await Course.insertMany(filler);

    const duplicated = await client.post(`/api/instructor/courses/${draft.id}/duplicate`);
    expect(duplicated.status).toBe(400);
    expect(duplicated.body.error.message).toMatch(/maximum of 50 courses/);
    expect((await client.post('/api/instructor/courses')).status).toBe(400);
  });
});

describe('quiz grading', () => {
  async function publishedQuiz() {
    const teacherAccount = await signedIn('teacher');
    const draft = await draftCourse(teacherAccount.client);
    await teacherAccount.client.put(`/api/instructor/courses/${draft.id}`).send({ course: validCourse, version: 0 });
    const published = await teacherAccount.client.post(`/api/instructor/courses/${draft.id}/publish`);
    expect(published.status).toBe(200);
    return { teacherAccount, id: draft.id, course: published.body.course };
  }

  it('keeps the answer key away from learners but available to the author', async () => {
    const { teacherAccount, id, course } = await publishedQuiz();
    const learnerAccount = await signedIn('learner');

    const list = await learnerAccount.client.get('/api/courses');
    const listed = list.body.courses[0];
    expect(listed.quiz[0]).toHaveProperty('id');
    expect(listed.quiz[0]).not.toHaveProperty('correct');
    expect(listed.quiz[0]).not.toHaveProperty('explanation');
    expect(JSON.stringify(list.body)).not.toContain('Because that is how it works');

    const detail = await learnerAccount.client.get(`/api/courses/${id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.course.quiz).toHaveLength(3);
    expect(detail.body.course.quiz[0]).not.toHaveProperty('correct');
    expect(JSON.stringify(detail.body)).not.toContain('explanation');

    const mine = await teacherAccount.client.get(`/api/instructor/courses/${id}`);
    expect(mine.body.course.quiz[0]).toMatchObject({ correct: 0, explanation: 'Because that is how it works.' });
    expect(course.quiz[0].id).toBe(mine.body.course.quiz[0].id);
  });

  it('grades a single answer and a whole attempt', async () => {
    const { id, course } = await publishedQuiz();
    const learnerAccount = await signedIn('learner');
    const [q0, q1, q2] = course.quiz;

    // Instant feedback is part of an attempt, so the check names the attempt it belongs to.
    const checking = await startAttempt(learnerAccount.client, id);
    const right = await learnerAccount.client.post(`/api/courses/${id}/quiz/check`).send({ attemptId: checking.attemptId, questionId: q0.id, selected: 0 });
    expect(right.status).toBe(200);
    expect(right.body).toMatchObject({ correct: true, correctIndex: 0, explanation: 'Because that is how it works.' });

    const wrong = await learnerAccount.client.post(`/api/courses/${id}/quiz/check`).send({ attemptId: checking.attemptId, questionId: q0.id, selected: 2 });
    expect(wrong.body.correct).toBe(false);
    expect(wrong.body.correctIndex).toBe(0);

    const failedAttempt = await startAttempt(learnerAccount.client, id);
    const failed = await learnerAccount.client.post(`/api/courses/${id}/quiz/attempt`).send({
      attemptId: failedAttempt.attemptId,
      answers: [{ id: q0.id, selected: 0 }, { id: q1.id, selected: 1 }, { id: q2.id, selected: null }],
    });
    expect(failed.status).toBe(200);
    expect(failed.body).toMatchObject({ score: 1, total: 3, passed: false });
    expect(failed.body.answerReview.map(item => item.isCorrect)).toEqual([true, false, false]);
    expect(failed.body.topicBreakdown).toEqual([{ topic: 'Basics', correct: 1, total: 3, percentage: 33 }]);

    const passedAttempt = await startAttempt(learnerAccount.client, id);
    const passed = await learnerAccount.client.post(`/api/courses/${id}/quiz/attempt`).send({
      attemptId: passedAttempt.attemptId,
      answers: [q0.id, q1.id, q2.id].map(questionId => ({ id: questionId, selected: 0 })),
    });
    expect(passed.body).toMatchObject({ score: 3, passed: true });
  });

  it('refuses to grade a draft or an unknown question', async () => {
    const { id } = await publishedQuiz();
    const learnerAccount = await signedIn('learner');
    const checking = await startAttempt(learnerAccount.client, id);
    const unknown = await learnerAccount.client.post(`/api/courses/${id}/quiz/check`).send({ attemptId: checking.attemptId, questionId: 'nope', selected: 0 });
    expect(unknown.status).toBe(404);

    const teacherAccount = await signedIn('teacher', { email: 'second.teacher@example.com' });
    const draft = await draftCourse(teacherAccount.client);
    await teacherAccount.client.put(`/api/instructor/courses/${draft.id}`).send({ course: validCourse, version: 0 });
    expect((await learnerAccount.client.post(`/api/courses/${draft.id}/quiz/attempt`).send({ answers: [] })).status).toBe(404);
    // The author may preview their own draft's quiz.
    const preview = await startAttempt(teacherAccount.client, draft.id);
    expect((await teacherAccount.client.post(`/api/courses/${draft.id}/quiz/attempt`).send({ attemptId: preview.attemptId, answers: [] })).status).toBe(200);
  });
});

describe('analytics', () => {
  it('counts enrolments and quiz answers from saved progress', async () => {
    const teacherAccount = await signedIn('teacher');
    const draft = await draftCourse(teacherAccount.client);
    await teacherAccount.client.put(`/api/instructor/courses/${draft.id}`).send({ course: validCourse, version: 0 });
    await teacherAccount.client.post(`/api/instructor/courses/${draft.id}/publish`);

    const learnerAccount = await signedIn('learner');
    const progress = {
      xp: 150,
      completedLessons: [`${draft.id}: Your first test`],
      completedQuizzes: [],
      completedCourses: [],
      enrolledCourses: [draft.id],
      bestScores: { [`${draft.id}-quiz`]: 2 },
      lastAnswers: { [`${draft.id}-quiz`]: [true, true, false] },
      notes: {}, bookmarks: [], seenAchievements: [], activityDates: [], completionDates: {},
    };
    await Progress.create({ user: learnerAccount.user.id, data: progress, version: 1 });

    const list = await teacherAccount.client.get('/api/instructor/courses');
    const course = list.body.courses.find(item => item.id === draft.id);
    expect(course.stats.enrolled).toBe(1);
    expect(course.stats.completed).toBe(0);
    expect(course.stats.questions.map(question => question.correctPct)).toEqual([100, 100, 0]);

    const stats = await teacherAccount.client.get(`/api/instructor/courses/${draft.id}/stats`);
    expect(stats.body.stats.learners[0]).toMatchObject({ name: learner.name });
  });
});

describe('progress', () => {
  it('keeps each learner separate, and only their own fields can be edited', async () => {
    expect((await agent().get('/api/me/progress')).status).toBe(401);
    const a = await signedIn('learner');
    const b = await signedIn('teacher');
    await a.client.put('/api/me/progress').send({ progress: { xp: 900, notes: { k: 'a' } } });
    await b.client.put('/api/me/progress').send({ progress: { xp: 20, notes: { k: 'b' } } });
    const first = (await a.client.get('/api/me/progress')).body.progress;
    const second = (await b.client.get('/api/me/progress')).body.progress;
    expect(first).toMatchObject({ xp: 0, notes: { k: 'a' } });          // XP is not the client's to send
    expect(second).toMatchObject({ xp: 0, notes: { k: 'b' } });
  });
});
