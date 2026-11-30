import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectDatabase, disconnectDatabase } from '../src/db.js';
import { hashPassword, verifyPassword } from '../src/lib/password.js';
import { Course } from '../src/models/Course.js';
import { Progress } from '../src/models/Progress.js';
import { User } from '../src/models/User.js';

// The root Vitest run starts in the project root; `npm run test:api` starts in `server`. Resolve both without relying on
// `import.meta.url`, which Vite rewrites to an http URL in jsdom runs.
const cwd = process.cwd();
const serverDir = existsSync(path.join(cwd, 'server', 'src', 'seed.js')) ? path.join(cwd, 'server') : cwd;
const seedPath = path.join(serverDir, 'src', 'seed.js');
const adminPassword = 'integration-admin-pass';
// Keep this test on its own database, rather than the API suite's shared naming convention, so cleanup can be
// verified independently and a failed run is easy to identify.
const mongoBase = (process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/learnxp').replace(/\/[^/]*$/, '');
const TEST_URI = `${mongoBase}/learnxp_seed_ordering_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;

function runSeed(env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [seedPath], {
      cwd: serverDir,
      env: { ...process.env, MONGO_URI: TEST_URI, ...env },
      windowsHide: true,
    });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    child.on('error', reject);
    child.on('close', code => resolve({ code, output }));
  });
}

beforeAll(async () => {
  await connectDatabase(TEST_URI);
  await Promise.all([User.init(), Course.init(), Progress.init()]);
});

afterAll(async () => {
  if (mongoose.connection.readyState) {
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  }
});

describe('seed ordering guard', () => {
  it('refuses an existing demo email before creating any demo data', async () => {
    await User.deleteMany({});
    await Course.deleteMany({});
    await Progress.deleteMany({});
    const existing = await User.create({
      name: 'Existing Demo Teacher',
      email: 'teacher@learnxp.dev',
      passwordHash: await hashPassword('existing-secret'),
      role: 'learner',
      emailVerified: false,
    });

    const { code, output } = await runSeed({
      ADMIN_EMAIL: 'teacher@learnxp.dev',
      ADMIN_PASSWORD: adminPassword,
    });

    expect(code).toBe(1);
    expect(output).toContain('Refusing to promote existing learner account teacher@learnxp.dev');
    expect(output).not.toContain(adminPassword);
    expect(output).not.toContain('Learn1234');

    const stored = await User.findById(existing._id).select('+passwordHash');
    expect(stored.name).toBe('Existing Demo Teacher');
    expect(stored.role).toBe('learner');
    expect(stored.emailVerified).toBe(false);
    expect(await verifyPassword('existing-secret', stored.passwordHash)).toBe(true);
    expect(await verifyPassword(adminPassword, stored.passwordHash)).toBe(false);

    expect(await User.countDocuments({})).toBe(1);
    expect(await User.exists({ email: 'learner@learnxp.dev' })).toBeNull();
    expect(await Course.countDocuments({})).toBe(0);
    expect(await Progress.countDocuments({})).toBe(0);
  }, 20000);
});
