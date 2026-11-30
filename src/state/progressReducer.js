// The learner's local view of their progress. XP, quiz passes and course completion are computed by the API and
// arrive through `adopt`; everything here is either the learner's own data or the server's copy being adopted.
import { createEmptyProgress, normalizeProgress } from './progressShape.js';
import { earnedKeys } from '../data/achievements.js';

export const NOTE_LIMIT = 2000;
export const initialProgressState = (progress = createEmptyProgress()) => ({ progress, lastQuiz: null, source: 'external' });

const addUnique = (list, value) => (list.includes(value) ? list : [...list, value]);
const local = (state, progress, extra = {}) => ({ ...state, ...extra, progress, source: 'local' });

export function progressReducer(state, action) {
  const { progress } = state;
  switch (action.type) {
    case 'enroll':
      return progress.enrolledCourses.includes(action.course.id) ? state : local(state, { ...progress, enrolledCourses: addUnique(progress.enrolledCourses, action.course.id) });

    case 'adopt':                                     // the server's authoritative copy, after a lesson or quiz
      return { ...state, progress: normalizeProgress(action.progress), lastQuiz: action.lastQuiz ?? state.lastQuiz, source: 'external' };

    case 'setNote': {
      const text = String(action.text ?? '').slice(0, NOTE_LIMIT);
      const notes = { ...progress.notes };
      if (text) notes[action.key] = text; else delete notes[action.key];
      return local(state, { ...progress, notes });
    }

    case 'toggleSave':
      return local(state, { ...progress, savedCourses: progress.savedCourses.includes(action.courseId) ? progress.savedCourses.filter(id => id !== action.courseId) : [...progress.savedCourses, action.courseId] });

    case 'toggleBookmark':
      return local(state, { ...progress, bookmarks: progress.bookmarks.includes(action.key) ? progress.bookmarks.filter(k => k !== action.key) : [...progress.bookmarks, action.key] });

    case 'setTarget': {
      const targets = { ...progress.targets };
      if (action.date) targets[action.courseKey] = action.date; else delete targets[action.courseKey];
      return local(state, { ...progress, targets });
    }

    case 'markAchievementsSeen': {
      const earned = earnedKeys(progress);
      return earned.every(k => progress.seenAchievements.includes(k)) ? state : { ...state, progress: { ...progress, seenAchievements: earned }, source: 'external' };
    }

    case 'replace':                                    // another tab changed this account's local copy
      return { ...state, progress: normalizeProgress(action.progress), source: 'external' };
    case 'import': {                                   // a backup restores the learner's own data, never rewards
      const fromFile = normalizeProgress(action.progress);
      const union = (field) => [...new Set([...progress[field], ...fromFile[field]])];
      return local(state, {
        ...progress,
        notes: { ...progress.notes, ...fromFile.notes },
        bookmarks: union('bookmarks'),
        enrolledCourses: union('enrolledCourses'),
      });
    }
    case 'reset':
      return { progress: createEmptyProgress(), lastQuiz: null, source: 'external' };
    default:
      return state;
  }
}
