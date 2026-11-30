import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AiTutor } from './AiTutor.jsx';
import { fakeState, signInFake } from '../test/fakeApi.js';

describe('AiTutor', () => {
  it('asks for a hint in the current lesson and renders the answer', async () => {
    signInFake({ id: 'learner@example.com', name: 'Sam Learner', role: 'learner' });
    fakeState.aiConfigured = true;
    render(<AiTutor courseId="react" lessonTitle="Introduction to React"/>);

    fireEvent.click(screen.getByRole('button', { name: /Ask the AI tutor/ }));
    fireEvent.change(screen.getByLabelText('Question for the AI tutor'), { target: { value: 'Why does state need a setter?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));

    expect(await screen.findByText(/Hint for Introduction to React/)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toMatch(/trace the loop/i);
    expect(fakeState.aiCalls).toBe(1);
  });

  it('explains the setup state instead of inventing an answer', async () => {
    signInFake({ id: 'learner@example.com', name: 'Sam Learner', role: 'learner' });
    render(<AiTutor courseId="react" lessonTitle="Introduction to React"/>);

    fireEvent.click(screen.getByRole('button', { name: /Ask the AI tutor/ }));
    fireEvent.change(screen.getByLabelText('Question for the AI tutor'), { target: { value: 'Can you help with this lesson?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));

    expect(await screen.findByText(/not configured by the site owner/i)).toBeTruthy();
    expect(fakeState.aiCalls).toBe(0);
  });
});
