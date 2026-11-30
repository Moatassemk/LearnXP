import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { courses } from '../data/learningData.js';
import { getContent } from '../data/courseContent.js';
import { gradeQuizAttempt, startQuizAttempt } from '../services/coursesApi.js';
import { fakeState, signInFake } from '../test/fakeApi.js';
import { createEmptyProgress } from '../state/progressShape.js';
import { Dashboard } from './Dashboard.jsx';

describe('dashboard learning signals', () => {
  it('shows upcoming cohort assignments', async () => {
    signInFake({ id: 'ada@example.com', name: 'Ada Learner', role: 'learner' });
    const course = courses.find(item => item.id === 'react');
    fakeState.cohorts.push({
      id: 'cohort-1', instructorId: 'teacher@example.com', name: 'Autumn cohort', code: 'ABC123',
      courseId: course.id, dueAt: new Date(Date.now() + 2 * 86_400_000).toISOString(), members: ['ada@example.com'],
    });

    render(<Dashboard courses={courses} user={{ name: 'Ada Learner', role: 'learner' }} go={() => {}} startLearning={() => {}} progress={createEmptyProgress()} earned={{}} levelInfo={{ level: 1, name: 'Starter', needed: 500, progress: 0 }} />);

    const heading = await screen.findByText('Assignments due');
    const panel = within(heading.closest('section'));
    expect(panel.getByText(course.title)).toBeTruthy();
    expect(panel.getByText(/Due in 2 days/)).toBeTruthy();
  });

  it('shows the calibration and mastery panels for a real graded attempt', async () => {
    signInFake({ id: 'ada@example.com', name: 'Ada Learner', role: 'learner' });
    const course = courses.find(item => item.id === 'react');
    const quiz = getContent(course).quiz;
    // Right on Components, JSX and State; wrong on Props and Rendering; the learner rated each answer.
    const confidence = ['high', 'high', 'low', 'low', 'medium'];
    const answers = quiz.map((question, index) => ({
      id: `${course.id}-q${index + 1}`,
      selected: index === 1 || index === 4 ? (question.correct + 1) % question.options.length : question.correct,
      confidence: confidence[index],
    }));

    const { attemptId } = await startQuizAttempt(course.id);
    const graded = await gradeQuizAttempt(course.id, attemptId, answers);

    render(<Dashboard
      courses={courses}
      user={{ name: 'Ada Learner' }}
      go={() => {}}
      startLearning={() => {}}
      progress={graded.progress}
      earned={{}}
      levelInfo={{ level: 1, name: 'Starter', needed: 500, progress: 0 }}
    />);

    // Calibration: two certain answers, one right (50%); two guesses, both right (100%); one fairly-sure answer, wrong.
    expect(await screen.findByText('How well do you know what you know?')).toBeTruthy();
    expect(screen.getByText(/Accuracy on the 5 quiz answers/)).toBeTruthy();
    expect(screen.getByText('50%')).toBeTruthy();
    expect(screen.getAllByText('2 answers').length).toBe(2);
    expect(screen.getByText(/often certain and wrong/)).toBeTruthy();

    // Mastery: one attempt per topic, weakest first, from the same moving average the API uses.
    expect(screen.getByText('Topic mastery')).toBeTruthy();
    const topics = [...document.querySelectorAll('.mastery-cell strong')].map(node => node.textContent);
    expect(topics).toEqual(['Props', 'Rendering', 'Components', 'JSX', 'State']);
    expect(screen.getAllByText('33%').length).toBe(2);
    expect(screen.getAllByText('68%').length).toBe(3);
  });
});
