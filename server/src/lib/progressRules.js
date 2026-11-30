// The reward rules, computed only on the server: XP, quiz passes and course completion. The browser reports what the
// learner did (finished a lesson, submitted answers); these functions decide what that is worth.
import { XP_PER_LESSON, XP_PER_QUIZ_ANSWER } from './points.js';
import { CONFIDENCE_LEVELS, emptyConfidenceStats, observeAnswers } from '../../../src/utils/insightsRules.js';

export const emptyProgress = () => ({
  xp: 0, completedLessons: [], completedQuizzes: [], completedCourses: [], activityDates: [], bestScores: {}, notes: {},
  bookmarks: [], completionDates: {}, enrolledCourses: [], savedCourses: [], lastAnswers: {}, seenAchievements: [],
  confidenceStats: emptyConfidenceStats(), topicMastery: {}, frozenDates: [], targets: {},
  week: { start: '', lessons: 0, xp: 0 },
});

// Stored documents may predate this shape, so read defensively.
export function normalizeProgress(data) {
  const base = emptyProgress();
  if (!data || typeof data !== 'object') return base;
  const list = (value) => (Array.isArray(value) ? [...new Set(value.filter(item => typeof item === 'string'))] : []);
  const map = (value, check) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter(([, v]) => check(v))) : {});
  const count = (value) => Math.max(0, Math.floor(Number(value) || 0));
  const day = (value) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '');
  const mastery = (value) => (value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value)
      .filter(([, entry]) => entry && typeof entry === 'object' && Number.isFinite(entry.score))
      .map(([topic, entry]) => [topic, {
        score: Math.round(Math.min(1, Math.max(0, entry.score)) * 100) / 100,
        attempts: count(entry.attempts),
        correct: count(entry.correct),
      }]))
    : {});
  return {
    xp: Number.isFinite(data.xp) ? Math.max(0, Math.floor(data.xp)) : 0,
    completedLessons: list(data.completedLessons),
    completedQuizzes: list(data.completedQuizzes),
    completedCourses: list(data.completedCourses),
    activityDates: list(data.activityDates),
    bestScores: map(data.bestScores, Number.isFinite),
    notes: map(data.notes, value => typeof value === 'string'),
    bookmarks: list(data.bookmarks),
    completionDates: map(data.completionDates, value => typeof value === 'string'),
    enrolledCourses: list(data.enrolledCourses),
    savedCourses: list(data.savedCourses),
    lastAnswers: map(data.lastAnswers, value => Array.isArray(value) && value.every(item => typeof item === 'boolean')),
    seenAchievements: list(data.seenAchievements),
    confidenceStats: Object.fromEntries(CONFIDENCE_LEVELS.map(level => {
      const entry = data.confidenceStats?.[level];
      return [level, { attempts: count(entry?.attempts), correct: count(entry?.correct) }];
    })),
    topicMastery: mastery(data.topicMastery),
    // Days a streak freeze covered, so the streak survives one missed day without inventing XP for it.
    frozenDates: list(data.frozenDates).filter(day),
    // Learner-chosen finish dates per course, e.g. { react: '2026-12-20' }.
    targets: map(data.targets, value => Boolean(day(value))),
    week: {
      start: day(data.week?.start),
      lessons: count(data.week?.lessons),
      xp: count(data.week?.xp),
    },
  };
}

// Fields a learner may change from the browser; everything else is derived from their actions.
export const LEARNER_FIELDS = ['notes', 'bookmarks', 'seenAchievements', 'enrolledCourses', 'savedCourses', 'targets'];

const addUnique = (list, value) => (list.includes(value) ? list : [...list, value]);

const DAY_MS = 86_400_000;
const dayNumber = (key) => Date.parse(`${key}T00:00:00.000Z`) / DAY_MS;

// Monday is the first day of a learning week, so weekend activity counts toward the week that just started.
export function weekStart(dateKey) {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

// This week's counters restart by themselves when a new Monday arrives; old weeks are not kept.
function recordWeek(progress, dateKey, lessons, xp) {
  const start = weekStart(dateKey);
  const base = progress.week?.start === start ? progress.week : { start, lessons: 0, xp: 0 };
  return { start, lessons: base.lessons + lessons, xp: base.xp + xp };
}

// Records the day, and spends a streak freeze on a single missed day when one would otherwise break the streak.
// At most one freeze is used in any 30-day window, and it never awards XP.
function withActivity(progress, dateKey) {
  const activityDates = addUnique(progress.activityDates, dateKey);
  const previous = progress.activityDates.filter(key => key < dateKey).sort().pop();
  const frozenDates = Array.isArray(progress.frozenDates) ? progress.frozenDates : [];
  if (!previous || dayNumber(dateKey) - dayNumber(previous) !== 2) return { activityDates, frozenDates };
  if (frozenDates.some(key => dayNumber(dateKey) - dayNumber(key) <= 30)) return { activityDates, frozenDates };
  const missed = new Date((dayNumber(previous) + 1) * DAY_MS).toISOString().slice(0, 10);
  return { activityDates, frozenDates: addUnique(frozenDates, missed) };
}

// Activity days follow the learner's own calendar: the browser sends its UTC offset in minutes, so finishing a lesson
// at 11pm local time counts for that day rather than the next UTC one. The offset is clamped to real-world bounds.
export function today(offsetMinutes = 0) {
  const offset = Math.max(-14 * 60, Math.min(14 * 60, Number(offsetMinutes) || 0));
  return new Date(Date.now() - offset * 60 * 1000).toISOString().slice(0, 10);
}

// The day an action counts for, read from the offset the client sends with every request.
export const activityDate = (req) => today(Number(req.get('x-timezone-offset')));
export const lessonKey = (courseKey, lessonTitle) => `${courseKey}: ${lessonTitle}`;

const isComplete = (progress, course) => course.lessonTitles.length > 0
  && course.lessonTitles.every(title => progress.completedLessons.includes(lessonKey(course.key, title)))
  && progress.completedQuizzes.includes(course.quizId);

function withCompletion(progress, course) {
  if (progress.completedCourses.includes(course.key) || !isComplete(progress, course)) return progress;
  return {
    ...progress,
    completedCourses: [...progress.completedCourses, course.key],
    completionDates: { ...progress.completionDates, [course.key]: new Date().toISOString() },
  };
}

// A finished lesson is worth the same once per course lesson, whatever the client claims.
export function applyLesson(progress, course, lessonTitle, dateKey = today()) {
  const enrolled = { ...progress, enrolledCourses: addUnique(progress.enrolledCourses, course.id) };
  const key = lessonKey(course.key, lessonTitle);
  if (!course.lessonTitles.includes(lessonTitle) || progress.completedLessons.includes(key)) {
    return { progress: enrolled, xpEarned: 0, firstTime: false };
  }
  const next = withCompletion({
    ...enrolled,
    ...withActivity(enrolled, dateKey),
    xp: enrolled.xp + XP_PER_LESSON,
    completedLessons: [...enrolled.completedLessons, key],
    week: recordWeek(enrolled, dateKey, 1, XP_PER_LESSON),
  }, course);
  return { progress: next, xpEarned: XP_PER_LESSON, firstTime: true };
}

// A pass is worth score x 100 XP the first time only; retakes update the best score instead.
export function applyQuiz(progress, course, graded, dateKey = today()) {
  const firstPass = graded.passed && !progress.completedQuizzes.includes(course.quizId);
  const xpEarned = firstPass ? graded.score * XP_PER_QUIZ_ANSWER : 0;
  let next = {
    ...progress,
    xp: progress.xp + xpEarned,
    enrolledCourses: addUnique(progress.enrolledCourses, course.id),
    completedQuizzes: firstPass ? [...progress.completedQuizzes, course.quizId] : progress.completedQuizzes,
    bestScores: { ...progress.bestScores, [course.quizId]: Math.max(graded.score, progress.bestScores[course.quizId] || 0) },
    lastAnswers: { ...progress.lastAnswers, [course.quizId]: graded.answerReview.map(item => item.isCorrect) },
    ...observeAnswers(progress, graded),
  };
  if (graded.passed) {
    next = { ...next, ...withActivity(next, dateKey), week: recordWeek(progress, dateKey, 0, xpEarned) };
  }
  next = withCompletion(next, course);
  return { progress: next, xpEarned };
}
