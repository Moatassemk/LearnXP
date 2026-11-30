import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { LessonQA } from './LessonQA.jsx';
import { courses } from '../data/learningData.js';
import { createEmptyProgress } from '../state/progressShape.js';
import { fakeState, signInFake } from '../test/fakeApi.js';

const course = courses[0];
const lesson = course.lessonTitles[0];
const learner = { id: 'qa@example.com', name: 'Me Learner', role: 'learner' };
const instructor = { id: 'qa-teacher@example.com', name: 'Dana Teacher', role: 'instructor' };

const started = () => ({ ...createEmptyProgress(), completedLessons: [`${course.key}: ${lesson}`] });
const show = () => render(<LessonQA courseId={course.id} lessonTitle={lesson}/>);

beforeEach(() => {
  signInFake(learner);
  fakeState.progress.set(learner.id, started());
});

describe('lesson Q&A', () => {
  it('posts a question and an answer on the lesson', async () => {
    show();
    await waitFor(() => expect(screen.getByText(/No questions on this lesson yet/)).toBeTruthy());

    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'Why does my effect run twice?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post question' }));

    await waitFor(() => expect(screen.getByText('Why does my effect run twice?')).toBeTruthy());
    expect(screen.getByText('Me Learner')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^Answer$/ }));
    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: 'Strict mode mounts components twice in development.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post answer' }));

    await waitFor(() => expect(screen.getByText('Strict mode mounts components twice in development.')).toBeTruthy());
  });

  it('marks an instructor answer and toggles an upvote', async () => {
    const first = show();
    await waitFor(() => expect(screen.getByLabelText('Your question')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'Which hook should I use here?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post question' }));
    await waitFor(() => expect(screen.getByText('Which hook should I use here?')).toBeTruthy());
    first.unmount();

    signInFake(instructor);
    const second = show();
    fireEvent.click(await screen.findByRole('button', { name: /^Answer$/ }));
    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: 'useMemo, because the value is computed from props.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post answer' }));
    await waitFor(() => expect(screen.getByText('useMemo, because the value is computed from props.')).toBeTruthy());
    expect(screen.getAllByText('Instructor')).toHaveLength(1);
    second.unmount();

    signInFake(learner);
    show();
    const vote = await screen.findByRole('button', { name: 'Upvote answer by Dana Teacher' });
    expect(vote.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(vote);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Upvote answer by Dana Teacher' }).textContent).toMatch(/1/));
    expect(screen.getByRole('button', { name: 'Upvote answer by Dana Teacher' }).getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Upvote answer by Dana Teacher' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Upvote answer by Dana Teacher' }).getAttribute('aria-pressed')).toBe('false'));
  });

  it('lets the learner who asked accept an answer', async () => {
    const first = show();
    await waitFor(() => expect(screen.getByLabelText('Your question')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'Which hook should I use here?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post question' }));
    await waitFor(() => expect(screen.getByText('Which hook should I use here?')).toBeTruthy());
    first.unmount();

    signInFake(instructor);
    const second = show();
    fireEvent.click(await screen.findByRole('button', { name: /^Answer$/ }));
    fireEvent.change(screen.getByLabelText('Your answer'), { target: { value: 'useMemo, because the value is derived.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post answer' }));
    await waitFor(() => expect(screen.getByText('useMemo, because the value is derived.')).toBeTruthy());
    second.unmount();

    signInFake(learner);
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Accept' }));
    await waitFor(() => expect(screen.getByText('Accepted')).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Unaccept' })).toBeTruthy();
  });

  it('explains why the composer is closed before the course is started', async () => {
    fakeState.progress.set(learner.id, createEmptyProgress());
    show();
    await waitFor(() => expect(screen.getByText(/Start this course before joining the discussion/)).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Post question' })).toBeNull();
  });
});
