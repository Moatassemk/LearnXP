import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { agent, learner, resetDatabase, setupDatabase, signedIn, teardownDatabase } from './helpers.js';
import { Notification } from '../src/models/Notification.js';
import { ActionToken } from '../src/models/ActionToken.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

async function tokenFrom(type, userId) {
  const notification = await Notification.findOne({ user: userId, type }).sort({ createdAt: -1 });
  if (!notification) throw new Error(`No ${type} notification`);
  return notification.link.split('/').pop();
}

describe('account recovery', () => {
  it('emails a one-time reset link, changes the password and revokes old sessions', async () => {
    const { client, user } = await signedIn('learner');
    const forgot = await client.post('/api/auth/forgot-password').send({ email: learner.email });
    expect(forgot.status).toBe(202);
    const token = await tokenFrom('password-reset', user.id);
    const reset = await agent().post('/api/auth/reset-password').send({ token, password: 'brand-new-123' });
    expect(reset.status).toBe(204);
    expect((await client.get('/api/auth/me')).status).toBe(401);
    expect((await agent().post('/api/auth/login').send({ email: learner.email, password: learner.password })).status).toBe(401);
    expect((await agent().post('/api/auth/login').send({ email: learner.email, password: 'brand-new-123' })).status).toBe(200);
    expect(await ActionToken.countDocuments({ purpose: 'password-reset' })).toBe(1);
  });

  it('does not reveal whether an email is registered and expires used links', async () => {
    const known = await signedIn('learner');
    const knownReply = await agent().post('/api/auth/forgot-password').send({ email: learner.email });
    const unknownReply = await agent().post('/api/auth/forgot-password').send({ email: 'nobody@example.com' });
    expect(knownReply.status).toBe(202);
    expect(unknownReply.status).toBe(202);
    expect(unknownReply.body.message).toBe(knownReply.body.message);

    const token = await tokenFrom('password-reset', known.user.id);
    expect((await agent().post('/api/auth/reset-password').send({ token, password: 'first-new-123' })).status).toBe(204);
    expect((await agent().post('/api/auth/reset-password').send({ token, password: 'second-new-123' })).status).toBe(400);
  });

  it('verifies an email once and exposes the verified flag', async () => {
    const { client, user } = await signedIn('learner');
    expect((await client.get('/api/auth/me')).body.user.emailVerified).toBe(false);
    const token = await tokenFrom('email-verify', user.id);
    const verified = await agent().post('/api/auth/verify-email').send({ token });
    expect(verified.status).toBe(200);
    expect((await client.get('/api/auth/me')).body.user.emailVerified).toBe(true);
    expect((await agent().post('/api/auth/verify-email').send({ token })).status).toBe(400);
  });
});
