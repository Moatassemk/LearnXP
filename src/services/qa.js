// Lesson Q&A. The API decides who may post, validates the lesson and counts upvotes.
import { api } from './api.js';

const coursePath = (courseId) => `/courses/${encodeURIComponent(courseId)}`;

export const fetchQuestions = (courseId, lesson) => api(`${coursePath(courseId)}/questions?lesson=${encodeURIComponent(lesson)}`);
export const askQuestion = (courseId, lesson, body) => api(`${coursePath(courseId)}/questions`, { method: 'POST', body: { lesson, body } });
export const postAnswer = (questionId, body) => api(`/questions/${encodeURIComponent(questionId)}/answers`, { method: 'POST', body: { body } });
export const toggleAnswerVote = (answerId) => api(`/answers/${encodeURIComponent(answerId)}/vote`, { method: 'PUT', body: {} });
export const acceptAnswer = (answerId) => api(`/answers/${encodeURIComponent(answerId)}/accept`, { method: 'PUT', body: {} });
