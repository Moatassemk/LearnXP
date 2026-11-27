// Course endpoints. The studio speaks in plain drafts and these functions translate to/from the API.
import { api } from './api.js';

const query = (params) => {
  const search = new URLSearchParams(Object.entries(params).filter(([, value]) => value != null && value !== ''));
  const text = search.toString();
  return text ? `?${text}` : '';
};

export const listPublishedCourses = async (params = {}) => (await api(`/courses${query(params)}`)).courses;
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
export const checkQuizAnswer = (courseId, questionId, selected) => api(`/courses/${encodeURIComponent(courseId)}/quiz/check`, { method: 'POST', body: { questionId, selected } });
export const gradeQuizAttempt = (courseId, answers) => api(`/courses/${encodeURIComponent(courseId)}/quiz/attempt`, { method: 'POST', body: { answers } });

// Learner progress. The API decides XP, quiz passes and course completion; the browser only reports what happened.
export const fetchProgress = () => api('/me/progress');
export const pushProgress = (progress) => api('/me/progress', { method: 'PUT', body: { progress: {
  notes: progress.notes, bookmarks: progress.bookmarks, seenAchievements: progress.seenAchievements,
  enrolledCourses: progress.enrolledCourses, savedCourses: progress.savedCourses,
} } });
export const completeLessonRequest = (courseId, lessonTitle) => api('/me/lessons', { method: 'POST', body: { courseId, lessonTitle } });
export const clearProgress = () => api('/me/progress', { method: 'DELETE' });
