import mongoose from 'mongoose';

export const CATEGORIES = ['Programming', 'Web Development', 'Database', 'Design', 'Data Science', 'Other'];
export const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
export const COLORS = ['purple', 'yellow', 'blue', 'green', 'orange'];
export const RESERVED_LESSON = 'Final Quiz';

const sectionSchema = new mongoose.Schema({
  heading: { type: String, trim: true, maxlength: 80, default: '' },
  text: { type: String, maxlength: 4000, default: '' },
}, { _id: false });

const mediaSchema = new mongoose.Schema({
  type: { type: String, enum: ['image', 'video', 'link'], default: 'link' },
  url: { type: String, trim: true, maxlength: 500, default: '' },
  title: { type: String, trim: true, maxlength: 120, default: '' },
}, { _id: false });

const lessonSchema = new mongoose.Schema({
  title: { type: String, trim: true, maxlength: 80, default: '' },
  minutes: { type: Number, min: 1, max: 120, default: 5 },
  lead: { type: String, maxlength: 2000, default: '' },
  sections: { type: [sectionSchema], default: [] },
  code: { type: String, maxlength: 6000, default: '' },
  lang: { type: String, trim: true, maxlength: 12, default: 'CODE' },
  key: { type: String, maxlength: 300, default: '' },
  media: { type: [mediaSchema], default: [] },
});

const questionSchema = new mongoose.Schema({
  question: { type: String, trim: true, maxlength: 400, default: '' },
  options: { type: [String], default: ['', '', '', ''] },
  correct: { type: Number, min: 0, max: 5, default: 0 },
  explanation: { type: String, maxlength: 600, default: '' },
  topic: { type: String, trim: true, maxlength: 40, default: '' },
});

const courseSchema = new mongoose.Schema({
  instructor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  instructorName: { type: String, trim: true, maxlength: 60, required: true },
  title: { type: String, trim: true, maxlength: 80, default: '' },
  // Lower-cased title with a partial unique index: two courses by the same author can't share a title,
  // while many untitled drafts are still allowed.
  titleLower: { type: String, default: '' },
  slug: { type: String, required: true, lowercase: true, trim: true },
  category: { type: String, enum: CATEGORIES, default: 'Programming' },
  level: { type: String, enum: LEVELS, default: 'Beginner' },
  color: { type: String, enum: COLORS, default: 'purple' },
  description: { type: String, maxlength: 800, default: '' },
  objectives: { type: [String], default: [] },
  tags: { type: [String], default: [] },
  status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft', index: true },
  settings: {
    passPercent: { type: Number, min: 50, max: 100, default: 60 },
    shuffleQuiz: { type: Boolean, default: false },
    // The course decides whether attempts are timed; the API uses this when issuing a deadline.
    quizTimer: { type: Boolean, default: false },
  },
  lessons: { type: [lessonSchema], default: [] },
  quiz: { type: [questionSchema], default: [] },
  // Bumped on every save; an update with an older version is refused so two tabs can't overwrite each other.
  version: { type: Number, default: 0 },
  publishedAt: { type: Date, default: null },
}, { timestamps: true });

courseSchema.index({ instructor: 1, updatedAt: -1 });
courseSchema.index({ status: 1, publishedAt: -1 });
courseSchema.index({ instructor: 1, slug: 1 }, { unique: true });
courseSchema.index({ instructor: 1, titleLower: 1 }, { unique: true, partialFilterExpression: { titleLower: { $gt: '' } } });

export const Course = mongoose.model('Course', courseSchema);
