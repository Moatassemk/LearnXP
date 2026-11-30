// Where a class is weak within the course it was assigned — never what one learner scored. Each topic is averaged
// over the members who have answered questions on it, and only appears once at least two learners have, so the figure
// can never stand in for a single person's record. `topics` limits the summary to the cohort's course, because mastery
// is tracked across every course a learner studies. Shared by the API and the in-memory test double.
const MIN_TOPIC_LEARNERS = 2;
const topicName = (value) => String(value || '').trim() || 'General';

export function cohortWeakTopics(masteries = [], topics = null) {
  const allowed = topics ? new Set(topics.map(topicName)) : null;
  const totals = new Map();
  for (const mastery of masteries) {
    if (!mastery || typeof mastery !== 'object' || Array.isArray(mastery)) continue;
    for (const [topic, entry] of Object.entries(mastery)) {
      if (allowed && !allowed.has(topic)) continue;
      if (!Number.isFinite(entry?.score)) continue;
      const bucket = totals.get(topic) || { total: 0, learners: 0 };
      bucket.total += Math.min(1, Math.max(0, entry.score));
      bucket.learners += 1;
      totals.set(topic, bucket);
    }
  }
  return [...totals.entries()]
    .map(([topic, { total, learners }]) => ({ topic, score: Math.round((total / learners) * 100) / 100, learners }))
    .filter(item => item.learners >= MIN_TOPIC_LEARNERS)
    .sort((a, b) => a.score - b.score || b.learners - a.learners || a.topic.localeCompare(b.topic));
}
