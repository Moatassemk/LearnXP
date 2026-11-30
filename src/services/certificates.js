// Certificates are signed by the API; the verification page can open the public endpoint without a session.
import { api } from './api.js';

export const fetchMyCertificate = (courseId) => api(`/me/certificates/${encodeURIComponent(courseId)}`);
export const verifyCertificate = async (token) => (await api(`/certificates/${encodeURIComponent(token)}`)).certificate;
