// The shape of a learner's saved progress, and a defensive parser for anything read from storage or an import file.
import { CONFIDENCE_LEVELS, emptyConfidenceStats } from '../utils/insightsRules.js';

export const createEmptyProgress = () => ({
  xp: 0, completedLessons: [], completedQuizzes: [], completedCourses: [], activityDates: [], bestScores: {}, notes: {},
  bookmarks: [], completionDates: {}, enrolledCourses: [], savedCourses: [], lastAnswers: {}, seenAchievements: [],
  confidenceStats: emptyConfidenceStats(),
  topicMastery: {}, frozenDates: [], targets: {},
  week: { start: '', lessons: 0, xp: 0 },
});
const count = (value) => Math.max(0, Math.floor(Number(value) || 0));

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
    confidenceStats: Object.fromEntries(CONFIDENCE_LEVELS.map(level => {
      const entry = saved.confidenceStats?.[level];
      return [level, { attempts: count(entry?.attempts), correct: count(entry?.correct) }];
    })),
    topicMastery: (saved.topicMastery && typeof saved.topicMastery === 'object' && !Array.isArray(saved.topicMastery)
      ? Object.fromEntries(Object.entries(saved.topicMastery)
        .filter(([, entry]) => entry && typeof entry === 'object' && Number.isFinite(entry.score))
        .map(([topic, entry]) => [topic, { score: Math.min(1, Math.max(0, entry.score)), attempts: count(entry.attempts), correct: count(entry.correct) }]))
      : {}),
    frozenDates: list(saved.frozenDates).filter(key => /^\d{4}-\d{2}-\d{2}$/.test(key)),
    targets: map(saved.targets, value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)),
    week: {
      start: typeof saved.week?.start === 'string' ? saved.week.start : '',
      lessons: count(saved.week?.lessons),
      xp: count(saved.week?.xp),
    },
  };
}
