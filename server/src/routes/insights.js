import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, notFound } from '../lib/errors.js';
import { courseTarget } from '../lib/targets.js';
import { readOrEmpty } from '../lib/progressStore.js';
import { dueReviewItems, nextSchedule } from '../lib/reviewSchedule.js';
import { ReviewItem } from '../models/ReviewItem.js';
import { gradeQuestion } from '../lib/quiz.js';
import { issueCertificateToken } from '../lib/certificates.js';

const router = Router();
router.use(requireAuth);

// Today's scheduled reviews, resolved back to the questions they point at. A course that was unpublished has no
// questions to show, so its items are skipped rather than failing the whole queue.
router.get('/review-queue', async (req, res) => {
  const items = await dueReviewItems(req.user._id);
  const courses = new Map();
  const due = [];

  for (const item of items) {
    try {
      if (!courses.has(item.courseId)) courses.set(item.courseId, await courseTarget(item.courseId, req.user));
      const course = courses.get(item.courseId);
      const question = course.questions.find(entry => entry.id === item.questionId);
      if (!question) continue;
      due.push({
        id: String(item._id),
        courseId: course.id,
        courseTitle: course.title,
        questionId: question.id,
        topic: item.topic,
        dueAt: item.dueAt,
        question: question.question,
        options: question.options,
      });
    } catch { /* unpublished or deleted: nothing to review */ }
  }

  res.set('Cache-Control', 'no-store');
  res.json({ due, total: due.length });
});

// Answering a scheduled review is graded here, and it awards no XP: the queue is for remembering, not for farming.
router.post('/review-queue/:id', async (req, res) => {
  const item = await ReviewItem.findOne({ _id: req.params.id, user: req.user._id });
  if (!item) throw notFound('That review is no longer waiting.');
  const course = await courseTarget(item.courseId, req.user);
  const question = course.questions.find(entry => entry.id === item.questionId);
  if (!question) throw notFound('That question is no longer part of the course.');

  const selected = Number.isInteger(req.body?.selected) ? req.body.selected : null;
  const graded = gradeQuestion(course.questions, item.questionId, selected);
  if (!graded) throw notFound('That question is no longer part of the course.');

  const next = nextSchedule(item, graded.correct);
  item.streak = next.streak;
  item.interval = next.interval;
  item.dueAt = next.dueAt;
  item.lastResult = graded.correct;
  await item.save();

  res.set('Cache-Control', 'no-store');
  res.json({ correct: graded.correct, correctIndex: graded.correctIndex, explanation: graded.explanation, nextDue: next.dueAt, interval: next.interval });
});

// The token is issued only for a course this learner has actually completed.
router.get('/certificates/:courseId', async (req, res) => {
  const course = await courseTarget(req.params.courseId, req.user);
  const progress = await readOrEmpty(req.user._id);
  if (!progress.completedCourses.includes(course.key)) throw badRequest('Finish the course before requesting its certificate.');
  res.set('Cache-Control', 'no-store');
  res.json({ token: issueCertificateToken(req.user._id, course.key), courseKey: course.key });
});

export default router;
