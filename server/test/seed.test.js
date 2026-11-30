import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDatabase, setupDatabase, teardownDatabase } from './helpers.js';
import { ensureAdmin, upsertUser } from '../src/seed.js';
import { User } from '../src/models/User.js';
import { hashPassword, verifyPassword } from '../src/lib/password.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

describe('admin seeding', () => {
  it('refuses to promote an existing learner or teacher', async () => {
    const learner = await User.create({
      name: 'Existing Learner', email: 'existing@example.com', passwordHash: await hashPassword('secret123'), role: 'learner',
    });
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      await expect(ensureAdmin({ email: ' Existing@Example.com ', password: 'admin-secret-123' }))
        .rejects.toThrow(/Refusing to promote existing learner/);
      expect((await User.findById(learner._id)).role).toBe('learner');
      expect(log.mock.calls.flat().join(' ')).not.toContain('admin-secret-123');
    } finally { log.mockRestore(); }
  });

  it('creates a new moderator and logs only the email', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const admin = await ensureAdmin({ email: ' MOD@Example.com ', password: 'admin-secret-123', name: 'Mod' });
      expect(admin.role).toBe('admin');
      expect(admin.email).toBe('mod@example.com');
      expect(admin.emailVerified).toBe(true);
      expect(log.mock.calls.flat().join(' ')).toContain('mod@example.com');
      expect(log.mock.calls.flat().join(' ')).not.toContain('admin-secret-123');
    } finally { log.mockRestore(); }
  });

  it('leaves an existing demo account untouched', async () => {
    const existing = await User.create({
      name: 'Custom Learner', email: 'learner@learnxp.dev', passwordHash: await hashPassword('original-secret'), role: 'instructor', emailVerified: true,
    });
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const returned = await upsertUser({ name: 'Sam Learner', email: 'learner@learnxp.dev', password: 'Learn1234' }, 'learner');
      expect(String(returned._id)).toBe(String(existing._id));
      const stored = await User.findById(existing._id).select('+passwordHash');
      expect(stored.name).toBe('Custom Learner');
      expect(stored.role).toBe('instructor');
      expect(stored.emailVerified).toBe(true);
      expect(await verifyPassword('original-secret', stored.passwordHash)).toBe(true);
      expect(await verifyPassword('Learn1234', stored.passwordHash)).toBe(false);
      expect(log.mock.calls.flat().join(' ')).toContain('Kept existing instructor: learner@learnxp.dev');
      expect(log.mock.calls.flat().join(' ')).not.toContain('Learn1234');
    } finally { log.mockRestore(); }
  });

  it('accepts an existing moderator without changing its password', async () => {
    const existing = await User.create({
      name: 'Existing Mod', email: 'mod@example.com', passwordHash: await hashPassword('original-secret'), role: 'admin',
    });
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const admin = await ensureAdmin({ email: 'mod@example.com', password: 'replacement-secret' });
      expect(String(admin._id)).toBe(String(existing._id));
      const stored = await User.findById(existing._id).select('+passwordHash');
      expect(await verifyPassword('original-secret', stored.passwordHash)).toBe(true);
      expect(await verifyPassword('replacement-secret', stored.passwordHash)).toBe(false);
    } finally { log.mockRestore(); }
  });
});
