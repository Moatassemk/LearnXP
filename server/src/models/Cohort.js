import mongoose from 'mongoose';

// A class group that a teacher assigns to one course. Learners join with the code; the teacher sees the group's
// progress, not individual study data beyond the course they were assigned.
const cohortSchema = new mongoose.Schema({
  instructor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 60 },
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  courseId: { type: String, required: true },
  dueAt: { type: Date, default: null },
  instructions: { type: String, trim: true, maxlength: 500, default: '' },
  members: { type: [mongoose.Schema.Types.ObjectId], default: [], index: true },
}, { timestamps: true });

cohortSchema.index({ instructor: 1, createdAt: -1 });

export const Cohort = mongoose.model('Cohort', cohortSchema);
