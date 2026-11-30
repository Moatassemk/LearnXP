import { describe, expect, it } from 'vitest';
import { fetchSession, registerAccount, signIn, signOutRequest, toSessionUser, updateProfile, validateRegistration } from './auth.js';
import { fakeState } from '../test/fakeApi.js';

const good = { name: 'Alex Test', email: 'Alex@Example.com', password: 'secret123', confirmPassword: 'secret123' };

describe('registration rules', () => {
  it.each([
    [{ name: 'A' }, /name/i],
    [{ email: 'nope' }, /email/i],
    [{ email: 'a b@c.com' }, /email/i],
    [{ password: '1234567', confirmPassword: '1234567' }, /at least 8/],
    [{ password: 'x'.repeat(200), confirmPassword: 'x'.repeat(200) }, /at most/],
    [{ confirmPassword: 'different' }, /do not match/],
  ])('rejects %j without calling the server', async (patch, message) => {
    expect(validateRegistration({ ...good, ...patch })).toMatch(message);
    expect((await registerAccount({ ...good, ...patch })).error).toMatch(message);
    expect(fakeState.users).toHaveLength(0);
  });

  it('accepts a valid account and normalises the email', async () => {
    const { user, error } = await registerAccount(good);
    expect(error).toBeUndefined();
    expect(user).toEqual({ id: 'alex@example.com', name: 'Alex Test', email: 'alex@example.com', role: 'learner', extraTimePercent: 0, weeklyGoalLessons: 0, weeklyGoalXp: 0, emailVerified: false, premium: false, premiumUntil: null });
    expect(fakeState.users[0].email).toBe('alex@example.com');
  });

  it('refuses a second account with the same email, in any case', async () => {
    await registerAccount(good);
    expect((await registerAccount({ ...good, email: '  ALEX@example.COM ' })).error).toMatch(/already exists/i);
    expect(fakeState.users).toHaveLength(1);
  });

  it('requires the instructor access code for teacher accounts', async () => {
    const bad = await registerAccount({ ...good, role: 'instructor', instructorCode: 'nope' });
    expect(bad.error).toMatch(/access code/i);
    expect(fakeState.users).toHaveLength(0);

    const ok = await registerAccount({ ...good, role: 'instructor', instructorCode: ' teach2026 ' });
    expect(ok.user.role).toBe('instructor');
  });

  it('only sends the documented fields to the server', async () => {
    await registerAccount({ ...good, role: 'admin' });
    expect(fakeState.users[0].role).toBe('learner');
  });
});

describe('sessions', () => {
  it('signs in with the right password and reports the session', async () => {
    await registerAccount(good);
    await signOutRequest();
    expect(await fetchSession()).toBeNull();

    const { user } = await signIn({ email: 'ALEX@example.com', password: 'secret123' });
    expect(user.name).toBe('Alex Test');
    expect(await fetchSession()).toMatchObject({ id: 'alex@example.com', role: 'learner' });
  });

  it('gives the same message for a wrong password and an unknown email', async () => {
    await registerAccount(good);
    await signOutRequest();
    const wrong = await signIn({ email: good.email, password: 'wrong-password' });
    const unknown = await signIn({ email: 'nobody@example.com', password: 'secret123' });
    expect(wrong.error).toBe(unknown.error);
    expect(wrong.error).toMatch(/incorrect/i);
  });

  it('requires both fields before asking the server', async () => {
    const { error } = await signIn({ email: '', password: '' });
    expect(error).toMatch(/enter your email/i);
  });

  it('keeps moderator and recovery metadata from the server on the session', () => {
    expect(toSessionUser({
      id: 'mod@example.com', name: 'Mod', email: 'mod@example.com', role: 'admin',
      emailVerified: true, premium: true, premiumUntil: '2030-01-01T00:00:00.000Z',
    })).toMatchObject({
      role: 'admin', emailVerified: true, premium: true, premiumUntil: '2030-01-01T00:00:00.000Z',
    });
  });

  it('renames the account on the server', async () => {
    await registerAccount(good);
    const user = await updateProfile('Alex Johnson');
    expect(user.name).toBe('Alex Johnson');
    expect(fakeState.users[0].name).toBe('Alex Johnson');
  });

  it('fails softly when the API cannot be reached', async () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = async () => { throw new TypeError('Network down'); };
    try {
      expect((await registerAccount({ ...good, email: 'offline@example.com' })).error).toMatch(/can’t reach|something went wrong/i);
    } finally { globalThis.fetch = realFetch; }
  });
});
