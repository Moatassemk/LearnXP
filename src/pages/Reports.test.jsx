import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Reports } from './Reports.jsx';
import { fakeState, signInFake } from '../test/fakeApi.js';

const admin = () => signInFake({ id: 'admin@example.com', name: 'Platform Moderator', role: 'admin' });
const addLearner = () => fakeState.users.push({
  id: 'sam@example.com', name: 'Sam Learner', email: 'sam@example.com', password: 'secret123', role: 'learner', suspended: false,
});
const addReport = (overrides = {}) => fakeState.reports.push({
  id: `report-${fakeState.nextReport++}`, targetType: 'post', targetId: 'post-1', courseId: '',
  targetLabel: 'Unrelated promotion', reporter: 'Sam Learner', targetAuthor: 'Other Learner',
  reason: 'spam', details: '', status: 'open', createdAt: new Date().toISOString(), ...overrides,
});

describe('moderation', () => {
  let confirm;
  beforeEach(() => { confirm = vi.spyOn(window, 'confirm').mockReturnValue(true); });
  afterEach(() => { confirm.mockRestore(); });

  it('resolves a report and suspends an account from the moderator workspace', async () => {
    const moderator = admin();
    addLearner();
    addReport();
    render(<Reports go={() => {}} admin user={moderator}/>);

    expect(await screen.findByRole('heading', { name: 'Platform moderation' })).toBeTruthy();
    expect(await screen.findByText('Unrelated promotion')).toBeTruthy();
    expect(await screen.findByText('Sam Learner')).toBeTruthy();

    const learnerRow = screen.getByText('Sam Learner').closest('.admin-user-row');
    fireEvent.click(within(learnerRow).getByRole('button', { name: /Suspend/ }));
    expect(await screen.findByRole('button', { name: /Restore/ })).toBeTruthy();
    expect(fakeState.users.find(user => user.email === 'sam@example.com').suspended).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));
    expect(await screen.findByText('Nothing needs review')).toBeTruthy();
    expect(fakeState.reports[0].status).toBe('resolved');
  });

  it('removes reported content after the confirmation', async () => {
    const moderator = admin();
    addReport({ targetLabel: 'Content that should go' });
    render(<Reports go={() => {}} admin user={moderator}/>);

    await screen.findByText('Content that should go');
    fireEvent.click(screen.getByRole('button', { name: /Remove content/ }));
    await waitFor(() => expect(fakeState.reports[0].status).toBe('resolved'));
    expect(await screen.findByText('Nothing needs review')).toBeTruthy();
  });
});
