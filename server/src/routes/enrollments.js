import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { courseTarget } from '../lib/targets.js';
import { ensureEnrollment } from '../lib/enrollment.js';
import { Enrollment } from '../models/Enrollment.js';
import { Notification } from '../models/Notification.js';
import { badRequest } from '../lib/errors.js';
import { notify } from '../lib/notifications.js';

const router = Router();

router.post('/courses/:id/enroll', requireAuth, async (req, res) => {
  const course = await courseTarget(req.params.id, req.user);
  if (!course.awards) throw badRequest('Publish this course before enrolling in it.');
  const { enrollment, created } = await ensureEnrollment(req.user._id, course);
  const link = `#/courses/${course.id}`;
  // A new enrollment is announced. A repeat enroll is announced only when its first announcement never landed, so it
  // repairs itself instead of staying silent forever.
  const needsAnnouncement = created || !(await Notification.exists({ user: req.user._id, type: 'enrollment', link }));
  if (needsAnnouncement) {
    // The enrollment is already saved, so a courtesy notification must not turn a successful enroll into an error.
    await notify(req.user, { type: 'enrollment', title: `Enrolled in ${course.title}`, body: 'Pick up where you left off from your dashboard.', link, email: false }).catch(() => {});
  }
  res.set('Cache-Control', 'no-store');
  res.status(created ? 201 : 200).json({
    enrollment: { courseId: enrollment.courseId, courseTitle: enrollment.courseTitle, enrolledAt: enrollment.enrolledAt },
  });
});

router.get('/me/enrollments', requireAuth, async (req, res) => {
  const docs = await Enrollment.find({ user: req.user._id }).sort({ enrolledAt: -1 }).lean();
  res.set('Cache-Control', 'no-store');
  res.json({
    enrollments: docs.map(doc => ({
      courseId: doc.courseId,
      courseTitle: doc.courseTitle || 'Course',
      enrolledAt: doc.enrolledAt,
      lastActivityAt: doc.lastActivityAt,
    })),
  });
});

export default router;
