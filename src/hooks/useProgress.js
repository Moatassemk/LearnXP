import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { progressReducer, initialProgressState } from '../state/progressReducer.js';
import { diffProgress } from '../state/progressEvents.js';
import { normalizeProgress } from '../state/progressShape.js';
import { KEYS, loadProgress, saveProgress, subscribeToStorage } from '../services/storage.js';
import { fetchProgress, pushProgress, completeLessonRequest, clearProgress, enrollCourse } from '../services/coursesApi.js';

// A learner's progress. Lesson XP, quiz passes and course completion are awarded by the API; this hook adopts the
// copy it sends back, keeps a local cache for instant (and offline) rendering, and manages the learner's own fields.
export function useProgress(userId, { courses, onEvents, onSaveError }) {
  const [state, dispatch] = useReducer(progressReducer, userId, (id) => initialProgressState(loadProgress(id)));
  const latest = useRef({ courses, onEvents, onSaveError });
  useEffect(() => { latest.current = { courses, onEvents, onSaveError }; });
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; });

  // Cache every change so a reload or a flaky connection still shows the last known progress.
  const saveFailing = useRef(false);
  useEffect(() => {
    const saved = saveProgress(userId, state.progress);
    if (!saved && !saveFailing.current) latest.current.onSaveError?.();
    saveFailing.current = !saved;
  }, [userId, state.progress]);

  // Adopt the server's copy, and tell the learner about anything it is worth celebrating.
  const adopt = useCallback((next, lastQuiz) => {
    const previous = stateRef.current.progress;
    const progress = normalizeProgress(next);
    dispatch({ type: 'adopt', progress, lastQuiz });
    const events = diffProgress(previous, progress, latest.current.courses);
    if (events.length) latest.current.onEvents?.(events);
  }, []);

  // Download the account's progress once; the server's copy wins, because it is the only writer of rewards.
  const hydrated = useRef(false);
  useEffect(() => {
    let active = true;
    hydrated.current = false;
    fetchProgress()
      .then(({ progress: remote }) => {
        if (!active || !remote) return;
        const progress = normalizeProgress(remote);
        dispatch({ type: 'adopt', progress });
        saveProgress(userId, progress);
      })
      .catch(() => {})
      .finally(() => { if (active) hydrated.current = true; });
    return () => { active = false; };
  }, [userId]);

  // Then push the learner's own fields after a pause. XP and passes are never sent: the API ignores them.
  useEffect(() => {
    if (!hydrated.current) return undefined;
    const timer = setTimeout(() => { pushProgress(state.progress).catch(() => {}); }, 1200);
    return () => clearTimeout(timer);
  }, [state.progress]);

  // Another tab changed this account's local copy: adopt it (the server copy arrives again on the next action).
  useEffect(() => subscribeToStorage((key) => { if (key === KEYS.progress(userId) || key === null) dispatch({ type: 'replace', progress: loadProgress(userId) }); }), [userId]);

  const actions = useMemo(() => ({
    enroll: async (course) => {
      try {
        await enrollCourse(course.id);
        dispatch({ type: 'enroll', course });
      } catch {
        latest.current.onSaveError?.();
      }
    },
    completeLesson: async (course, lesson) => {
      try {
        const { progress } = await completeLessonRequest(course.id, lesson);
        adopt(progress);
      } catch {
        latest.current.onSaveError?.();
      }
    },
    finishQuiz: (course, result) => {
      if (!result?.progress) { latest.current.onSaveError?.(); return; }
      adopt(result.progress, {
        courseKey: course.key,
        score: result.score,
        total: result.total,
        passed: result.passed,
        xpEarned: result.xpEarned || 0,
        bestScore: result.progress.bestScores?.[course.quizId] ?? null,
        topicBreakdown: result.topicBreakdown || [],
        answerReview: result.answerReview || [],
      });
    },
    setNote: (key, text) => dispatch({ type: 'setNote', key, text }),
    toggleBookmark: (key) => dispatch({ type: 'toggleBookmark', key }),
    toggleSave: (course) => dispatch({ type: 'toggleSave', courseId: course.id }),
    // A finish date is one discrete decision, so it settles immediately: a lesson finished straight after setting it
    // would otherwise adopt the server's older copy and drop the new date.
    setTarget: (courseKey, date) => {
      const targets = { ...stateRef.current.progress.targets };
      if (date) targets[courseKey] = date; else delete targets[courseKey];
      pushProgress({ ...stateRef.current.progress, targets }).catch(() => {});
      dispatch({ type: 'setTarget', courseKey, date });
    },
    markAchievementsSeen: () => dispatch({ type: 'markAchievementsSeen' }),
    importProgress: (progress) => dispatch({ type: 'import', progress }),
    // Resolves true only once the account has actually been cleared, so the caller can tell the learner the truth.
    reset: async () => {
      try {
        const { progress } = await clearProgress();
        adopt(progress);
        return true;
      } catch {
        return false;
      }
    },
  }), [adopt]);

  return { progress: state.progress, lastQuiz: state.lastQuiz, actions };
}
