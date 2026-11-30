import mongoose from 'mongoose';

const postSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  body: { type: String, required: true, trim: true, maxlength: 1000 },
  courseId: { type: String, default: '', index: true },
  courseTitle: { type: String, default: '' },
  likes: { type: [mongoose.Schema.Types.ObjectId], default: [] },
  commentCount: { type: Number, default: 0 },
}, { timestamps: true });

postSchema.index({ createdAt: -1 });
postSchema.index({ courseId: 1, createdAt: -1 });

export const Post = mongoose.model('Post', postSchema);
