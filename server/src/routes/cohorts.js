import { Router } from 'express';
import { Cohort } from '../models/Cohort.js';
import { Progress } from '../models/Progress.js';
import { requireAuth, requireInstructor } from '../middleware/auth.js';
import { badRequest, notFound } from '../lib/errors.js';
import { courseTarget } from '../lib/targets.js';
import { readOrEmpty } from '../lib/progressStore.js';
import { cohortWeakTopics } from '../../../src/utils/cohortTopics.js';
import { User } from '../models/User.js';
import { notify } from '../lib/notifications.js';

const router = Router();
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomCode = () => Array.from({ length: 6 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');

async function uniqueCode() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = randomCode();
    if (!await Cohort.exists({ code: candidate })) return candidate;
  }
  return `${randomCode()}${Date.now().toString(36).slice(-2).toUpperCase()}`;
}

// A cohort can point at a course the teacher does not own (a bundled one), but it must be a real course.
const courseOf = async (courseId, user) => {
  try { return await courseTarget(courseId, user); } catch { return null; }
};

router.post('/cohorts', requireAuth, requireInstructor, async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const courseId = String(req.body?.courseId || '').trim();
  if (name.length < 2) throw badRequest('Give the cohort a name (at least 2 characters).');
  if (!courseId) throw badRequest('Choose a course for the cohort.');
  const course = await courseOf(courseId, req.user);
  if (!course) throw notFound('That course does not exist, or it is no longer published.');

  let dueAt = null;
  if (req.body?.dueAt) {
    dueAt = new Date(req.body.dueAt);
    if (Number.isNaN(dueAt.getTime())) throw badRequest('That due date could not be read.');
  }

  const cohort = await Cohort.create({
    instructor: req.user._id, name, courseId, code: await uniqueCode(), dueAt,
    instructions: String(req.body?.instructions || '').trim().slice(0, 500),
  });
  res.status(201).json({
    cohort: { id: String(cohort._id), name: cohort.name, code: cohort.code, courseId, courseTitle: course.title, dueAt, instructions: cohort.instructions || '', members: 0, completed: 0, completionRate: 0, weakTopics: [] },
  });
});

// Teacher view: every cohort with how far the group has got.
router.get('/cohorts', requireAuth, requireInstructor, async (req, res) => {
  const cohorts = await Cohort.find({ instructor: req.user._id }).sort({ createdAt: -1 }).lean();
  const memberIds = [...new Set(cohorts.flatMap(cohort => cohort.members.map(String)))];
  const docs = memberIds.length ? await Progress.find({ user: { $in: memberIds } }).lean() : [];
  const byUser = new Map(docs.map(doc => [String(doc.user), doc.data]));

  const out = [];
  for (const cohort of cohorts) {
    const course = await courseOf(cohort.courseId, req.user);
    // A duplicated member must not count twice towards the two-learner privacy floor below.
    const members = [...new Set(cohort.members.map(String))];
    const completed = course
      ? members.filter(id => (byUser.get(id)?.completedCourses || []).includes(course.key)).length
      : 0;
    out.push({
      id: String(cohort._id),
      name: cohort.name,
      code: cohort.code,
      courseId: cohort.courseId,
      courseTitle: course?.title || 'Course unavailable',
      dueAt: cohort.dueAt,
      instructions: cohort.instructions || '',
      members: members.length,
      completed,
      completionRate: members.length ? Math.round((completed / members.length) * 100) : 0,
      // Group averages for this cohort's course only; no member ids or individual scores leave this route.
      weakTopics: cohortWeakTopics(members.map(id => byUser.get(id)?.topicMastery), course ? course.questions.map(question => question.topic) : []),
    });
  }
  res.set('Cache-Control', 'no-store');
  res.json({ cohorts: out });
});

// Learner view: the groups they joined, with the due date and whether they finished.
router.get('/me/cohorts', requireAuth, async (req, res) => {
  const cohorts = await Cohort.find({ members: req.user._id }).populate('instructor', 'name').lean();
  const progress = await readOrEmpty(req.user._id);

  const out = [];
  for (const cohort of cohorts) {
    const course = await courseOf(cohort.courseId, req.user);
    out.push({
      id: String(cohort._id),
      name: cohort.name,
      courseId: cohort.courseId,
      courseTitle: course?.title || 'Course unavailable',
      teacher: cohort.instructor?.name || 'Teacher',
      dueAt: cohort.dueAt,
      instructions: cohort.instructions || '',
      completed: Boolean(course && progress.completedCourses.includes(course.key)),
    });
  }
  res.set('Cache-Control', 'no-store');
  res.json({ cohorts: out });
});

router.post('/cohorts/join', requireAuth, async (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase();
  if (!code) throw badRequest('Enter the join code your teacher gave you.');
  const cohort = await Cohort.findOne({ code });
  if (!cohort) throw notFound('No cohort uses that code. Check it with your teacher.');

  const joined = !cohort.members.some(id => String(id) === String(req.user._id));
  if (joined) {
    cohort.members.push(req.user._id);
    await cohort.save();
    const teacher = await User.findById(cohort.instructor).select('name email').lean();
    if (teacher) {
      await notify(teacher, {
        type: 'cohort-join',
        title: `${req.user.name} joined ${cohort.name}`,
        body: 'Open the cohort roster to see who is in the class.',
        link: '#/cohorts',
      });
    }
  }
  const course = await courseOf(cohort.courseId, req.user);
  res.json({ cohort: { id: String(cohort._id), name: cohort.name, courseTitle: course?.title || 'Course unavailable' } });
});

router.get('/cohorts/:id', requireAuth, requireInstructor, async (req, res) => {
  const cohort = await Cohort.findOne({ _id: req.params.id, instructor: req.user._id }).lean();
  if (!cohort) throw notFound('That cohort does not exist.');
  const course = await courseOf(cohort.courseId, req.user);
  const users = await User.find({ _id: { $in: cohort.members } }).select('name email').lean();
  const docs = await Progress.find({ user: { $in: cohort.members } }).lean();
  const byUser = new Map(docs.map(doc => [String(doc.user), doc.data]));
  const members = users.map(user => {
    const completed = Boolean(course && (byUser.get(String(user._id))?.completedCourses || []).includes(course.key));
    return { id: String(user._id), name: user.name, email: user.email, completed };
  });
  res.set('Cache-Control', 'no-store');
  res.json({
    cohort: {
      id: String(cohort._id), name: cohort.name, code: cohort.code, courseId: cohort.courseId,
      courseTitle: course?.title || 'Course unavailable', dueAt: cohort.dueAt,
      instructions: cohort.instructions || '', members,
    },
  });
});

router.patch('/cohorts/:id', requireAuth, requireInstructor, async (req, res) => {
  const cohort = await Cohort.findOne({ _id: req.params.id, instructor: req.user._id });
  if (!cohort) throw notFound('That cohort does not exist.');
  if (req.body?.name !== undefined) {
    const name = String(req.body.name).trim();
    if (name.length < 2) throw badRequest('Give the cohort a name (at least 2 characters).');
    cohort.name = name;
  }
  if (req.body?.dueAt !== undefined) {
    if (!req.body.dueAt) cohort.dueAt = null;
    else {
      const dueAt = new Date(req.body.dueAt);
      if (Number.isNaN(dueAt.getTime())) throw badRequest('That due date could not be read.');
      cohort.dueAt = dueAt;
    }
  }
  if (req.body?.instructions !== undefined) cohort.instructions = String(req.body.instructions).trim().slice(0, 500);
  await cohort.save();
  res.set('Cache-Control', 'no-store');
  res.json({ cohort: { id: String(cohort._id), name: cohort.name, dueAt: cohort.dueAt, instructions: cohort.instructions } });
});

router.delete('/cohorts/:id', requireAuth, requireInstructor, async (req, res) => {
  const removed = await Cohort.deleteOne({ _id: req.params.id, instructor: req.user._id });
  if (!removed.deletedCount) throw notFound('That cohort does not exist.');
  res.status(204).end();
});

router.delete('/cohorts/:id/members/:userId', requireAuth, requireInstructor, async (req, res) => {
  const cohort = await Cohort.findOne({ _id: req.params.id, instructor: req.user._id });
  if (!cohort) throw notFound('That cohort does not exist.');
  cohort.members = cohort.members.filter(id => String(id) !== String(req.params.userId));
  await cohort.save();
  res.status(204).end();
});

router.post('/cohorts/:id/remind', requireAuth, requireInstructor, async (req, res) => {
  const cohort = await Cohort.findOne({ _id: req.params.id, instructor: req.user._id });
  if (!cohort) throw notFound('That cohort does not exist.');
  const course = await courseOf(cohort.courseId, req.user);
  const users = await User.find({ _id: { $in: cohort.members } }).select('name email').lean();
  const due = cohort.dueAt ? ` Due ${cohort.dueAt.toLocaleDateString()}.` : '';
  await Promise.all(users.map(user => notify(user, {
    type: 'cohort-reminder',
    title: `Reminder: ${cohort.name}`,
    body: `${course?.title || 'Your assigned course'} is waiting.${due}${cohort.instructions ? ` ${cohort.instructions}` : ''}`,
    link: course ? `#/courses/${course.id}` : '#/cohorts',
  })));
  res.json({ notified: users.length });
});

router.delete('/cohorts/:id/me', requireAuth, async (req, res) => {
  await Cohort.updateOne({ _id: req.params.id, members: req.user._id }, { $pull: { members: req.user._id } });
  res.status(204).end();
});

export default router;
