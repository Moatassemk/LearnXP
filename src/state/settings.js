// User preferences. Only known boolean keys are ever accepted, so an import file can't inject anything else.
export const DEFAULT_SETTINGS = { dailyReminder: true, achievementNotifications: true, weeklySummary: false, quizTimer: false, darkMode: false };

export function normalizeSettings(saved) {
  const result = { ...DEFAULT_SETTINGS };
  if (saved && typeof saved === 'object') for (const key of Object.keys(DEFAULT_SETTINGS)) if (typeof saved[key] === 'boolean') result[key] = saved[key];
  return result;
}
