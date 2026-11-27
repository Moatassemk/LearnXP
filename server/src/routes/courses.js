import { Router } from 'express';
import { limits } from '../config.js';
import { Course, CATEGORIES, LEVELS } from '../models/Course.js';
import { courseInputSchema, publishProblems, quizAnswerSchema, quizAttemptSchema } from '../lib/schemas.js';
import { serializeCourse } from '../lib/serialize.js';
import { analyticsForCourses } from '../lib/stats.js';
import { uniqueSlug } from '../lib/slug.js';
import { requireAuth, requireInstructor } from '../middleware/auth.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { gradeAttempt, gradeQuestion } from '../lib/quiz.js';
import { courseTarget } from '../lib/targets.js';
import { applyQuiz } from '../lib/progressRules.js';
import { readOrEmpty, updateProgress } from '../lib/progressStore.js';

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

  const docs = await Course.find(filter).sort({ publishedAt: -1 }).limit(100);
  res.set('Cache-Control', 'no-store');
  res.json({ courses: docs.map(doc => serializeCourse(doc)) });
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
// records, so a tampered client cannot award itself a pass.

router.post('/courses/:id/quiz/check', requireAuth, async (req, res) => {
  const course = await courseTarget(req.params.id, req.user);
  const { questionId, selected } = parse(quizAnswerSchema, req.body, 'That quiz submission could not be read.');
  const graded = gradeQuestion(course.questions, questionId, selected);
  if (!graded) throw notFound('That question is not part of this quiz.');
  res.set('Cache-Control', 'no-store');
  res.json(graded);
});

router.post('/courses/:id/quiz/attempt', requireAuth, async (req, res) => {
  const course = await courseTarget(req.params.id, req.user);
  const { answers } = parse(quizAttemptSchema, req.body, 'That quiz submission could not be read.');
  const graded = gradeAttempt(course.questions, answers, course.passPercent);

  if (!course.awards) {                                              // previewing your own course earns nothing
    res.set('Cache-Control', 'no-store');
    return res.json({ ...graded, xpEarned: 0, progress: await readOrEmpty(req.user._id) });
  }

  let xpEarned = 0;
  const progress = await updateProgress(req.user._id, current => {
    const applied = applyQuiz(current, course, graded);
    xpEarned = applied.xpEarned;
    return applied.progress;
  });
  res.set('Cache-Control', 'no-store');
  res.json({ ...graded, xpEarned, progress });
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

  res.json({ course: serializeCourse(updated, { includeAnswers: true }), readiness: publishProblems(updated) });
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
  await doc.deleteOne();
  res.status(204).end();
});

router.get('/instructor/courses/:id/stats', requireAuth, requireInstructor, async (req, res) => {
  const doc = await ownCourse(req);
  const stats = await analyticsForCourses([doc]);
  res.set('Cache-Control', 'no-store');
  res.json({ stats: stats.get(String(doc._id)) });
});

// A quick, read-only readiness check the studio can call before publish.
router.get('/instructor/courses/:id/readiness', requireAuth, requireInstructor, async (req, res) => {
  const doc = await ownCourse(req);
  res.json({ problems: publishProblems(doc) });
});

export default router;
