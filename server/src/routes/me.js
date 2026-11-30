import { Router } from 'express';
import { readProgress, readOrEmpty, updateProgress, mergeLearnerFields } from '../lib/progressStore.js';
import { normalizeProgress, emptyProgress, applyLesson, activityDate } from '../lib/progressRules.js';
import { courseTarget } from '../lib/targets.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest } from '../lib/errors.js';
import { ReviewItem } from '../models/ReviewItem.js';
import { QuizAttempt } from '../models/QuizAttempt.js';
import { ensureEnrollment } from '../lib/enrollment.js';

const router = Router();
router.use(requireAuth);

router.get('/quiz-attempts', async (req, res) => {
  const docs = await QuizAttempt.find({ user: req.user._id, submittedAt: { $ne: null } })
    .sort({ submittedAt: -1 })
    .limit(30)
    .lean();
  const attempts = docs.map(doc => ({
    id: String(doc._id),
    courseId: doc.courseId,
    courseTitle: doc.courseTitle || 'Course',
    submittedAt: doc.submittedAt,
    deadline: doc.deadline,
    createdAt: doc.createdAt,
    score: doc.result?.score ?? null,
    total: doc.result?.total ?? null,
    passed: doc.result?.passed ?? null,
    xpEarned: doc.result?.xpEarned ?? 0,
    answerReview: doc.result?.answerReview || [],
  }));
  res.set('Cache-Control', 'no-store');
  res.json({ attempts });
});

router.get('/progress', async (req, res) => {
  const doc = await readProgress(req.user._id);
  res.set('Cache-Control', 'no-store');
  res.json({ progress: doc ? normalizeProgress(doc.data) : null });
});

// Notes, bookmarks, the achievements dot and enrolments are the learner's own. XP, quiz passes and completions are
// not: the server derives those from the lesson and quiz endpoints, so sending different ones changes nothing.
router.put('/progress', async (req, res) => {
  const progress = req.body?.progress;
  if (!progress || typeof progress !== 'object' || Array.isArray(progress)) {
    throw badRequest('Progress must be an object.');
  }
  const saved = await mergeLearnerFields(req.user._id, progress);
  res.set('Cache-Control', 'no-store');
  res.json({ progress: saved });
});

router.delete('/progress', async (req, res) => {
  const progress = await updateProgress(req.user._id, () => emptyProgress());
  await ReviewItem.deleteMany({ user: req.user._id });
  res.set('Cache-Control', 'no-store');
  res.json({ progress });
});

// Finishing a lesson: the only way lesson XP is ever awarded.
router.post('/lessons', async (req, res) => {
  const courseId = String(req.body?.courseId || '');
  const lessonTitle = String(req.body?.lessonTitle || '');
  if (!courseId || !lessonTitle) throw badRequest('A lesson needs a course and a title.');
  const course = await courseTarget(courseId, req.user);

  if (!course.awards) {                                              // the author previewing their own course
    res.set('Cache-Control', 'no-store');
    return res.json({ progress: await readOrEmpty(req.user._id), xpEarned: 0, firstTime: false });
  }

  await ensureEnrollment(req.user._id, course);
  let xpEarned = 0;
  let firstTime = false;
  const progress = await updateProgress(req.user._id, current => {
    const applied = applyLesson(current, course, lessonTitle, activityDate(req));
    xpEarned = applied.xpEarned;
    firstTime = applied.firstTime;
    return applied.progress;
  });
  res.set('Cache-Control', 'no-store');
  res.json({ progress, xpEarned, firstTime });
});

export default router;
