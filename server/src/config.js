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
  sessionCookie: 'learnxp_session',
  sessionDays: Number(process.env.SESSION_DAYS || 7),
  instructorCode: String(process.env.INSTRUCTOR_CODE || 'TEACH2026').trim().toUpperCase(),
  clientOrigins: list(process.env.CLIENT_ORIGIN, 'http://localhost:5173,http://127.0.0.1:5173'),
  // The built React app, served by this server in production.
  staticDir: process.env.STATIC_DIR || '',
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
