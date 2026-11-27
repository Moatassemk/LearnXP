import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { agent, resetDatabase, setupDatabase, signedIn, teardownDatabase, validCourse } from './helpers.js';
import { bundledCourse } from '../src/lib/catalog.js';
import { applyLesson, applyQuiz, emptyProgress } from '../src/lib/progressRules.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

const react = bundledCourse('react');
const graded = (score, total) => ({ score, total, passed: score >= Math.ceil(total * 0.6), answerReview: Array.from({ length: total }, (_, i) => ({ isCorrect: i < score })) });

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

    const partial = await client.post('/api/courses/react/quiz/attempt').send({
      answers: questions.map((question, index) => ({ id: question.id, selected: index === 0 ? question.correct : (question.correct + 1) % question.options.length })),
    });
    expect(partial.body).toMatchObject({ score: 1, total: 5, passed: false });
    expect(partial.body.progress).toMatchObject({ xp: 0 });
    expect(partial.body.progress.bestScores[react.quizId]).toBe(1);

    const perfect = await client.post('/api/courses/react/quiz/attempt').send({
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

    const attempt = await teacher.client.post(`/api/courses/${draft.id}/quiz/attempt`).send({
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
    await bob.client.post('/api/courses/react/quiz/attempt').send({ answers: react.questions.map(question => ({ id: question.id, selected: question.correct })) });   // 500 XP, 0 lessons
    await tie.client.post('/api/me/lessons').send({ courseId: 'react', lessonTitle: 'Introduction to React' });                // 50 XP, 1 lesson
    await tie.client.post('/api/me/lessons').send({ courseId: 'react', lessonTitle: 'Introduction to React' });                // ...but only once

    const board = await idle.client.get('/api/leaderboard');
    expect(board.status).toBe(200);
    expect(board.body.rows.map(row => row.name)).toEqual(['Bob Learner', 'Ann Learner', 'Dee Learner']);   // ties by name
    expect(board.body.rows[0]).toMatchObject({ xp: 500, lessons: 0, courses: 0 });
    expect(board.body.rows[1]).toMatchObject({ xp: 50, lessons: 1 });
    expect(board.body.rows.some(row => row.id === idle.user.id)).toBe(false);                                             // no XP yet, not on the board
  });

  it('needs a signed-in account', async () => {
    expect((await agent().get('/api/leaderboard')).status).toBe(401);
  });
});
