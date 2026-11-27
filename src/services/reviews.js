// Course reviews. The API decides who may review and keeps one review per learner per course.
import { api } from './api.js';

const path = (courseId) => `/courses/${encodeURIComponent(courseId)}`;

export const fetchReviews = (courseId) => api(`${path(courseId)}/reviews`);
// One request for every card on the Courses page.
export const fetchReviewSummaries = async (courseIds) => (courseIds.length ? (await api(`/reviews?ids=${encodeURIComponent(courseIds.join(','))}`)).summaries : {});
export const saveReview = (courseId, { rating, comment }) => api(`${path(courseId)}/review`, { method: 'PUT', body: { rating, comment } });
export const deleteReview = (courseId) => api(`${path(courseId)}/review`, { method: 'DELETE' });
