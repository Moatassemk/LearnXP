import { describe, expect, it } from 'vitest';
import { pushProgress } from './coursesApi.js';
import { fakeState, signInFake } from '../test/fakeApi.js';
import { createEmptyProgress } from '../state/progressShape.js';

describe('pushProgress', () => {
  it('sends the learner-owned fields, including saved courses, and never XP', async () => {
    const me = signInFake({ id: 'me@example.com', name: 'Me Learner', role: 'learner' });
    await pushProgress({ ...createEmptyProgress(), xp: 999, savedCourses: ['react'], bookmarks: ['react: X'] });

    const stored = fakeState.progress.get(me.id);
    expect(stored.savedCourses).toEqual(['react']);
    expect(stored.bookmarks).toEqual(['react: X']);
    expect(stored.xp).toBe(0);                      // the API ignores an XP a browser sends
  });
});
