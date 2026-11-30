import { api } from './api.js';

export const listQuestionBanks = async () => (await api('/instructor/question-banks')).banks;
export const createQuestionBank = async (bank) => (await api('/instructor/question-banks', { method: 'POST', body: bank })).bank;
export const updateQuestionBank = async (id, bank) => (await api(`/instructor/question-banks/${encodeURIComponent(id)}`, { method: 'PUT', body: bank })).bank;
export const deleteQuestionBank = (id) => api(`/instructor/question-banks/${encodeURIComponent(id)}`, { method: 'DELETE' });
