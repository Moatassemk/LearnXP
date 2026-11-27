import { Router } from 'express';
import { User } from '../models/User.js';
import { Progress } from '../models/Progress.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const LIMIT = 25;

// Every account that has earned XP, ranked the same way on every device: XP, then lessons finished, then name.
// XP lives in the progress document (the API is its only writer), so this cannot be inflated from a browser.
router.get('/leaderboard', requireAuth, async (_req, res) => {
  const docs = await Progress.find({ 'data.xp': { $gt: 0 } }).sort({ 'data.xp': -1 }).limit(LIMIT * 2).lean();
  const users = await User.find({ _id: { $in: docs.map(doc => doc.user) } }).select('name').lean();
  const names = new Map(users.map(user => [String(user._id), user.name]));

  const rows = docs
    .filter(doc => names.has(String(doc.user)))
    .map(doc => ({
      id: String(doc.user),
      name: names.get(String(doc.user)),
      xp: Math.max(0, Math.floor(Number(doc.data?.xp) || 0)),
      lessons: Array.isArray(doc.data?.completedLessons) ? doc.data.completedLessons.length : 0,
      courses: Array.isArray(doc.data?.completedCourses) ? doc.data.completedCourses.length : 0,
    }))
    .sort((a, b) => b.xp - a.xp || b.lessons - a.lessons || b.courses - a.courses || a.name.localeCompare(b.name))
    .slice(0, LIMIT);

  res.set('Cache-Control', 'no-store');
  res.json({ rows });
});

export default router;
