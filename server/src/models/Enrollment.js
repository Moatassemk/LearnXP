import mongoose from 'mongoose';

// A learner's relationship with a course. This is written only by the API, so reviews, discussions and teacher
// analytics no longer have to trust an editable field in the progress document.
const enrollmentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  courseId: { type: String, required: true, index: true },
  courseTitle: { type: String, default: '' },
  enrolledAt: { type: Date, default: Date.now },
  lastActivityAt: { type: Date, default: Date.now },
}, { timestamps: true });

enrollmentSchema.index({ user: 1, courseId: 1 }, { unique: true });
enrollmentSchema.index({ courseId: 1, enrolledAt: -1 });

export const Enrollment = mongoose.model('Enrollment', enrollmentSchema);
