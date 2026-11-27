import mongoose from 'mongoose';

// One review per learner per course. `courseId` is a string because bundled courses live in the app rather than the
// database and are reviewed by the same id the rest of the API uses ("react", "javascript", …).
const reviewSchema = new mongoose.Schema({
  courseId: { type: String, required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, trim: true, maxlength: 600, default: '' },
}, { timestamps: true });

reviewSchema.index({ courseId: 1, user: 1 }, { unique: true });
reviewSchema.index({ courseId: 1, updatedAt: -1 });

export const Review = mongoose.model('Review', reviewSchema);
