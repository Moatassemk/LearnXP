import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { agent, resetDatabase, setupDatabase, signedIn, startAttempt, teardownDatabase, validCourse } from './helpers.js';
import { bundledCourse } from '../src/lib/catalog.js';
import { User } from '../src/models/User.js';
import { Progress } from '../src/models/Progress.js';
import { applyLesson, applyQuiz, emptyProgress, normalizeProgress, today, weekStart } from '../src/lib/progressRules.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

const react = bundledCourse('react');
const graded = (score, total) => ({ score, total, passed: score >= Math.ceil(total * 0.6), answerReview: Array.from({ length: total }, (_, i) => ({ isCorrect: i < score })) });

describe('activity days', () => {
  it('uses the offset the browser sends to pick the local day', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-11-12T23:30:00Z'));
      expect(today(0)).toBe('2026-11-12');
      expect(today(-600)).toBe('2026-11-13');        // UTC+10: already the 13th locally
      expect(today(780)).toBe('2026-11-12');         // UTC−13: still the 12th locally
    } finally {
      vi.useRealTimers();
    }
  });

  it('records a finished lesson on the learner’s local day, not the UTC one', async () => {
    const { client } = await signedIn('learner');
    // Pick an offset that puts the learner on a different calendar day than UTC right now.
    const offset = [-840, -720, 600, 720].find(value => today(value) !== today(0));
    expect(offset).toBeDefined();
    const localDay = today(offset);

    const done = await client.post('/api/me/lessons')
      .set('X-Timezone-Offset', String(offset))
      .send({ courseId: 'react', lessonTitle: 'Introduction to React' });
    expect(done.status).toBe(200);
    expect(done.body.progress.activityDates).toEqual([localDay]);
    expect(localDay).not.toBe(today(0));
  });
});

describe('learner-owned progress fields', () => {
  it('keeps planner targets sent by the browser', async () => {
    const { client } = await signedIn('learner');
    const saved = await client.put('/api/me/progress').send({ progress: { targets: { react: '2026-12-15' } } });
    expect(saved.status).toBe(200);
    expect(saved.body.progress.targets).toEqual({ react: '2026-12-15' });

    const read = await client.get('/api/me/progress');
    expect(read.body.progress.targets).toEqual({ react: '2026-12-15' });
  });
});

describe('weekly goals and streak freezes', () => {
  it('counts lessons and XP for the current week, then starts again on Monday', () => {
    const firstWeek = applyLesson(emptyProgress(), react, react.lessonTitles[0], '2026-11-11');
    expect(firstWeek.progress.week).toEqual({ start: weekStart('2026-11-11'), lessons: 1, xp: 50 });

    const laterThatWeek = applyLesson(firstWeek.progress, react, react.lessonTitles[1], '2026-11-13');
    expect(laterThatWeek.progress.week).toMatchObject({ lessons: 2, xp: 100 });

    const nextWeek = applyLesson(laterThatWeek.progress, react, react.lessonTitles[2], '2026-11-18');
    expect(nextWeek.progress.week).toEqual({ start: weekStart('2026-11-18'), lessons: 1, xp: 50 });
  });

  it('spends a freeze on a single missed day, and at most once a month', () => {
    const dayOne = applyLesson(emptyProgress(), react, react.lessonTitles[0], '2026-11-10');
    const afterGap = applyLesson(dayOne.progress, react, react.lessonTitles[1], '2026-11-12');
    expect(afterGap.progress.frozenDates).toEqual(['2026-11-11']);   // the missed day is covered, not awarded XP
    expect(afterGap.progress.xp).toBe(100);

    const secondGap = applyLesson(afterGap.progress, react, react.lessonTitles[2], '2026-11-14');
    expect(secondGap.progress.frozenDates).toEqual(['2026-11-11']);  // one freeze in a 30-day window
  });

  it('reads planner targets and weekly counters defensively', () => {
    const saved = normalizeProgress({
      targets: { react: '2026-12-01', broken: 'soon' },
      frozenDates: ['2026-11-11', 'not-a-day'],
      week: { start: '2026-11-09', lessons: 2.9, xp: 240 },
    });
    expect(saved.targets).toEqual({ react: '2026-12-01' });
    expect(saved.frozenDates).toEqual(['2026-11-11']);
    expect(saved.week).toEqual({ start: '2026-11-09', lessons: 2, xp: 240 });
  });
});

describe('lesson rewards', () => {
  it('awards 50 XP once per lesson, enrols and records the day', () => {
    const first = applyLesson(emptyProgress(), react, react.lessonTitles[0]);
    expect(first).toMatchObject({ xpEarned: 50, firstTime: true });
    expect(first.progress).toMatchObject({ xp: 50, enrolledCourses: ['react'], completedLessons: [`${react.key}: ${react.lessonTitles[0]}`] });
    expect(first.progress.activityDates).toHaveLength(1);

    const again = applyLesson(first.progress, react, react.lessonTitles[0]);
    expect(again).toMatchObject({ xpEarned: 0, firstTime: false });
    expect(again.progress.xp).toBe(50);
  });

  it('ignores a lesson the course does not have', () => {
    const applied = applyLesson(emptyProgress(), react, 'Final Quiz');
    expect(applied.xpEarned).toBe(0);
    expect(applied.progress.completedLessons).toEqual([]);
  });
});

describe('quiz rewards', () => {
  it('pays only for the first pass and keeps the best score', () => {
    const failed = applyQuiz(emptyProgress(), react, graded(2, 5));
    expect(failed.progress).toMatchObject({ xp: 0, completedQuizzes: [] });
    expect(failed.progress.bestScores[react.quizId]).toBe(2);

    const passed = applyQuiz(failed.progress, react, graded(3, 5));
    expect(passed.progress.xp).toBe(300);
    expect(passed.progress.completedQuizzes).toEqual([react.quizId]);

    const retaken = applyQuiz(passed.progress, react, graded(5, 5));
    expect(retaken.progress.xp).toBe(300);
    expect(retaken.progress.bestScores[react.quizId]).toBe(5);
    expect(retaken.progress.lastAnswers[react.quizId]).toEqual([true, true, true, true, true]);
  });

  it('completes the course only when every lesson and the quiz are done', () => {
    let progress = emptyProgress();
    for (const title of react.lessonTitles) progress = applyLesson(progress, react, title).progress;
    expect(progress.completedCourses).toEqual([]);

    progress = applyQuiz(progress, react, graded(5, 5)).progress;
    expect(progress.completedCourses).toEqual([react.key]);
    expect(progress.completionDates[react.key]).toBeTruthy();
  });
});

describe('progress API', () => {
  it('awards lesson XP itself and ignores XP sent by the client', async () => {
    const { client } = await signedIn('learner');
    const saved = await client.put('/api/me/progress').send({ progress: { xp: 90000, completedLessons: ['react: Introduction to React'] } });
    expect(saved.status).toBe(200);
    expect(saved.body.progress).toMatchObject({ xp: 0, completedLessons: [] });

    const lesson = await client.post('/api/me/lessons').send({ courseId: 'react', lessonTitle: 'Introduction to React' });
    expect(lesson.status).toBe(200);
    expect(lesson.body).toMatchObject({ xpEarned: 50, firstTime: true });
    expect(lesson.body.progress.xp).toBe(50);

    const repeat = await client.post('/api/me/lessons').send({ courseId: 'react', lessonTitle: 'Introduction to React' });
    expect(repeat.body.progress.xp).toBe(50);
    expect((await client.get('/api/me/progress')).body.progress.xp).toBe(50);
  });

  it('refuses a lesson from a course that is not published', async () => {
    const teacher = await signedIn('teacher');
    const draft = (await teacher.client.post('/api/instructor/courses')).body.course;
    await teacher.client.put(`/api/instructor/courses/${draft.id}`).send({ course: validCourse, version: 0 });

    const learnerAccount = await signedIn('learner');
    const response = await learnerAccount.client.post('/api/me/lessons').send({ courseId: draft.id, lessonTitle: 'Your first test' });
    expect(response.status).toBe(404);
  });

  it('grades, awards and records a bundled course attempt', async () => {
    const { client } = await signedIn('learner');
    const questions = react.questions;

    const partialAttempt = await startAttempt(client, 'react');
    const partial = await client.post('/api/courses/react/quiz/attempt').send({
      attemptId: partialAttempt.attemptId,
      answers: questions.map((question, index) => ({ id: question.id, selected: index === 0 ? question.correct : (question.correct + 1) % question.options.length })),
    });
    expect(partial.body).toMatchObject({ score: 1, total: 5, passed: false });
    expect(partial.body.progress).toMatchObject({ xp: 0 });
    expect(partial.body.progress.bestScores[react.quizId]).toBe(1);

    const perfectAttempt = await startAttempt(client, 'react');
    const perfect = await client.post('/api/courses/react/quiz/attempt').send({
      attemptId: perfectAttempt.attemptId,
      answers: questions.map(question => ({ id: question.id, selected: question.correct })),
    });
    expect(perfect.body).toMatchObject({ score: 5, passed: true });
    expect(perfect.body.progress.xp).toBe(500);
    expect(perfect.body.progress.completedQuizzes).toEqual([react.quizId]);
    expect((await client.get('/api/me/progress')).body.progress.xp).toBe(500);
  });

  it('does not award XP to an author previewing their own course', async () => {
    const teacher = await signedIn('teacher');
    const draft = (await teacher.client.post('/api/instructor/courses')).body.course;
    await teacher.client.put(`/api/instructor/courses/${draft.id}`).send({ course: validCourse, version: 0 });
    const questions = (await teacher.client.get(`/api/instructor/courses/${draft.id}`)).body.course.quiz;

    const preview = await startAttempt(teacher.client, draft.id);
    const attempt = await teacher.client.post(`/api/courses/${draft.id}/quiz/attempt`).send({
      attemptId: preview.attemptId,
      answers: questions.map(question => ({ id: question.id, selected: question.correct })),
    });
    expect(attempt.body.passed).toBe(true);
    expect(attempt.body).toMatchObject({ xpEarned: 0 });
    expect(attempt.body.progress.xp).toBe(0);
  });

  it('clears an account on request', async () => {
    const { client } = await signedIn('learner');
    await client.post('/api/me/lessons').send({ courseId: 'react', lessonTitle: 'Introduction to React' });
    const cleared = await client.delete('/api/me/progress');
    expect(cleared.body.progress.xp).toBe(0);
    expect((await client.get('/api/me/progress')).body.progress.xp).toBe(0);
  });
});

describe('leaderboard', () => {
  it('ranks every account with XP, using XP then lessons completed', async () => {
    const ann = await signedIn('learner', { email: 'ann@example.com', name: 'Ann Learner' });
    const bob = await signedIn('learner', { email: 'bob@example.com', name: 'Bob Learner' });
    const idle = await signedIn('learner', { email: 'cy@example.com', name: 'Cy Learner' });
    const tie = await signedIn('learner', { email: 'dee@example.com', name: 'Dee Learner' });

    await ann.client.post('/api/me/lessons').send({ courseId: 'react', lessonTitle: 'Introduction to React' });                // 50 XP, 1 lesson
    const bobAttempt = await startAttempt(bob.client, 'react');
    await bob.client.post('/api/courses/react/quiz/attempt').send({ attemptId: bobAttempt.attemptId, answers: react.questions.map(question => ({ id: question.id, selected: question.correct })) });   // 500 XP, 0 lessons
    await tie.client.post('/api/me/lessons').send({ courseId: 'react', lessonTitle: 'Introduction to React' });                // 50 XP, 1 lesson
    await tie.client.post('/api/me/lessons').send({ courseId: 'react', lessonTitle: 'Introduction to React' });                // ...but only once

    const board = await idle.client.get('/api/leaderboard');
    expect(board.status).toBe(200);
    expect(board.body.rows.map(row => row.name)).toEqual(['Bob Learner', 'Ann Learner', 'Dee Learner']);   // ties by name
    expect(board.body.rows[0]).toMatchObject({ xp: 500, lessons: 0, courses: 0 });
    expect(board.body.rows[1]).toMatchObject({ xp: 50, lessons: 1 });
    expect(board.body.rows.some(row => row.id === idle.user.id)).toBe(false);                                             // no XP yet, not on the board
  });

  it('leaves suspended accounts off and breaks every tie deterministically', async () => {
    const account = async (email, name) => {
      const { client, user } = await signedIn('learner', { email, name });
      await client.post('/api/me/lessons').send({ courseId: 'react', lessonTitle: 'Introduction to React' });   // 50 XP each
      return { client, user };
    };
    const ace = await account('ace@example.com', 'Ace Learner');
    await User.updateOne({ email: 'ace@example.com' }, { $set: { suspended: true } });
    const zed = await account('zed@example.com', 'Zed Learner');
    const amy = await account('amy@example.com', 'Amy Learner');
    const twinA = await account('twin-a@example.com', 'Twin Learner');
    const twinB = await account('twin-b@example.com', 'Twin Learner');

    const board = (await amy.client.get('/api/leaderboard')).body.rows;
    expect(board.some(row => row.id === ace.user.id)).toBe(false);
    expect(board.map(row => row.name)).toEqual(['Amy Learner', 'Twin Learner', 'Twin Learner', 'Zed Learner']);
    // Equal names fall back to the account id, so the order cannot change between requests.
    const twins = board.filter(row => row.name === 'Twin Learner').map(row => row.id);
    expect(twins).toEqual([twinA.user.id, twinB.user.id].sort());
    expect(board[3].id).toBe(zed.user.id);
  });

  it('applies the tie-break before cutting the board to 25', async () => {
    const { client } = await signedIn('learner', { email: 'viewer@example.com', name: 'Viewer' });
    // More learners than the board holds, all tied on XP and created in reverse alphabetical order. Only a sort that
    // runs before the limit can still return Tie 01 through Tie 25.
    const numbers = Array.from({ length: 60 }, (_unused, index) => 60 - index);
    const users = await User.insertMany(numbers.map(n => ({
      name: `Tie ${String(n).padStart(2, '0')}`, email: `tie${n}@example.com`, passwordHash: 'x',
    })));
    await Progress.insertMany(users.map(user => ({
      user: user._id, data: { xp: 50, completedLessons: ['react: Introduction to React'], completedCourses: [] },
    })));

    const board = (await client.get('/api/leaderboard')).body.rows;
    expect(board).toHaveLength(25);
    expect(board.map(row => row.name)).toEqual(Array.from({ length: 25 }, (_unused, index) => `Tie ${String(index + 1).padStart(2, '0')}`));
  });

  it('needs a signed-in account', async () => {
    expect((await agent().get('/api/leaderboard')).status).toBe(401);
  });
});
