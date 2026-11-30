import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/coursesApi.js', () => ({ reviewQuizAnswer: vi.fn() }));

import { reviewQuizAnswer } from '../services/coursesApi.js';
import { Practice } from './Practice.jsx';
import { courses } from '../data/learningData.js';
import { getContent } from '../data/courseContent.js';
import { createEmptyProgress } from '../state/progressShape.js';

// Empty answer options are dropped before the quiz reaches the browser, so a question can be displayed with three
// options whose stored indexes are 1, 2 and 3. Feedback must be mapped back before it is highlighted.
const base = courses[0];
const content = getContent(base);
const course = {
  ...base,
  content: {
    ...content,
    quiz: content.quiz.map((question, index) => (index === 0 ? { ...question, options: ['x', 'y', 'z'], optionIndexes: [1, 2, 3] } : question)),
  },
};
const progress = {
  ...createEmptyProgress(),
  lastAnswers: { [base.quizId]: content.quiz.map((_answer, index) => index !== 0) },
};

describe('Practice feedback', () => {
  beforeEach(() => reviewQuizAnswer.mockReset());

  it('highlights the stored option index instead of the display position', async () => {
    reviewQuizAnswer.mockResolvedValue({ correct: false, correctIndex: 3, explanation: 'The third option is right.' });
    render(<Practice course={course} progress={progress} go={vi.fn()} />);

    const options = screen.getAllByRole('radio');
    fireEvent.click(options[0]);                                   // displayed first, stored as option 1
    fireEvent.click(screen.getByRole('button', { name: /Check answer/ }));
    await screen.findByRole('status');

    expect(reviewQuizAnswer).toHaveBeenCalledWith(base.id, `${base.id}-q1`, 1);
    expect(options[2].className).toContain('option-correct');      // stored option 3 is displayed third
    expect(options[0].className).toContain('option-wrong');
    expect(options[0].getAttribute('aria-checked')).toBe('true');
  });
});
