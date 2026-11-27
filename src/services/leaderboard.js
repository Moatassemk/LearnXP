// The leaderboard is ranked by the API from every account's recorded progress, so it is the same on every device.
import { api } from './api.js';

export const fetchLeaderboard = async () => (await api('/leaderboard')).rows;
