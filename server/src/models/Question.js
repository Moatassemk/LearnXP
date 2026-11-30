import mongoose from 'mongoose';

// One question per lesson. `courseId` is a string because bundled courses live in the app rather than the database
// and are discussed by the same id the rest of the API uses ("react", "javascript", …).
const questionSchema = new mongoose.Schema({
  courseId: { type: String, required: true, index: true },
  lesson: { type: String, required: true, trim: true, maxlength: 80 },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  body: { type: String, required: true, trim: true, maxlength: 800 },
}, { timestamps: true });

questionSchema.index({ courseId: 1, lesson: 1, createdAt: -1 });

export const Question = mongoose.model('Question', questionSchema);
