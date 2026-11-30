// User preferences. Only known boolean keys are ever accepted, so an import file can't inject anything else.
// The quiz timer is not here: it is saved on the account, because the API uses it to issue attempt deadlines.
const FONT_SCALES = ['standard', 'large', 'xlarge'];
export const DEFAULT_SETTINGS = {
  dailyReminder: true, achievementNotifications: true, weeklySummary: false, darkMode: false,
  fontScale: 'standard', reduceMotion: false, highContrast: false, dyslexiaFont: false,
};

export function normalizeSettings(saved) {
  const result = { ...DEFAULT_SETTINGS };
  if (!saved || typeof saved !== 'object') return result;
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (key === 'fontScale') result.fontScale = FONT_SCALES.includes(saved.fontScale) ? saved.fontScale : 'standard';
    else if (typeof saved[key] === 'boolean') result[key] = saved[key];
  }
  return result;
}
