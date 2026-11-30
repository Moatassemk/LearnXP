import { Router } from 'express';
import { User } from '../models/User.js';
import { Progress } from '../models/Progress.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const LIMIT = 25;

// Every active account that has earned XP, ranked the same way on every device: XP, then lessons finished, then
// courses finished, then name, then id. The whole ordering is applied before the limit, so a learner tied at the
// cutoff is never dropped for the wrong reason. XP lives in the progress document (the API is its only writer), so
// this cannot be inflated from a browser.
router.get('/leaderboard', requireAuth, async (_req, res) => {
  const rows = await Progress.aggregate([
    { $match: { 'data.xp': { $gt: 0 } } },
    { $lookup: { from: User.collection.name, localField: 'user', foreignField: '_id', as: 'account' } },
    { $unwind: '$account' },
    { $match: { 'account.suspended': { $ne: true } } },
    {
      $project: {
        _id: 0,
        id: { $toString: '$user' },
        name: '$account.name',
        xp: { $max: [0, { $floor: { $ifNull: ['$data.xp', 0] } }] },
        lessons: { $size: { $cond: [{ $isArray: '$data.completedLessons' }, '$data.completedLessons', []] } },
        courses: { $size: { $cond: [{ $isArray: '$data.completedCourses' }, '$data.completedCourses', []] } },
      },
    },
    { $sort: { xp: -1, lessons: -1, courses: -1, name: 1, id: 1 } },
    { $limit: LIMIT },
  ]);

  res.set('Cache-Control', 'no-store');
  res.json({ rows });
});

export default router;
