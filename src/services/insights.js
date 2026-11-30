// The review queue is composed by the API from the server's own schedule, so nothing here can add or postpone a card.
import { api } from './api.js';

export const fetchReviewQueue = () => api('/me/review-queue');
export const answerReview = (id, selected) => api(`/me/review-queue/${encodeURIComponent(id)}`, { method: 'POST', body: { selected } });
