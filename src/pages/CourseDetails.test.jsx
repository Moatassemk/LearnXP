import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CourseDetails } from './CourseDetails.jsx';
import { courses } from '../data/learningData.js';
import { createEmptyProgress } from '../state/progressShape.js';
import { QUIZ_SECONDS } from '../utils/quizTiming.js';
import { fakeState, signInFake } from '../test/fakeApi.js';

const course = courses[0];
const me = { id: 'me@example.com', name: 'Me Learner', role: 'learner' };
const started = () => ({ ...createEmptyProgress(), xp: 50, completedLessons: [`${course.key}: ${course.lessonTitles[0]}`] });

const show = (progress) => render(<CourseDetails course={course} progress={progress} go={() => {}} startLearning={() => {}}/>);

beforeEach(() => {
  signInFake(me);
  fakeState.progress.set(me.id, started());
});

describe('course reviews', () => {
  it('posts a rating and comment once the learner has started the course', async () => {
    show(started());
    await waitFor(() => expect(screen.getByText(/No ratings yet/)).toBeTruthy());

    fireEvent.click(screen.getByRole('radio', { name: '5 stars' }));
    fireEvent.change(screen.getByLabelText(/Comment/), { target: { value: 'Clear and practical.' } });
    fireEvent.click(screen.getByRole('button', { name: /Post review/ }));

    await waitFor(() => expect(screen.getByText('Clear and practical.')).toBeTruthy());
    expect(screen.getByText('Me Learner')).toBeTruthy();
    expect(screen.getByText('5.0')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Update review/ })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toMatch(/review is saved/i);
  });

  it('edits the existing review instead of adding a second one', async () => {
    show(started());
    await waitFor(() => expect(screen.getByRole('radio', { name: '4 stars' })).toBeTruthy());

    fireEvent.click(screen.getByRole('radio', { name: '4 stars' }));
    fireEvent.click(screen.getByRole('button', { name: /Post review/ }));
    await waitFor(() => expect(screen.getByText('4.0')).toBeTruthy());

    fireEvent.click(screen.getByRole('radio', { name: '2 stars' }));
    fireEvent.click(screen.getByRole('button', { name: /Update review/ }));
    await waitFor(() => expect(screen.getByText('2.0')).toBeTruthy());
    expect(document.querySelectorAll('.review-item')).toHaveLength(1);
  });

  it('toggles the saved-for-later state from the course page', async () => {
    const onToggleSave = vi.fn();
    render(<CourseDetails course={course} progress={started()} go={() => {}} startLearning={() => {}} onToggleSave={onToggleSave}/>);
    fireEvent.click(await screen.findByRole('button', { name: /Save for later/ }));
    expect(onToggleSave).toHaveBeenCalledWith(course);
    cleanup();

    render(<CourseDetails course={course} progress={{ ...started(), savedCourses: [course.id] }} go={() => {}} startLearning={() => {}} onToggleSave={onToggleSave}/>);
    expect(await screen.findByRole('button', { name: /^Saved$/ })).toBeTruthy();
  });

  it('warns learners when the final quiz is timed', () => {
    const timed = { ...course, settings: { passPercent: 60, shuffleQuiz: false, quizTimer: true } };
    render(<CourseDetails course={timed} progress={started()} go={() => {}} startLearning={() => {}}/>);
    const notice = screen.getByRole('note').textContent;
    expect(notice).toMatch(/Timed final quiz/);
    expect(notice).toContain(`${QUIZ_SECONDS} seconds per question`);
    expect(notice).not.toMatch(/60 seconds/);
    cleanup();

    show(started());
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('hides the form until the learner starts the course', async () => {
    const blank = createEmptyProgress();
    fakeState.progress.set(me.id, blank);
    show(blank);
    await waitFor(() => expect(screen.getByText(/Complete a lesson in this course to leave a review/)).toBeTruthy());
    expect(screen.queryByRole('button', { name: /Post review/ })).toBeNull();
  });
});
