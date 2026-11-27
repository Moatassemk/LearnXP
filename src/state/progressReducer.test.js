import { describe, expect, it } from 'vitest';
import { progressReducer, initialProgressState, NOTE_LIMIT } from './progressReducer.js';
import { createEmptyProgress } from './progressShape.js';
import { courses } from '../data/learningData.js';

const react = courses[0];
const run = (actions, start = initialProgressState()) => actions.reduce(progressReducer, start);

describe('adopting the server copy', () => {
  it('takes XP, passes and completions from the API', () => {
    const server = { ...createEmptyProgress(), xp: 350, completedQuizzes: [`${react.id}-quiz`], completedCourses: [react.key] };
    const state = run([{ type: 'adopt', progress: server }]);
    expect(state.progress).toEqual(server);
    expect(state.source).toBe('external');
  });

  it('keeps the last quiz result unless a new one is supplied', () => {
    const lastQuiz = { courseKey: react.key, score: 4, total: 5, passed: true };
    const withQuiz = run([{ type: 'adopt', progress: createEmptyProgress(), lastQuiz }]);
    expect(withQuiz.lastQuiz).toBe(lastQuiz);
    const afterLesson = run([{ type: 'adopt', progress: { ...createEmptyProgress(), xp: 50 } }], withQuiz);
    expect(afterLesson.lastQuiz).toBe(lastQuiz);
  });

  it('normalises whatever the API sends', () => {
    const state = run([{ type: 'adopt', progress: { xp: -20, completedLessons: ['a', 'a', 3] } }]);
    expect(state.progress.xp).toBe(0);
    expect(state.progress.completedLessons).toEqual(['a']);
  });
});

describe('enrolment', () => {
  it('records a course once', () => {
    const state = run([{ type: 'enroll', course: react }, { type: 'enroll', course: react }]);
    expect(state.progress.enrolledCourses).toEqual([react.id]);
  });
});

describe('notes, bookmarks, import, reset', () => {
  it('limits notes to NOTE_LIMIT characters and deletes empty notes', () => {
    let s = run([{ type: 'setNote', key: 'k', text: 'x'.repeat(NOTE_LIMIT + 500) }]);
    expect(s.progress.notes.k).toHaveLength(NOTE_LIMIT);
    s = run([{ type: 'setNote', key: 'k', text: '' }], s); expect(s.progress.notes).toEqual({});
    expect(run([{ type: 'setNote', key: 'k', text: null }]).progress.notes).toEqual({});
  });
  it('toggles bookmarks', () => {
    const on = run([{ type: 'toggleBookmark', key: 'k' }]); expect(on.progress.bookmarks).toEqual(['k']);
    expect(run([{ type: 'toggleBookmark', key: 'k' }], on).progress.bookmarks).toEqual([]);
  });
  it('imports only what the learner owns, and sanitises hostile values', () => {
    const s = run([{ type: 'import', progress: { xp: 900, completedLessons: ['a', 'a', 5], completedQuizzes: ['q'], completedCourses: ['c'], bestScores: { q: 4 }, notes: { x: 1, y: 'ok' }, bookmarks: ['b'], enrolledCourses: ['e'], __proto__: { evil: 1 } } }]);
    expect(s.progress.xp).toBe(0);                                         // XP and passes belong to the account, not the file
    expect(s.progress.completedLessons).toEqual([]); expect(s.progress.completedQuizzes).toEqual([]); expect(s.progress.completedCourses).toEqual([]); expect(s.progress.bestScores).toEqual({});
    expect(s.progress.notes).toEqual({ y: 'ok' }); expect(s.progress.bookmarks).toEqual(['b']); expect(s.progress.enrolledCourses).toEqual(['e']);
    expect(s.source).toBe('local');                                        // so it is pushed to the account
  });
  it('merges an import into what the learner already has instead of replacing it', () => {
    const s = run([{ type: 'setNote', key: 'mine', text: 'kept' }, { type: 'toggleBookmark', key: 'b1' }, { type: 'import', progress: { notes: { theirs: 'new' }, bookmarks: ['b1', 'b2'] } }]);
    expect(s.progress.notes).toEqual({ mine: 'kept', theirs: 'new' });
    expect(s.progress.bookmarks).toEqual(['b1', 'b2']);
  });
  it('reset returns to an empty account', () => {
    expect(run([{ type: 'setNote', key: 'k', text: 'x' }, { type: 'reset' }]).progress).toEqual(createEmptyProgress());
  });
  it('unknown actions change nothing', () => { const s = initialProgressState(); expect(progressReducer(s, { type: 'nope' })).toBe(s); });
});

describe('saving courses for later', () => {
  it('toggles a course in and out of the saved list', () => {
    const saved = run([{ type: 'toggleSave', courseId: 'react' }]);
    expect(saved.progress.savedCourses).toEqual(['react']);
    const removed = run([{ type: 'toggleSave', courseId: 'react' }], saved);
    expect(removed.progress.savedCourses).toEqual([]);
  });
});
