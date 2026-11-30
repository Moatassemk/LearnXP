// Course endpoints. The studio speaks in plain drafts and these functions translate to/from the API.
import { api } from './api.js';

const query = (params) => {
  const search = new URLSearchParams(Object.entries(params).filter(([, value]) => value != null && value !== ''));
  const text = search.toString();
  return text ? `?${text}` : '';
};

export const listPublishedCourses = async (params = {}) => (await api(`/courses${query(params)}`)).courses;
export const listPublishedCoursePage = (params = {}) => api(`/courses${query(params)}`);
export const enrollCourse = (courseId) => api(`/courses/${encodeURIComponent(courseId)}/enroll`, { method: 'POST' });
export const listEnrollments = async () => (await api('/me/enrollments')).enrollments;
export const getCourse = async (idOrSlug) => (await api(`/courses/${encodeURIComponent(idOrSlug)}`)).course;

export const listMyCourses = async () => (await api('/instructor/courses')).courses;
export const createCourse = async () => (await api('/instructor/courses', { method: 'POST' })).course;
export const saveCourse = async (id, course, version) => api(`/instructor/courses/${encodeURIComponent(id)}`, { method: 'PUT', body: { course, version } });
export const publishCourse = async (id) => (await api(`/instructor/courses/${encodeURIComponent(id)}/publish`, { method: 'POST' })).course;
export const unpublishCourse = async (id) => (await api(`/instructor/courses/${encodeURIComponent(id)}/unpublish`, { method: 'POST' })).course;
export const duplicateCourse = async (id) => (await api(`/instructor/courses/${encodeURIComponent(id)}/duplicate`, { method: 'POST' })).course;
export const deleteCourse = (id) => api(`/instructor/courses/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const courseStats = async (id) => (await api(`/instructor/courses/${encodeURIComponent(id)}/stats`)).stats;

// Quiz answers never come down with a course: grading happens here, one answer at a time for the instant feedback,
// then once for the whole attempt (whose result is the one the app records).
// The check names the open attempt it belongs to, because the API only reveals an answer inside one.
export const checkQuizAnswer = (courseId, attemptId, questionId, selected) => api(`/courses/${encodeURIComponent(courseId)}/quiz/check`, { method: 'POST', body: { attemptId, questionId, selected } });
// Practice revisits questions from an already graded attempt, so it needs no open attempt of its own.
export const reviewQuizAnswer = (courseId, questionId, selected) => api(`/courses/${encodeURIComponent(courseId)}/quiz/review`, { method: 'POST', body: { questionId, selected } });
// The API issues the attempt (and its deadline when the timer is on); only that attempt can be submitted, once.
export const startQuizAttempt = (courseId) => api(`/courses/${encodeURIComponent(courseId)}/quiz/start`, { method: 'POST' });
export const gradeQuizAttempt = (courseId, attemptId, answers) => api(`/courses/${encodeURIComponent(courseId)}/quiz/attempt`, { method: 'POST', body: { attemptId, answers } });
// The attempt owns its selections; this save is what the deadline path later grades.
export const saveQuizAnswers = (courseId, attemptId, answers) => api(`/courses/${encodeURIComponent(courseId)}/quiz/attempt`, { method: 'PUT', body: { attemptId, answers } });
// At the attempt deadline the API grades the stored answers; the normal submission route stays strict.
export const expireQuizAttempt = (courseId, attemptId) => api(`/courses/${encodeURIComponent(courseId)}/quiz/expire`, { method: 'POST', body: { attemptId } });
export const listQuizAttempts = async () => (await api('/me/quiz-attempts')).attempts;

// Learner progress. The API decides XP, quiz passes and course completion; the browser only reports what happened.
export const fetchProgress = () => api('/me/progress');
export const pushProgress = (progress) => api('/me/progress', { method: 'PUT', body: { progress: {
  notes: progress.notes, bookmarks: progress.bookmarks, seenAchievements: progress.seenAchievements,
  enrolledCourses: progress.enrolledCourses, savedCourses: progress.savedCourses, targets: progress.targets,
} } });
export const completeLessonRequest = (courseId, lessonTitle) => api('/me/lessons', { method: 'POST', body: { courseId, lessonTitle } });
export const clearProgress = () => api('/me/progress', { method: 'DELETE' });
