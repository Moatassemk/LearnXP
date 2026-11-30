import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { config, limits } from '../config.js';
import { accountDeleteSchema, actionTokenSchema, forgotPasswordSchema, loginSchema, passwordChangeSchema, preferencesSchema, registerSchema, resetPasswordSchema } from '../lib/schemas.js';
import { burnPasswordCheck, hashPassword, verifyPassword } from '../lib/password.js';
import { cookieOptions, signSession } from '../lib/tokens.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, forbidden, HttpError } from '../lib/errors.js';
import { purgeUser } from '../lib/purge.js';
import { consumeActionToken, createActionToken } from '../lib/actionTokens.js';
import { notify } from '../lib/notifications.js';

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
const recoveryLimiter = limiter(5, 15 * 60 * 1000, 'Too many recovery attempts. Please wait a few minutes and try again.');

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
  const token = await createActionToken(user._id, 'email-verify', 60 * 24);
  await notify(user, { type: 'email-verify', title: 'Verify your email', body: 'Confirm your email to secure account recovery.', link: `#/verify-email/${token}` });
  res.status(201).json({ user: user.toPublic() });
});

router.post('/forgot-password', recoveryLimiter, async (req, res) => {
  const input = parse(forgotPasswordSchema, req.body);
  const user = await User.findOne({ email: input.email });
  if (user) {
    const token = await createActionToken(user._id, 'password-reset', 30);
    await notify(user, {
      type: 'password-reset', title: 'Reset your LearnXP password',
      body: 'This link expires in 30 minutes. If you did not ask for it, ignore this email.',
      link: `#/reset/${token}`,
    });
  }
  // Always the same answer: the endpoint must not reveal whether an email is registered.
  res.status(202).json({ message: 'If that email has an account, a one-time reset link has been created.' });
});

router.post('/reset-password', recoveryLimiter, async (req, res) => {
  const input = parse(resetPasswordSchema, req.body);
  const token = await consumeActionToken(input.token, 'password-reset');
  if (!token) throw badRequest('That reset link is invalid or has expired. Request a new one.');
  const user = await User.findById(token.user);
  if (!user) throw badRequest('That reset link is invalid or has expired. Request a new one.');
  user.passwordHash = await hashPassword(input.password);
  user.passwordChangedAt = new Date();
  user.sessionVersion = (Number(user.sessionVersion) || 0) + 1;
  user.failedAttempts = 0;
  user.lockedUntil = null;
  await user.save();
  res.clearCookie(config.sessionCookie, { ...cookieOptions, maxAge: undefined });
  res.status(204).end();
});

router.post('/request-verification', requireAuth, async (req, res) => {
  if (req.user.emailVerified) return res.status(200).json({ message: 'Your email is already verified.' });
  const token = await createActionToken(req.user._id, 'email-verify', 60 * 24);
  await notify(req.user, { type: 'email-verify', title: 'Verify your email', body: 'Confirm your email to secure account recovery.', link: `#/verify-email/${token}` });
  res.status(202).json({ message: process.env.RESEND_API_KEY ? 'Verification link sent.' : 'Verification link added to your notifications. Email delivery is not enabled on this deployment.' });
});

router.post('/verify-email', async (req, res) => {
  const input = parse(actionTokenSchema, req.body);
  const token = await consumeActionToken(input.token, 'email-verify');
  if (!token) throw badRequest('That verification link is invalid or has expired.');
  await User.updateOne({ _id: token.user }, { $set: { emailVerified: true } });
  res.json({ message: 'Your email is verified.' });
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
  if (user.suspended) throw forbidden('This account has been suspended. Contact support.');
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

router.patch('/me/preferences', requireAuth, async (req, res) => {
  const input = parse(preferencesSchema, req.body);
  if (input.extraTimePercent !== undefined) req.user.extraTimePercent = input.extraTimePercent;
  if (input.weeklyGoalLessons !== undefined) req.user.weeklyGoalLessons = input.weeklyGoalLessons;
  if (input.weeklyGoalXp !== undefined) req.user.weeklyGoalXp = input.weeklyGoalXp;
  await req.user.save();
  res.set('Cache-Control', 'no-store');
  res.json({ user: req.user.toPublic() });
});

router.patch('/me/password', requireAuth, async (req, res) => {
  const input = parse(passwordChangeSchema, req.body);
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!await verifyPassword(input.currentPassword, user.passwordHash)) {
    throw badRequest('Your current password is incorrect.', [{ path: 'currentPassword', message: 'Your current password is incorrect.' }]);
  }
  if (input.currentPassword === input.newPassword) throw badRequest('Choose a password different from your current one.');
  user.passwordHash = await hashPassword(input.newPassword);
  user.passwordChangedAt = new Date();
  user.sessionVersion = (Number(user.sessionVersion) || 0) + 1;
  user.failedAttempts = 0;
  user.lockedUntil = null;
  await user.save();
  res.clearCookie(config.sessionCookie, { ...cookieOptions, maxAge: undefined });
  res.status(204).end();
});

router.delete('/me', requireAuth, async (req, res) => {
  const input = parse(accountDeleteSchema, req.body);
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!await verifyPassword(input.password, user.passwordHash)) {
    throw badRequest('Your password is incorrect.', [{ path: 'password', message: 'Your password is incorrect.' }]);
  }
  await purgeUser(user);
  res.clearCookie(config.sessionCookie, { ...cookieOptions, maxAge: undefined });
  res.status(204).end();
});

router.patch('/me', requireAuth, async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (name.length < 2) throw badRequest('Please enter your name (at least 2 characters).', [{ path: 'name', message: 'Please enter your name (at least 2 characters).' }]);
  req.user.name = name.slice(0, limits.name);
  await req.user.save();
  res.json({ user: req.user.toPublic() });
});

export default router;
