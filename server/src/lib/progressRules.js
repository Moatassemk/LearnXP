// The reward rules, computed only on the server: XP, quiz passes and course completion. The browser reports what the
// learner did (finished a lesson, submitted answers); these functions decide what that is worth.
import { XP_PER_LESSON, XP_PER_QUIZ_ANSWER } from './points.js';

export const emptyProgress = () => ({
  xp: 0, completedLessons: [], completedQuizzes: [], completedCourses: [], activityDates: [], bestScores: {}, notes: {},
  bookmarks: [], completionDates: {}, enrolledCourses: [], savedCourses: [], lastAnswers: {}, seenAchievements: [],
});

// Stored documents may predate this shape, so read defensively.
export function normalizeProgress(data) {
  const base = emptyProgress();
  if (!data || typeof data !== 'object') return base;
  const list = (value) => (Array.isArray(value) ? [...new Set(value.filter(item => typeof item === 'string'))] : []);
  const map = (value, check) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter(([, v]) => check(v))) : {});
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
  };
}

// Fields a learner may change from the browser; everything else is derived from their actions.
export const LEARNER_FIELDS = ['notes', 'bookmarks', 'seenAchievements', 'enrolledCourses', 'savedCourses'];

const addUnique = (list, value) => (list.includes(value) ? list : [...list, value]);
const today = () => new Date().toISOString().slice(0, 10);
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
export function applyLesson(progress, course, lessonTitle) {
  const enrolled = { ...progress, enrolledCourses: addUnique(progress.enrolledCourses, course.id) };
  const key = lessonKey(course.key, lessonTitle);
  if (!course.lessonTitles.includes(lessonTitle) || progress.completedLessons.includes(key)) {
    return { progress: enrolled, xpEarned: 0, firstTime: false };
  }
  const next = withCompletion({
    ...enrolled,
    xp: enrolled.xp + XP_PER_LESSON,
    completedLessons: [...enrolled.completedLessons, key],
    activityDates: addUnique(enrolled.activityDates, today()),
  }, course);
  return { progress: next, xpEarned: XP_PER_LESSON, firstTime: true };
}

// A pass is worth score x 100 XP the first time only; retakes update the best score instead.
export function applyQuiz(progress, course, graded) {
  const firstPass = graded.passed && !progress.completedQuizzes.includes(course.quizId);
  const xpEarned = firstPass ? graded.score * XP_PER_QUIZ_ANSWER : 0;
  let next = {
    ...progress,
    xp: progress.xp + xpEarned,
    enrolledCourses: addUnique(progress.enrolledCourses, course.id),
    completedQuizzes: firstPass ? [...progress.completedQuizzes, course.quizId] : progress.completedQuizzes,
    bestScores: { ...progress.bestScores, [course.quizId]: Math.max(graded.score, progress.bestScores[course.quizId] || 0) },
    lastAnswers: { ...progress.lastAnswers, [course.quizId]: graded.answerReview.map(item => item.isCorrect) },
  };
  if (graded.passed) next = { ...next, activityDates: addUnique(next.activityDates, today()) };
  next = withCompletion(next, course);
  return { progress: next, xpEarned };
}
