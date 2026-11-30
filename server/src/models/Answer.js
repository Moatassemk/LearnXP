import mongoose from 'mongoose';

// An answer to a question. Upvotes are stored as the accounts that cast them, so the count is always something the
// server can recompute instead of a number the browser sends.
const answerSchema = new mongoose.Schema({
  question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  body: { type: String, required: true, trim: true, maxlength: 800 },
  upvotes: { type: [mongoose.Schema.Types.ObjectId], default: [] },
  // Set by the learner who asked (or an instructor); at most one answer per question is accepted.
  accepted: { type: Boolean, default: false },
}, { timestamps: true });

answerSchema.index({ question: 1, createdAt: 1 });

export const Answer = mongoose.model('Answer', answerSchema);
