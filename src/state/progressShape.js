// The shape of a learner's saved progress, and a defensive parser for anything read from storage or an import file.
export const createEmptyProgress = () => ({
  xp: 0, completedLessons: [], completedQuizzes: [], completedCourses: [], activityDates: [], bestScores: {}, notes: {},
  bookmarks: [], completionDates: {}, enrolledCourses: [], savedCourses: [], lastAnswers: {}, seenAchievements: [],
});

export function normalizeProgress(saved) {
  const base = createEmptyProgress();
  if (!saved || typeof saved !== 'object') return base;
  const list = (value) => (Array.isArray(value) ? [...new Set(value.filter(item => typeof item === 'string'))] : []);
  const map = (value, check) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter(([, v]) => check(v))) : {});
  return {
    xp: Number.isFinite(saved.xp) ? Math.max(0, Math.floor(saved.xp)) : 0,
    completedLessons: list(saved.completedLessons),
    completedQuizzes: list(saved.completedQuizzes),
    completedCourses: list(saved.completedCourses),
    activityDates: list(saved.activityDates),
    bestScores: map(saved.bestScores, Number.isFinite),
    notes: map(saved.notes, v => typeof v === 'string'),
    bookmarks: list(saved.bookmarks),
    completionDates: map(saved.completionDates, v => typeof v === 'string'),
    enrolledCourses: list(saved.enrolledCourses),
    savedCourses: list(saved.savedCourses),
    lastAnswers: map(saved.lastAnswers, v => Array.isArray(v) && v.every(x => typeof x === 'boolean')),
    seenAchievements: list(saved.seenAchievements),
  };
}
