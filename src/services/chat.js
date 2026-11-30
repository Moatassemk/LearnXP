import { api } from './api.js';

export const listMessages = (room, page = 1) => api(`/chat/${encodeURIComponent(room)}/messages?page=${page}&pageSize=30`);
export const sendMessage = async (room, body) => (await api(`/chat/${encodeURIComponent(room)}/messages`, { method: 'POST', body: { body } })).message;
export const chatStreamUrl = (room) => `/api/chat/${encodeURIComponent(room)}/stream`;
