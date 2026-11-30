import mongoose from 'mongoose';

const answerSchema = new mongoose.Schema({
  id: { type: String, required: true },
  selected: { type: Number, default: null },
  confidence: { type: String, default: null },
}, { _id: false });

// One row per quiz started. The attempt owns the answers selected so far, the graded result and its deadline;
// `submittedAt` makes every attempt one-shot, so a replayed submission can never be graded twice. Abandoned attempts
// expire after a day.
const quizAttemptSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  courseId: { type: String, required: true },
  courseTitle: { type: String, default: '' },
  deadline: { type: Date, default: null },
  submittedAt: { type: Date, default: null },
  submittedVia: { type: String, enum: ['normal', 'expired'], default: null },
  // A short claim held by the request that is grading the attempt. It is released if grading fails, so an attempt is
  // never left neither open nor submitted.
  claim: { type: String, default: null },
  claimedAt: { type: Date, default: null },
  answers: { type: [answerSchema], default: [] },
  result: { type: mongoose.Schema.Types.Mixed, default: null },
}, { timestamps: true });

// Only abandoned attempts expire. Submitted attempts fall out of this partial index when `submittedAt` is set, so
// their history survives beyond the one-day cleanup window.
quizAttemptSchema.index(
  { createdAt: 1 },
  { name: 'abandoned_attempt_ttl', expireAfterSeconds: 60 * 60 * 24, partialFilterExpression: { submittedAt: null } },
);

export const QuizAttempt = mongoose.model('QuizAttempt', quizAttemptSchema);
