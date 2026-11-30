import { api } from './api.js';

export const getBillingStatus = () => api('/billing/status');
export const startCheckout = () => api('/billing/checkout', { method: 'POST', body: {} }).then(data => data.url);
export const openBillingPortal = () => api('/billing/portal', { method: 'POST', body: {} }).then(data => data.url);
