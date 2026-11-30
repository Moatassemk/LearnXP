import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { Profile } from './Profile.jsx';
import { fakeState, signInFake } from '../test/fakeApi.js';

const user = { id: 'history@example.com', name: 'History Learner', email: 'history@example.com', role: 'learner' };

describe('quiz attempt history', () => {
  beforeEach(() => {
    signInFake(user);
    fakeState.quizAttempts.push({
      id: 'attempt-1', userId: user.id, courseId: 'react', courseTitle: 'React Fundamentals',
      submitted: true, submittedAt: new Date('2026-11-01T10:00:00Z').toISOString(), deadline: null,
      result: {
        score: 2, total: 3, passed: true, xpEarned: 200,
        answerReview: [{ question: 'What is JSX?', explanation: 'It is syntax for UI.', isCorrect: true }],
      },
    });
  });

  it('shows the verified badge only when the email is verified', () => {
    const { container, rerender } = render(<Profile user={{ ...user, emailVerified: false }} />);
    expect(container.querySelector('.verified')).toBeNull();
    rerender(<Profile user={{ ...user, emailVerified: true }} />);
    expect(container.querySelector('.verified')).not.toBeNull();
  });

  it('shows the stored result and its answer review', async () => {
    render(<Profile user={user} xp={200} levelInfo={{ level: 1, name: 'Starter', needed: 500, progress: 0, nextTarget: 500 }} completedQuizzes={1} />);

    expect(await screen.findByText('Recent attempts')).toBeTruthy();
    expect(screen.getByText('React Fundamentals')).toBeTruthy();
    expect(screen.getByText('2/3 · Passed')).toBeTruthy();

    fireEvent.click(screen.getByText('React Fundamentals'));
    expect(screen.getByText('What is JSX?')).toBeTruthy();
    expect(screen.getByText('It is syntax for UI.')).toBeTruthy();
  });
});
