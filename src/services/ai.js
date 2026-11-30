import { api } from './api.js';

export const askTutor = (courseId, lessonTitle, question) => api('/ai/tutor', { method: 'POST', body: { courseId, lessonTitle, question } });
export const draftQuestions = (courseId, lessonTitle, count = 3) => api('/ai/draft-questions', { method: 'POST', body: { courseId, lessonTitle, count } });
