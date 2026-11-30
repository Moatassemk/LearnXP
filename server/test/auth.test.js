import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { agent, learner, resetDatabase, setupDatabase, signedIn, teacher, teardownDatabase } from './helpers.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

describe('registration', () => {
  it('creates an account, signs the user in and never returns the password', async () => {
    const client = agent();
    const response = await client.post('/api/auth/register').send(learner);
    expect(response.status).toBe(201);
    expect(response.body.user).toMatchObject({ email: learner.email, role: 'learner' });
    expect(JSON.stringify(response.body)).not.toContain(learner.password);
    expect(response.headers['set-cookie']?.[0]).toMatch(/learnxp_session=.*HttpOnly/i);

    const me = await client.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(learner.email);
  });

  it('normalises the email and refuses duplicates', async () => {
    const client = agent();
    await client.post('/api/auth/register').send(learner);
    const duplicate = await agent().post('/api/auth/register').send({ ...learner, email: '  SAM@Example.COM ' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.message).toMatch(/already exists/i);
  });

  it('returns field-level errors for bad input', async () => {
    const response = await agent().post('/api/auth/register').send({ name: 'A', email: 'nope', password: '123', confirmPassword: '321' });
    expect(response.status).toBe(400);
    const fields = response.body.error.fields.map(field => field.path);
    expect(fields).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  it('requires the instructor code for teacher accounts', async () => {
    const bad = await agent().post('/api/auth/register').send({ ...teacher, instructorCode: 'nope' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.fields[0].path).toBe('instructorCode');

    const missing = await agent().post('/api/auth/register').send({ ...teacher, instructorCode: undefined });
    expect(missing.status).toBe(400);

    const good = await agent().post('/api/auth/register').send({ ...teacher, instructorCode: ' teach2026 ' });
    expect(good.status).toBe(201);
    expect(good.body.user.role).toBe('instructor');
  });
});

describe('sign in', () => {
  it('accepts the right password and rejects everything else with one message', async () => {
    await agent().post('/api/auth/register').send(learner);
    const wrongPassword = await agent().post('/api/auth/login').send({ email: learner.email, password: 'nope-nope' });
    const unknownEmail = await agent().post('/api/auth/login').send({ email: 'ghost@example.com', password: learner.password });
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error.message).toBe(unknownEmail.body.error.message);

    const ok = await agent().post('/api/auth/login').send({ email: learner.email.toUpperCase(), password: learner.password });
    expect(ok.status).toBe(200);
    expect(ok.headers['set-cookie']?.[0]).toContain('learnxp_session=');
  });

  it('locks the account after repeated failures, even for the right password', async () => {
    await agent().post('/api/auth/register').send(learner);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await agent().post('/api/auth/login').send({ email: learner.email, password: `wrong-${attempt}` });
    }
    const locked = await agent().post('/api/auth/login').send({ email: learner.email, password: learner.password });
    expect(locked.status).toBe(429);
    expect(locked.body.error.message).toMatch(/Too many attempts/i);
  });
});

describe('session', () => {
  it('requires a session for private data and forgets it on sign-out', async () => {
    expect((await agent().get('/api/auth/me')).status).toBe(401);
    expect((await agent().get('/api/courses')).status).toBe(401);

    const { client } = await signedIn();
    expect((await client.get('/api/auth/me')).status).toBe(200);

    const out = await client.post('/api/auth/logout');
    expect(out.status).toBe(204);
    expect((await client.get('/api/auth/me')).status).toBe(401);
  });

  it('rejects a forged cookie', async () => {
    const response = await agent().get('/api/auth/me').set('Cookie', 'learnxp_session=not.a.real.token');
    expect(response.status).toBe(401);
  });

  it('stores extra quiz time with the account', async () => {
    const { client } = await signedIn('learner');
    expect((await client.get('/api/auth/me')).body.user.extraTimePercent).toBe(0);

    const updated = await client.patch('/api/auth/me/preferences').send({ extraTimePercent: 50 });
    expect(updated.status).toBe(200);
    expect(updated.body.user.extraTimePercent).toBe(50);
    expect((await client.get('/api/auth/me')).body.user.extraTimePercent).toBe(50);
    expect((await client.patch('/api/auth/me/preferences').send({ extraTimePercent: 15 })).status).toBe(400);
  });

  it('lets a user rename themselves, and keeps the role server-side', async () => {
    const { client } = await signedIn('teacher');
    const renamed = await client.patch('/api/auth/me').send({ name: 'Dana Professor', role: 'learner' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.user.name).toBe('Dana Professor');
    expect(renamed.body.user.role).toBe('instructor');
  });

  it('changes a password, revokes the old session and signs in with the new one', async () => {
    const { client } = await signedIn('learner');
    const changed = await client.patch('/api/auth/me/password').send({ currentPassword: 'secret123', newPassword: 'new-secret-456' });
    expect(changed.status).toBe(204);
    expect((await client.get('/api/auth/me')).status).toBe(401);
    expect((await agent().post('/api/auth/login').send({ email: learner.email, password: learner.password })).status).toBe(401);
    expect((await agent().post('/api/auth/login').send({ email: learner.email, password: 'new-secret-456' })).status).toBe(200);
  });

  it('refuses a wrong current password and keeps the old one working', async () => {
    const { client } = await signedIn('learner');
    const wrong = await client.patch('/api/auth/me/password').send({ currentPassword: 'not-it', newPassword: 'new-secret-456' });
    expect(wrong.status).toBe(400);
    expect((await client.get('/api/auth/me')).status).toBe(200);
    expect((await agent().post('/api/auth/login').send({ email: learner.email, password: learner.password })).status).toBe(200);
  });

  it('deletes an account after confirming the password, then rejects the session', async () => {
    const { client } = await signedIn('learner');
    expect((await client.delete('/api/auth/me').send({ password: 'wrong-password' })).status).toBe(400);
    expect((await client.get('/api/auth/me')).status).toBe(200);
    expect((await client.delete('/api/auth/me').send({ password: learner.password })).status).toBe(204);
    expect((await client.get('/api/auth/me')).status).toBe(401);
    expect((await agent().post('/api/auth/login').send({ email: learner.email, password: learner.password })).status).toBe(401);
  });

  it('blocks requests from a foreign origin', async () => {
    const response = await agent().post('/api/auth/login').set('Origin', 'https://evil.example').send(learner);
    expect(response.status).toBe(403);
  });
});
