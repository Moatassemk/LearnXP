import mongoose from 'mongoose';

// One document per learner holding the same progress object the app already uses.
// Stored as-is (Mixed) because the app owns its shape and normalises it on read.
const progressSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  data: { type: mongoose.Schema.Types.Mixed, default: {} },
  version: { type: Number, default: 0 },
}, { timestamps: true });

progressSchema.index({ updatedAt: -1 });

export const Progress = mongoose.model('Progress', progressSchema);
