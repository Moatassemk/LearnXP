import { Router } from 'express';
import { User } from '../models/User.js';
import { Progress } from '../models/Progress.js';
import { bundledCourseByKey } from '../lib/catalog.js';
import { Course } from '../models/Course.js';
import { readCertificateToken } from '../lib/certificates.js';
import { notFound } from '../lib/errors.js';

const router = Router();
const isObjectId = (value) => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);

// A public page checks this: no session, no account, just the signed token.
router.get('/certificates/:token', async (req, res) => {
  const decoded = readCertificateToken(req.params.token);
  if (!decoded) throw notFound('That certificate link is not valid.');

  const [user, progress] = await Promise.all([
    User.findById(decoded.userId).select('name').lean(),
    Progress.findOne({ user: decoded.userId }).lean(),
  ]);
  const data = progress?.data;
  const completed = Array.isArray(data?.completedCourses) && data.completedCourses.includes(decoded.courseKey);
  if (!user || !completed) throw notFound('That certificate link is not valid.');

  let course = bundledCourseByKey(decoded.courseKey);
  if (!course && isObjectId(decoded.courseKey)) {
    const doc = await Course.findById(decoded.courseKey).select('title quiz').lean();
    if (doc) course = { id: String(doc._id), title: doc.title, questions: doc.quiz };
  }
  if (!course) throw notFound('That certificate’s course no longer exists.');

  // Bundled courses use their own quiz id (react-fundamentals-quiz); stored courses use `<id>-quiz`.
  const best = Number(data.bestScores?.[course.quizId] ?? data.bestScores?.[`${course.id}-quiz`]);
  res.set('Cache-Control', 'no-store');
  res.json({
    certificate: {
      name: user.name,
      courseTitle: course.title,
      courseKey: decoded.courseKey,
      issuedAt: data.completionDates?.[decoded.courseKey] || null,
      score: Number.isFinite(best) && course.questions?.length ? Math.round((best / course.questions.length) * 100) : null,
    },
  });
});

export default router;
