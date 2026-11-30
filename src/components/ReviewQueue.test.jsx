import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ReviewQueue } from './ReviewQueue.jsx';
import { fakeState, signInFake } from '../test/fakeApi.js';

const me = { id: 'review@example.com', name: 'Review Learner', role: 'learner' };

beforeEach(() => {
  signInFake(me);
  fakeState.reviewItems.push({
    id: 'review-1',
    userId: me.id,
    courseId: 'react',
    questionId: 'react-q1',
    topic: 'Components',
    dueAt: new Date(Date.now() - 60_000).toISOString(),
    interval: 1,
    streak: 1,                                  // a card created by a quiz attempt, due tomorrow
    lastResult: false,
  });
});

describe('review queue', () => {
  it('shows a due card, grades it through the API and finishes the queue', async () => {
    render(<ReviewQueue go={() => {}}/>);

    expect(await screen.findByText('What is a React component?')).toBeTruthy();
    expect(screen.getByText(/React Fundamentals · Components/)).toBeTruthy();
    expect(screen.getByText(/1 of 1/)).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: /A reusable piece of UI/ }));
    fireEvent.click(screen.getByRole('button', { name: /Check answer/ }));

    expect(await screen.findByText(/Correct!/)).toBeTruthy();
    expect(screen.getByText(/Next review in 3 days/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Finish/ }));
    await waitFor(() => expect(screen.getByText('Reviews complete')).toBeTruthy());
    expect(screen.getByText(/All 1 review done/)).toBeTruthy();
  });

  it('stays out of the dashboard when nothing is due', () => {
    fakeState.reviewItems[0].dueAt = new Date(Date.now() + 86_400_000).toISOString();
    const { container } = render(<ReviewQueue go={() => {}}/>);
    return waitFor(() => expect(container.querySelector('.review-panel')).toBeNull());
  });
});
