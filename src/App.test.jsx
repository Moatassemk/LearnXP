import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App.jsx';
import { courses } from './data/learningData.js';
import { KEYS, loadProgress, saveProgress } from './services/storage.js';
import { fakeState, signInFake } from './test/fakeApi.js';

const react = courses[0];
const $ = (selector) => document.querySelector(selector);
const type = (element, value) => fireEvent.change(element, { target: { value } });
const goTo = (hash) => act(() => { window.location.hash = hash; });
const waitForHash = () => new Promise(resolve => setTimeout(resolve, 20));

async function register(name = 'Alex Test', email = 'alex@example.com', { instructor = false } = {}) {
  fireEvent.click(await screen.findByRole('button', { name: /Create an account/i }));
  type($('input[autocomplete=name]'), name); type($('input[type=email]'), email);
  const passwords = document.querySelectorAll('input[autocomplete=new-password]'); type(passwords[0], 'secret123'); type(passwords[1], 'secret123');
  if (instructor) { fireEvent.click(screen.getByRole('radio', { name: /Teach/ })); type(screen.getByLabelText(/Instructor access code/), 'TEACH2026'); }
  fireEvent.click($('.auth-submit'));
  await screen.findByRole('navigation', { name: 'Main' }, { timeout: 8000 });
}
const signOut = async () => { fireEvent.click($('.signout-mini')); await waitFor(() => expect($('.auth-page')).toBeTruthy()); };
const nav = (name) => fireEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name: new RegExp(`^${name}`) }));

describe('App', () => {
  beforeEach(() => { window.scrollTo = vi.fn(); });
  afterEach(() => { vi.useRealTimers(); });

  it('shows the sign-in page to visitors and the app after registering', async () => {
    render(<App />);
    expect(await screen.findByRole('heading', { name: /Sign in to LearnXP/i })).toBeTruthy();
    expect($('.app-shell')).toBeNull();
    expect(document.title).toBe('Sign in · LearnXP');          // a fresh visit is a signed-out state too
    await register();
    await waitFor(() => expect(document.title).toBe('Dashboard · LearnXP'), { timeout: 5000 });
    expect($('.app-shell')).toBeTruthy();
    expect($('.role-badge').textContent).toBe('Student');
  }, 20000);

  it('keeps you signed in, on the same page, after a reload', async () => {
    const first = render(<App />); await register();
    nav('Courses'); await screen.findByText(/Web Development/i, {}, { timeout: 5000 });
    first.unmount(); render(<App />);
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeTruthy();
    expect(window.location.hash).toBe('#/courses');
    await waitFor(() => expect(document.title).toBe('Courses · LearnXP'));   // the shell sets it once the session is back
  }, 20000);

  it('handles deep links, and shows a friendly message for bad addresses', async () => {
    render(<App />); await register();
    goTo('#/courses/react'); expect(await screen.findByRole('heading', { name: 'React Fundamentals' }, { timeout: 5000 })).toBeTruthy();
    goTo('#/courses/does-not-exist'); expect(await screen.findByText(/Course not available/i)).toBeTruthy();
    goTo('#/courses/react/lessons/Not%20a%20lesson'); expect(await screen.findByText(/Lesson not found/i)).toBeTruthy();
    goTo('#/totally/unknown'); expect(await screen.findByText(/not found/i)).toBeTruthy();
    goTo('#/courses/react/lessons/Introduction%20to%20React'); expect(await screen.findByRole('heading', { name: 'Introduction to React' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  }, 30000);

  it('learners cannot open instructor pages, even by typing the address', async () => {
    render(<App />); await register();
    expect(screen.queryByRole('button', { name: /^Teach/ })).toBeNull();
    goTo('#/teach'); await waitFor(() => expect(window.location.hash).toMatch(/dashboard|^#?$/), { timeout: 3000 });
    expect(screen.queryByText(/Teach on LearnXP/)).toBeNull();
    goTo('#/teach/new'); await waitFor(() => expect(screen.queryByText(/Course details/)).toBeNull());
  }, 20000);

  it('instructors see the Teach page', async () => {
    render(<App />); await register('Ines Prof', 'ines@example.com', { instructor: true });
    expect(await screen.findByText(/Teach on LearnXP/, {}, { timeout: 5000 })).toBeTruthy();
    expect($('.role-badge').textContent).toBe('Teacher');
  }, 20000);

  it('moderators are labelled Moderator and can open the platform-wide Reports page', async () => {
    signInFake({ id: 'mod@example.com', name: 'Moderator', role: 'admin' });
    render(<App />);
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeTruthy();
    expect($('.role-badge').textContent).toBe('Moderator');
    expect(screen.queryByRole('button', { name: /^Teach/ })).toBeNull();
    nav('Reports');
    expect(await screen.findByRole('heading', { name: 'Platform moderation' })).toBeTruthy();
    expect(await screen.findByText('Accounts')).toBeTruthy();
  }, 20000);

  it('teachers land on their Teach page and are labelled Teacher; students are labelled Student', async () => {
    const t = render(<App />); await register('Ines Prof', 'ines@example.com', { instructor: true });
    expect(await screen.findByText(/Teach on LearnXP/, {}, { timeout: 5000 })).toBeTruthy();
    expect($('.role-badge').textContent).toBe('Teacher');
    await signOut(); t.unmount(); window.location.hash = '';
    render(<App />); await register('Sam Student', 'sam@example.com');
    expect($('.role-badge').textContent).toBe('Student');
  }, 30000);

  it('registering as a teacher with a wrong code is refused', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /Create an account/i }));
    type($('input[autocomplete=name]'), 'Fake Prof'); type($('input[type=email]'), 'fake@example.com');
    const passwords = document.querySelectorAll('input[autocomplete=new-password]'); type(passwords[0], 'secret123'); type(passwords[1], 'secret123');
    fireEvent.click(screen.getByRole('radio', { name: /Teach/ })); type(screen.getByLabelText(/Instructor access code/), 'guess');
    fireEvent.click($('.auth-submit'));
    expect(await screen.findByText(/access code is not valid/i, {}, { timeout: 8000 })).toBeTruthy();
    expect($('.app-shell')).toBeNull();
  }, 20000);

  it('a student cannot promote themselves by editing browser storage', async () => {
    const first = render(<App />); await register();
    goTo('#/settings'); await screen.findByText(/Account type: Learner/, {}, { timeout: 5000 });
    expect(screen.queryByRole('button', { name: /instructor/i })).toBeNull();

    first.unmount();
    localStorage.setItem(KEYS.session, JSON.stringify({ id: 'alex@example.com', name: 'Alex Test', role: 'instructor' }));
    render(<App />);
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeTruthy();
    // The role comes from the account record on the server, so the edited copy changes nothing.
    expect($('.role-badge').textContent).toBe('Student');
    expect(screen.queryByRole('button', { name: /^Teach/ })).toBeNull();
    goTo('#/teach'); await waitFor(() => expect(screen.queryByText(/Teach on LearnXP/)).toBeNull());
  }, 30000);

  it('the browser Back button returns to the previous page', async () => {
    render(<App />); await register();
    nav('Courses'); await waitForHash(); nav('Achievements'); await waitForHash();
    expect(window.location.hash).toBe('#/achievements');
    act(() => { window.history.back(); }); await waitFor(() => expect(window.location.hash).toBe('#/courses'));
    expect(document.title).toBe('Courses · LearnXP');
  }, 20000);

  it('different accounts never see each other’s progress', async () => {
    render(<App />); await register('Alex Test', 'alex@example.com');
    act(() => saveProgress('alex@example.com', { ...loadProgress('alex@example.com'), xp: 750, completedLessons: [`${react.key}: Introduction to React`] }));
    await signOut();
    expect(window.location.hash).toBe('');
    await register('Bea Other', 'bea@example.com');
    expect(loadProgress('bea@example.com').xp).toBe(0);
    expect($('.user-mini-info').textContent).toContain('Level 1');
  }, 30000);

  it('picks up progress changed in another tab', async () => {
    render(<App />); await register();
    await waitFor(() => expect(localStorage.getItem(KEYS.progress('alex@example.com'))).not.toBeNull(), { timeout: 5000 });
    expect($('.user-mini-info').textContent).toContain('Level 1');
    localStorage.setItem(KEYS.progress('alex@example.com'), JSON.stringify({ ...loadProgress('alex@example.com'), xp: 1200 }));
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: KEYS.progress('alex@example.com') })); });
    await waitFor(() => expect($('.user-mini-info').textContent).toContain('Level 3'), { timeout: 5000 });
  }, 20000);

  it('goes back to sign-in as soon as the API reports an expired session', async () => {
    render(<App />); await register();
    expect($('.app-shell')).toBeTruthy();
    fakeState.session = null;                                  // the server no longer knows this session
    act(() => { window.location.hash = '#/leaderboard'; });    // the next page request comes back 401
    expect(await screen.findByText(/Your session has expired/i, {}, { timeout: 5000 })).toBeTruthy();
    expect($('.app-shell')).toBeNull();
    expect(screen.getByRole('heading', { name: /Sign in to LearnXP/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Create an account/i }));   // the notice belongs to signing in
    expect(screen.queryByText(/Your session has expired/i)).toBeNull();
  }, 20000);

  it('re-checks the session when the tab regains focus, so a stale tab cannot keep the signed-in shell', async () => {
    render(<App />); await register();
    goTo('#/leaderboard'); await screen.findByRole('heading', { name: 'Leaderboard' }, { timeout: 5000 });
    act(() => { window.dispatchEvent(new Event('focus')); });   // still signed in: nothing happens
    await act(async () => {});
    expect($('.app-shell')).toBeTruthy();
    expect(document.title).toBe('Leaderboard · LearnXP');

    fakeState.session = null;                                  // the session ended while the tab sat in the background
    act(() => { window.dispatchEvent(new Event('focus')); });
    expect(await screen.findByText(/Your session has expired/i, {}, { timeout: 5000 })).toBeTruthy();
    expect($('.app-shell')).toBeNull();
    expect(document.title).toBe('Sign in · LearnXP');          // not the page the stale tab was showing
    expect(window.location.hash).toBe('#/leaderboard');
  }, 20000);

  it('only claims progress was reset after the API confirms, and reports a failure', async () => {
    signInFake({ id: 'reset@example.com', name: 'Reset Learner', role: 'learner' });
    render(<App />);
    await screen.findByRole('navigation', { name: 'Main' });
    goTo('#/settings');
    const resetButton = await screen.findByRole('button', { name: /Reset progress/i }, { timeout: 5000 });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);

    const fakeFetch = globalThis.fetch;
    globalThis.fetch = (input, options) => ((options?.method || 'GET') === 'DELETE'
      ? Promise.resolve({ ok: false, status: 500, json: async () => ({ error: { message: 'Reset unavailable' } }) })
      : fakeFetch(input, options));
    try {
      fireEvent.click(resetButton);
      expect(await screen.findByText(/could not be reset/i)).toBeTruthy();
      expect(screen.queryByText(/Your progress was reset/i)).toBeNull();
      expect(window.location.hash).toBe('#/settings');     // the learner stays where the failure can be retried
    } finally { globalThis.fetch = fakeFetch; }

    fireEvent.click(resetButton);
    expect(await screen.findByText(/Your progress was reset/i)).toBeTruthy();
    await waitFor(() => expect(window.location.hash).toMatch(/dashboard|^#?$/));
    confirm.mockRestore();
  }, 30000);

  it('signing out returns to the sign-in page', async () => {
    render(<App />); await register();
    await signOut();
    expect(screen.getByRole('heading', { name: /Sign in to LearnXP/i })).toBeTruthy();
    await waitFor(() => expect(document.title).toBe('Sign in · LearnXP'));   // the dashboard title does not outlive the session
  }, 20000);

  it('warns when the browser cannot save progress', async () => {
    render(<App />); await register();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    goTo('#/courses/react/lessons/Introduction%20to%20React');
    fireEvent.click(await screen.findByRole('button', { name: /Complete lesson/ }, { timeout: 5000 }));
    expect(await screen.findByText(/Couldn’t save your progress/)).toBeTruthy();
  }, 30000);

  it('lets a teacher open the studio and create a course', async () => {
    render(<App />); await register('Ines Prof', 'ines@example.com', { instructor: true });
    fireEvent.click(await screen.findByRole('button', { name: /New course/i }, { timeout: 5000 }));
    expect(await screen.findByText(/NEW COURSE/, {}, { timeout: 5000 })).toBeTruthy();
    type(await screen.findByLabelText('Title'), 'Accessible Design');
    fireEvent.click(screen.getByRole('button', { name: /Save draft/ }));
    await waitFor(() => expect(document.querySelector('.studio-save-state').textContent).toMatch(/Saved|Unsaved/i), { timeout: 8000 });

    fireEvent.click(screen.getByRole('button', { name: /Back to Teach/i }));
    expect(await screen.findByText('Accessible Design', {}, { timeout: 5000 })).toBeTruthy();
  }, 30000);
});
