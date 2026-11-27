// Turns "progress before -> progress after" into things worth telling the learner about (toasts).
import { earnedKeys, MILESTONES } from '../data/achievements.js';
import { getLevelInfo } from '../utils/progress.js';

export function diffProgress(prev, next, courses = []) {
  const events = [];
  const gained = next.xp - prev.xp;
  if (gained > 0) events.push({ type: 'xp', amount: gained });
  const before = getLevelInfo(prev.xp); const after = getLevelInfo(next.xp);
  if (after.level > before.level) events.push({ type: 'level', level: after.level, name: after.name });
  const had = new Set(earnedKeys(prev));
  for (const key of earnedKeys(next)) if (!had.has(key)) events.push({ type: 'achievement', title: MILESTONES.find(m => m.key === key)?.title || key });
  for (const key of next.completedCourses) if (!prev.completedCourses.includes(key)) events.push({ type: 'course', title: courses.find(c => c.key === key)?.title || key });
  return events;
}
