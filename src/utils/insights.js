// Display helpers for the server-computed learning signals. They only format what the API already decided.
export const CONFIDENCE_LABELS = [['high', 'Certain'], ['medium', 'Fairly sure'], ['low', 'Guessing']];

export const confidenceRows = (stats) => CONFIDENCE_LABELS.map(([key, label]) => {
  const entry = stats?.[key] || { attempts: 0, correct: 0 };
  return {
    key,
    label,
    attempts: entry.attempts,
    accuracy: entry.attempts ? Math.round((entry.correct / entry.attempts) * 100) : null,
  };
});

// Certain answers that were wrong are the useful warning sign: it means the learner thinks they know it.
export function calibrationSummary(stats = {}) {
  const rows = confidenceRows(stats);
  const total = rows.reduce((sum, row) => sum + row.attempts, 0);
  const certain = rows.find(row => row.key === 'high');
  return { total, rows, overconfident: Boolean(certain?.attempts) && certain.accuracy < 80 };
}

export const masteryTopics = (mastery) => Object.entries(mastery || {})
  .filter(([, entry]) => Number.isFinite(entry?.score))
  .map(([topic, entry]) => ({ topic, ...entry, percent: Math.round(entry.score * 100) }))
  .sort((a, b) => a.score - b.score);
