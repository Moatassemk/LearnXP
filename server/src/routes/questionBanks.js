import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireInstructor } from '../middleware/auth.js';
import { QuestionBank } from '../models/QuestionBank.js';
import { badRequest, notFound } from '../lib/errors.js';
import { limits } from '../config.js';

const router = Router();
const bankQuestion = z.object({
  question: z.string().trim().max(400).default(''),
  options: z.array(z.string().max(200)).min(2).max(6).default(['', '']),
  correct: z.coerce.number().int().min(0).max(5).default(0),
  explanation: z.string().max(600).default(''),
  topic: z.string().trim().max(40).default(''),
});
const bankSchema = z.object({
  title: z.string().trim().min(3, 'Give the bank a title (at least 3 characters).').max(80),
  description: z.string().trim().max(300).default(''),
  questions: z.array(bankQuestion).max(limits.questionsPerCourse).default([]),
});

const publicBank = (doc) => ({
  id: String(doc._id),
  title: doc.title,
  description: doc.description || '',
  questions: doc.questions.map(question => ({
    id: String(question._id), question: question.question, options: question.options,
    correct: question.correct, explanation: question.explanation || '', topic: question.topic || '',
  })),
  updatedAt: doc.updatedAt,
});

const ownBank = async (req) => {
  const doc = await QuestionBank.findOne({ _id: req.params.id, instructor: req.user._id });
  if (!doc) throw notFound('That question bank does not exist.');
  return doc;
};

router.get('/instructor/question-banks', requireAuth, requireInstructor, async (req, res) => {
  const docs = await QuestionBank.find({ instructor: req.user._id }).sort({ updatedAt: -1 }).lean();
  res.set('Cache-Control', 'no-store');
  res.json({ banks: docs.map(publicBank) });
});

router.post('/instructor/question-banks', requireAuth, requireInstructor, async (req, res) => {
  const parsed = bankSchema.safeParse(req.body ?? {});
  if (!parsed.success) throw badRequest('Please check the question bank.', parsed.error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })));
  const count = await QuestionBank.countDocuments({ instructor: req.user._id });
  if (count >= 30) throw badRequest('You have reached the maximum of 30 question banks.');
  if (await QuestionBank.exists({ instructor: req.user._id, title: parsed.data.title })) {
    throw badRequest('A question bank with that title already exists.');
  }
  const bank = await QuestionBank.create({ instructor: req.user._id, ...parsed.data });
  res.status(201).json({ bank: publicBank(bank) });
});

router.get('/instructor/question-banks/:id', requireAuth, requireInstructor, async (req, res) => {
  res.json({ bank: publicBank(await ownBank(req)) });
});

router.put('/instructor/question-banks/:id', requireAuth, requireInstructor, async (req, res) => {
  const bank = await ownBank(req);
  const parsed = bankSchema.safeParse(req.body ?? {});
  if (!parsed.success) throw badRequest('Please check the question bank.', parsed.error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })));
  Object.assign(bank, parsed.data);
  await bank.save();
  res.json({ bank: publicBank(bank) });
});

router.delete('/instructor/question-banks/:id', requireAuth, requireInstructor, async (req, res) => {
  const bank = await ownBank(req);
  await bank.deleteOne();
  res.status(204).end();
});

export default router;
