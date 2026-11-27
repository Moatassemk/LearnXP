import { describe, expect, it } from 'vitest';
import { hashToRoute, pathToRoute, routeToHash, routeToPath, sameRoute } from './router.js';

const nasty = ['Introduction to React', 'What is a Database?', 'Branching / Merging', '100% sure', 'A#B?C=D&E', 'Ünïcödé — 日本語 🚀', 'a b  c', '../../etc', '%2F', '<script>alert(1)</script>', "it's \"quoted\"", 'x'.repeat(300)];

describe('router round-trips', () => {
  const routes = [
    { page: 'Dashboard' }, { page: 'Courses' }, { page: 'Learning Path' }, { page: 'Achievements' }, { page: 'Leaderboard' }, { page: 'Profile' }, { page: 'Settings' }, { page: 'Teach' },
    { page: 'Learning Path', courseId: 'react' }, { page: 'Course Details', courseId: 'react' }, { page: 'Quiz', courseId: 'react' },
    { page: 'Quiz Result', courseId: 'react' }, { page: 'Certificate', courseId: 'react' }, { page: 'Course Builder', editId: null },
    ...nasty.flatMap(text => [{ page: 'Lesson', courseId: 'react', lesson: text }, { page: 'Course Details', courseId: text }, { page: 'Course Builder', editId: text }]),
  ];
  it.each(routes.map((r, i) => [i, r]))('route %i survives page -> address -> page', (_, route) => {
    const back = hashToRoute(routeToHash(route));
    expect(back).toMatchObject(Object.fromEntries(Object.entries(route).filter(([, v]) => v !== undefined)));
    expect(sameRoute(route, back)).toBe(true);
  });
  it('every address is a clean path without raw "?" "#" or spaces after the leading #', () => {
    for (const r of routes) expect(routeToHash(r).slice(1)).not.toMatch(/[?#\s]|\/\//);
  });
});

describe('router resilience', () => {
  it('understands empty and root addresses as the dashboard', () => {
    expect(pathToRoute('')).toEqual({ page: 'Dashboard' }); expect(pathToRoute('#')).toEqual({ page: 'Dashboard' }); expect(pathToRoute('/')).toEqual({ page: 'Dashboard' });
  });
  it('returns null (page not found) for unknown addresses', () => {
    for (const bad of ['/nope', '/courses/react/quiz/extra', '/courses/react/lessons', '/teach/edit', '/teach/new/x', '/dashboard/x', '/path/a/b']) expect(pathToRoute(bad), bad).toBeNull();
  });
  it('never throws on broken or hostile input', () => {
    const rnd = (n) => Math.floor(Math.random() * n);
    const alphabet = ['/', '%', '%E0%A4%A', '#', '?', '..', ' ', 'courses', 'lessons', 'quiz', '😀', '\u0000', '\\'];
    for (let i = 0; i < 3000; i += 1) {
      const text = Array.from({ length: rnd(8) }, () => alphabet[rnd(alphabet.length)]).join('');
      expect(() => hashToRoute(`#${text}`)).not.toThrow();
    }
    expect(hashToRoute('#/courses/%E0%A4%A')).toMatchObject({ page: 'Course Details' });   // malformed % escape is kept as text
  });
  it('trailing slashes and query strings are tolerated', () => {
    expect(pathToRoute('/courses/react/')).toEqual({ page: 'Course Details', courseId: 'react' });
    expect(pathToRoute('/courses?x=1')).toEqual({ page: 'Courses' });
    expect(pathToRoute('/dashboard?utm=1')).toEqual({ page: 'Dashboard' });
  });
  it('maps unknown pages to the dashboard address instead of crashing', () => { expect(routeToPath({ page: 'Nope' })).toBe('/dashboard'); });
});
