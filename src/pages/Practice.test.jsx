import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { Practice, practiceQuestions } from './Practice.jsx';
import { courses } from '../data/learningData.js';
import { getContent } from '../data/courseContent.js';
import { createEmptyProgress } from '../state/progressShape.js';
import { signInFake } from '../test/fakeApi.js';

const course = courses[0];
const me = { id: 'me@example.com', name: 'Me Learner', role: 'learner' };
const questionCount = getContent(course).quiz.length;

// The first two questions were missed on the last attempt; everything after them was right.
const withMisses = () => ({
  ...createEmptyProgress(),
  lastAnswers: { [course.quizId]: Array.from({ length: questionCount }, (_, index) => index > 1) },
});

const show = (progress) => render(<Practice course={course} progress={progress} go={() => {}}/>);

beforeEach(() => { signInFake(me); });

describe('Practice', () => {
  it('picks exactly the questions that were answered wrongly', () => {
    const missed = practiceQuestions(course, withMisses());
    expect(missed).toHaveLength(2);
    expect(missed.map(question => question.id)).toEqual([`${course.id}-q1`, `${course.id}-q2`]);
  });

  it('checks an answer with the API and moves through the missed questions', async () => {
    show(withMisses());
    expect(screen.getByText(/REVIEW 1 OF 2/i)).toBeTruthy();

    fireEvent.click(screen.getAllByRole('radio')[0]);
    fireEvent.click(screen.getByRole('button', { name: /Check answer/ }));
    const feedback = await screen.findByRole('status');
    expect(feedback.textContent).toMatch(/Correct!|Not quite/);

    fireEvent.click(screen.getByRole('button', { name: /Next question/ }));
    expect(screen.getByText(/REVIEW 2 OF 2/i)).toBeTruthy();

    fireEvent.click(screen.getAllByRole('radio')[1]);
    fireEvent.click(screen.getByRole('button', { name: /Check answer/ }));
    await screen.findByRole('status');
    fireEvent.click(screen.getByRole('button', { name: /See summary/ }));
    expect(screen.getByText('Review complete')).toBeTruthy();
  });

  it('says there is nothing to practise after a perfect attempt', () => {
    const perfect = { ...createEmptyProgress(), lastAnswers: { [course.quizId]: Array.from({ length: questionCount }, () => true) } };
    show(perfect);
    expect(screen.getByText(/Nothing to practise/i)).toBeTruthy();
  });

  it('points a learner at the quiz before their first attempt', () => {
    show(createEmptyProgress());
    expect(screen.getByText(/Practice starts after the quiz/i)).toBeTruthy();
    expect(screen.queryByText(/REVIEW 1 OF/i)).toBeNull();
  });
});
