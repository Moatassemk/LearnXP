import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Quiz } from './Quiz.jsx';
import { courses } from '../data/learningData.js';
import { getContent } from '../data/courseContent.js';
import { quizWindowMs } from '../utils/quizTiming.js';
import { fakeState, signInFake } from '../test/fakeApi.js';

const course = courses[0];                                   // React Fundamentals: 5 questions
const questions = getContent(course).quiz;
const KEY = 'quiz-test';
const setup = (props = {}) => { const finishQuiz = vi.fn(); const go = vi.fn(); const view = render(<Quiz course={course} go={go} finishQuiz={finishQuiz} storageKey={KEY} {...props} />); return { finishQuiz, go, ...view }; };
const options = () => [...document.querySelectorAll('.quiz-option')];
const primary = () => document.querySelector('.quiz-footer .button-primary');
const flush = () => act(async () => { await Promise.resolve(); });
const answer = async (index) => { fireEvent.click(options()[index]); fireEvent.click(primary()); await flush(); };   // choose + submit
const next = async () => { fireEvent.click(primary()); await flush(); };

beforeEach(() => { signInFake({ id: 'quiz-taker', name: 'Quiz Taker', role: 'learner' }); });

describe('Quiz', () => {
  it('scores right and wrong answers and reports them once finished', async () => {
    const { finishQuiz } = setup();
    const picks = [questions[0].correct, questions[1].correct, questions[2].correct, (questions[3].correct + 1) % 4, (questions[4].correct + 1) % 4];
    for (const pick of picks) { await answer(pick); await next(); }
    await waitFor(() => expect(finishQuiz).toHaveBeenCalledTimes(1));
    const result = finishQuiz.mock.calls[0][0];
    expect(result).toMatchObject({ score: 3, total: 5 });
    expect(result.answerReview.map(r => r.isCorrect)).toEqual([true, true, true, false, false]);
    expect(result.topicBreakdown.reduce((sum, t) => sum + t.total, 0)).toBe(5);
    expect(result.progress.xp).toBe(300);                                 // the API awarded the first pass
  }, 20000);

  it('cannot be submitted without choosing an answer, and answers lock after submitting', async () => {
    setup();
    expect(primary().disabled).toBe(true);
    fireEvent.click(options()[0]); fireEvent.click(primary()); await flush();
    fireEvent.click(options()[1]);                                       // trying to change the answer after submitting
    expect(options()[0].getAttribute('aria-checked')).toBe('true'); expect(options()[1].getAttribute('aria-checked')).toBe('false');
  });

  it('ignores a double click on "See results"', async () => {
    const { finishQuiz } = setup();
    for (let i = 0; i < 4; i += 1) { await answer(0); await next(); }
    await answer(0); await next(); await next(); await next();
    await waitFor(() => expect(finishQuiz).toHaveBeenCalledTimes(1));
  }, 20000);

  it('supports the keyboard: 1–4 / A–D choose, Enter submits and continues', async () => {
    setup();
    fireEvent.keyDown(window, { key: 'b' }); expect(options()[1].getAttribute('aria-checked')).toBe('true');
    fireEvent.keyDown(window, { key: '3' }); expect(options()[2].getAttribute('aria-checked')).toBe('true');
    fireEvent.keyDown(window, { key: 'Enter' }); await flush(); expect(screen.getByRole('status')).toBeTruthy();       // submitted
    fireEvent.keyDown(window, { key: 'Enter' }); await flush(); expect(document.querySelector('.quiz-kicker').textContent).toContain('QUESTION 2 OF 5');
    fireEvent.keyDown(window, { key: '9' }); fireEvent.keyDown(window, { key: 'z' }); expect(options().every(o => o.getAttribute('aria-checked') === 'false')).toBe(true);
  });

  it('resumes after a page refresh, on the same question with the earlier answers', async () => {
    const first = setup(); await answer(0); await next(); await answer(1); await next();   // two questions done, on question 3
    first.unmount();
    setup();
    expect(document.querySelector('.quiz-kicker').textContent).toContain('QUESTION 3 OF 5');
  }, 20000);

  it('ignores a saved quiz that no longer fits the questions', () => {
    sessionStorage.setItem(KEY, JSON.stringify({ index: 99, answers: [1, 2], submitted: false }));
    setup(); expect(document.querySelector('.quiz-kicker').textContent).toContain('QUESTION 1 OF 5');
    sessionStorage.setItem(KEY, '{broken');
    setup(); expect(screen.getAllByText(/QUESTION 1 OF 5/).length).toBeGreaterThan(0);
  });

  it('shows a friendly message for a course without questions', () => {
    const empty = { ...course, content: { lessonTitles: [], lessons: {}, quiz: [] } };
    const { go } = setup({ course: empty });
    fireEvent.click(screen.getByText('Back to course')); expect(go).toHaveBeenCalledWith('Course Details');
  });
});

describe('Quiz timer', () => {
  const timedCourse = { ...course, settings: { passPercent: 60, shuffleQuiz: false, quizTimer: true } };
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-12T10:00:00Z')); });
  afterEach(() => { vi.useRealTimers(); });
  const hint = () => document.querySelector('.quiz-hint').textContent;
  const secondsLeft = () => Number(/(\d+)s left/.exec(hint())[1]);
  const tick = (ms) => act(() => { vi.advanceTimersByTime(ms); });

  it('counts down in real time and locks the question at zero (the picked answer still counts)', async () => {
    setup({ course: timedCourse });
    expect(hint()).toContain('30s left');
    tick(10_000); expect(hint()).toContain('20s left');
    fireEvent.click(options()[questions[0].correct]);                    // chosen but not yet submitted
    tick(25_000); await flush();
    expect(hint()).toContain('1 correct so far');                        // locked automatically with that answer
    expect(options()[questions[0].correct].getAttribute('aria-checked')).toBe('true');   // the chosen answer was kept
  });

  it('says "Time’s up" when nothing was chosen, and counts the question as wrong', async () => {
    const { finishQuiz } = setup({ course: timedCourse });
    tick(31_000); await flush(); expect(screen.getByRole('status').textContent).toContain('Time’s up');
    for (let i = 0; i < 5; i += 1) { if (i > 0) tick(31_000); await next(); }
    await flush();                                                     // the attempt is graded over the fake API
    expect(finishQuiz).toHaveBeenCalledTimes(1);
    expect(finishQuiz.mock.calls[0][0].score).toBe(0);
  }, 20000);

  it('a refresh does not give extra time', async () => {
    const first = setup({ course: timedCourse });
    tick(20_000); expect(hint()).toContain('10s left');
    first.unmount(); tick(5_000);
    setup({ course: timedCourse });
    expect(secondsLeft()).toBeLessThanOrEqual(6);                        // ~5 s remain, not a fresh 30 s
  });

  it('grades the selected answers when the attempt deadline passes', async () => {
    const timed = {
      ...course, id: 'timed-course', key: 'timed-course', quizId: 'timed-course-quiz',
      settings: { passPercent: 60, shuffleQuiz: false, quizTimer: true },
      content: getContent(course),
    };
    fakeState.courses.push({
      id: timed.id, title: timed.title, slug: timed.id, status: 'published', version: 0,
      settings: timed.settings, lessons: [{ title: 'Intro' }], instructor: { id: 'teacher@example.com' },
      quiz: getContent(course).quiz.map((question, index) => ({ ...question, id: `${timed.id}-q${index + 1}` })),
    });
    const { finishQuiz } = setup({ course: timed });
    await flush();
    expect(screen.getByText(/Attempt time left/)).toBeTruthy();
    fireEvent.click(options()[questions[0].correct]);

    tick(quizWindowMs(questions.length) + 1_000); await flush(); await flush();
    expect(finishQuiz).toHaveBeenCalledTimes(1);
    expect(finishQuiz.mock.calls[0][0]).toMatchObject({ score: 1, total: 5 });
    expect(finishQuiz.mock.calls[0][0].answerReview[0].isCorrect).toBe(true);
  });

  it('gives each question the account’s extra time', () => {
    setup({ course: timedCourse, extraTimePercent: 50 });
    expect(hint()).toContain('45s left');
    tick(30_000);
    expect(hint()).toContain('15s left');
  });

  it('restarts the clock for every new question', async () => {
    setup({ course: timedCourse });
    tick(12_000); await answer(0); tick(8_000); await next();
    expect(hint()).toContain('30s left');
  });

  it('has no countdown when the timer is off', () => {
    setup(); tick(120_000);
    expect(hint()).not.toContain('left'); expect(primary().disabled).toBe(true);     // still waiting for an answer, nothing auto-locked
  });
});
