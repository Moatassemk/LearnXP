import mongoose from 'mongoose';

// One scheduled review per learner, course and question. Written only when the server grades a quiz attempt, so the
// due dates are something the learner cannot set.
const reviewItemSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  courseId: { type: String, required: true },
  questionId: { type: String, required: true },
  topic: { type: String, default: 'General' },
  dueAt: { type: Date, required: true },
  interval: { type: Number, default: 1 },
  streak: { type: Number, default: 0 },
  lastResult: { type: Boolean, default: false },
}, { timestamps: true });

reviewItemSchema.index({ user: 1, courseId: 1, questionId: 1 }, { unique: true });
reviewItemSchema.index({ user: 1, dueAt: 1 });

export const ReviewItem = mongoose.model('ReviewItem', reviewItemSchema);
