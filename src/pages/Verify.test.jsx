import React from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { Verify } from './Verify.jsx';
import { createEmptyProgress } from '../state/progressShape.js';
import { fakeState, signInFake } from '../test/fakeApi.js';

beforeEach(() => {
  signInFake({ id: 'learner@example.com', name: 'Sam Learner', role: 'learner' });
  fakeState.progress.set('learner@example.com', {
    ...createEmptyProgress(),
    completedCourses: ['React Fundamentals'],
    completionDates: { 'React Fundamentals': '2026-01-02T00:00:00.000Z' },
    bestScores: { 'react-fundamentals-quiz': 4 },
  });
  fakeState.certificates.set('token-1', { userId: 'learner@example.com', courseKey: 'React Fundamentals' });
});

describe('certificate verification', () => {
  it('shows the signed record for a valid token', async () => {
    render(<Verify token="token-1"/>);
    expect(await screen.findByText('Verified by LearnXP')).toBeTruthy();
    expect(screen.getByText('Sam Learner')).toBeTruthy();
    expect(screen.getByText('React Fundamentals')).toBeTruthy();
    expect(screen.getByText('80%')).toBeTruthy();
    expect(document.title).toBe('Verify certificate · LearnXP');
  });

  it('explains an invalid link without pretending it is valid', async () => {
    render(<Verify token="not-a-token"/>);
    expect(await screen.findByText('This link does not verify')).toBeTruthy();
    expect(screen.queryByText('Verified by LearnXP')).toBeNull();
  });
});
