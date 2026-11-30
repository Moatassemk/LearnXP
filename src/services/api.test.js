import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, onSessionExpired } from './api.js';

const respond = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const originalFetch = globalThis.fetch;

afterEach(() => { globalThis.fetch = originalFetch; });

describe('learner timezone', () => {
  it('sends the browser’s UTC offset so activity days use the local calendar', async () => {
    let headers;
    globalThis.fetch = async (_url, options) => { headers = options.headers; return respond(200, {}); };
    await api('/me/progress');
    expect(headers['X-Timezone-Offset']).toBe(String(new Date().getTimezoneOffset()));
  });
});

describe('session expiry', () => {
  it('tells the app when a signed-in request comes back 401', async () => {
    globalThis.fetch = async () => respond(401, { error: { code: 'UNAUTHORIZED', message: 'Please sign in again.' } });
    const seen = vi.fn();
    const stop = onSessionExpired(seen);

    await expect(api('/me/progress')).rejects.toBeInstanceOf(ApiError);
    expect(seen).toHaveBeenCalledTimes(1);
    await expect(api('/leaderboard')).rejects.toBeInstanceOf(ApiError);
    expect(seen).toHaveBeenCalledTimes(2);

    stop();
    await expect(api('/me/progress')).rejects.toBeInstanceOf(ApiError);
    expect(seen).toHaveBeenCalledTimes(2);                       // unsubscribed
  });

  it('does not mistake a refused sign-in or a session check for an expiry', async () => {
    globalThis.fetch = async () => respond(401, { error: { code: 'UNAUTHORIZED', message: 'Email or password is incorrect.' } });
    const seen = vi.fn();
    const stop = onSessionExpired(seen);

    await expect(api('/auth/login', { method: 'POST' })).rejects.toBeInstanceOf(ApiError);
    await expect(api('/auth/me')).rejects.toBeInstanceOf(ApiError);
    expect(seen).not.toHaveBeenCalled();

    stop();
  });
});
