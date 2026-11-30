// The single door to the LearnXP API. Same-origin requests carry the httpOnly session cookie.
const BASE = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || '/api';

// A 401 on a signed-in endpoint means the session is gone (expired cookie, server restart, sign-out elsewhere).
// Signing in and checking for a session are the exceptions: there a 401 is an answer, not an expiry.
const isSignInAnswer = (path, method) => path === '/auth/login' || path === '/auth/register' || (path === '/auth/me' && method === 'GET');
const expiredHandlers = new Set();

/** Subscribe to "the API no longer recognises this session". Returns an unsubscribe function. */
export function onSessionExpired(handler) {
  expiredHandlers.add(handler);
  return () => expiredHandlers.delete(handler);
}

export class ApiError extends Error {
  constructor(status, payload) {
    const body = payload?.error || {};
    super(body.message || (status === 0 ? 'Can’t reach the LearnXP server. Is it running?' : 'Something went wrong. Please try again.'));
    this.name = 'ApiError';
    this.status = status;
    this.code = body.code || 'ERROR';
    this.fields = Array.isArray(body.fields) ? body.fields : [];
    this.payload = payload || null;
  }

  fieldMessage(path) {
    return this.fields.find(field => field.path === path)?.message || null;
  }
}

export async function api(path, { method = 'GET', body, signal } = {}) {
  let response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      credentials: 'include',
      signal,
      // The API records activity days in the learner's own timezone, so every request carries the browser's offset.
      headers: {
        'X-Timezone-Offset': String(new Date().getTimezoneOffset()),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError(0, { error: { code: 'NETWORK', message: 'Can’t reach the LearnXP server. Is the API running on port 4000?' } });
  }

  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && !isSignInAnswer(path.split('?')[0], method)) {
      for (const handler of expiredHandlers) handler();
    }
    throw new ApiError(response.status, data);
  }
  return data;
}

export const apiConfigured = Boolean(BASE);
