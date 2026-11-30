// A spreadsheet-friendly export of one course's insights: the roster and the per-question difficulty table.
const cell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;

export function insightsCsv(course, stats = {}) {
  const rows = [['Course', course?.title || 'Course'], []];
  rows.push(['Learner', 'Progress %', 'Completed', 'Last active', 'Inactive 7+ days']);
  for (const learner of stats.learners || []) {
    rows.push([learner.name, learner.percent, learner.done ? 'yes' : 'no', learner.lastSeen ? String(learner.lastSeen).slice(0, 10) : '', learner.inactive ? 'yes' : 'no']);
  }
  rows.push([]);
  rows.push(['Question', 'Attempts', 'Correct %', 'Discrimination']);
  (stats.questions || []).forEach((question, index) => {
    rows.push([`${index + 1}. ${question.question}`, question.attempts, question.correctPct ?? '', question.discrimination ?? '']);
  });
  return rows.map(row => row.map(cell).join(',')).join('\n');
}
