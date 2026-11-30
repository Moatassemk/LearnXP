import { api } from './api.js';

export const createReport = (report) => api('/reports', { method: 'POST', body: report });
export const listReports = async (status = 'open') => (await api(`/instructor/reports?status=${encodeURIComponent(status)}`)).reports;
export const resolveReport = async (id, status, note = '') => (await api(`/instructor/reports/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status, note } })).report;
export const removeReportedContent = async (id) => (await api(`/instructor/reports/${encodeURIComponent(id)}/content`, { method: 'DELETE' })).report;
