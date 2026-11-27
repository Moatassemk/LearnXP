import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/coursesApi.js', () => ({ checkQuizAnswer: vi.fn(), gradeQuizAttempt: vi.fn() }));

import { checkQuizAnswer, gradeQuizAttempt } from '../services/coursesApi.js';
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
  beforeEach(() => { checkQuizAnswer.mockReset(); gradeQuizAttempt.mockReset(); sessionStorage.clear(); });

  it('asks the API about each answer and shows the feedback it returns', async () => {
    checkQuizAnswer.mockResolvedValue({ correct: true, correctIndex: 1, explanation: 'Because props.' });
    const finishQuiz = vi.fn();
    render(<Quiz course={course()} go={vi.fn()} finishQuiz={finishQuiz} storageKey="server-quiz" />);

    fireEvent.click(options()[1]);
    fireEvent.click(primary());

    await waitFor(() => expect(checkQuizAnswer).toHaveBeenCalledWith('course-1', 'q0', 1));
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

    await waitFor(() => expect(checkQuizAnswer).toHaveBeenCalledWith('course-1', 'q0', 2));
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
    expect(gradeQuizAttempt).toHaveBeenCalledWith('course-1', [
      { id: 'q0', selected: 1 }, { id: 'q1', selected: 1 }, { id: 'q2', selected: 1 },
    ]);
    expect(finishQuiz.mock.calls[0][0]).toMatchObject({ score: 2, total: 3, answerReview: expect.any(Array) });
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
