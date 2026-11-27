// The ONLY module that talks to localStorage. Every other file goes through these functions, so moving LearnXP to a real
// backend (Supabase, Firebase, your own API) means re-implementing this file – nothing else has to change.
import { normalizeProgress } from '../state/progressShape.js';
import { normalizeSettings } from '../state/settings.js';

export const KEYS = {
  session: 'learnxp-session',
  progress: (userId) => `learnxp-progress:${userId}`,
  settings: (userId) => `learnxp-settings:${userId}`,
};

export function readJSON(key, fallback = null) {
  try { const raw = localStorage.getItem(key); return raw == null ? fallback : JSON.parse(raw); } catch { return fallback; }
}

// Returns false (instead of throwing) when storage is full or blocked, e.g. in private mode.
export function writeJSON(key, value) {
  try { const text = JSON.stringify(value); if (localStorage.getItem(key) !== text) localStorage.setItem(key, text); return true; } catch { return false; }
}

export function removeKey(key) { try { localStorage.removeItem(key); } catch { /* storage unavailable */ } }

// ---- session (the signed-in account) ----
export function getSession() {
  const user = readJSON(KEYS.session, null);
  return user && typeof user.id === 'string' && typeof user.name === 'string' ? { ...user, role: user.role === 'instructor' ? 'instructor' : 'learner' } : null;
}
export const saveSession = (user) => writeJSON(KEYS.session, user);
export const clearSession = () => removeKey(KEYS.session);

// ---- per-account data ----
export const loadProgress = (userId) => normalizeProgress(readJSON(KEYS.progress(userId)));
export const saveProgress = (userId, progress) => writeJSON(KEYS.progress(userId), progress);
export const loadSettings = (userId) => normalizeSettings(readJSON(KEYS.settings(userId)));
export const saveSettings = (userId, settings) => writeJSON(KEYS.settings(userId), settings);

// ---- change notifications from OTHER tabs (the browser only fires `storage` for other tabs) ----
export function subscribeToStorage(handler) {
  const listener = (event) => handler(event.key);
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}

// ---- short-lived state that should survive a refresh but not a browser restart (e.g. a quiz in progress) ----
export function readSession(key, fallback = null) { try { const raw = sessionStorage.getItem(key); return raw == null ? fallback : JSON.parse(raw); } catch { return fallback; } }
export function writeSession(key, value) { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ } }
export function removeSession(key) { try { sessionStorage.removeItem(key); } catch { /* ignore */ } }
