import { describe, expect, it } from 'vitest';
import { emptyDraft, emptyLesson, emptyQuestion, draftFromCourse, payloadFromDraft, readiness, toCourse, validateCourse, visibleCustomCourses } from './customCourses.js';
import { getPassScore } from './progress.js';
import { courses } from '../data/learningData.js';

const user = { id: 'ines@example.com', name: 'Ines' };
const valid = () => {
  const draft = emptyDraft(user);
  draft.title = 'Python for Beginners';
  draft.description = 'Learn Python step by step.';
  draft.id = 'course-1';
  draft.lessons = [
    { ...emptyLesson(), title: 'Variables', lead: 'Intro', sections: [{ heading: 'Overview', text: 'Body' }] },
    { ...emptyLesson(), title: 'Loops', lead: 'Intro', sections: [{ heading: 'Overview', text: 'Body' }] },
  ];
  draft.quiz = [0, 1, 2].map(index => ({ ...emptyQuestion(), question: `Q${index}?`, options: ['a', 'b', 'c', 'd'], correct: index }));
  return draft;
};

const apiCourse = () => ({
  id: 'course-1',
  slug: 'python-for-beginners',
  version: 4,
  status: 'published',
  title: 'Python for Beginners',
  category: 'Programming',
  level: 'Beginner',
  color: 'blue',
  description: 'Learn Python step by step.',
  objectives: ['Write a loop', 'Name a variable'],
  tags: ['python'],
  settings: { passPercent: 60, shuffleQuiz: false, quizTimer: false },
  lessons: [
    { id: 'l1', title: 'Variables', minutes: 6, lead: 'Intro', sections: [{ heading: 'Overview', text: 'Body' }], code: '', lang: 'PY', key: 'k' },
    { id: 'l2', title: 'Loops', minutes: 8, lead: 'Intro', sections: [{ heading: 'Overview', text: 'Body' }], code: '', lang: 'PY', key: 'k' },
  ],
  quiz: [0, 1, 2].map(index => ({ question: `Q${index}?`, options: ['a', 'b', 'c', 'd'], correct: index, explanation: 'because', topic: 'Basics' })),
  instructor: { id: user.id, name: user.name },
  counts: { lessons: 2, questions: 3, minutes: 19, xp: 400, milestones: 3 },
  stats: { enrolled: 4 },
});

describe('validateCourse', () => {
  it('accepts a complete course', () => expect(validateCourse(valid(), { publish: true, allCourses: courses })).toEqual([]));
  it('lets a draft be saved with only a title', () => expect(validateCourse({ ...emptyDraft(user), title: 'Draft' }, { allCourses: [] })).toEqual([]));
  it('rejects a short title, even for drafts', () => expect(validateCourse({ ...emptyDraft(user), title: 'ab' }, { allCourses: [] })).not.toEqual([]));
  it('rejects titles already used by another course (case-insensitive)', () => {
    const draft = valid(); draft.title = 'react fundamentals';
    expect(validateCourse(draft, { allCourses: courses }).join(' ')).toMatch(/already uses this title/);
  });
  it('allows a course to keep its own title', () => {
    const draft = valid();
    expect(validateCourse(draft, { publish: true, allCourses: [draft] })).toEqual([]);
  });
  it('rejects duplicate and reserved lesson titles', () => {
    const draft = valid(); draft.lessons[1].title = 'variables';
    expect(validateCourse(draft, { publish: true }).join(' ')).toMatch(/unique/);
    draft.lessons[1].title = 'Final Quiz';
    expect(validateCourse(draft, { publish: true }).join(' ')).toMatch(/reserved/);
  });
  it('needs a lesson explanation, not just a title', () => {
    const draft = valid(); draft.lessons[0].sections = [{ heading: 'Overview', text: '  ' }];
    expect(validateCourse(draft, { publish: true }).join(' ')).toMatch(/add the lesson explanation/);
  });
  it('needs at least 3 questions and distinct, non-empty answers', () => {
    const short = valid(); short.quiz = short.quiz.slice(0, 2);
    expect(validateCourse(short, { publish: true }).join(' ')).toMatch(/at least 3 quiz/);
    const same = valid(); same.quiz[0].options = ['same', 'same', '', ''];
    expect(validateCourse(same, { publish: true }).join(' ')).toMatch(/different/);
    const empty = valid(); empty.quiz[0].options = ['a', 'b', '', '']; empty.quiz[0].correct = 3;
    expect(validateCourse(empty, { publish: true }).join(' ')).toMatch(/correct answer must not be empty/);
  });
});

describe('readiness', () => {
  it('marks required items strictly and recommendations separately', () => {
    const items = readiness(valid());
    expect(items.filter(item => !item.recommended).every(item => item.ok)).toBe(true);
    const empty = readiness(emptyDraft(user));
    expect(empty.filter(item => !item.recommended).every(item => item.ok)).toBe(false);
  });
});

describe('API mapping', () => {
  it('round-trips a course through the draft model without losing content', () => {
    const draft = draftFromCourse(apiCourse());
    expect(draft).toMatchObject({ id: 'course-1', version: 4, status: 'published', objectives: ['Write a loop', 'Name a variable'] });
    expect(draft.lessons[0].sections[0]).toEqual({ heading: 'Overview', text: 'Body' });

    const payload = payloadFromDraft(draft);
    expect(payload.lessons[0]).toMatchObject({ _id: 'l1', title: 'Variables' });
    expect(payload).not.toHaveProperty('id');
    expect(payload).not.toHaveProperty('version');
    expect(payload.quiz).toHaveLength(3);
  });

  it('does not leak editor-only fields into the payload', () => {
    const draft = valid();
    draft.lessons[0].uid = 'local-uid';
    expect(payloadFromDraft(draft).lessons[0]).not.toHaveProperty('uid');
  });
});

describe('toCourse', () => {
  it('produces the same shape as built-in courses', () => {
    const course = toCourse(draftFromCourse(apiCourse()));
    expect(course).toMatchObject({ custom: true, lessons: 2, milestones: 3, xpAvailable: 2 * 50 + 3 * 100, lessonTitles: ['Variables', 'Loops'], quizId: 'course-1-quiz' });
    expect(course.content.quiz).toHaveLength(3);
    expect(course.content.lessons.Variables.sections).toEqual([['Overview', 'Body']]);
    expect(Object.keys(courses[0])).toEqual(expect.arrayContaining(['id', 'title', 'lessons', 'milestones', 'xpAvailable', 'icon', 'quizId', 'lessonTitles']));
  });
  it('drops empty options but keeps their original positions for the API', () => {
    const draft = valid(); draft.quiz[0].options = ['', 'x', 'y', 'z'];
    const question = toCourse(draft).content.quiz[0];
    expect(question).toMatchObject({ options: ['x', 'y', 'z'], optionIndexes: [1, 2, 3] });
    expect(question).not.toHaveProperty('correct');
  });
});

describe('visibility', () => {
  it('shows learners only published courses, and owners their drafts', () => {
    const list = [{ id: 'a', status: 'published', instructorId: 'i' }, { id: 'b', status: 'draft', instructorId: 'i' }];
    expect(visibleCustomCourses(list, { id: 'learner' }).map(course => course.id)).toEqual(['a']);
    expect(visibleCustomCourses(list, { id: 'i' }).map(course => course.id)).toEqual(['a', 'b']);
  });
});

describe('pass score', () => {
  it('requires 60% of any quiz length', () => { expect(getPassScore(5)).toBe(3); expect(getPassScore(3)).toBe(2); expect(getPassScore(10)).toBe(6); });
});
