import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 200 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['learner', 'instructor', 'admin'], default: 'learner', index: true },
  // Accommodation applied to server-issued quiz deadlines, e.g. 50 means 50% more time.
  extraTimePercent: { type: Number, enum: [0, 25, 50, 100], default: 0 },
  // Weekly learning targets (0 means "no goal set"). The dashboard measures this week's progress against them.
  weeklyGoalLessons: { type: Number, min: 0, max: 50, default: 0 },
  weeklyGoalXp: { type: Number, min: 0, max: 20000, default: 0 },
  // Brute-force protection lives with the account, not the browser.
  failedAttempts: { type: Number, default: 0 },
  lockedUntil: { type: Date, default: null },
  lastLoginAt: { type: Date, default: null },
  emailVerified: { type: Boolean, default: false },
  suspended: { type: Boolean, default: false },
  premiumUntil: { type: Date, default: null },
  stripeCustomerId: { type: String, default: '' },
  // Incremented on password change; every session token carries the version it was issued with.
  sessionVersion: { type: Number, default: 0 },
  passwordChangedAt: { type: Date, default: null },
}, { timestamps: true });

userSchema.methods.toPublic = function toPublic() {
  return { id: String(this._id), name: this.name, email: this.email, role: this.role, extraTimePercent: this.extraTimePercent || 0, weeklyGoalLessons: this.weeklyGoalLessons || 0, weeklyGoalXp: this.weeklyGoalXp || 0, emailVerified: Boolean(this.emailVerified), premium: Boolean(this.premiumUntil && this.premiumUntil > new Date()), premiumUntil: this.premiumUntil, createdAt: this.createdAt };
};

export const User = mongoose.model('User', userSchema);
