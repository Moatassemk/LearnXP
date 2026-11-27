// Accounts live on the server now. This module keeps the UI's simple { user } / { error } contract.
import { api, ApiError } from './api.js';

export const LIMITS = { name: 60, email: 200, passwordMin: 8, passwordMax: 128 };
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const normalizeEmail = (email) => String(email || '').trim().toLowerCase();
export const toSessionUser = (user) => ({ id: user.id, name: user.name, email: user.email, role: user.role === 'instructor' ? 'instructor' : 'learner' });

// Fast, local feedback. The server repeats these rules (and owns the ones that need the database).
export function validateRegistration({ name, email, password, confirmPassword }) {
  if (String(name || '').trim().length < 2) return 'Please enter your name (at least 2 characters).';
  if (!EMAIL_PATTERN.test(normalizeEmail(email))) return 'Please enter a valid email address.';
  if (!password || password.length < LIMITS.passwordMin) return `Use a password with at least ${LIMITS.passwordMin} characters.`;
  if (password.length > LIMITS.passwordMax) return `Use a password of at most ${LIMITS.passwordMax} characters.`;
  if (password !== confirmPassword) return 'The passwords do not match.';
  return null;
}

const friendly = (error) => {
  if (error instanceof ApiError) return error.fields[0]?.message || error.message;
  return 'Something went wrong. Please try again.';
};

export async function registerAccount({ name, email, password, confirmPassword, role, instructorCode }) {
  const problem = validateRegistration({ name, email, password, confirmPassword });
  if (problem) return { error: problem };
  try {
    const { user } = await api('/auth/register', {
      method: 'POST',
      body: { name, email, password, confirmPassword, role: role === 'instructor' ? 'instructor' : 'learner', instructorCode },
    });
    return { user: toSessionUser(user) };
  } catch (error) {
    return { error: friendly(error) };
  }
}

export async function signIn({ email, password }) {
  if (!normalizeEmail(email) || !password) return { error: 'Please enter your email and password.' };
  try {
    const { user } = await api('/auth/login', { method: 'POST', body: { email, password } });
    return { user: toSessionUser(user) };
  } catch (error) {
    return { error: friendly(error) };
  }
}

// Returns the signed-in account, or null when there is no valid session.
export async function fetchSession() {
  try {
    const { user } = await api('/auth/me');
    return toSessionUser(user);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export const signOutRequest = () => api('/auth/logout', { method: 'POST' }).catch(() => null);

export async function updateProfile(name) {
  const { user } = await api('/auth/me', { method: 'PATCH', body: { name } });
  return toSessionUser(user);
}
