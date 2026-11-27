import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { config, limits } from '../config.js';
import { loginSchema, registerSchema } from '../lib/schemas.js';
import { burnPasswordCheck, hashPassword, verifyPassword } from '../lib/password.js';
import { cookieOptions, signSession } from '../lib/tokens.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, HttpError } from '../lib/errors.js';

const router = Router();

function parse(schema, body) {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  throw badRequest('Please check the highlighted fields.', result.error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })));
}

// Limits are per IP address and skipped in tests. Real protection against guessing one account's password
// is the per-account lock below.
const limiter = (limit, windowMs, message) => (config.isTest
  ? (_req, _res, next) => next()
  : rateLimit({ windowMs, limit, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: { code: 'RATE_LIMITED', message } } }));

const loginLimiter = limiter(30, 15 * 60 * 1000, 'Too many sign-in attempts from this network. Please wait a few minutes and try again.');
const registerLimiter = limiter(10, 60 * 60 * 1000, 'Too many accounts created from this network. Please try again later.');

const setSessionCookie = (res, user) => {
  res.cookie(config.sessionCookie, signSession(user), cookieOptions);
};

router.post('/register', registerLimiter, async (req, res) => {
  const input = parse(registerSchema, req.body);
  if (input.role === 'instructor' && String(input.instructorCode || '').trim().toUpperCase() !== config.instructorCode) {
    throw badRequest('That instructor access code is not valid. Ask your school for the code, or choose “Learn”.', [
      { path: 'instructorCode', message: 'That instructor access code is not valid.' },
    ]);
  }

  const user = await User.create({
    name: input.name,
    email: input.email,
    passwordHash: await hashPassword(input.password),
    role: input.role === 'instructor' ? 'instructor' : 'learner',
    lastLoginAt: new Date(),
  });

  setSessionCookie(res, user);
  res.status(201).json({ user: user.toPublic() });
});

router.post('/login', loginLimiter, async (req, res) => {
  const input = parse(loginSchema, req.body);
  const user = await User.findOne({ email: input.email }).select('+passwordHash');
  const now = new Date();

  if (!user) {
    await burnPasswordCheck(input.password);                    // same cost as a real check, so emails can't be probed
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect. If you are new, create an account first.');
  }

  if (user.lockedUntil && user.lockedUntil > now) {
    const retryAfterSeconds = Math.max(1, Math.ceil((user.lockedUntil - now) / 1000));
    throw new HttpError(429, 'ACCOUNT_LOCKED', `Too many attempts. Try again in ${retryAfterSeconds} seconds.`, { retryAfterSeconds });
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    user.failedAttempts += 1;
    if (user.failedAttempts >= limits.loginAttempts) {
      user.failedAttempts = 0;
      user.lockedUntil = new Date(now.getTime() + limits.loginLockMs);
    }
    await user.save();
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect. If you are new, create an account first.');
  }

  user.failedAttempts = 0;
  user.lockedUntil = null;
  user.lastLoginAt = now;
  await user.save();
  setSessionCookie(res, user);
  res.json({ user: user.toPublic() });
});

router.post('/logout', (_req, res) => {
  res.clearCookie(config.sessionCookie, { ...cookieOptions, maxAge: undefined });
  res.status(204).end();
});

router.get('/me', requireAuth, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ user: req.user.toPublic() });
});

router.patch('/me', requireAuth, async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (name.length < 2) throw badRequest('Please enter your name (at least 2 characters).', [{ path: 'name', message: 'Please enter your name (at least 2 characters).' }]);
  req.user.name = name.slice(0, limits.name);
  await req.user.save();
  res.json({ user: req.user.toPublic() });
});

export default router;
