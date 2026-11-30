import { describe, expect, it } from 'vitest';
import { exportCourseFile, parseCourseFile } from './courseTransfer.js';
import { emptyDraft, emptyQuestion } from './customCourses.js';

const draft = {
  ...emptyDraft({ id: 'teacher-1', name: 'Dana' }),
  title: 'Accessible Design',
  description: 'Build interfaces everyone can use.',
  lessons: [{ ...emptyDraft({}).lessons[0], title: 'Colour and contrast', minutes: 8, lead: 'Contrast is the first thing to fix.' }],
  quiz: [{ ...emptyQuestion(), question: 'What contrast ratio does WCAG AA ask for?', options: ['3:1', '4.5:1', '7:1'], correct: 1, explanation: 'AA asks for 4.5:1 for normal text.', topic: 'Contrast' }],
};

describe('course files', () => {
  it('round-trips a course without ids or publication state', () => {
    const file = exportCourseFile(draft);
    expect(file.format).toBe('LearnXP-course');

    const imported = parseCourseFile(JSON.stringify(file));
    expect(imported.draft).toMatchObject({ title: 'Accessible Design', id: null, version: 0, status: 'draft' });
    expect(imported.draft.lessons[0]).toMatchObject({ title: 'Colour and contrast', minutes: 8 });
    expect(imported.draft.quiz[0]).toMatchObject({ question: draft.quiz[0].question, correct: 1 });
  });

  it('rejects files that are not course exports', () => {
    expect(parseCourseFile('not json').error).toBe('This file is not valid JSON.');
    expect(parseCourseFile(JSON.stringify({ format: 'LearnXP-export', progress: {} })).error).toBe('This is not a LearnXP course file.');
    expect(parseCourseFile(JSON.stringify({ format: 'LearnXP-course', course: { title: 'x' } })).error).toBe('The course file is missing its lessons or quiz.');
  });
});
