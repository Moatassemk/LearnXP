import mongoose from 'mongoose';

export const REPORT_REASONS = ['spam', 'harassment', 'misleading', 'inappropriate', 'other'];
export const REPORT_TARGETS = ['course', 'question', 'answer', 'post', 'comment'];

const reportSchema = new mongoose.Schema({
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  targetType: { type: String, enum: REPORT_TARGETS, required: true },
  targetId: { type: String, required: true },
  courseId: { type: String, default: '', index: true },
  targetLabel: { type: String, maxlength: 300, default: '' },
  targetAuthor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reason: { type: String, enum: REPORT_REASONS, required: true },
  details: { type: String, trim: true, maxlength: 600, default: '' },
  status: { type: String, enum: ['open', 'resolved', 'dismissed'], default: 'open', index: true },
  resolutionNote: { type: String, trim: true, maxlength: 500, default: '' },
  resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  resolvedAt: { type: Date, default: null },
}, { timestamps: true });

reportSchema.index({ reporter: 1, targetType: 1, targetId: 1 }, { unique: true });
reportSchema.index({ courseId: 1, status: 1, createdAt: -1 });

export const Report = mongoose.model('Report', reportSchema);
