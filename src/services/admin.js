import { api } from './api.js';

export const listAdminUsers = (search = '') => api(`/admin/users?search=${encodeURIComponent(search)}`).then(data => data.users);
export const setUserSuspended = (id, suspended) => api(`/admin/users/${id}`, { method: 'PATCH', body: { suspended } }).then(data => data.user);
