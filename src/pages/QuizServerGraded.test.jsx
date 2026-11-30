import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/coursesApi.js', () => ({ checkQuizAnswer: vi.fn(), expireQuizAttempt: vi.fn(), gradeQuizAttempt: vi.fn(), saveQuizAnswers: vi.fn(), startQuizAttempt: vi.fn() }));

import { checkQuizAnswer, expireQuizAttempt, gradeQuizAttempt, saveQuizAnswers, startQuizAttempt } from '../services/coursesApi.js';
import { Quiz } from './Quiz.jsx';

const course = () => ({
  id: 'course-1',
  key: 'course-1',
  title: 'Server Quiz',
  quizId: 'course-1-quiz',
  serverQuiz: true,
  custom: true,
  settings: { passPercent: 60, shuffleQuiz: false },
  lessonTitles: [],
  content: {
    lessonTitles: [],
    lessons: {},
    quiz: [0, 1, 2].map(n => ({ id: `q${n}`, question: `Question ${n}?`, options: ['a', 'b', 'c'], optionIndexes: [0, 1, 2], topic: 'Basics' })),
  },
});

const options = () => screen.getAllByRole('radio');
const primary = () => document.querySelector('.quiz-footer .button-primary');

describe('a server-graded quiz', () => {
  beforeEach(() => {
    checkQuizAnswer.mockReset(); expireQuizAttempt.mockReset(); gradeQuizAttempt.mockReset(); saveQuizAnswers.mockReset(); startQuizAttempt.mockReset();
    saveQuizAnswers.mockResolvedValue({ saved: 0 });
    startQuizAttempt.mockResolvedValue({ attemptId: 'attempt-1', deadline: null });
    sessionStorage.clear();
  });

  it('asks the API about each answer and shows the feedback it returns', async () => {
    checkQuizAnswer.mockResolvedValue({ correct: true, correctIndex: 1, explanation: 'Because props.' });
    const finishQuiz = vi.fn();
    render(<Quiz course={course()} go={vi.fn()} finishQuiz={finishQuiz} storageKey="server-quiz" />);

    fireEvent.click(options()[1]);
    fireEvent.click(primary());

    await waitFor(() => expect(checkQuizAnswer).toHaveBeenCalledWith('course-1', 'attempt-1', 'q0', 1));
    expect(await screen.findByText(/Because props\./)).toBeTruthy();
    expect(options()[1].className).toContain('option-correct');
    expect(finishQuiz).not.toHaveBeenCalled();
  });

  it('sends the stored option index when empty options were dropped from view', async () => {
    checkQuizAnswer.mockResolvedValue({ correct: true, correctIndex: 3, explanation: 'The third one.' });
    const sparse = course();
    sparse.content.quiz[0] = { ...sparse.content.quiz[0], options: ['x', 'y', 'z'], optionIndexes: [1, 2, 3] };
    render(<Quiz course={sparse} go={vi.fn()} finishQuiz={vi.fn()} storageKey="server-quiz-sparse" />);

    fireEvent.click(options()[1]);                        // "y", stored as option 2
    fireEvent.click(primary());

    await waitFor(() => expect(checkQuizAnswer).toHaveBeenCalledWith('course-1', 'attempt-1', 'q0', 2));
    await screen.findByText(/The third one\./);
    expect(options()[2].className).toContain('option-correct');    // stored option 3 is shown third
  });

  it('finishes with the result the API graded, not one computed in the browser', async () => {
    checkQuizAnswer.mockResolvedValue({ correct: false, correctIndex: 0, explanation: 'Not this one.' });
    gradeQuizAttempt.mockResolvedValue({
      score: 2, total: 3, passed: true, passPercent: 60, passScore: 2,
      topicBreakdown: [{ topic: 'Basics', correct: 2, total: 3, percentage: 67 }],
      answerReview: [{ topic: 'Basics', question: 'Question 0?', options: ['a', 'b', 'c'], selected: 1, correct: 0, explanation: 'Not this one.', isCorrect: false }],
    });
    const finishQuiz = vi.fn();
    render(<Quiz course={course()} go={vi.fn()} finishQuiz={finishQuiz} storageKey="server-quiz-2" />);

    for (let question = 0; question < 3; question += 1) {
      fireEvent.click(options()[1]);
      fireEvent.click(primary());
      await waitFor(() => expect(checkQuizAnswer).toHaveBeenCalledTimes(question + 1));
      fireEvent.click(primary());                       // next question, then "See results"
    }

    await waitFor(() => expect(finishQuiz).toHaveBeenCalledTimes(1));
    expect(gradeQuizAttempt).toHaveBeenCalledWith('course-1', 'attempt-1', [
      { id: 'q0', selected: 1 }, { id: 'q1', selected: 1 }, { id: 'q2', selected: 1 },
    ]);
    expect(finishQuiz.mock.calls[0][0]).toMatchObject({ score: 2, total: 3, answerReview: expect.any(Array) });
  });

  it('sends the confidence the learner picked with the whole attempt', async () => {
    checkQuizAnswer.mockResolvedValue({ correct: true, correctIndex: 1, explanation: 'Yes.' });
    gradeQuizAttempt.mockResolvedValue({ score: 3, total: 3, passed: true, topicBreakdown: [], answerReview: [] });
    const finishQuiz = vi.fn();
    render(<Quiz course={course()} go={vi.fn()} finishQuiz={finishQuiz} storageKey="server-quiz-confidence" />);

    for (let question = 0; question < 3; question += 1) {
      fireEvent.click(options()[1]);
      fireEvent.click(screen.getByRole('button', { name: 'Certain' }));
      expect(screen.getByRole('button', { name: 'Certain' }).getAttribute('aria-pressed')).toBe('true');
      fireEvent.click(primary());
      await waitFor(() => expect(checkQuizAnswer).toHaveBeenCalledTimes(question + 1));
      fireEvent.click(primary());
    }

    await waitFor(() => expect(finishQuiz).toHaveBeenCalledTimes(1));
    expect(gradeQuizAttempt).toHaveBeenCalledWith('course-1', 'attempt-1', [
      { id: 'q0', selected: 1, confidence: 'high' },
      { id: 'q1', selected: 1, confidence: 'high' },
      { id: 'q2', selected: 1, confidence: 'high' },
    ]);
  });

  it('lets the learner retry when the expiry request fails', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-12T10:00:00Z'));
    try {
      startQuizAttempt.mockResolvedValue({ attemptId: 'attempt-1', deadline: new Date(Date.now() + 1_000).toISOString(), remainingMs: 1_000 });
      expireQuizAttempt.mockRejectedValueOnce(new Error('Network down.'));
      expireQuizAttempt.mockResolvedValueOnce({ score: 0, total: 3, passed: false, topicBreakdown: [], answerReview: [] });
      const finishQuiz = vi.fn();
      render(<Quiz course={{ ...course(), settings: { ...course().settings, quizTimer: true } }} go={vi.fn()} finishQuiz={finishQuiz} storageKey="server-quiz-expiry-retry" />);

      await act(async () => { await Promise.resolve(); });
      fireEvent.click(options()[1]);
      await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
      await act(async () => { await Promise.resolve(); });
      expect(screen.getByText(/Network down/)).toBeTruthy();
      expect(expireQuizAttempt).toHaveBeenCalledTimes(1);
      expect(expireQuizAttempt).toHaveBeenLastCalledWith('course-1', 'attempt-1');
      expect(saveQuizAnswers).toHaveBeenCalledWith('course-1', 'attempt-1', [
        { id: 'q0', selected: 1 }, { id: 'q1', selected: null }, { id: 'q2', selected: null },
      ]);
      expect(finishQuiz).not.toHaveBeenCalled();

      fireEvent.click(primary());
      await act(async () => { await Promise.resolve(); });
      await act(async () => { await Promise.resolve(); });
      expect(expireQuizAttempt).toHaveBeenCalledTimes(2);
      expect(finishQuiz).toHaveBeenCalledWith(expect.objectContaining({ score: 0, total: 3 }));
    } finally {
      vi.useRealTimers();
    }
  });

  it('retries the latest save before grading at expiry', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-12T10:00:00Z'));
    try {
      startQuizAttempt.mockResolvedValue({ attemptId: 'attempt-1', deadline: new Date(Date.now() + 1_000).toISOString(), remainingMs: 1_000 });
      saveQuizAnswers.mockRejectedValueOnce(new Error('Save failed.')).mockResolvedValueOnce({ saved: 1 });
      expireQuizAttempt.mockResolvedValue({ score: 1, total: 3, passed: false, topicBreakdown: [], answerReview: [] });
      const finishQuiz = vi.fn();
      render(<Quiz course={{ ...course(), settings: { ...course().settings, quizTimer: true } }} go={vi.fn()} finishQuiz={finishQuiz} storageKey="server-quiz-save-retry" />);

      await act(async () => { await Promise.resolve(); });
      fireEvent.click(options()[1]);
      await act(async () => { await Promise.resolve(); });
      expect(screen.getByText(/Save failed/)).toBeTruthy();
      expect(expireQuizAttempt).not.toHaveBeenCalled();

      await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
      await act(async () => { await Promise.resolve(); });
      expect(saveQuizAnswers).toHaveBeenCalledTimes(2);
      expect(expireQuizAttempt).toHaveBeenCalledTimes(1);
      expect(finishQuiz).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the quiz open when the API cannot check an answer', async () => {
    checkQuizAnswer.mockRejectedValue(new Error('Could not check that answer.'));
    const finishQuiz = vi.fn();
    render(<Quiz course={course()} go={vi.fn()} finishQuiz={finishQuiz} storageKey="server-quiz-3" />);

    fireEvent.click(options()[0]);
    fireEvent.click(primary());

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(options()[0].getAttribute('aria-checked')).toBe('true');
    expect(document.querySelector('.quiz-kicker').textContent).toContain('QUESTION 1 OF 3');
  });
});
