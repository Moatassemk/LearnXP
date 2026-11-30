// Cohorts: teachers assign a course to a group; learners join with a code.
import { api } from './api.js';

export const listCohorts = async () => (await api('/cohorts')).cohorts;
export const getCohort = async (id) => (await api(`/cohorts/${encodeURIComponent(id)}`)).cohort;
export const updateCohort = async (id, payload) => (await api(`/cohorts/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload })).cohort;
export const removeCohortMember = (id, userId) => api(`/cohorts/${encodeURIComponent(id)}/members/${encodeURIComponent(userId)}`, { method: 'DELETE' });
export const remindCohort = async (id) => api(`/cohorts/${encodeURIComponent(id)}/remind`, { method: 'POST', body: {} });
export const createCohort = async (payload) => (await api('/cohorts', { method: 'POST', body: payload })).cohort;
export const deleteCohort = (id) => api(`/cohorts/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const listMyCohorts = async () => (await api('/me/cohorts')).cohorts;
export const joinCohort = async (code) => (await api('/cohorts/join', { method: 'POST', body: { code } })).cohort;
export const leaveCohort = (id) => api(`/cohorts/${encodeURIComponent(id)}/me`, { method: 'DELETE' });
