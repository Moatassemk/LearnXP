import { describe, expect, it } from 'vitest';
import { courses } from '../data/learningData.js';
import { courseContent, getSyllabus, getLessonContent, FINAL_QUIZ } from '../data/courseContent.js';
import {
  createEmptyProgress, normalizeProgress, getLevelInfo, getStreak, localDateKey, lessonKey,
  getCourseProgress, buildExport, parseImport, planPace,
} from './progress.js';

const react = courses[0];
const finished = (course) => ({
  ...createEmptyProgress(),
  completedLessons: course.lessonTitles.map(t => lessonKey(course.key, t)),
  completedQuizzes: [course.quizId],
});

describe('levels', () => {
  it('starts at level 1 and levels up every 500 XP', () => {
    expect(getLevelInfo(0)).toMatchObject({ level: 1, name: 'Starter', needed: 500, progress: 0 });
    expect(getLevelInfo(499).level).toBe(1);
    expect(getLevelInfo(500)).toMatchObject({ level: 2, name: 'Explorer', needed: 500 });
    expect(getLevelInfo(750).progress).toBe(50);
  });
  it('caps the level name and ignores negative XP', () => {
    expect(getLevelInfo(99999).name).toBe('Legend');
    expect(getLevelInfo(-20).level).toBe(1);
  });
});

describe('streak', () => {
  const day = (offset) => { const d = new Date(2026, 10, 11); d.setDate(d.getDate() + offset); return localDateKey(d); };
  const today = new Date(2026, 10, 11);
  it('is 0 with no activity', () => expect(getStreak([], today)).toBe(0));
  it('counts consecutive days ending today', () => expect(getStreak([day(0), day(-1), day(-2)], today)).toBe(3));
  it('keeps the streak alive if today has no activity yet', () => expect(getStreak([day(-1), day(-2)], today)).toBe(2));
  it('breaks on a gap', () => expect(getStreak([day(0), day(-2)], today)).toBe(1));
  it('is 0 when the last activity is older than yesterday', () => expect(getStreak([day(-3)], today)).toBe(0));
});

describe('study plan pace', () => {
  const today = new Date('2026-11-30T09:00:00');
  it('turns the time left into a weekly pace', () => {
    const pace = planPace(react, createEmptyProgress(), '2026-12-09', today);
    expect(pace).toMatchObject({ remaining: 8, days: 9, perWeek: 7, overdue: false });
    expect(pace.label).toContain('8 steps left');
  });
  it('flags a target that has passed', () => {
    const pace = planPace(react, createEmptyProgress(), '2026-11-20', today);
    expect(pace).toMatchObject({ overdue: true, perWeek: null });
    expect(pace.label).toContain('10 days past');
  });
  it('is null without a target and complete when nothing is left', () => {
    expect(planPace(react, createEmptyProgress(), '', today)).toBeNull();
    expect(planPace(react, finished(react), '2026-12-09', today).label).toBe('Course complete — target reached.');
  });
});

describe('course progress', () => {
  it('counts a passed quiz as one step of progress', () => {
    const onlyQuiz = { ...createEmptyProgress(), completedQuizzes: [react.quizId] };
    expect(getCourseProgress(react, onlyQuiz)).toBe(13);                       // 1 of 8 steps
    const sevenLessons = { ...createEmptyProgress(), completedLessons: react.lessonTitles.map(t => lessonKey(react.key, t)) };
    expect(getCourseProgress(react, sevenLessons)).toBe(88);                   // 7 of 8 steps: not 100% until the quiz is passed
  });
  it('computes progress over lessons + quiz', () => {
    expect(getCourseProgress(react, createEmptyProgress())).toBe(0);
    expect(getCourseProgress(react, { ...createEmptyProgress(), completedLessons: [lessonKey(react.key, react.lessonTitles[0])] })).toBe(13);
    expect(getCourseProgress(react, { ...finished(react), completedCourses: [react.key] })).toBe(100);
  });
});

describe('course content', () => {
  it('has lessons, a quiz and valid answers for every course', () => {
    courses.forEach(course => {
      const content = courseContent[course.id];
      expect(course.lessons).toBe(course.lessonTitles.length);
      expect(course.milestones).toBe(course.lessonTitles.length + 1);
      expect(course.xpAvailable).toBe(course.lessons * 50 + content.quiz.length * 100);
      expect(content.quiz).toHaveLength(5);
      content.quiz.forEach(q => { expect(q.options.length).toBeGreaterThanOrEqual(2); expect(q.correct).toBeGreaterThanOrEqual(0); expect(q.correct).toBeLessThan(q.options.length); });
      course.lessonTitles.forEach(title => { const lesson = getLessonContent(course, title); expect(lesson.sections.length).toBeGreaterThan(0); expect(lesson.code).toBeTruthy(); });
      expect(getSyllabus(course).at(-1)).toBe(FINAL_QUIZ);
      expect(getLessonContent(course, FINAL_QUIZ).module).toBe('COURSE CHECKPOINT');
    });
  });
  it('uses unique course and quiz ids', () => {
    expect(new Set(courses.map(c => c.id)).size).toBe(courses.length);
    expect(new Set(courses.map(c => c.quizId)).size).toBe(courses.length);
  });
});

describe('normalizeProgress', () => {
  it('fills a full empty shape from nothing or garbage', () => {
    expect(normalizeProgress(null)).toEqual(createEmptyProgress());
    expect(normalizeProgress('x')).toEqual(createEmptyProgress());
  });
  it('migrates old saves and drops bad values', () => {
    const p = normalizeProgress({ xp: 120, completedLessons: ['a', 5], notes: { k: 'ok', j: 3 }, bestScores: { q: 4, z: 'no' } });
    expect(p.xp).toBe(120); expect(p.completedLessons).toEqual(['a']);
    expect(p.notes).toEqual({ k: 'ok' }); expect(p.bestScores).toEqual({ q: 4 }); expect(p.bookmarks).toEqual([]);
  });
  it('never allows negative or non-numeric XP', () => {
    expect(normalizeProgress({ xp: -5 }).xp).toBe(0);
    expect(normalizeProgress({ xp: 'lots' }).xp).toBe(0);
  });
});

describe('export / import', () => {
  it('round-trips progress', () => {
    const progress = { ...finished(react), xp: 900, notes: { n: 'hi' } };
    const file = JSON.stringify(buildExport({ name: 'A', email: 'a@b.c' }, progress, { darkMode: true }));
    const result = parseImport(file);
    expect(result.progress).toEqual(normalizeProgress(progress));
    expect(result.settings).toMatchObject({ darkMode: true });
  });
  it('rejects invalid files', () => {
    expect(parseImport('not json').error).toBeTruthy();
    expect(parseImport('{"hello":1}').error).toBeTruthy();
  });
});
