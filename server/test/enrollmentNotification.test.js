import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Keep the real notification writer but let a single call fail, which is the case that used to lose the announcement.
vi.mock('../src/lib/notifications.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, notify: vi.fn(actual.notify) };
});

import { resetDatabase, setupDatabase, signedIn, teardownDatabase } from './helpers.js';
import { notify } from '../src/lib/notifications.js';
import { Enrollment } from '../src/models/Enrollment.js';
import { Notification } from '../src/models/Notification.js';

const realNotify = notify.getMockImplementation();

beforeAll(setupDatabase);
beforeEach(async () => {
  await resetDatabase();
  notify.mockImplementation(realNotify);
});
afterAll(teardownDatabase);

describe('enrollment notification', () => {
  it('does not fail the enroll and announces it on the next try', async () => {
    const { client, user } = await signedIn('learner');
    // Registration announces itself too, so only the enrollment notification is made to fail.
    let failEnrollment = true;
    notify.mockImplementation(async (target, payload) => {
      if (payload.type === 'enrollment' && failEnrollment) {
        failEnrollment = false;
        throw new Error('Notification store is down.');
      }
      return realNotify(target, payload);
    });

    const first = await client.post('/api/courses/react/enroll');
    expect(first.status).toBe(201);
    expect(await Enrollment.countDocuments({ user: user.id, courseId: 'react' })).toBe(1);
    expect(await Notification.countDocuments({ user: user.id, type: 'enrollment' })).toBe(0);

    // The record already exists, but the learner was never told: the repeat enroll repairs that.
    const retry = await client.post('/api/courses/react/enroll');
    expect(retry.status).toBe(200);
    expect(retry.body.enrollment).toEqual(first.body.enrollment);
    expect(await Notification.countDocuments({ user: user.id, type: 'enrollment' })).toBe(1);

    // Once announced, further repeats stay quiet.
    expect((await client.post('/api/courses/react/enroll')).status).toBe(200);
    expect(await Notification.countDocuments({ user: user.id, type: 'enrollment' })).toBe(1);
  });
});
