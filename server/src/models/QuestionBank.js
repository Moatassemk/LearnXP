import mongoose from 'mongoose';

export const bankQuestionSchema = new mongoose.Schema({
  question: { type: String, trim: true, maxlength: 400, default: '' },
  options: { type: [String], default: ['', '', '', ''] },
  correct: { type: Number, min: 0, max: 5, default: 0 },
  explanation: { type: String, maxlength: 600, default: '' },
  topic: { type: String, trim: true, maxlength: 40, default: '' },
});

const questionBankSchema = new mongoose.Schema({
  instructor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, trim: true, maxlength: 80, required: true },
  description: { type: String, trim: true, maxlength: 300, default: '' },
  questions: { type: [bankQuestionSchema], default: [] },
}, { timestamps: true });

questionBankSchema.index({ instructor: 1, updatedAt: -1 });
questionBankSchema.index({ instructor: 1, title: 1 }, { unique: true });

export const QuestionBank = mongoose.model('QuestionBank', questionBankSchema);
