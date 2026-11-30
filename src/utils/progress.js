// Pure helpers for progress: constants, levels, streaks, course progress, export/import, password hashing.
// XP, quiz passes and course completion are awarded by the API; the client only reads them back.
import { normalizeProgress } from '../state/progressShape.js';
import { normalizeSettings } from '../state/settings.js';

export { readJSON, writeJSON } from '../services/storage.js';
export const DEFAULT_PASS_PERCENT = 60;
// The pass mark a course asks for. Instructors set it in the studio (50–100); built-in courses use 60%.
export const passPercentFor = (course) => {
  const value = Number(course?.settings?.passPercent);
  return Number.isFinite(value) && value >= 50 && value <= 100 ? Math.round(value) : DEFAULT_PASS_PERCENT;
};
// A percentage of the questions, rounded up (60% of 5 is 3), and never more than all of them.
export const getPassScore = (total, passPercent = DEFAULT_PASS_PERCENT) => Math.max(1, Math.ceil((total * passPercent) / 100));
export const XP_PER_LESSON = 50;
export const XP_PER_QUIZ_ANSWER = 100;
export const XP_PER_LEVEL = 500;
export { QUIZ_SECONDS } from './quizTiming.js';
export const DATA_FORMAT = 'LearnXP-export';

export { createEmptyProgress, normalizeProgress } from '../state/progressShape.js';

export const localDateKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const lessonKey = (course, lesson) => `${course}: ${lesson}`;

export function getLevelInfo(xp) {
  const safeXp = Math.max(0, xp);
  const level = Math.floor(safeXp / XP_PER_LEVEL) + 1;
  const currentBase = (level - 1) * XP_PER_LEVEL;
  const nextTarget = level * XP_PER_LEVEL;
  const names = ['Starter', 'Explorer', 'Trailblazer', 'Achiever', 'Master', 'Legend'];
  return { level, name: names[Math.min(level - 1, names.length - 1)], current: safeXp - currentBase, needed: nextTarget - safeXp, progress: Math.min(100, Math.round(((safeXp - currentBase) / XP_PER_LEVEL) * 100)), nextTarget };
}

// ---- Course helpers (a "course" is an entry of data/learningData.js) ----
export const quizPassed = (course, progress) => progress.completedQuizzes.includes(course.quizId);

export function countCourseLessons(course, progress) {
  return course.lessonTitles.filter(title => progress.completedLessons.includes(lessonKey(course.key, title))).length;
}

// Percentage over lessons + the final quiz.
export function getCourseProgress(course, progress) {
  if (progress.completedCourses.includes(course.key)) return 100;
  const done = countCourseLessons(course, progress) + (quizPassed(course, progress) ? 1 : 0);
  return Math.min(100, Math.round((done / (course.lessonTitles.length + 1)) * 100));
}

// A learner counts as enrolled once they enrol, or as soon as they have any progress in the course.
export const isEnrolled = (course, progress) => progress.enrolledCourses.includes(course.id) || getCourseProgress(course, progress) > 0;

// ---- Streak: consecutive active days, ending today (or yesterday if today has no activity yet) ----
export function getStreak(activityDates = [], today = new Date()) {
  const set = new Set(activityDates);
  const cursor = new Date(today);
  if (!set.has(localDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (set.has(localDateKey(cursor))) { streak += 1; cursor.setDate(cursor.getDate() - 1); }
  return streak;
}

// ---- Study plan: how much work the learner has to do each week to hit their chosen finish date ----
export function planPace(course, progress, targetDate, today = new Date()) {
  if (!targetDate) return null;
  const total = course.lessonTitles.length + 1;                       // lessons plus the final quiz
  const done = countCourseLessons(course, progress) + (quizPassed(course, progress) ? 1 : 0);
  const remaining = Math.max(0, total - done);
  const days = Math.ceil((new Date(`${targetDate}T00:00:00`) - today) / 86_400_000);
  if (!Number.isFinite(days)) return null;
  if (!remaining) return { remaining, days, perWeek: 0, overdue: false, label: 'Course complete — target reached.' };
  if (days < 0) return { remaining, days, perWeek: null, overdue: true, label: `${remaining} step${remaining === 1 ? '' : 's'} left · ${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} past your target.` };
  const perWeek = Math.max(1, Math.ceil((remaining / Math.max(days, 1)) * 7));
  return { remaining, days, perWeek, overdue: false, label: `${remaining} step${remaining === 1 ? '' : 's'} left · about ${perWeek} a week.` };
}

// ---- Theme (opt-in dark mode) ----
export function applyTheme(dark) {
  try { if (dark) document.documentElement.setAttribute('data-theme', 'dark'); else document.documentElement.removeAttribute('data-theme'); } catch { /* no DOM */ }
}

// ---- Export / import ----
export function buildExport(user, progress, settings) {
  return { format: DATA_FORMAT, version: 1, exportedAt: new Date().toISOString(), user: { name: user?.name, email: user?.email }, progress, settings };
}

export function parseImport(text) {
  let data;
  try { data = JSON.parse(text); } catch { return { error: 'This file is not valid JSON.' }; }
  if (!data || data.format !== DATA_FORMAT || typeof data.progress !== 'object') return { error: 'This is not a LearnXP export file.' };
  return { progress: normalizeProgress(data.progress), settings: data.settings && typeof data.settings === 'object' ? normalizeSettings(data.settings) : null };
}

// Password hashing: PBKDF2-HMAC-SHA256, 100 000 iterations. Web Crypto is used when the browser offers it (secure contexts);
// otherwise the audited pure-JS @noble/hashes gives the identical result, so an account works on https, localhost and plain-http LAN demos alike.
const PBKDF2_ITERATIONS = 100000;
const toHex = (bytes) => Array.from(new Uint8Array(bytes)).map((b) => b.toString(16).padStart(2, '0')).join('');
export const canHashPasswords = () => typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function';
export function createSalt() { return toHex(crypto.getRandomValues(new Uint8Array(16))); }
export async function hashPassword(password, salt) {
  const encoder = new TextEncoder();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    return toHex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: PBKDF2_ITERATIONS }, key, 256));
  }
  return hashPasswordFallback(password, salt);
}
export async function hashPasswordFallback(password, salt) {
  const [{ pbkdf2Async }, { sha256 }] = await Promise.all([import('@noble/hashes/pbkdf2.js'), import('@noble/hashes/sha2.js')]);
  const encoder = new TextEncoder();
  return toHex(await pbkdf2Async(sha256, encoder.encode(password), encoder.encode(salt), { c: PBKDF2_ITERATIONS, dkLen: 32 }));
}
// Compare two hex strings without stopping at the first difference.
export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
