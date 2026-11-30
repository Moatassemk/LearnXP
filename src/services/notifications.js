import { api } from './api.js';

export const listNotifications = () => api('/me/notifications');
export const markNotificationRead = (id) => api(`/me/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH', body: {} });
export const markAllNotificationsRead = () => api('/me/notifications/read-all', { method: 'POST', body: {} });
