import { Router } from 'express';
import { z } from 'zod';
import { Review } from '../models/Review.js';
import { Course } from '../models/Course.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, forbidden } from '../lib/errors.js';
import { courseTarget } from '../lib/targets.js';
import { readOrEmpty } from '../lib/progressStore.js';
import { publicReview, reviewSummary } from '../lib/reviews.js';

const router = Router();
const isObjectId = (value) => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);

const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1, 'Choose a star rating from 1 to 5.').max(5, 'Choose a star rating from 1 to 5.'),
  comment: z.string().trim().max(600, 'Keep your review to 600 characters or fewer.').default(''),
});

// A learner may only rate a course they have started, and never one they teach. Ratings only mean something if the
// person leaving one actually used the course.
async function reviewable(req) {
  const course = await courseTarget(req.params.id, req.user);
  if (isObjectId(course.id)) {
    const doc = await Course.findById(course.id).select('instructor').lean();
    if (doc && String(doc.instructor) === String(req.user._id)) throw forbidden('You cannot review a course you teach.');
  }
  const progress = await readOrEmpty(req.user._id);
  const started = progress.enrolledCourses.includes(course.id)
    || progress.completedQuizzes.includes(course.quizId)
    || progress.completedLessons.some(key => key.startsWith(`${course.key}: `));
  if (!started) throw forbidden('Start the course before reviewing it — finish a lesson or the quiz first.');
  return course;
}

// Batch summaries so a course card can show a rating without one request per card.
router.get('/reviews', requireAuth, async (req, res) => {
  const ids = String(req.query.ids || '').split(',').map(id => id.trim()).filter(Boolean).slice(0, 60);
  if (!ids.length) return res.json({ summaries: {} });
  const rows = await Review.aggregate([
    { $match: { courseId: { $in: ids } } },
    { $group: { _id: '$courseId', count: { $sum: 1 }, average: { $avg: '$rating' } } },
  ]);
  res.set('Cache-Control', 'no-store');
  res.json({ summaries: Object.fromEntries(rows.map(row => [row._id, { count: row.count, average: Math.round(row.average * 10) / 10 }])) });
});

router.get('/courses/:id/reviews', requireAuth, async (req, res) => {
  const course = await courseTarget(req.params.id, req.user);
  const docs = await Review.find({ courseId: course.id }).sort({ updatedAt: -1 }).limit(50).populate('user', 'name');
  const mine = docs.find(doc => String(doc.user?._id || doc.user) === String(req.user._id));
  res.set('Cache-Control', 'no-store');
  res.json({ summary: await reviewSummary(course.id), reviews: docs.map(publicReview), mine: mine ? publicReview(mine) : null });
});

// One review per learner: saving again replaces the old rating instead of stacking a second one.
router.put('/courses/:id/review', requireAuth, async (req, res) => {
  const parsed = reviewSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    throw badRequest('Please check your rating.', parsed.error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })));
  }
  const course = await reviewable(req);
  const saved = await Review.findOneAndUpdate(
    { courseId: course.id, user: req.user._id },
    { $set: { rating: parsed.data.rating, comment: parsed.data.comment } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  await saved.populate('user', 'name');
  res.set('Cache-Control', 'no-store');
  res.json({ review: publicReview(saved), summary: await reviewSummary(course.id) });
});

router.delete('/courses/:id/review', requireAuth, async (req, res) => {
  const course = await courseTarget(req.params.id, req.user);
  await Review.deleteOne({ courseId: course.id, user: req.user._id });
  res.set('Cache-Control', 'no-store');
  res.json({ summary: await reviewSummary(course.id) });
});

export default router;
