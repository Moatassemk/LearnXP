import { Router } from 'express';
import { readProgress, readOrEmpty, updateProgress, mergeLearnerFields } from '../lib/progressStore.js';
import { normalizeProgress, emptyProgress, applyLesson } from '../lib/progressRules.js';
import { courseTarget } from '../lib/targets.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest } from '../lib/errors.js';

const router = Router();
router.use(requireAuth);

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

  let xpEarned = 0;
  let firstTime = false;
  const progress = await updateProgress(req.user._id, current => {
    const applied = applyLesson(current, course, lessonTitle);
    xpEarned = applied.xpEarned;
    firstTime = applied.firstTime;
    return applied.progress;
  });
  res.set('Cache-Control', 'no-store');
  res.json({ progress, xpEarned, firstTime });
});

export default router;
