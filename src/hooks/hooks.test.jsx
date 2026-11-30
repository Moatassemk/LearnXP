import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToasts } from './useToasts.js';
import { useProgress } from './useProgress.js';
import { courses } from '../data/learningData.js';
import { KEYS } from '../services/storage.js';
import { fakeState, signInFake } from '../test/fakeApi.js';

describe('useToasts', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('removes a toast after its duration', () => {
    const { result } = renderHook(() => useToasts());
    act(() => result.current.push({ kind: 'info', text: 'hi', duration: 1000 }));
    expect(result.current.toasts).toHaveLength(1);
    act(() => { vi.advanceTimersByTime(1001); }); expect(result.current.toasts).toHaveLength(0);
  });
  it('shows at most three at a time, dropping the oldest', () => {
    const { result } = renderHook(() => useToasts());
    act(() => { ['a', 'b', 'c', 'd'].forEach(text => result.current.push({ kind: 'xp', text })); });
    expect(result.current.toasts.map(t => t.text)).toEqual(['b', 'c', 'd']);
  });
  it('never lets happy messages push out a warning (regression: the "cannot save" warning was lost)', () => {
    const { result } = renderHook(() => useToasts());
    act(() => { result.current.push({ kind: 'error', text: 'warning' }); ['a', 'b', 'c', 'd'].forEach(text => result.current.push({ kind: 'xp', text })); });
    expect(result.current.toasts.map(t => t.text)).toEqual(['warning', 'c', 'd']);
  });
  it('can be dismissed by hand', () => {
    const { result } = renderHook(() => useToasts());
    act(() => result.current.push({ kind: 'info', text: 'x' }));
    act(() => result.current.dismiss(result.current.toasts[0].id)); expect(result.current.toasts).toEqual([]);
  });
});

describe('useProgress', () => {
  const react = courses[0];
  const setup = (userId = 'u1') => {
    signInFake({ id: userId, name: 'Learner', role: 'learner' });
    const onEvents = vi.fn(); const onSaveError = vi.fn();
    const hook = renderHook(() => useProgress(userId, { courses, onEvents, onSaveError }));
    return { ...hook, onEvents, onSaveError };
  };

  it('takes lesson XP from the API and announces it', async () => {
    const { result, onEvents } = setup();
    await act(async () => { await result.current.actions.completeLesson(react, react.lessonTitles[0]); });
    expect(result.current.progress.xp).toBe(50);
    expect(onEvents.mock.calls.flatMap(call => call[0]).some(event => event.type === 'xp' && event.amount === 50)).toBe(true);

    await act(async () => { await result.current.actions.completeLesson(react, react.lessonTitles[0]); });
    expect(result.current.progress.xp).toBe(50);                        // the API pays once per lesson
  });

  it('does not announce anything when progress is loaded, imported or changed by another tab', async () => {
    const { result, onEvents } = setup();
    await waitFor(() => expect(result.current.actions).toBeTruthy());
    act(() => result.current.actions.importProgress({ xp: 2000, notes: { n: 'hi' } }));
    expect(result.current.progress.xp).toBe(0);                           // a file cannot bring XP with it
    expect(result.current.progress.notes).toEqual({ n: 'hi' }); expect(onEvents).not.toHaveBeenCalled();
    localStorage.setItem(KEYS.progress('u1'), JSON.stringify({ xp: 4000 }));
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: KEYS.progress('u1') })); });
    expect(result.current.progress.xp).toBe(4000); expect(onEvents).not.toHaveBeenCalled();
  });

  it('ignores storage events for other accounts', () => {
    const { result } = setup('u1');
    localStorage.setItem(KEYS.progress('u2'), JSON.stringify({ xp: 999 }));
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: KEYS.progress('u2') })); });
    expect(result.current.progress.xp).toBe(0);
  });

  it('warns when saving fails, once per outage, and again after a recovery', () => {
    const { result, onSaveError } = setup();
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    act(() => result.current.actions.setNote('k', 'one')); act(() => result.current.actions.setNote('k', 'two'));
    expect(onSaveError).toHaveBeenCalledTimes(1);                         // two failed saves, one warning
    spy.mockRestore();
    act(() => result.current.actions.setNote('k', 'three'));              // saved fine again
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    act(() => result.current.actions.setNote('k', 'four'));
    expect(onSaveError).toHaveBeenCalledTimes(2);
  });

  it('only reports a reset once the API has cleared the account', async () => {
    const { result } = setup('reset-me');
    const fakeFetch = globalThis.fetch;
    globalThis.fetch = (input, options) => ((options?.method || 'GET') === 'DELETE'
      ? Promise.resolve({ ok: false, status: 500, json: async () => ({ error: { message: 'Reset unavailable' } }) })
      : fakeFetch(input, options));
    try {
      let failed;
      await act(async () => { failed = await result.current.actions.reset(); });
      expect(failed).toBe(false);
    } finally { globalThis.fetch = fakeFetch; }

    let cleared;
    await act(async () => { cleared = await result.current.actions.reset(); });
    expect(cleared).toBe(true);
  });

  it('saves a planner target immediately instead of waiting for the debounce', async () => {
    const { result } = setup('planner');
    await act(async () => { result.current.actions.setTarget(react.key, '2026-12-15'); });
    await waitFor(() => expect(fakeState.progress.get('planner').targets).toEqual({ [react.key]: '2026-12-15' }), { timeout: 300 });
    expect(result.current.progress.targets[react.key]).toBe('2026-12-15');
  });

  it('keeps progress for each account separate', async () => {
    const a = setup('a'); const b = setup('b');
    signInFake({ id: 'a', name: 'Learner', role: 'learner' });       // act as the first learner
    await act(async () => { await a.result.current.actions.completeLesson(react, react.lessonTitles[0]); });
    expect(a.result.current.progress.xp).toBe(50); expect(b.result.current.progress.xp).toBe(0);
  });
});
