// An in-memory stand-in for the LearnXP API, used by the component tests.
// It mirrors the endpoints, cookie session and status codes the client depends on, so tests stay fast and self-contained.
import { validateCourse } from '../utils/customCourses.js';
import { courses as builtInCourses } from '../data/learningData.js';
import { getContent } from '../data/courseContent.js';
import { XP_PER_LESSON, XP_PER_QUIZ_ANSWER } from '../utils/progress.js';

const state = {
  users: [],
  courses: [],
  progress: new Map(),
  reviews: new Map(),
  session: null,
  nextCourse: 1,
  nextLesson: 1,
};

const respond = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const fail = (status, message, extra = {}) => respond(status, { error: { message, ...extra } });
const bodyOf = (options) => { try { return options?.body ? JSON.parse(options.body) : {}; } catch { return {}; } };
const publicUser = (user) => ({ id: user.id, name: user.name, email: user.email, role: user.role });

export const fakeState = state;

// Sign a test in without going through the form (used by component tests that render one page).
export function signInFake({ id = 'test@example.com', name = 'Test Teacher', role = 'instructor' } = {}) {
  let user = state.users.find(item => item.id === id);
  if (!user) { user = { id, name, email: id, role, password: 'secret123' }; state.users.push(user); }
  state.session = user;
  return user;
}

export function resetFakeApi() {
  state.users.length = 0;
  state.courses.length = 0;
  state.progress.clear();
  state.reviews.clear();
  state.session = null;
  state.nextCourse = 1;
  state.nextLesson = 1;
}

const courseFor = (user, fields) => ({
  id: `course-${state.nextCourse}`,
  slug: (fields.title || 'untitled-course').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'course',
  version: 0,
  status: 'draft',
  title: '',
  category: 'Programming',
  level: 'Beginner',
  color: 'purple',
  description: '',
  objectives: [],
  tags: [],
  settings: { passPercent: 60, shuffleQuiz: false },
  lessons: [{ id: 'lesson-1', title: '', minutes: 5, lead: '', sections: [{ heading: 'Overview', text: '' }], code: '', lang: 'CODE', key: '' }],
  quiz: [1, 2, 3].map(n => ({ id: `q${n}`, question: '', options: ['', '', '', ''], correct: 0, explanation: '', topic: '' })),
  instructor: { id: user.id, name: user.name },
  counts: { lessons: 1, questions: 3, minutes: 10, xp: 350, milestones: 2 },
  publishedAt: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  ...fields,
});

const findCourse = (id) => state.courses.find(course => course.id === id);

// Learners never receive the answer key, exactly like the real API.
const publicCourse = (course) => ({ ...course, quiz: course.quiz.map(({ correct: _correct, explanation: _explanation, ...question }) => question) });

// Bundled courses are graded by the real API too, so the fake server knows them the same way.
const bundledTarget = (id) => {
  const course = builtInCourses.find(item => item.id === id);
  if (!course) return null;
  return {
    id: course.id,
    key: course.key,
    quizId: course.quizId,
    lessonTitles: course.lessonTitles,
    passPercent: course.settings?.passPercent ?? 60,
    questions: getContent(course).quiz.map((question, index) => ({ id: `${course.id}-q${index + 1}`, ...question })),
  };
};

const targetFor = (id) => {
  const bundled = bundledTarget(id);
  if (bundled) return bundled;
  const course = findCourse(id);
  if (!course || course.status !== 'published') return null;
  return {
    id: course.id,
    key: course.id,
    quizId: `${course.id}-quiz`,
    lessonTitles: course.lessons.map(lesson => lesson.title),
    passPercent: course.settings?.passPercent ?? 60,
    questions: course.quiz,
  };
};

const gradeQuiz = (target, answers = []) => {
  const submitted = new Map(answers.map(answer => [answer.id, answer.selected]));
  const answerReview = target.questions.map(question => {
    const choice = Number.isInteger(submitted.get(question.id)) && submitted.get(question.id) >= 0 ? submitted.get(question.id) : -1;
    return { topic: question.topic || 'General', question: question.question, options: question.options, correct: question.correct, explanation: question.explanation || '', isCorrect: choice === question.correct };
  });
  const score = answerReview.filter(item => item.isCorrect).length;
  const passScore = Math.max(1, Math.ceil((answerReview.length * target.passPercent) / 100));
  const topics = [...new Set(answerReview.map(item => item.topic))];
  const topicBreakdown = topics.map(topic => {
    const items = answerReview.filter(item => item.topic === topic);
    const correct = items.filter(item => item.isCorrect).length;
    return { topic, correct, total: items.length, percentage: Math.round((correct / items.length) * 100) };
  });
  return { score, total: answerReview.length, passed: score >= passScore, topicBreakdown, answerReview };
};

// The same reward rules the API applies: XP, passes and completion are never taken from the browser.
const emptyProgress = () => ({
  xp: 0, completedLessons: [], completedQuizzes: [], completedCourses: [], activityDates: [], bestScores: {}, notes: {},
  bookmarks: [], completionDates: {}, enrolledCourses: [], savedCourses: [], lastAnswers: {}, seenAchievements: [],
});
const progressFor = (id) => state.progress.get(id) || emptyProgress();
const addUnique = (list, value) => (list.includes(value) ? list : [...list, value]);
const today = () => new Date().toISOString().slice(0, 10);
const keyOf = (target, title) => `${target.key}: ${title}`;

const withCompletion = (progress, target) => {
  const done = target.lessonTitles.length > 0
    && target.lessonTitles.every(title => progress.completedLessons.includes(keyOf(target, title)))
    && progress.completedQuizzes.includes(target.quizId);
  if (!done || progress.completedCourses.includes(target.key)) return progress;
  return { ...progress, completedCourses: [...progress.completedCourses, target.key], completionDates: { ...progress.completionDates, [target.key]: new Date().toISOString() } };
};

const awardLesson = (target, lessonTitle) => {
  const progress = progressFor(state.session.id);
  const next = { ...progress, enrolledCourses: addUnique(progress.enrolledCourses, target.id) };
  if (!target.lessonTitles.includes(lessonTitle) || progress.completedLessons.includes(keyOf(target, lessonTitle))) {
    state.progress.set(state.session.id, next);
    return { progress: next, xpEarned: 0, firstTime: false };
  }
  const awarded = withCompletion({ ...next, xp: next.xp + XP_PER_LESSON, completedLessons: [...next.completedLessons, keyOf(target, lessonTitle)], activityDates: addUnique(next.activityDates, today()) }, target);
  state.progress.set(state.session.id, awarded);
  return { progress: awarded, xpEarned: XP_PER_LESSON, firstTime: true };
};

const awardQuiz = (target, graded) => {
  const progress = progressFor(state.session.id);
  const firstPass = graded.passed && !progress.completedQuizzes.includes(target.quizId);
  const xpEarned = firstPass ? graded.score * XP_PER_QUIZ_ANSWER : 0;
  let next = {
    ...progress,
    xp: progress.xp + xpEarned,
    enrolledCourses: addUnique(progress.enrolledCourses, target.id),
    completedQuizzes: firstPass ? [...progress.completedQuizzes, target.quizId] : progress.completedQuizzes,
    bestScores: { ...progress.bestScores, [target.quizId]: Math.max(graded.score, progress.bestScores[target.quizId] || 0) },
    lastAnswers: { ...progress.lastAnswers, [target.quizId]: graded.answerReview.map(item => item.isCorrect) },
  };
  if (graded.passed) next = { ...next, activityDates: addUnique(next.activityDates, today()) };
  next = withCompletion(next, target);
  state.progress.set(state.session.id, next);
  return { ...graded, xpEarned, progress: next };
};

function routes(pathname, method, body) {
  const requiresSession = !(pathname === '/api/auth/register' || pathname === '/api/auth/login');
  if (requiresSession && !state.session) return fail(401, 'Please sign in again.');

  // ---- auth ----
  if (pathname === '/api/auth/register' && method === 'POST') {
    const { name = '', password = '', confirmPassword, role = 'learner', instructorCode } = body;
    const email = String(body.email || '').trim().toLowerCase();
    if (state.users.some(user => user.email === email)) return fail(409, 'An account with this email already exists. Please sign in.');
    if (String(name).trim().length < 2) return fail(400, 'Please enter your name (at least 2 characters).', { fields: [{ path: 'name', message: 'Please enter your name (at least 2 characters).' }] });
    if (String(password).length < 8) return fail(400, 'Use a password with at least 8 characters.', { fields: [{ path: 'password', message: 'Use a password with at least 8 characters.' }] });
    if (confirmPassword !== undefined && confirmPassword !== password) return fail(400, 'The passwords do not match.', { fields: [{ path: 'confirmPassword', message: 'The passwords do not match.' }] });
    if (role === 'instructor' && String(instructorCode || '').trim().toUpperCase() !== 'TEACH2026') {
      return fail(400, 'That instructor access code is not valid. Ask your school for the code, or choose “Learn”.', { fields: [{ path: 'instructorCode', message: 'That instructor access code is not valid.' }] });
    }
    const user = { id: email, name: String(name).trim().slice(0, 60), email, role: role === 'instructor' ? 'instructor' : 'learner', password };
    state.users.push(user);
    state.session = user;
    return respond(201, { user: publicUser(user) });
  }
  if (pathname === '/api/auth/login' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = body.password || '';
    const user = state.users.find(item => item.email === email && item.password === password);
    if (!user) return fail(401, 'Email or password is incorrect. If you are new, create an account first.');
    state.session = user;
    return respond(200, { user: publicUser(user) });
  }
  if (pathname === '/api/auth/logout' && method === 'POST') { state.session = null; return respond(204, null); }
  if (pathname === '/api/auth/me' && method === 'GET') return respond(200, { user: publicUser(state.session) });
  if (pathname === '/api/auth/me' && method === 'PATCH') {
    const name = String(body.name || '').trim();
    if (name.length < 2) return fail(400, 'Please enter your name (at least 2 characters).');
    state.session.name = name.slice(0, 60);
    return respond(200, { user: publicUser(state.session) });
  }

  // ---- learner courses ----
  if (pathname === '/api/courses' && method === 'GET') return respond(200, { courses: state.courses.filter(course => course.status === 'published').map(publicCourse) });
  if (/^\/api\/courses\/[^/]+$/.test(pathname) && method === 'GET') {
    const id = decodeURIComponent(pathname.split('/')[3]);
    const course = findCourse(id);
    if (!course || (course.status !== 'published' && course.instructor.id !== state.session.id)) return fail(404, 'This course does not exist, or it is no longer published.');
    return respond(200, { course: course.instructor.id === state.session.id ? course : publicCourse(course) });
  }

  const quizMatch = pathname.match(/^\/api\/courses\/([^/]+)\/quiz\/(check|attempt)$/);
  if (quizMatch && method === 'POST') {
    const questionId = decodeURIComponent(quizMatch[1]);
    const target = targetFor(questionId);
    if (!target) return fail(404, 'This course does not exist, or it is no longer published.');
    if (quizMatch[2] === 'check') {
      const question = target.questions.find(item => item.id === body.questionId);
      if (!question) return fail(404, 'That question is not part of this quiz.');
      return respond(200, { correct: body.selected === question.correct, correctIndex: question.correct, explanation: question.explanation || '', options: question.options, topic: question.topic || 'General', selected: body.selected });
    }
    return respond(200, awardQuiz(target, gradeQuiz(target, body.answers || [])));
  }

  // ---- instructor courses ----
  if (pathname === '/api/instructor/courses' && method === 'GET') {
    return respond(200, { courses: state.courses.filter(course => course.instructor.id === state.session.id) });
  }
  if (pathname === '/api/instructor/courses' && method === 'POST') {
    if (state.session.role !== 'instructor') return fail(403, 'Only teacher accounts can manage courses.');
    const course = courseFor(state.session, { id: `course-${state.nextCourse++}` });
    state.courses.push(course);
    return respond(201, { course });
  }

  const match = pathname.match(/^\/api\/instructor\/courses\/([^/]+)(?:\/(publish|unpublish|duplicate))?$/);
  if (match) {
    const course = findCourse(decodeURIComponent(match[1]));
    const action = match[2];
    if (!course || course.instructor.id !== state.session.id) return fail(404, 'That course does not exist, or it belongs to another instructor.');

    if (!action && method === 'GET') return respond(200, { course });
    if (!action && method === 'DELETE') { state.courses = state.courses.filter(item => item !== course); return respond(204, null); }
    if (!action && method === 'PUT') {
      if (Number(body.version) !== course.version) return fail(409, 'This course was changed somewhere else. Reload it to see the newest version.', { course });
      const input = body.course || {};
      const lessons = (input.lessons || []).map(lesson => ({
        id: lesson._id || `lesson-${state.nextLesson++}`,
        title: lesson.title || '', minutes: Number(lesson.minutes) || 5, lead: lesson.lead || '',
        sections: (lesson.sections || []).map(section => ({ heading: section.heading || '', text: section.text || '' })),
        code: lesson.code || '', lang: lesson.lang || 'CODE', key: lesson.key || '',
      }));
      Object.assign(course, {
        title: input.title || '',
        category: input.category || course.category,
        level: input.level || course.level,
        color: input.color || course.color,
        description: input.description || '',
        objectives: input.objectives || [],
        tags: input.tags || [],
        settings: input.settings || course.settings,
        lessons,
        quiz: (input.quiz || []).map((question, index) => ({ id: question._id || course.quiz[index]?.id || `q${index + 1}`, question: question.question || '', options: question.options || ['', ''], correct: question.correct || 0, explanation: question.explanation || '', topic: question.topic || '' })),
        version: course.version + 1,
        updatedAt: new Date().toISOString(),
      });
      course.counts = { lessons: lessons.length, questions: course.quiz.length, minutes: lessons.reduce((sum, lesson) => sum + lesson.minutes, 0) + 5, xp: lessons.length * 50 + course.quiz.length * 100, milestones: lessons.length + 1 };
      return respond(200, { course });
    }
    if (action === 'publish' && method === 'POST') {
      const problems = validateCourse(course, { publish: true });
      if (problems.length) return fail(400, 'This course isn’t ready for learners yet.', { fields: problems.map(message => ({ path: '', message })) });
      course.status = 'published';
      course.publishedAt = course.publishedAt || new Date().toISOString();
      course.version += 1;
      return respond(200, { course });
    }
    if (action === 'unpublish' && method === 'POST') { course.status = 'draft'; course.version += 1; return respond(200, { course }); }
    if (action === 'duplicate' && method === 'POST') {
      const copy = { ...course, id: `course-${state.nextCourse++}`, title: `${course.title || 'Untitled course'} (copy)`, status: 'draft', version: 0, publishedAt: null, lessons: course.lessons.map(lesson => ({ ...lesson, id: `lesson-${state.nextLesson++}` })), quiz: course.quiz.map(question => ({ ...question, options: [...question.options] })) };
      state.courses.push(copy);
      return respond(201, { course: copy });
    }
  }

  // ---- reviews ----
  if (pathname === '/api/reviews' && method === 'GET') {
    const summaries = {};
    for (const [courseId, list] of state.reviews) {
      if (list.length) summaries[courseId] = { count: list.length, average: Math.round((list.reduce((sum, item) => sum + item.rating, 0) / list.length) * 10) / 10 };
    }
    return respond(200, { summaries });
  }

  const reviewMatch = pathname.match(/^\/api\/courses\/([^/]+)\/reviews?$/);
  if (reviewMatch) {
    const courseId = decodeURIComponent(reviewMatch[1]);
    const target = targetFor(courseId) || findCourse(courseId);
    if (!target) return fail(404, 'This course does not exist, or it is no longer published.');
    const list = () => state.reviews.get(courseId) || [];
    const summaryOf = (items) => ({ count: items.length, average: items.length ? Math.round((items.reduce((sum, item) => sum + item.rating, 0) / items.length) * 10) / 10 : null });
    const publicReview = (review) => ({ id: review.id, rating: review.rating, comment: review.comment, author: { id: review.userId, name: review.userName }, updatedAt: review.updatedAt });
    const mine = list().find(item => item.userId === state.session.id) || null;
    if (method === 'GET') return respond(200, { summary: summaryOf(list()), reviews: [...list()].reverse().map(publicReview), mine: mine ? publicReview(mine) : null });
    if (method === 'DELETE') {
      state.reviews.set(courseId, list().filter(item => item.userId !== state.session.id));
      return respond(200, { summary: summaryOf(list()) });
    }
    if (method === 'PUT') {
      const rating = Number(body.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail(400, 'Choose a star rating from 1 to 5.');
      const text = String(body.comment || '').trim().slice(0, 600);
      const progress = progressFor(state.session.id);
      const started = progress.enrolledCourses.includes(courseId) || progress.completedQuizzes.includes(target.quizId)
        || progress.completedLessons.some(key => key.startsWith(`${target.key}: `));
      if (!started) return fail(403, 'Start the course before reviewing it — finish a lesson or the quiz first.');
      if (target.instructor?.id === state.session.id) return fail(403, 'You cannot review a course you teach.');
      const review = { id: mine?.id || `review-${courseId}-${state.session.id}`, userId: state.session.id, userName: state.session.name, rating, comment: text, updatedAt: new Date().toISOString() };
      state.reviews.set(courseId, [...list().filter(item => item.userId !== state.session.id), review]);
      return respond(200, { review: publicReview(review), summary: summaryOf(list()) });
    }
  }

  // ---- leaderboard ----
  if (pathname === '/api/leaderboard' && method === 'GET') {
    const rows = state.users
      .map(user => ({ user, progress: progressFor(user.id) }))
      .filter(row => row.progress.xp > 0)
      .map(({ user, progress }) => ({ id: user.id, name: user.name, xp: progress.xp, lessons: (progress.completedLessons || []).length, courses: (progress.completedCourses || []).length }))
      .sort((a, b) => b.xp - a.xp || b.lessons - a.lessons || a.name.localeCompare(b.name));
    return respond(200, { rows });
  }

  // ---- progress ----
  if (pathname === '/api/me/progress' && method === 'GET') {
    return respond(200, { progress: state.progress.get(state.session.id) || null, version: 0 });
  }
  if (pathname === '/api/me/progress' && method === 'PUT') {
    const current = progressFor(state.session.id);
    const incoming = body.progress || {};
    const next = { ...current };
    for (const field of ['notes', 'bookmarks', 'seenAchievements', 'enrolledCourses', 'savedCourses']) {
      if (incoming[field] !== undefined) next[field] = incoming[field];
    }
    state.progress.set(state.session.id, next);
    return respond(200, { version: 1, updatedAt: new Date().toISOString() });
  }
  if (pathname === '/api/me/progress' && method === 'DELETE') {
    state.progress.set(state.session.id, emptyProgress());
    return respond(200, { progress: emptyProgress() });
  }
  if (pathname === '/api/me/lessons' && method === 'POST') {
    const target = targetFor(String(body.courseId || ''));
    if (!target) return fail(404, 'This course does not exist, or it is no longer published.');
    return respond(200, awardLesson(target, String(body.lessonTitle || '')));
  }

  return fail(404, 'That endpoint does not exist.');
}

export function installFakeApi() {
  if (globalThis.__learnxpFakeApiInstalled) return;
  globalThis.__learnxpFakeApiInstalled = true;
  globalThis.fetch = async (input, options = {}) => {
    const url = typeof input === 'string' ? input : input?.url || '';
    const pathname = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
    if (!pathname.startsWith('/api')) throw new TypeError(`Unexpected request: ${url}`);
    return routes(pathname, (options.method || 'GET').toUpperCase(), bodyOf(options));
  };
}
