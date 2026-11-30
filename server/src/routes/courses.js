import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { limits } from '../config.js';
import { Course, CATEGORIES, LEVELS } from '../models/Course.js';
import { courseInputSchema, publishProblems, quizAttemptSchema, quizCheckSchema, quizExpireSchema, quizReviewSchema } from '../lib/schemas.js';
import { serializeCourse } from '../lib/serialize.js';
import { analyticsForCourses } from '../lib/stats.js';
import { uniqueSlug } from '../lib/slug.js';
import { requireAuth, requireInstructor } from '../middleware/auth.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { gradeAttempt, gradeQuestion } from '../lib/quiz.js';
import { courseTarget } from '../lib/targets.js';
import { activityDate, applyQuiz } from '../lib/progressRules.js';
import { readOrEmpty, updateProgress } from '../lib/progressStore.js';
import { scheduleAttempt } from '../lib/reviewSchedule.js';
import { QuizAttempt } from '../models/QuizAttempt.js';
import { purgeCourse } from '../lib/purge.js';
import { ensureEnrollment } from '../lib/enrollment.js';
import { notify } from '../lib/notifications.js';
import { QUIZ_EXPIRY_MS, quizWindowMs } from '../../../src/utils/quizTiming.js';

const router = Router();
const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isObjectId = (value) => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);

function parse(schema, body, message) {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  throw badRequest(message, result.error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })));
}

const parseCourse = (body) => parse(courseInputSchema, body, 'Please check the highlighted fields.');

const ownCourse = async (req) => {
  const doc = isObjectId(req.params.id) ? await Course.findOne({ _id: req.params.id, instructor: req.user._id }) : null;
  if (!doc) throw notFound('That course does not exist, or it belongs to another instructor.');
  return doc;
};

// One course limit for every way a course can come into being, so duplicating cannot sidestep the cap.
const assertCourseRoom = async (userId) => {
  const total = await Course.countDocuments({ instructor: userId, status: { $ne: 'archived' } });
  if (total >= limits.coursesPerInstructor) throw badRequest(`You have reached the maximum of ${limits.coursesPerInstructor} courses. Delete one you no longer need.`);
};

// ---------------------------------------------------------------- learner-facing

router.get('/courses', requireAuth, async (req, res) => {
  const search = String(req.query.search || '').trim().slice(0, 80);
  const filter = { status: 'published' };
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: pattern }, { description: pattern }, { tags: pattern }, { category: pattern }];
  }
  if (CATEGORIES.includes(req.query.category)) filter.category = req.query.category;
  if (LEVELS.includes(req.query.level)) filter.level = req.query.level;

  const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
  const pageSize = Math.max(1, Math.min(50, Number.parseInt(req.query.pageSize, 10) || 50));
  const [docs, total] = await Promise.all([
    Course.find(filter).sort({ publishedAt: -1 }).skip((page - 1) * pageSize).limit(pageSize),
    Course.countDocuments(filter),
  ]);
  res.set('Cache-Control', 'no-store');
  res.json({ courses: docs.map(doc => serializeCourse(doc)), total, page, pageSize, hasMore: (page - 1) * pageSize + docs.length < total });
});

router.get('/courses/:idOrSlug', requireAuth, async (req, res) => {
  const { idOrSlug } = req.params;
  const query = isObjectId(idOrSlug) ? { _id: idOrSlug } : { slug: idOrSlug };
  const doc = await Course.findOne(query);
  if (!doc) throw notFound('This course does not exist, or it is no longer published.');
  const mine = String(doc.instructor) === String(req.user._id);
  if (doc.status !== 'published' && !mine) throw notFound('This course does not exist, or it is no longer published.');
  // The author sees the answer key (the studio needs it); everyone else does not.
  res.json({ course: serializeCourse(doc, { includeAnswers: mine }) });
});

// ---- quiz grading ---------------------------------------------------------------------------------------------
// Grading lives on the server so a learner's payload never contains the answer key. `check` grades one answer for
// the instant feedback the quiz shows; `attempt` re-grades the whole submission and is the only result the app
// records, so a tampered client cannot award itself a pass. `start` opens the one attempt a submission must name;
// for a timed quiz its deadline is chosen here, so the browser can neither extend nor fake it.

router.post('/courses/:id/quiz/check', requireAuth, async (req, res) => {
  const course = await courseTarget(req.params.id, req.user);
  const { attemptId, questionId, selected } = parse(quizCheckSchema, req.body, 'That quiz submission could not be read.');
  if (!attemptId) throw conflict('Start the quiz before checking its answers.');
  // The answer key is only revealed inside an attempt the server opened for this learner. Without that, a single
  // request could collect every answer before the quiz is even started.
  const open = await QuizAttempt.exists({
    _id: attemptId, user: req.user._id, courseId: course.id, submittedAt: null,
    // Same short grace as the answer save, so the final check at zero seconds is still part of the attempt.
    $or: [{ deadline: null }, { deadline: { $gte: new Date(Date.now() - QUIZ_EXPIRY_MS) } }],
  });
  if (!open) throw conflict('This question can only be checked during an open attempt. Start the quiz again.');
  const graded = gradeQuestion(course.questions, questionId, selected);
  if (!graded) throw notFound('That question is not part of this quiz.');
  res.set('Cache-Control', 'no-store');
  res.json(graded);
});

// Practice revisits questions from an attempt that was already graded, so it needs no open attempt. It reveals
// nothing new: the graded result already contains the correct option for those questions.
router.post('/courses/:id/quiz/review', requireAuth, async (req, res) => {
  const course = await courseTarget(req.params.id, req.user);
  const { questionId, selected } = parse(quizReviewSchema, req.body, 'That quiz submission could not be read.');
  const gradedBefore = await QuizAttempt.exists({ user: req.user._id, courseId: course.id, submittedAt: { $ne: null }, result: { $ne: null } });
  if (!gradedBefore) throw conflict('Finish the quiz once before reviewing its answers.');
  const graded = gradeQuestion(course.questions, questionId, selected);
  if (!graded) throw notFound('That question is not part of this quiz.');
  res.set('Cache-Control', 'no-store');
  res.json(graded);
});

router.post('/courses/:id/quiz/start', requireAuth, async (req, res) => {
  const course = await courseTarget(req.params.id, req.user);
  if (!course.questions.length) throw badRequest('This quiz has no questions yet.');
  // The course policy decides this; a `timed` value in the browser request is ignored.
  const extraTime = 1 + (req.user.extraTimePercent || 0) / 100;
  const deadline = course.quizTimer ? new Date(Date.now() + quizWindowMs(course.questions.length) * extraTime) : null;
  const attempt = await QuizAttempt.create({ user: req.user._id, courseId: course.id, courseTitle: course.title, deadline });
  res.set('Cache-Control', 'no-store');
  res.status(201).json({
    attemptId: String(attempt._id),
    deadline: deadline ? deadline.toISOString() : null,
    // Measured here so a skewed browser clock cannot make the countdown disagree with the enforced deadline.
    remainingMs: deadline ? deadline.getTime() - Date.now() : null,
  });
});

// Grades one claimed attempt and records its XP, progress and review schedule. Shared by a normal submission and
// the deadline path, so both produce exactly the same result.
async function gradeClaimedAttempt(req, course, answers) {
  const graded = gradeAttempt(course.questions, answers, course.passPercent);

  if (!course.awards) {                                              // previewing your own course earns nothing
    return { ...graded, xpEarned: 0, progress: await readOrEmpty(req.user._id) };
  }

  await ensureEnrollment(req.user._id, course);
  let xpEarned = 0;
  let courseCompleted = false;
  const progress = await updateProgress(req.user._id, current => {
    const applied = applyQuiz(current, course, graded, activityDate(req));
    xpEarned = applied.xpEarned;
    courseCompleted = !current.completedCourses.includes(course.key) && applied.progress.completedCourses.includes(course.key);
    return applied.progress;
  });
  if (courseCompleted) {
    await notify(req.user, {
      type: 'course-completed',
      title: `Course completed: ${course.title}`,
      body: 'Your certificate is ready to view and verify.',
      link: `#/courses/${course.id}/certificate`,
    });
  }
  // The spaced-repetition schedule follows the same graded attempt, so it cannot be set from the browser either.
  await scheduleAttempt(req.user._id, course, graded);
  return { ...graded, xpEarned, progress };
}

// How long a grading request may hold its claim. A request that dies mid-grade stops blocking the attempt after this
// window, instead of leaving it stuck in neither the open nor the submitted state.
const GRADE_CLAIM_MS = 2 * 60 * 1000;

// Claim the attempt atomically: the same attempt cannot be graded twice. A normal submission must still be open;
// the expiry path only accepts an attempt whose server deadline has already passed. The claim is taken before the
// work and `submittedAt` is only written once a grade exists, so a failure never locks the learner out.
async function finalizeAttempt(req, res, course, { expired = false } = {}) {
  const input = expired
    ? parse(quizExpireSchema, req.body, 'That quiz submission could not be read.')
    : parse(quizAttemptSchema, req.body, 'That quiz submission could not be read.');
  const submittedAt = new Date();
  const expiryFloor = submittedAt.getTime() - QUIZ_EXPIRY_MS;
  const deadlineWindow = expired
    ? { deadline: { $ne: null, $lte: submittedAt, $gte: new Date(expiryFloor) } }
    : { $or: [{ deadline: null }, { deadline: { $gte: submittedAt } }] };
  const claim = randomUUID();

  const attempt = await QuizAttempt.findOneAndUpdate(
    {
      _id: input.attemptId, user: req.user._id, courseId: course.id, submittedAt: null,
      $and: [deadlineWindow, { $or: [{ claim: null }, { claimedAt: null }, { claimedAt: { $lte: new Date(submittedAt.getTime() - GRADE_CLAIM_MS) } }] }],
    },
    { $set: { claim, claimedAt: submittedAt } },
    { new: true },
  );
  if (!attempt) {
    const existing = await QuizAttempt.findOne({ _id: input.attemptId, user: req.user._id, courseId: course.id });
    if (!existing) throw notFound('Start the quiz before submitting it.');
    if (existing.submittedAt) {
      // Replaying the expiry after a lost response returns the original grade instead of locking the learner out.
      if (expired && existing.result) {
        res.set('Cache-Control', 'no-store');
        return res.json(existing.result);
      }
      throw conflict('This attempt was already submitted.');
    }
    if (existing.claim) throw conflict('This attempt is already being graded. Reload the page in a moment to see the result.');
    if (expired) {
      if (!existing.deadline) throw conflict('This attempt is not timed.');
      if (existing.deadline.getTime() < expiryFloor) throw conflict('The deadline for this attempt has passed.');
      throw conflict('This attempt is still open. Submit it normally.');
    }
    throw conflict('Time ran out on this attempt. Start the quiz again.');
  }

  try {
    const result = await gradeClaimedAttempt(req, course, expired ? attempt.answers : input.answers);
    // Submitted only now, together with its grade, so every submitted attempt has a result to replay.
    await QuizAttempt.updateOne(
      { _id: attempt._id, claim },
      { $set: { submittedAt, result, submittedVia: expired ? 'expired' : 'normal', claim: null, claimedAt: null } },
    );
    res.set('Cache-Control', 'no-store');
    return res.json(result);
  } catch (error) {
    // Nothing reliable was recorded: hand the still-open attempt back so the learner can submit again.
    await QuizAttempt.updateOne({ _id: attempt._id, claim }, { $set: { claim: null, claimedAt: null } }).catch(() => {});
    throw error;
  }
}

router.post('/courses/:id/quiz/attempt', requireAuth, async (req, res) => {
  const course = await courseTarget(req.params.id, req.user);
  return finalizeAttempt(req, res, course);
});

// The attempt owns its selected answers so a deadline finalization cannot introduce answers the learner never
// chose. Only an open attempt can save; the expiry route later reads exactly what the server stored.
router.put('/courses/:id/quiz/attempt', requireAuth, async (req, res) => {
  const course = await courseTarget(req.params.id, req.user);
  const { attemptId, answers } = parse(quizAttemptSchema, req.body, 'That quiz submission could not be read.');
  const now = new Date();
  const saveFloor = new Date(now.getTime() - QUIZ_EXPIRY_MS);
  const attempt = await QuizAttempt.findOneAndUpdate(
    {
      _id: attemptId, user: req.user._id, courseId: course.id, submittedAt: null,
      // Keep the same short window as expiry so the client can retry the final selection after the clock hits zero.
      $or: [{ deadline: null }, { deadline: { $gte: saveFloor } }],
    },
    { $set: { answers } },
    { new: true },
  );
  if (!attempt) throw conflict('This attempt is no longer open for answers.');
  res.set('Cache-Control', 'no-store');
  res.json({ saved: attempt.answers.length });
});

// At the deadline the API grades the answers the server already stored. The client sends only the attempt id.
router.post('/courses/:id/quiz/expire', requireAuth, async (req, res) => {
  const course = await courseTarget(req.params.id, req.user);
  return finalizeAttempt(req, res, course, { expired: true });
});

// ---------------------------------------------------------------- instructor authoring

router.get('/instructor/courses', requireAuth, requireInstructor, async (req, res) => {
  const docs = await Course.find({ instructor: req.user._id, status: { $ne: 'archived' } }).sort({ updatedAt: -1 });
  const stats = await analyticsForCourses(docs);
  res.set('Cache-Control', 'no-store');
  res.json({ courses: docs.map(doc => serializeCourse(doc, { stats: stats.get(String(doc._id)), includeAnswers: true })) });
});

router.post('/instructor/courses', requireAuth, requireInstructor, async (req, res) => {
  await assertCourseRoom(req.user._id);

  const empty = { passPercent: 60, shuffleQuiz: false };
  const doc = await Course.create({
    instructor: req.user._id,
    instructorName: req.user.name,
    title: '',
    titleLower: '',
    slug: await uniqueSlug(req.user._id, 'untitled-course'),
    description: '',
    settings: empty,
    lessons: [{ title: '', minutes: 5, lead: '', sections: [{ heading: 'Overview', text: '' }], code: '', lang: 'CODE', key: '' }],
    quiz: [1, 2, 3].map(() => ({ question: '', options: ['', '', '', ''], correct: 0, explanation: '', topic: '' })),
  });
  res.status(201).json({ course: serializeCourse(doc, { includeAnswers: true }) });
});

router.get('/instructor/courses/:id', requireAuth, requireInstructor, async (req, res) => {
  const doc = await ownCourse(req);
  res.json({ course: serializeCourse(doc, { includeAnswers: true }) });
});

// Autosave / explicit save. `version` makes concurrent edits safe: a tab working from an old copy gets a 409
// instead of silently overwriting newer work.
router.put('/instructor/courses/:id', requireAuth, requireInstructor, async (req, res) => {
  const doc = await ownCourse(req);
  const input = parseCourse(req.body?.course);
  const sentVersion = Number(req.body?.version);
  if (!Number.isInteger(sentVersion) || sentVersion !== doc.version) {
    throw conflict('This course was changed somewhere else. Reload it to see the newest version.', { course: serializeCourse(doc, { includeAnswers: true }) });
  }

  if (doc.status === 'published') {
    const before = doc.lessons.map(lesson => lesson.title);
    const after = new Set(input.lessons.map(lesson => lesson.title));
    const removed = before.filter(title => !after.has(title));
    if (removed.length) {
      throw badRequest('Lessons in a live course keep their titles so learners keep their progress.', removed.map(title => ({
        path: 'lessons', message: `“${title}” cannot be renamed or removed while the course is live. Unpublish first.`,
      })));
    }
  }

  const titleLower = input.title.trim().toLowerCase();
  if (titleLower) {
    const clash = await Course.exists({ instructor: req.user._id, titleLower, _id: { $ne: doc._id } });
    if (clash) {
      throw conflict('Another course already uses this title. Choose a different one.', {
        fields: [{ path: 'title', message: 'Another course already uses this title. Choose a different one.' }],
      });
    }
  }

  const titleChanged = input.title.trim() !== doc.title;
  const fields = {
    ...input,
    title: input.title.trim(),
    titleLower,
    lessons: input.lessons.map(({ _id, ...lesson }) => (isObjectId(_id) ? { _id, ...lesson } : lesson)),
    // Quiz ids are kept across saves too: learners' answers are graded by them, and feedback survives an edit.
    quiz: input.quiz.map(({ _id, ...question }) => (isObjectId(_id) ? { _id, ...question } : question)),
    ...(titleChanged ? { slug: await uniqueSlug(req.user._id, input.title, doc._id) } : {}),
  };

  const updated = await Course.findOneAndUpdate(
    { _id: doc._id, instructor: req.user._id, version: sentVersion },
    { $set: fields, $inc: { version: 1 } },
    { new: true, runValidators: true },
  );
  if (!updated) {
    const latest = await Course.findById(doc._id);
    throw conflict('This course was changed somewhere else. Reload it to see the newest version.', { course: latest ? serializeCourse(latest, { includeAnswers: true }) : null });
  }

  res.json({ course: serializeCourse(updated, { includeAnswers: true }) });
});

router.post('/instructor/courses/:id/publish', requireAuth, requireInstructor, async (req, res) => {
  const doc = await ownCourse(req);
  const problems = publishProblems(doc);
  if (problems.length) {
    throw badRequest('This course isn’t ready for learners yet.', problems);
  }
  doc.status = 'published';
  doc.publishedAt = doc.publishedAt || new Date();
  doc.version += 1;
  await doc.save();
  res.json({ course: serializeCourse(doc, { includeAnswers: true }) });
});

router.post('/instructor/courses/:id/unpublish', requireAuth, requireInstructor, async (req, res) => {
  const doc = await ownCourse(req);
  doc.status = 'draft';
  doc.version += 1;
  await doc.save();
  res.json({ course: serializeCourse(doc, { includeAnswers: true }) });
});

router.post('/instructor/courses/:id/duplicate', requireAuth, requireInstructor, async (req, res) => {
  const doc = await ownCourse(req);
  await assertCourseRoom(req.user._id);
  const base = (doc.title || 'Untitled course').slice(0, 60);
  let title = `${base} (copy)`.slice(0, 80);
  for (let n = 2; n < 100 && await Course.exists({ instructor: req.user._id, titleLower: title.toLowerCase() }); n += 1) {
    title = `${base} (copy ${n})`.slice(0, 80);
  }
  const copy = await Course.create({
    instructor: req.user._id,
    instructorName: req.user.name,
    title,
    titleLower: title.toLowerCase(),
    slug: await uniqueSlug(req.user._id, title),
    category: doc.category,
    level: doc.level,
    color: doc.color,
    description: doc.description,
    objectives: doc.objectives,
    tags: doc.tags,
    settings: doc.settings,
    lessons: doc.lessons.map(lesson => lesson.toObject({ depopulate: true })),
    quiz: doc.quiz.map(question => question.toObject({ depopulate: true })),
    status: 'draft',
  });
  res.status(201).json({ course: serializeCourse(copy, { includeAnswers: true }) });
});

router.delete('/instructor/courses/:id', requireAuth, requireInstructor, async (req, res) => {
  const doc = await ownCourse(req);
  await purgeCourse(doc._id);
  await doc.deleteOne();
  res.status(204).end();
});

router.get('/instructor/courses/:id/stats', requireAuth, requireInstructor, async (req, res) => {
  const doc = await ownCourse(req);
  const stats = await analyticsForCourses([doc]);
  res.set('Cache-Control', 'no-store');
  res.json({ stats: stats.get(String(doc._id)) });
});

export default router;
