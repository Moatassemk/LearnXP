// An in-memory stand-in for the LearnXP API, used by the component tests.
// It mirrors the endpoints, cookie session and status codes the client depends on, so tests stay fast and self-contained.
import { validateCourse } from '../utils/customCourses.js';
import { courses as builtInCourses } from '../data/learningData.js';
import { getContent } from '../data/courseContent.js';
import { XP_PER_LESSON, XP_PER_QUIZ_ANSWER } from '../utils/progress.js';
import { reviewStep } from '../utils/reviewIntervals.js';
import { CONFIDENCE_LEVELS, emptyConfidenceStats, observeAnswers } from '../utils/insightsRules.js';
import { cohortWeakTopics } from '../utils/cohortTopics.js';
import { QUIZ_EXPIRY_MS, quizWindowMs } from '../utils/quizTiming.js';

const state = {
  users: [],
  courses: [],
  progress: new Map(),
  reviews: new Map(),
  questions: [],
  answers: [],
  reviewItems: [],
  quizAttempts: [],
  enrollments: [],
  notifications: [],
  certificates: new Map(),
  cohorts: [],
  chatMessages: [],
  reports: [],
  billing: { configured: false, premium: false, premiumUntil: null, days: 30 },
  aiConfigured: false,
  aiCalls: 0,
  verifyEmail: '',
  resetEmail: '',
  session: null,
  nextCourse: 1,
  nextLesson: 1,
  nextQuestion: 1,
  nextAnswer: 1,
  nextReview: 1,
  nextCohort: 1,
  nextAttempt: 1,
  nextChat: 1,
  nextReport: 1,
};

const respond = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const fail = (status, message, extra = {}) => respond(status, { error: { message, ...extra } });
const bodyOf = (options) => { try { return options?.body ? JSON.parse(options.body) : {}; } catch { return {}; } };
const publicUser = (user) => ({
  id: user.id, name: user.name, email: user.email, role: user.role, extraTimePercent: user.extraTimePercent || 0,
  weeklyGoalLessons: user.weeklyGoalLessons || 0, weeklyGoalXp: user.weeklyGoalXp || 0,
  emailVerified: Boolean(user.emailVerified), premium: Boolean(user.premium || user.premiumUntil), premiumUntil: user.premiumUntil || null,
});

export const fakeState = state;

// Sign a test in without going through the form (used by component tests that render one page).
export function signInFake({ id = 'test@example.com', name = 'Test Teacher', role = 'instructor', extraTimePercent = 0, emailVerified = false } = {}) {
  let user = state.users.find(item => item.id === id);
  if (!user) { user = { id, name, email: id, role, extraTimePercent, emailVerified, password: 'secret123' }; state.users.push(user); }
  state.session = user;
  return user;
}

export function resetFakeApi() {
  state.users.length = 0;
  state.courses.length = 0;
  state.progress.clear();
  state.reviews.clear();
  state.questions.length = 0;
  state.answers.length = 0;
  state.reviewItems.length = 0;
  state.quizAttempts.length = 0;
  state.enrollments.length = 0;
  state.notifications.length = 0;
  state.certificates.clear();
  state.cohorts.length = 0;
  state.chatMessages.length = 0;
  state.reports.length = 0;
  state.billing = { configured: false, premium: false, premiumUntil: null, days: 30 };
  state.aiConfigured = false;
  state.aiCalls = 0;
  state.verifyEmail = '';
  state.resetEmail = '';
  state.session = null;
  state.nextCourse = 1;
  state.nextLesson = 1;
  state.nextQuestion = 1;
  state.nextAnswer = 1;
  state.nextReview = 1;
  state.nextCohort = 1;
  state.nextAttempt = 1;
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
  settings: { passPercent: 60, shuffleQuiz: false, quizTimer: false },
  lessons: [{ id: 'lesson-1', title: '', minutes: 5, lead: '', sections: [{ heading: 'Overview', text: '' }], code: '', lang: 'CODE', key: '', media: [] }],
  quiz: [1, 2, 3].map(n => ({ id: `q${n}`, question: '', options: ['', '', '', ''], correct: 0, explanation: '', topic: '' })),
  instructor: { id: user.id, name: user.name },
  counts: { lessons: 1, questions: 3, minutes: 10, xp: 350, milestones: 2 },
  publishedAt: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  ...fields,
});

const findCourse = (id) => state.courses.find(course => course.id === id);
// Only the course's author may choose a solution; bundled courses have no author, so only the asker may.
const courseOwner = (courseId) => findCourse(courseId)?.instructor?.id || null;

// Learners never receive the answer key, exactly like the real API.
const publicCourse = (course) => ({ ...course, quiz: course.quiz.map(({ correct: _correct, explanation: _explanation, ...question }) => question) });

// Bundled courses are graded by the real API too, so the fake server knows them the same way.
const bundledTarget = (id) => {
  const course = builtInCourses.find(item => item.id === id);
  if (!course) return null;
  return {
    id: course.id,
    key: course.key,
    title: course.title,
    quizId: course.quizId,
    lessonTitles: course.lessonTitles,
    passPercent: course.settings?.passPercent ?? 60,
    quizTimer: Boolean(course.settings?.quizTimer),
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
    title: course.title,
    quizId: `${course.id}-quiz`,
    lessonTitles: course.lessons.map(lesson => lesson.title),
    passPercent: course.settings?.passPercent ?? 60,
    quizTimer: Boolean(course.settings?.quizTimer),
    questions: course.quiz,
  };
};

const gradeQuiz = (target, answers = []) => {
  const submitted = new Map();
  for (const answer of answers) {
    if (answer && typeof answer.id === 'string' && !submitted.has(answer.id)) submitted.set(answer.id, answer);
  }
  const answerReview = target.questions.map(question => {
    const answer = submitted.get(question.id);
    const choice = Number.isInteger(answer?.selected) && answer.selected >= 0 && answer.selected < question.options.length ? answer.selected : -1;
    return {
      topic: question.topic || 'General', question: question.question, options: question.options,
      correct: question.correct, explanation: question.explanation || '', isCorrect: choice === question.correct,
      confidence: CONFIDENCE_LEVELS.includes(answer?.confidence) ? answer.confidence : null,
    };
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
  confidenceStats: emptyConfidenceStats(),
  topicMastery: {}, frozenDates: [], targets: {}, week: { start: '', lessons: 0, xp: 0 },
});
const progressFor = (id) => state.progress.get(id) || emptyProgress();
const ensureEnrollment = (userId, target) => {
  if (!target?.id) return null;
  const existing = state.enrollments.find(item => item.userId === userId && item.courseId === target.id);
  if (existing) return existing;
  const enrollment = { userId, courseId: target.id, courseTitle: target.title, enrolledAt: new Date().toISOString() };
  state.enrollments.push(enrollment);
  state.notifications.push({ id: `notification-${state.notifications.length + 1}`, userId, type: 'enrollment', title: `Enrolled in ${target.title}`, body: 'Pick up where you left off from your dashboard.', link: `#/courses/${target.id}`, read: false, createdAt: new Date().toISOString() });
  return enrollment;
};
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
  ensureEnrollment(state.session.id, target);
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
  ensureEnrollment(state.session.id, target);
  const firstPass = graded.passed && !progress.completedQuizzes.includes(target.quizId);
  const xpEarned = firstPass ? graded.score * XP_PER_QUIZ_ANSWER : 0;
  let next = {
    ...progress,
    xp: progress.xp + xpEarned,
    enrolledCourses: addUnique(progress.enrolledCourses, target.id),
    completedQuizzes: firstPass ? [...progress.completedQuizzes, target.quizId] : progress.completedQuizzes,
    bestScores: { ...progress.bestScores, [target.quizId]: Math.max(graded.score, progress.bestScores[target.quizId] || 0) },
    lastAnswers: { ...progress.lastAnswers, [target.quizId]: graded.answerReview.map(item => item.isCorrect) },
    ...observeAnswers(progress, graded),
  };
  if (graded.passed) next = { ...next, activityDates: addUnique(next.activityDates, today()) };
  next = withCompletion(next, target);
  state.progress.set(state.session.id, next);
  scheduleReviews(target, graded);
  return { ...graded, xpEarned, progress: next };
};

// The same spacing rule the API applies: a wrong answer tomorrow, rights further out. Tests can pull dueAt into the past.
const scheduleReviews = (target, graded) => {
  const dueAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  target.questions.forEach((question, index) => {
    const correct = Boolean(graded.answerReview[index]?.isCorrect);
    const existing = state.reviewItems.find(item => item.userId === state.session.id && item.courseId === target.id && item.questionId === question.id);
    if (existing) {
      const step = reviewStep(existing.streak, correct);
      Object.assign(existing, { dueAt, ...step, lastResult: correct, topic: question.topic || 'General' });
    } else {
      state.reviewItems.push({
        id: `review-${state.nextReview++}`,
        userId: state.session.id,
        courseId: target.id,
        questionId: question.id,
        topic: question.topic || 'General',
        dueAt,
        interval: 1,
        streak: correct ? 1 : 0,
        lastResult: correct,
      });
    }
  });
};

function routes(pathname, method, body, query = {}) {
  const publicCertificate = /^\/api\/certificates\/[^/]+$/.test(pathname) && method === 'GET';
  const publicRecovery = ['/api/auth/forgot-password', '/api/auth/reset-password', '/api/auth/verify-email'].includes(pathname);
  const requiresSession = !publicCertificate && !publicRecovery && !(pathname === '/api/auth/register' || pathname === '/api/auth/login');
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
    const user = { id: email, name: String(name).trim().slice(0, 60), email, role: role === 'instructor' ? 'instructor' : 'learner', password, emailVerified: false };
    state.users.push(user);
    state.session = user;
    state.verifyEmail = email;
    return respond(201, { user: publicUser(user) });
  }
  if (pathname === '/api/auth/login' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = body.password || '';
    const user = state.users.find(item => item.email === email && item.password === password);
    if (!user) return fail(401, 'Email or password is incorrect. If you are new, create an account first.');
    if (user.suspended) return fail(403, 'This account has been suspended. Contact support.');
    state.session = user;
    return respond(200, { user: publicUser(user) });
  }
  if (pathname === '/api/auth/forgot-password' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    if (state.users.some(user => user.email === email)) state.resetEmail = email;
    return respond(202, { message: 'If that email has an account, a one-time reset link has been created.' });
  }
  if (pathname === '/api/auth/reset-password' && method === 'POST') {
    if (body.token !== 'reset-token' || String(body.password || '').length < 8) return fail(400, 'That reset link is invalid or has expired. Request a new one.');
    const user = state.users.find(item => item.email === state.resetEmail) || state.session;
    if (!user) return fail(400, 'That reset link is invalid or has expired. Request a new one.');
    user.password = body.password;
    state.session = null;
    return respond(204, null);
  }
  if (pathname === '/api/auth/request-verification' && method === 'POST') {
    if (state.session.emailVerified) return respond(200, { message: 'Your email is already verified.' });
    state.verifyEmail = state.session.email;
    return respond(202, { message: 'Verification link added to your notifications.' });
  }
  if (pathname === '/api/auth/verify-email' && method === 'POST') {
    if (body.token !== 'verify-token') return fail(400, 'That verification link is invalid or has expired.');
    const user = state.users.find(item => item.email === state.verifyEmail) || state.session;
    if (!user) return fail(400, 'That verification link is invalid or has expired.');
    user.emailVerified = true;
    return respond(200, { message: 'Your email is verified.' });
  }
  if (pathname === '/api/auth/logout' && method === 'POST') { state.session = null; return respond(204, null); }
  if (pathname === '/api/auth/me' && method === 'GET') return respond(200, { user: publicUser(state.session) });
  if (pathname === '/api/auth/me/preferences' && method === 'PATCH') {
    if (body.extraTimePercent !== undefined) {
      if (![0, 25, 50, 100].includes(body.extraTimePercent)) return fail(400, 'Please check the highlighted fields.');
      state.session.extraTimePercent = body.extraTimePercent;
    }
    if (body.weeklyGoalLessons !== undefined) state.session.weeklyGoalLessons = Math.max(0, Math.min(50, Number(body.weeklyGoalLessons) || 0));
    if (body.weeklyGoalXp !== undefined) state.session.weeklyGoalXp = Math.max(0, Math.min(20000, Number(body.weeklyGoalXp) || 0));
    return respond(200, { user: publicUser(state.session) });
  }
  if (pathname === '/api/auth/me' && method === 'PATCH') {
    const name = String(body.name || '').trim();
    if (name.length < 2) return fail(400, 'Please enter your name (at least 2 characters).');
    state.session.name = name.slice(0, 60);
    return respond(200, { user: publicUser(state.session) });
  }
  if (pathname === '/api/auth/me/password' && method === 'PATCH') {
    if (state.session.password !== body.currentPassword) return fail(400, 'Your current password is incorrect.', { fields: [{ path: 'currentPassword', message: 'Your current password is incorrect.' }] });
    if (String(body.newPassword || '').length < 8) return fail(400, 'Use a password with at least 8 characters.');
    state.session.password = body.newPassword;
    state.session = null;
    return respond(204, null);
  }
  if (pathname === '/api/auth/me' && method === 'DELETE') {
    if (state.session.password !== body.password) return fail(400, 'Your password is incorrect.');
    const userId = state.session.id;
    state.users = state.users.filter(user => user.id !== userId);
    state.courses = state.courses.filter(course => course.instructor.id !== userId);
    state.progress.delete(userId);
    state.enrollments = state.enrollments.filter(item => item.userId !== userId);
    state.notifications = state.notifications.filter(item => item.userId !== userId);
    state.quizAttempts = state.quizAttempts.filter(item => item.userId !== userId);
    state.reviewItems = state.reviewItems.filter(item => item.userId !== userId);
    state.cohorts = state.cohorts.filter(cohort => cohort.instructorId !== userId);
    state.session = null;
    return respond(204, null);
  }

  // ---- public certificate verification ----
  if (publicCertificate) {
    const token = decodeURIComponent(pathname.split('/')[3]);
    const record = state.certificates.get(token);
    if (!record) return fail(404, 'That certificate link is not valid.');
    const user = state.users.find(item => item.id === record.userId);
    const progress = progressFor(record.userId);
    if (!user || !progress.completedCourses.includes(record.courseKey)) return fail(404, 'That certificate link is not valid.');
    const bundled = builtInCourses.find(course => course.key === record.courseKey);
    const target = bundled ? bundledTarget(bundled.id) : targetFor(record.courseKey);
    if (!target) return fail(404, 'That certificate’s course no longer exists.');
    const best = progress.bestScores[target.quizId];
    return respond(200, {
      certificate: {
        name: user.name,
        courseTitle: target.title,
        courseKey: record.courseKey,
        issuedAt: progress.completionDates[record.courseKey] || null,
        score: Number.isFinite(best) ? Math.round((best / target.questions.length) * 100) : null,
      },
    });
  }

  // ---- the learner's own certificate token ----
  const certificateMatch = pathname.match(/^\/api\/me\/certificates\/([^/]+)$/);
  if (certificateMatch && method === 'GET') {
    const target = targetFor(decodeURIComponent(certificateMatch[1]));
    if (!target) return fail(404, 'This course does not exist, or it is no longer published.');
    const progress = progressFor(state.session.id);
    if (!progress.completedCourses.includes(target.key)) return fail(400, 'Finish the course before requesting its certificate.');
    const token = `cert-${state.certificates.size + 1}-${state.session.id}`;
    state.certificates.set(token, { userId: state.session.id, courseKey: target.key });
    return respond(200, { token, courseKey: target.key });
  }

  // ---- learner courses ----
  if (pathname === '/api/courses' && method === 'GET') return respond(200, { courses: state.courses.filter(course => course.status === 'published').map(publicCourse) });
  const enrollMatch = pathname.match(/^\/api\/courses\/([^/]+)\/enroll$/);
  if (enrollMatch && method === 'POST') {
    const target = targetFor(decodeURIComponent(enrollMatch[1]));
    if (!target) return fail(404, 'This course does not exist, or it is no longer published.');
    const existed = state.enrollments.some(item => item.userId === state.session.id && item.courseId === target.id);
    const enrollment = ensureEnrollment(state.session.id, target);
    return respond(existed ? 200 : 201, { enrollment: { courseId: enrollment.courseId, courseTitle: enrollment.courseTitle, enrolledAt: enrollment.enrolledAt } });
  }
  if (pathname === '/api/me/enrollments' && method === 'GET') {
    return respond(200, { enrollments: state.enrollments.filter(item => item.userId === state.session.id) });
  }
  if (pathname === '/api/me/notifications' && method === 'GET') {
    return respond(200, { notifications: state.notifications.filter(item => item.userId === state.session.id), unread: state.notifications.filter(item => item.userId === state.session.id && !item.read).length });
  }
  if (pathname === '/api/me/notifications/read-all' && method === 'POST') {
    state.notifications.forEach(item => { if (item.userId === state.session.id) item.read = true; });
    return respond(200, { unread: 0 });
  }
  const notificationRead = pathname.match(/^\/api\/me\/notifications\/([^/]+)\/read$/);
  if (notificationRead && method === 'PATCH') {
    const item = state.notifications.find(entry => entry.id === decodeURIComponent(notificationRead[1]) && entry.userId === state.session.id);
    if (!item) return fail(404, 'That notification does not exist.');
    item.read = true;
    return respond(200, { notification: item, unread: state.notifications.filter(entry => entry.userId === state.session.id && !entry.read).length });
  }

  // ---- chat ----
  const chatMatch = pathname.match(/^\/api\/chat\/([^/]+)\/(messages|presence|stream)$/);
  if (chatMatch) {
    const room = decodeURIComponent(chatMatch[1]);
    const course = room === 'community' ? null : findCourse(room);
    if (room !== 'community' && (!course || (course.status !== 'published' && course.instructor.id !== state.session.id))) return fail(404, 'That chat room does not exist.');
    const title = course?.title || 'Community';
    if (chatMatch[2] === 'messages' && method === 'GET') {
      const page = Math.max(1, Number(query.page) || 1);
      const pageSize = Math.max(1, Number(query.pageSize) || 30);
      const all = state.chatMessages.filter(message => message.room === room);
      const pageItems = all.slice((page - 1) * pageSize, page * pageSize);
      return respond(200, { room: { id: room, title }, messages: pageItems, total: all.length, page, pageSize, hasMore: page * pageSize < all.length });
    }
    if (chatMatch[2] === 'messages' && method === 'POST') {
      const text = String(body.body || '').trim();
      if (!text || text.length > 1000) return fail(400, 'That message could not be read.');
      const message = { id: `chat-${state.nextChat++}`, room, body: text, author: { id: state.session.id, name: state.session.name }, createdAt: new Date().toISOString() };
      state.chatMessages.push(message);
      return respond(201, { message });
    }
    if (chatMatch[2] === 'presence') return respond(200, { room, count: 1 });
  }

  // ---- moderator reports and account access ----
  if (pathname === '/api/instructor/reports' && method === 'GET') {
    if (!['instructor', 'admin'].includes(state.session.role)) return fail(403, 'Only teacher accounts can manage courses.');
    const status = query.status || 'open';
    return respond(200, { reports: state.reports.filter(report => report.status === status) });
  }
  const reportMatch = pathname.match(/^\/api\/instructor\/reports\/([^/]+)(\/content)?$/);
  if (reportMatch) {
    if (!['instructor', 'admin'].includes(state.session.role)) return fail(403, 'Only teacher accounts can manage courses.');
    const report = state.reports.find(item => item.id === decodeURIComponent(reportMatch[1]));
    if (!report) return fail(404, 'That report does not exist.');
    if (reportMatch[2] && method === 'DELETE') {
      if (report.targetType === 'course') return fail(400, 'Unpublish the course from the studio instead of deleting it from a report.');
      report.status = 'resolved';
      return respond(200, { report: { id: report.id, status: report.status } });
    }
    if (method === 'PATCH') {
      report.status = ['resolved', 'dismissed'].includes(body.status) ? body.status : report.status;
      report.resolutionNote = body.note || '';
      return respond(200, { report: { id: report.id, status: report.status, resolutionNote: report.resolutionNote } });
    }
  }
  if (pathname === '/api/admin/users' && method === 'GET') {
    if (state.session.role !== 'admin') return fail(403, 'Only platform moderators can do that.');
    const search = String(query.search || '').toLowerCase();
    const users = state.users
      .filter(user => !search || `${user.name} ${user.email}`.toLowerCase().includes(search))
      .map(user => ({ id: user.id, name: user.name, email: user.email, role: user.role, suspended: Boolean(user.suspended), emailVerified: Boolean(user.emailVerified), createdAt: new Date().toISOString() }));
    return respond(200, { users });
  }
  const adminUserMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
  if (adminUserMatch && method === 'PATCH') {
    if (state.session.role !== 'admin') return fail(403, 'Only platform moderators can do that.');
    if (String(state.session.id) === decodeURIComponent(adminUserMatch[1])) return fail(400, 'You cannot suspend your own account.');
    const user = state.users.find(item => item.id === decodeURIComponent(adminUserMatch[1]));
    if (!user) return fail(404, 'That account does not exist.');
    user.suspended = Boolean(body.suspended);
    return respond(200, { user: { id: user.id, name: user.name, email: user.email, suspended: user.suspended } });
  }

  // ---- optional billing and AI ----
  if (pathname === '/api/billing/status' && method === 'GET') {
    return respond(200, { ...state.billing, premium: Boolean(state.billing.premium) });
  }
  if (pathname === '/api/billing/checkout' && method === 'POST') {
    if (!state.billing.configured) return fail(503, 'Payments are not configured yet.', { code: 'BILLING_SETUP' });
    return respond(200, { url: 'https://checkout.stripe.test/session' });
  }
  if (pathname === '/api/ai/tutor' && method === 'POST') {
    if (String(body.question || '').trim().length < 3) return fail(400, 'Ask a slightly longer question.');
    if (!state.aiConfigured) return fail(503, 'The AI tutor is not configured yet.', { code: 'AI_SETUP', setup: 'OPENAI_API_KEY' });
    state.aiCalls += 1;
    return respond(200, { answer: `Hint for ${body.lessonTitle || 'this lesson'}: trace the loop one step at a time.`, remaining: Math.max(0, 5 - state.aiCalls) });
  }
  if (/^\/api\/courses\/[^/]+$/.test(pathname) && method === 'GET') {
    const id = decodeURIComponent(pathname.split('/')[3]);
    const course = findCourse(id);
    if (!course || (course.status !== 'published' && course.instructor.id !== state.session.id)) return fail(404, 'This course does not exist, or it is no longer published.');
    return respond(200, { course: course.instructor.id === state.session.id ? course : publicCourse(course) });
  }

  const quizMatch = pathname.match(/^\/api\/courses\/([^/]+)\/quiz\/(check|review|attempt|start|expire)$/);
  if (quizMatch && (method === 'POST' || method === 'PUT')) {
    const courseId = decodeURIComponent(quizMatch[1]);
    const target = targetFor(courseId);
    if (!target) return fail(404, 'This course does not exist, or it is no longer published.');
    if (quizMatch[2] === 'start') {
      if (!target.questions.length) return fail(400, 'This quiz has no questions yet.');
      const extraTime = 1 + (state.session.extraTimePercent || 0) / 100;
      const deadline = target.quizTimer ? Date.now() + quizWindowMs(target.questions.length) * extraTime : null;
      const attempt = { id: `attempt-${state.nextAttempt++}`, userId: state.session.id, courseId: target.id, courseTitle: target.title, deadline, submitted: false, answers: [], result: null };
      state.quizAttempts.push(attempt);
      return respond(201, { attemptId: attempt.id, deadline: deadline ? new Date(deadline).toISOString() : null, remainingMs: deadline ? deadline - Date.now() : null });
    }
    if (quizMatch[2] === 'check' || quizMatch[2] === 'review') {
      // Instant feedback belongs to an open attempt. Review is open here because component tests hand the page its
      // progress as a fixture rather than writing it through the fake server.
      const open = state.quizAttempts.find(item => item.id === body.attemptId && item.userId === state.session.id && item.courseId === target.id && !item.submitted);
      if (quizMatch[2] === 'check' && !open) return fail(409, 'This question can only be checked during an open attempt. Start the quiz again.');
      const question = target.questions.find(item => item.id === body.questionId);
      if (!question) return fail(404, 'That question is not part of this quiz.');
      return respond(200, { correct: body.selected === question.correct, correctIndex: question.correct, explanation: question.explanation || '', options: question.options, topic: question.topic || 'General', selected: body.selected });
    }
    const attempt = state.quizAttempts.find(item => item.id === body.attemptId && item.userId === state.session.id && item.courseId === target.id);
    if (!attempt) return fail(404, 'Start the quiz before submitting it.');
    if (method === 'PUT') {
      if (attempt.submitted) return fail(409, 'This attempt is no longer open for answers.');
      if (attempt.deadline && Date.now() > attempt.deadline + QUIZ_EXPIRY_MS) return fail(409, 'This attempt is no longer open for answers.');
      attempt.answers = body.answers || [];
      return respond(200, { saved: attempt.answers.length });
    }
    if (attempt.submitted) {
      if (quizMatch[2] === 'expire' && attempt.result) return respond(200, attempt.result);
      return fail(409, 'This attempt was already submitted.');
    }
    if (quizMatch[2] === 'expire') {
      if (!attempt.deadline) return fail(409, 'This attempt is not timed.');
      if (Date.now() < attempt.deadline) return fail(409, 'This attempt is still open. Submit it normally.');
      if (Date.now() > attempt.deadline + QUIZ_EXPIRY_MS) return fail(409, 'The deadline for this attempt has passed.');
    } else if (attempt.deadline && Date.now() > attempt.deadline) {
      return fail(409, 'Time ran out on this attempt. Start the quiz again.');
    }
    attempt.submitted = true;
    attempt.submittedAt = new Date().toISOString();
    attempt.result = awardQuiz(target, gradeQuiz(target, quizMatch[2] === 'expire' ? attempt.answers : (body.answers || [])));
    return respond(200, attempt.result);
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
        media: (lesson.media || []).map(item => ({ type: item.type || 'link', url: item.url || '', title: item.title || '' })),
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
      const started = state.enrollments.some(item => item.userId === state.session.id && item.courseId === target.id)
        || progress.enrolledCourses.includes(courseId) || progress.completedQuizzes.includes(target.quizId)
        || progress.completedLessons.some(key => key.startsWith(`${target.key}: `));
      if (!started) return fail(403, 'Start the course before reviewing it — finish a lesson or the quiz first.');
      if (target.instructor?.id === state.session.id) return fail(403, 'You cannot review a course you teach.');
      const review = { id: mine?.id || `review-${courseId}-${state.session.id}`, userId: state.session.id, userName: state.session.name, rating, comment: text, updatedAt: new Date().toISOString() };
      state.reviews.set(courseId, [...list().filter(item => item.userId !== state.session.id), review]);
      return respond(200, { review: publicReview(review), summary: summaryOf(list()) });
    }
  }

  // ---- lesson Q&A ----
  const discussionReason = 'Start this course before joining the discussion — finish a lesson or the quiz first.';
  const startedCourse = (target) => {
    const progress = progressFor(state.session.id);
    return state.enrollments.some(item => item.userId === state.session.id && item.courseId === target.id)
      || progress.enrolledCourses.includes(target.id)
      || progress.completedQuizzes.includes(target.quizId)
      || progress.completedLessons.some(key => key.startsWith(`${target.key}: `));
  };
  const canDiscuss = (target) => state.session.role === 'instructor' || startedCourse(target);
  const publicAnswer = (answer) => ({
    id: answer.id,
    body: answer.body,
    author: answer.author,
    instructor: answer.author.role === 'instructor',
    upvotes: answer.upvotes.length,
    voted: answer.upvotes.includes(state.session.id),
    accepted: Boolean(answer.accepted),
    createdAt: answer.createdAt,
  });
  const publicQuestion = (question) => ({
    id: question.id,
    body: question.body,
    author: question.author,
    instructor: question.author.role === 'instructor',
    createdAt: question.createdAt,
    canAccept: question.author.id === state.session.id || courseOwner(question.courseId) === state.session.id,
    answers: state.answers
      .filter(answer => answer.questionId === question.id)
      .map(publicAnswer)
      .sort((a, b) => Number(b.accepted) - Number(a.accepted) || b.upvotes - a.upvotes || a.createdAt.localeCompare(b.createdAt)),
  });
  const currentAuthor = () => ({ id: state.session.id, name: state.session.name, role: state.session.role });

  const questionsMatch = pathname.match(/^\/api\/courses\/([^/]+)\/questions$/);
  if (questionsMatch) {
    const target = targetFor(decodeURIComponent(questionsMatch[1]));
    if (!target) return fail(404, 'This course does not exist, or it is no longer published.');
    const allowed = canDiscuss(target);
    const lesson = String((method === 'GET' ? query.lesson : body.lesson) || '').trim();
    if (!target.lessonTitles.includes(lesson)) return fail(404, 'That lesson is not part of this course.');

    if (method === 'GET') {
      const questions = state.questions
        .filter(question => question.courseId === target.id && question.lesson === lesson)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return respond(200, { lesson, canPost: allowed, reason: allowed ? '' : discussionReason, questions: questions.map(publicQuestion) });
    }
    if (method === 'POST') {
      if (!allowed) return fail(403, discussionReason);
      const text = String(body.body || '').trim();
      if (text.length < 5) return fail(400, 'Write at least 5 characters.');
      if (text.length > 800) return fail(400, 'Keep your question to 800 characters or fewer.');
      const question = { id: `question-${state.nextQuestion++}`, courseId: target.id, lesson, body: text, author: currentAuthor(), createdAt: new Date().toISOString() };
      state.questions.push(question);
      return respond(201, { question: publicQuestion(question) });
    }
  }

  const answersMatch = pathname.match(/^\/api\/questions\/([^/]+)\/answers$/);
  if (answersMatch && method === 'POST') {
    const question = state.questions.find(item => item.id === decodeURIComponent(answersMatch[1]));
    if (!question) return fail(404, 'That question does not exist.');
    const target = targetFor(question.courseId);
    if (!target) return fail(404, 'This course does not exist, or it is no longer published.');
    if (!canDiscuss(target)) return fail(403, discussionReason);
    const text = String(body.body || '').trim();
    if (text.length < 5) return fail(400, 'Write at least 5 characters.');
    if (text.length > 800) return fail(400, 'Keep your answer to 800 characters or fewer.');
    const answer = { id: `answer-${state.nextAnswer++}`, questionId: question.id, body: text, author: currentAuthor(), upvotes: [], createdAt: new Date().toISOString() };
    state.answers.push(answer);
    return respond(201, { answer: publicAnswer(answer) });
  }

  const acceptMatch = pathname.match(/^\/api\/answers\/([^/]+)\/accept$/);
  if (acceptMatch && method === 'PUT') {
    const answer = state.answers.find(item => item.id === decodeURIComponent(acceptMatch[1]));
    if (!answer) return fail(404, 'That answer does not exist.');
    const question = state.questions.find(item => item.id === answer.questionId);
    if (!question) return fail(404, 'That answer does not exist.');
    if (question.author.id !== state.session.id && courseOwner(question.courseId) !== state.session.id) {
      return fail(403, 'Only the learner who asked, or this course’s instructor, can accept an answer.');
    }
    const accepting = !answer.accepted;
    state.answers.filter(item => item.questionId === question.id).forEach(item => { item.accepted = false; });
    if (accepting) answer.accepted = true;
    return respond(200, { question: publicQuestion(question) });
  }

  const voteMatch = pathname.match(/^\/api\/answers\/([^/]+)\/vote$/);
  if (voteMatch && method === 'PUT') {
    const answer = state.answers.find(item => item.id === decodeURIComponent(voteMatch[1]));
    if (!answer) return fail(404, 'That answer does not exist.');
    const question = state.questions.find(item => item.id === answer.questionId);
    const target = question ? targetFor(question.courseId) : null;
    if (!target) return fail(404, 'This course does not exist, or it is no longer published.');
    if (!canDiscuss(target)) return fail(403, discussionReason);
    if (answer.author.id === state.session.id) return fail(403, 'You cannot upvote your own answer.');
    const index = answer.upvotes.indexOf(state.session.id);
    if (index >= 0) answer.upvotes.splice(index, 1);
    else answer.upvotes.push(state.session.id);
    return respond(200, { answer: publicAnswer(answer) });
  }

  // ---- review queue ----
  if (pathname === '/api/me/review-queue' && method === 'GET') {
    const due = state.reviewItems
      .filter(item => item.userId === state.session.id && new Date(item.dueAt) <= new Date())
      .map(item => {
        const target = targetFor(item.courseId);
        const question = target?.questions.find(entry => entry.id === item.questionId);
        if (!question) return null;
        return { id: item.id, courseId: item.courseId, courseTitle: target.title, questionId: item.questionId, topic: item.topic, dueAt: item.dueAt, question: question.question, options: question.options };
      })
      .filter(Boolean);
    return respond(200, { due, total: due.length });
  }

  const reviewItemMatch = pathname.match(/^\/api\/me\/review-queue\/([^/]+)$/);
  if (reviewItemMatch && method === 'POST') {
    const item = state.reviewItems.find(entry => entry.id === decodeURIComponent(reviewItemMatch[1]) && entry.userId === state.session.id);
    if (!item) return fail(404, 'That review is no longer waiting.');
    const target = targetFor(item.courseId);
    const question = target?.questions.find(entry => entry.id === item.questionId);
    if (!question) return fail(404, 'That question is no longer part of the course.');
    const correct = body.selected === question.correct;
    Object.assign(item, reviewStep(item.streak, correct));
    item.dueAt = new Date(Date.now() + item.interval * 24 * 60 * 60 * 1000).toISOString();
    item.lastResult = correct;
    return respond(200, { correct, correctIndex: question.correct, explanation: question.explanation || '', nextDue: item.dueAt, interval: item.interval });
  }

  // ---- cohorts ----
  if (pathname === '/api/cohorts' && method === 'POST') {
    if (state.session.role !== 'instructor') return fail(403, 'Only teacher accounts can manage courses.');
    const target = targetFor(String(body.courseId || ''));
    if (!target) return fail(404, 'That course does not exist, or it is no longer published.');
    if (String(body.name || '').trim().length < 2) return fail(400, 'Give the cohort a name (at least 2 characters).');
    const number = state.nextCohort++;
    const cohort = {
      id: `cohort-${number}`, instructorId: state.session.id, name: String(body.name).trim(),
      code: `C${String(number).padStart(5, '0')}`, courseId: target.id, dueAt: body.dueAt || null, members: [], createdAt: new Date().toISOString(),
    };
    state.cohorts.push(cohort);
    return respond(201, { cohort: { id: cohort.id, name: cohort.name, code: cohort.code, courseId: cohort.courseId, courseTitle: target.title, dueAt: cohort.dueAt, members: 0, completed: 0, completionRate: 0, weakTopics: [] } });
  }
  if (pathname === '/api/cohorts' && method === 'GET') {
    if (state.session.role !== 'instructor') return fail(403, 'Only teacher accounts can manage courses.');
    const cohorts = state.cohorts.filter(cohort => cohort.instructorId === state.session.id).map(cohort => {
      const target = targetFor(cohort.courseId);
      const members = [...new Set(cohort.members.map(String))];
      const completed = target ? members.filter(id => progressFor(id).completedCourses.includes(target.key)).length : 0;
      return {
        id: cohort.id, name: cohort.name, code: cohort.code, courseId: cohort.courseId,
        courseTitle: target?.title || 'Course unavailable', dueAt: cohort.dueAt,
        members: members.length, completed,
        completionRate: members.length ? Math.round((completed / members.length) * 100) : 0,
        weakTopics: cohortWeakTopics(members.map(id => progressFor(id).topicMastery), target ? target.questions.map(question => question.topic) : []),
      };
    });
    return respond(200, { cohorts });
  }
  if (pathname === '/api/me/cohorts' && method === 'GET') {
    const cohorts = state.cohorts.filter(cohort => cohort.members.includes(state.session.id)).map(cohort => {
      const target = targetFor(cohort.courseId);
      const teacher = state.users.find(user => user.id === cohort.instructorId);
      return { id: cohort.id, name: cohort.name, courseId: cohort.courseId, courseTitle: target?.title || 'Course unavailable', teacher: teacher?.name || 'Teacher', dueAt: cohort.dueAt, completed: Boolean(target && progressFor(state.session.id).completedCourses.includes(target.key)) };
    });
    return respond(200, { cohorts });
  }
  if (pathname === '/api/cohorts/join' && method === 'POST') {
    const code = String(body.code || '').trim().toUpperCase();
    const cohort = state.cohorts.find(item => item.code === code);
    if (!cohort) return fail(404, 'No cohort uses that code. Check it with your teacher.');
    if (!cohort.members.includes(state.session.id)) cohort.members.push(state.session.id);
    const target = targetFor(cohort.courseId);
    return respond(200, { cohort: { id: cohort.id, name: cohort.name, courseTitle: target?.title || 'Course unavailable' } });
  }
  const cohortMatch = pathname.match(/^\/api\/cohorts\/([^/]+)(\/me)?$/);
  if (cohortMatch && method === 'DELETE') {
    const cohort = state.cohorts.find(item => item.id === decodeURIComponent(cohortMatch[1]));
    if (!cohort) return fail(404, 'That cohort does not exist.');
    if (cohortMatch[2]) {
      cohort.members = cohort.members.filter(id => id !== state.session.id);
      return respond(204, null);
    }
    if (cohort.instructorId !== state.session.id) return fail(404, 'That cohort does not exist.');
    state.cohorts = state.cohorts.filter(item => item !== cohort);
    return respond(204, null);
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
  if (pathname === '/api/me/quiz-attempts' && method === 'GET') {
    const attempts = state.quizAttempts
      .filter(item => item.userId === state.session.id && item.submitted)
      .sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt))
      .map(item => ({
        id: item.id, courseId: item.courseId, courseTitle: item.courseTitle || 'Course',
        submittedAt: item.submittedAt, deadline: item.deadline ? new Date(item.deadline).toISOString() : null,
        score: item.result?.score ?? null, total: item.result?.total ?? null, passed: item.result?.passed ?? null,
        xpEarned: item.result?.xpEarned ?? 0, answerReview: item.result?.answerReview || [],
      }));
    return respond(200, { attempts });
  }
  if (pathname === '/api/me/progress' && method === 'GET') {
    return respond(200, { progress: state.progress.get(state.session.id) || null, version: 0 });
  }
  if (pathname === '/api/me/progress' && method === 'PUT') {
    const current = progressFor(state.session.id);
    const incoming = body.progress || {};
    const next = { ...current };
    for (const field of ['notes', 'bookmarks', 'seenAchievements', 'enrolledCourses', 'savedCourses', 'targets']) {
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
    const query = Object.fromEntries(new URLSearchParams(url.split('?')[1] || ''));
    return routes(pathname, (options.method || 'GET').toUpperCase(), bodyOf(options), query);
  };
}
