// Environment configuration. Everything has a development default so `npm run dev` works out of the box,
// but production refuses to boot with insecure defaults (see config.validation below).
import crypto from 'node:crypto';

const env = process.env.NODE_ENV || 'development';
const list = (value, fallback) => String(value || fallback).split(',').map(item => item.trim()).filter(Boolean);
// PORT=0 would silently pick a random port (some shells export it), which makes the API hard to find.
const port = Number(process.env.PORT);
const safePort = Number.isInteger(port) && port > 0 ? port : 4000;

export const config = {
  env,
  isProduction: env === 'production',
  isTest: env === 'test',
  port: safePort,
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/learnxp',
  // Sessions are signed with this secret. Without one, development gets a random secret (restarting signs everyone out);
  // production refuses to start, because a guessable secret would let anyone forge a session cookie.
  jwtSecret: process.env.JWT_SECRET || (env === 'production' ? '' : crypto.randomBytes(32).toString('hex')),
  // Certificates outlive a server restart, so they get a stable key. Production uses JWT_SECRET; development falls back
  // to a fixed local key so a link does not stop verifying whenever the dev server reloads.
  certificateSecret: process.env.CERTIFICATE_SECRET || process.env.JWT_SECRET || (env === 'production' ? '' : 'learnxp-development-certificates'),
  sessionCookie: 'learnxp_session',
  sessionDays: Number(process.env.SESSION_DAYS || 7),
  instructorCode: String(process.env.INSTRUCTOR_CODE || 'TEACH2026').trim().toUpperCase(),
  clientOrigins: list(process.env.CLIENT_ORIGIN, 'http://localhost:5173,http://127.0.0.1:5173'),
  // The built React app, served by this server in production.
  staticDir: process.env.STATIC_DIR || '',
  ai: {
    apiKey: String(process.env.OPENAI_API_KEY || ''),
    baseUrl: String(process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
    model: String(process.env.AI_MODEL || 'gpt-4o-mini'),
    models: list(process.env.AI_MODELS, 'gpt-4o-mini,gpt-4o-mini-2024-07-18'),
    freeDailyLimit: Number(process.env.AI_FREE_DAILY_LIMIT || 5),
    premiumDailyLimit: Number(process.env.AI_PREMIUM_DAILY_LIMIT || 50),
  },
  billing: {
    stripeKey: String(process.env.STRIPE_SECRET_KEY || ''),
    webhookSecret: String(process.env.STRIPE_WEBHOOK_SECRET || ''),
    priceId: String(process.env.STRIPE_PRICE_ID || ''),
    premiumDays: Number(process.env.PREMIUM_DAYS || 30),
  },
};

export const limits = {
  name: 60,
  email: 200,
  passwordMin: 8,
  passwordMax: 128,
  loginAttempts: 10,
  loginLockMs: 15 * 60 * 1000,
  coursesPerInstructor: 50,
  lessonsPerCourse: 30,
  questionsPerCourse: 30,
  bodyLimit: '512kb',
};

export function assertConfig() {
  if (config.isProduction && !config.jwtSecret) {
    throw new Error('JWT_SECRET must be set in production.');
  }
  if (config.isProduction && config.instructorCode === 'TEACH2026') {
    console.warn('[learnxp] Warning: the default INSTRUCTOR_CODE is in use. Set a real one before going live.');
  }
}
