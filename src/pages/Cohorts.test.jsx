import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { Cohorts } from './Cohorts.jsx';
import { courses } from '../data/learningData.js';
import { createEmptyProgress } from '../state/progressShape.js';
import { fakeState, signInFake } from '../test/fakeApi.js';

const teacher = { id: 'teacher@example.com', name: 'Dana Teacher', role: 'instructor' };
const learner = { id: 'learner@example.com', name: 'Sam Learner', role: 'learner' };

beforeEach(() => {
  signInFake(teacher);
  signInFake(learner);
});

describe('cohorts', () => {
  it('lets a teacher create a cohort and shows its join code', async () => {
    signInFake(teacher);
    render(<Cohorts user={teacher} courses={courses} go={() => {}}/>);
    expect(await screen.findByText('No cohorts yet')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Cohort name/), { target: { value: 'Autumn group' } });
    fireEvent.click(screen.getByRole('button', { name: /Create cohort/ }));

    expect(await screen.findByText('Autumn group')).toBeTruthy();
    expect(screen.getByText('C00001')).toBeTruthy();
    expect(screen.getByText(/0 learners · 0 finished/)).toBeTruthy();
    expect(screen.getByText(/Cohort created/)).toBeTruthy();
  });

  it('lets a learner join with a code and shows the assignment', async () => {
    fakeState.cohorts.push({
      id: 'cohort-9',
      instructorId: teacher.id,
      name: 'Morning class',
      code: 'ABC123',
      courseId: 'react',
      dueAt: '2027-03-01T00:00:00.000Z',
      members: [],
    });
    fakeState.progress.set(learner.id, createEmptyProgress());

    signInFake(learner);
    render(<Cohorts user={learner} courses={courses} go={() => {}}/>);
    expect(await screen.findByText('You have not joined a cohort')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Join code/), { target: { value: 'abc123' } });
    fireEvent.click(screen.getByRole('button', { name: /Join cohort/ }));

    expect(await screen.findByText('Morning class')).toBeTruthy();
    expect(screen.getByText('Dana Teacher')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open course' })).toBeTruthy();
    expect(fakeState.cohorts[0].members).toContain(learner.id);
  });

  it('shows the group’s weakest topics without exposing a learner', async () => {
    fakeState.cohorts.push({
      id: 'cohort-weak',
      instructorId: teacher.id,
      name: 'Evening class',
      code: 'WEAK01',
      courseId: 'react',
      dueAt: null,
      members: [learner.id, 'second@example.com'],
    });
    fakeState.progress.set(learner.id, { ...createEmptyProgress(), topicMastery: { Components: { score: 0.4, attempts: 2, correct: 1 }, Props: { score: 0.8, attempts: 1, correct: 1 }, SQL: { score: 0.1, attempts: 1, correct: 0 } } });
    fakeState.progress.set('second@example.com', { ...createEmptyProgress(), topicMastery: { Components: { score: 0.6, attempts: 2, correct: 1 }, Props: { score: 0.4, attempts: 1, correct: 0 } } });

    signInFake(teacher);
    render(<Cohorts user={teacher} courses={courses} go={() => {}}/>);
    expect(await screen.findByText('Evening class')).toBeTruthy();

    const topics = [...document.querySelectorAll('.cohort-topic > span')].map(node => node.textContent);
    expect(topics).toEqual(['Components', 'Props']);
    const percentages = [...document.querySelectorAll('.cohort-topic strong')].map(node => node.textContent);
    expect(percentages).toEqual(['50%', '60%']);
    expect(screen.getAllByText('2 learners').length).toBe(2);
    expect(document.body.textContent).not.toContain('second@example.com');
  });

  it('shows an error for a code that does not exist', async () => {
    signInFake(learner);
    render(<Cohorts user={learner} courses={courses} go={() => {}}/>);
    await screen.findByText('You have not joined a cohort');

    fireEvent.change(screen.getByLabelText(/Join code/), { target: { value: 'NOPE99' } });
    fireEvent.click(screen.getByRole('button', { name: /Join cohort/ }));

    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/No cohort uses that code/));
  });
});
