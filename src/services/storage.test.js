import { describe, expect, it, vi } from 'vitest';
import { KEYS, getSession, loadProgress, loadSettings, readJSON, saveProgress, subscribeToStorage, writeJSON, readSession, writeSession } from './storage.js';

describe('storage never throws', () => {
  it('returns the fallback for missing or corrupted values', () => {
    expect(readJSON('nope', 7)).toBe(7);
    localStorage.setItem('bad', '{oops'); expect(readJSON('bad', 'fb')).toBe('fb');
  });
  it('writeJSON returns false when the browser refuses (full or private mode)', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    expect(writeJSON('k', { a: 1 })).toBe(false);
    expect(saveProgress('u', { xp: 1 })).toBe(false);
  });
  it('survives storage that throws even on read', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(readJSON('k', 'fb')).toBe('fb'); expect(getSession()).toBeNull(); expect(loadProgress('u').xp).toBe(0);
  });
  it('skips the write when nothing changed (so other tabs are not woken up)', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem');
    writeJSON('k', { a: 1 }); writeJSON('k', { a: 1 }); writeJSON('k', { a: 2 });
    expect(spy).toHaveBeenCalledTimes(2);
  });
});

describe('sessions and per-account data', () => {
  it('rejects an invalid session and defaults the role to learner', () => {
    localStorage.setItem(KEYS.session, JSON.stringify({ id: 5 })); expect(getSession()).toBeNull();
    localStorage.setItem(KEYS.session, JSON.stringify({ id: 'a', name: 'A', role: 'superuser' })); expect(getSession().role).toBe('learner');
    localStorage.setItem(KEYS.session, JSON.stringify({ id: 'a', name: 'A', role: 'instructor' })); expect(getSession().role).toBe('instructor');
  });
  it('keeps each account\'s progress and settings separate', () => {
    saveProgress('a', { ...loadProgress('a'), xp: 100 }); saveProgress('b', { ...loadProgress('b'), xp: 5 });
    expect(loadProgress('a').xp).toBe(100); expect(loadProgress('b').xp).toBe(5); expect(loadProgress('c').xp).toBe(0);
  });
  it('repairs damaged saved progress and settings instead of crashing', () => {
    localStorage.setItem(KEYS.progress('a'), JSON.stringify({ xp: 'lots', completedLessons: 'x', notes: [] }));
    expect(loadProgress('a')).toMatchObject({ xp: 0, completedLessons: [], notes: {} });
    localStorage.setItem(KEYS.settings('a'), '"junk"'); expect(loadSettings('a')).toMatchObject({ darkMode: false });
  });
  it('quiz-in-progress state uses sessionStorage and tolerates failures', () => {
    writeSession('q', { i: 2 }); expect(readSession('q')).toEqual({ i: 2 });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('x'); });
    expect(() => writeSession('q', { i: 3 })).not.toThrow();
  });
});

describe('cross-tab notifications', () => {
  it('forwards storage events and can unsubscribe', () => {
    const seen = []; const off = subscribeToStorage(key => seen.push(key));
    window.dispatchEvent(new StorageEvent('storage', { key: 'learnxp-session' }));
    off(); window.dispatchEvent(new StorageEvent('storage', { key: 'again' }));
    expect(seen).toEqual(['learnxp-session']);
  });
});
