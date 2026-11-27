// Course rating summaries. Kept in one place so the review list, the save response and any future course card all
// report the same average instead of three slightly different roundings.
import { Review } from '../models/Review.js';

export const publicReview = (doc) => ({
  id: String(doc._id),
  rating: doc.rating,
  comment: doc.comment || '',
  author: { id: String(doc.user?._id || doc.user), name: doc.user?.name || 'Learner' },
  updatedAt: doc.updatedAt,
});

export async function reviewSummary(courseId) {
  const [row] = await Review.aggregate([
    { $match: { courseId } },
    { $group: { _id: null, count: { $sum: 1 }, average: { $avg: '$rating' } } },
  ]);
  return row ? { count: row.count, average: Math.round(row.average * 10) / 10 } : { count: 0, average: null };
}
