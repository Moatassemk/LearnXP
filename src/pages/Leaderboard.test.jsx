import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { Leaderboard } from './Leaderboard.jsx';
import { fakeState, signInFake } from '../test/fakeApi.js';

const me = { id: 'me@example.com', name: 'Me Learner', role: 'learner' };
const other = { id: 'zed@example.com', name: 'Zed Learner', email: 'zed@example.com', role: 'learner', password: 'secret123' };
const seeded = (xp, lessons = [], courses = []) => ({ xp, completedLessons: lessons, completedCourses: courses });

beforeEach(() => {
  signInFake(me);
  fakeState.users.push(other);
  fakeState.progress.set(me.id, seeded(50, ['react: Introduction to React']));
  fakeState.progress.set(other.id, seeded(900, ['a: b', 'a: c'], ['Course A']));
});

describe('Leaderboard', () => {
  it('ranks the accounts the server reports by XP and marks the signed-in learner', async () => {
    render(<Leaderboard currentUser={me} />);
    await waitFor(() => expect(document.querySelectorAll('.leaderboard-row')).toHaveLength(2));
    const names = [...document.querySelectorAll('.leaderboard-name strong')].map(node => node.textContent);
    expect(names).toEqual(['Zed Learner', 'Me Learner (you)']);
    expect(document.querySelectorAll('.leaderboard-xp')[0].textContent).toBe('900 XP');
    expect(screen.getByText(/2 learners/)).toBeTruthy();
    expect(document.querySelector('.leaderboard-you')?.textContent).toContain('Me Learner');
  });

  it('says so when nobody has earned XP yet', async () => {
    fakeState.progress.set(me.id, seeded(0));
    fakeState.progress.set(other.id, seeded(0));
    render(<Leaderboard currentUser={me} />);
    await waitFor(() => expect(screen.getByText(/No XP on the board yet/)).toBeTruthy());
    expect(document.querySelectorAll('.leaderboard-row')).toHaveLength(0);
  });
});
