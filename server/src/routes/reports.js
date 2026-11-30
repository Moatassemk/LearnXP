import { Router } from 'express';
import { z } from 'zod';
import { Report, REPORT_REASONS, REPORT_TARGETS } from '../models/Report.js';
import { Course } from '../models/Course.js';
import { Question } from '../models/Question.js';
import { Answer } from '../models/Answer.js';
import { Post } from '../models/Post.js';
import { Comment } from '../models/Comment.js';
import { requireAuth, requireInstructor } from '../middleware/auth.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { courseTarget } from '../lib/targets.js';
import { notify } from '../lib/notifications.js';

const router = Router();

const createSchema = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.string().trim().min(1).max(100),
  reason: z.enum(REPORT_REASONS),
  details: z.string().trim().max(600).default(''),
});
const resolveSchema = z.object({
  status: z.enum(['resolved', 'dismissed']),
  note: z.string().trim().max(500).default(''),
});

const parse = (schema, body, message) => {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  throw badRequest(message, result.error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })));
};

const isObjectId = (value) => /^[a-f0-9]{24}$/i.test(String(value));

async function describeTarget(input, reporter) {
  const { targetType, targetId } = input;
  if (targetType === 'course') {
    const course = await courseTarget(targetId, reporter);
    const doc = isObjectId(course.id) ? await Course.findById(course.id).select('instructor title').lean() : null;
    if (doc && String(doc.instructor) === String(reporter._id)) throw forbidden('You cannot report your own course.');
    return { courseId: course.id, label: course.title, author: doc?.instructor || null };
  }
  if (targetType === 'question') {
    if (!isObjectId(targetId)) throw notFound('That question does not exist.');
    const question = await Question.findById(targetId).populate('user', 'name').lean();
    if (!question) throw notFound('That question does not exist.');
    const course = await courseTarget(question.courseId, reporter);
    if (String(question.user?._id || question.user) === String(reporter._id)) throw forbidden('You cannot report your own question.');
    return { courseId: course.id, label: question.body, author: question.user?._id || question.user };
  }
  if (targetType === 'answer') {
    if (!isObjectId(targetId)) throw notFound('That answer does not exist.');
    const answer = await Answer.findById(targetId).populate({ path: 'question', select: 'courseId' }).populate('user', 'name').lean();
    if (!answer?.question) throw notFound('That answer does not exist.');
    const course = await courseTarget(answer.question.courseId, reporter);
    if (String(answer.user?._id || answer.user) === String(reporter._id)) throw forbidden('You cannot report your own answer.');
    return { courseId: course.id, label: answer.body, author: answer.user?._id || answer.user };
  }
  if (targetType === 'post') {
    if (!isObjectId(targetId)) throw notFound('That post does not exist.');
    const post = await Post.findById(targetId).populate('user', 'name').lean();
    if (!post) throw notFound('That post does not exist.');
    if (String(post.user?._id || post.user) === String(reporter._id)) throw forbidden('You cannot report your own post.');
    return { courseId: post.courseId || '', label: post.body, author: post.user?._id || post.user };
  }
  if (!isObjectId(targetId)) throw notFound('That comment does not exist.');
  const comment = await Comment.findById(targetId).populate({ path: 'post', select: 'courseId' }).populate('user', 'name').lean();
  if (!comment) throw notFound('That comment does not exist.');
  if (String(comment.user?._id || comment.user) === String(reporter._id)) throw forbidden('You cannot report your own comment.');
  return { courseId: comment.post?.courseId || '', label: comment.body, author: comment.user?._id || comment.user };
}

router.post('/reports', requireAuth, async (req, res) => {
  const input = parse(createSchema, req.body, 'That report could not be read.');
  const target = await describeTarget(input, req.user);
  const existing = await Report.findOne({ reporter: req.user._id, targetType: input.targetType, targetId: input.targetId });
  if (existing) throw conflict('You already reported this content. A teacher will review it.');
  const report = await Report.create({
    reporter: req.user._id, targetType: input.targetType, targetId: input.targetId,
    courseId: target.courseId, targetLabel: String(target.label || '').slice(0, 300),
    targetAuthor: target.author || null, reason: input.reason, details: input.details,
  });
  res.status(201).json({ report: { id: String(report._id), status: report.status } });
});

router.get('/instructor/reports', requireAuth, requireInstructor, async (req, res) => {
  const admin = req.user.role === 'admin';
  const owned = admin ? [] : await Course.find({ instructor: req.user._id }).select('_id').lean();
  const courseIds = owned.map(course => String(course._id));
  const status = ['open', 'resolved', 'dismissed'].includes(req.query.status) ? req.query.status : 'open';
  const reports = await Report.find({ ...(admin ? {} : { courseId: { $in: courseIds } }), status }).sort({ createdAt: -1 }).limit(100)
    .populate('reporter', 'name').populate('targetAuthor', 'name').lean();
  res.set('Cache-Control', 'no-store');
  res.json({
    reports: reports.map(report => ({
      id: String(report._id), targetType: report.targetType, targetId: report.targetId,
      courseId: report.courseId, targetLabel: report.targetLabel,
      reporter: report.reporter?.name || 'Learner', targetAuthor: report.targetAuthor?.name || '',
      reason: report.reason, details: report.details, status: report.status, createdAt: report.createdAt,
    })),
  });
});

router.patch('/instructor/reports/:id', requireAuth, requireInstructor, async (req, res) => {
  const input = parse(resolveSchema, req.body, 'That resolution could not be read.');
  const admin = req.user.role === 'admin';
  const owned = admin ? [] : await Course.find({ instructor: req.user._id }).select('_id').lean();
  const report = await Report.findOne({ _id: req.params.id, ...(admin ? {} : { courseId: { $in: owned.map(course => String(course._id)) } }) });
  if (!report) throw notFound('That report does not exist.');
  report.status = input.status;
  report.resolutionNote = input.note;
  report.resolvedBy = req.user._id;
  report.resolvedAt = new Date();
  await report.save();
  res.json({ report: { id: String(report._id), status: report.status, resolutionNote: report.resolutionNote } });
});

// Removing reported content is deliberately limited to the course owner and to content, not whole courses.
router.delete('/instructor/reports/:id/content', requireAuth, requireInstructor, async (req, res) => {
  const admin = req.user.role === 'admin';
  const owned = admin ? [] : await Course.find({ instructor: req.user._id }).select('_id').lean();
  const courseIds = owned.map(course => String(course._id));
  const report = await Report.findOne({ _id: req.params.id, ...(admin ? {} : { courseId: { $in: courseIds } }) });
  if (!report) throw notFound('That report does not exist.');
  if (report.targetType === 'course') throw badRequest('Unpublish the course from the studio instead of deleting it from a report.');
  if (report.targetType === 'question') {
    const question = await Question.findOne({ _id: report.targetId, courseId: report.courseId });
    if (question) {
      await Answer.deleteMany({ question: question._id });
      await question.deleteOne();
    }
  } else if (report.targetType === 'answer') {
    const answer = await Answer.findById(report.targetId).populate({ path: 'question', select: 'courseId' });
    if (answer && String(answer.question?.courseId) === report.courseId) await answer.deleteOne();
  } else if (report.targetType === 'post') {
    // A general community post has no courseId, so a platform moderator must not be limited to one.
    const post = await Post.findOne({ _id: report.targetId, ...(admin ? {} : { courseId: report.courseId }) });
    if (post) {
      await Comment.deleteMany({ post: post._id });
      await post.deleteOne();
    }
  } else if (report.targetType === 'comment') {
    const comment = await Comment.findById(report.targetId);
    const post = comment ? await Post.findById(comment.post).select('courseId') : null;
    if (comment && (admin || String(post?.courseId || '') === report.courseId)) await comment.deleteOne();
  }
  report.status = 'resolved';
  report.resolutionNote = admin ? 'Content removed by a platform moderator.' : 'Content removed by the course teacher.';
  report.resolvedBy = req.user._id;
  report.resolvedAt = new Date();
  await report.save();
  if (report.targetAuthor) {
    await notify({ _id: report.targetAuthor }, {
      type: 'moderation', title: 'Content removed', body: 'A teacher reviewed a report and removed your content from a course.',
      link: '#/community', email: false,
    });
  }
  res.json({ report: { id: String(report._id), status: report.status } });
});

export default router;
