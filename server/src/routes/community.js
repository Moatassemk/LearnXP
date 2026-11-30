import { Router } from 'express';
import { z } from 'zod';
import { Post } from '../models/Post.js';
import { Comment } from '../models/Comment.js';
import { Course } from '../models/Course.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { courseTarget } from '../lib/targets.js';
import { notify } from '../lib/notifications.js';

const router = Router();
const bodyText = (max) => z.string().trim().min(2, 'Write at least 2 characters.').max(max);
const postSchema = z.object({ body: bodyText(1000), courseId: z.string().trim().max(100).optional().default('') });
const commentSchema = z.object({ body: bodyText(600) });

const parse = (schema, body, message) => {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  throw badRequest(message, result.error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })));
};

const paging = (query) => {
  const page = Math.max(1, Math.min(10000, Number.parseInt(query.page, 10) || 1));
  const pageSize = Math.max(1, Math.min(30, Number.parseInt(query.pageSize, 10) || 10));
  return { page, pageSize, skip: (page - 1) * pageSize };
};

const publicPost = (post, viewerId) => ({
  id: String(post._id),
  body: post.body,
  courseId: post.courseId || '',
  courseTitle: post.courseTitle || '',
  author: { id: String(post.user?._id || post.user), name: post.user?.name || 'Learner' },
  likes: post.likes?.length || 0,
  liked: Boolean(post.likes?.some(id => String(id) === String(viewerId))),
  commentCount: post.commentCount || 0,
  createdAt: post.createdAt,
});

const publicComment = (comment) => ({
  id: String(comment._id),
  body: comment.body,
  author: { id: String(comment.user?._id || comment.user), name: comment.user?.name || 'Learner' },
  createdAt: comment.createdAt,
});

router.get('/community', requireAuth, async (req, res) => {
  const { page, pageSize, skip } = paging(req.query);
  const courseId = String(req.query.courseId || '').trim();
  const filter = courseId ? { courseId } : {};
  const [posts, total] = await Promise.all([
    Post.find(filter).sort({ createdAt: -1 }).skip(skip).limit(pageSize).populate('user', 'name'),
    Post.countDocuments(filter),
  ]);
  res.set('Cache-Control', 'no-store');
  res.json({ posts: posts.map(post => publicPost(post, req.user._id)), total, page, pageSize, hasMore: skip + posts.length < total });
});

router.post('/community', requireAuth, async (req, res) => {
  const input = parse(postSchema, req.body, 'That post could not be read.');
  let courseTitle = '';
  if (input.courseId) {
    const course = await courseTarget(input.courseId, req.user);
    courseTitle = course.title;
  }
  const post = await Post.create({ user: req.user._id, body: input.body, courseId: input.courseId, courseTitle });
  await post.populate('user', 'name');
  res.status(201).json({ post: publicPost(post, req.user._id) });
});

router.delete('/community/:id', requireAuth, async (req, res) => {
  const post = await Post.findById(req.params.id);
  if (!post) throw notFound('That post does not exist.');
  if (String(post.user) !== String(req.user._id)) throw forbidden('You can only delete your own posts.');
  await Comment.deleteMany({ post: post._id });
  await post.deleteOne();
  res.status(204).end();
});

router.put('/community/:id/like', requireAuth, async (req, res) => {
  const post = await Post.findById(req.params.id).populate('user', 'name');
  if (!post) throw notFound('That post does not exist.');
  const mine = post.likes.some(id => String(id) === String(req.user._id));
  if (mine) post.likes.pull(req.user._id); else post.likes.push(req.user._id);
  await post.save();
  res.json({ post: publicPost(post, req.user._id) });
});

router.get('/community/:id/comments', requireAuth, async (req, res) => {
  const post = await Post.findById(req.params.id).select('_id');
  if (!post) throw notFound('That post does not exist.');
  const comments = await Comment.find({ post: post._id }).sort({ createdAt: 1 }).limit(100).populate('user', 'name');
  res.set('Cache-Control', 'no-store');
  res.json({ comments: comments.map(publicComment) });
});

router.post('/community/:id/comments', requireAuth, async (req, res) => {
  const input = parse(commentSchema, req.body, 'That comment could not be read.');
  const post = await Post.findById(req.params.id);
  if (!post) throw notFound('That post does not exist.');
  const comment = await Comment.create({ post: post._id, user: req.user._id, body: input.body });
  await Post.updateOne({ _id: post._id }, { $inc: { commentCount: 1 } });
  await comment.populate('user', 'name');
  if (String(post.user) !== String(req.user._id)) {
    await notify({ _id: post.user }, {
      type: 'community-comment',
      title: 'New comment on your post',
      body: `${req.user.name}: ${input.body.slice(0, 100)}`,
      link: '#/community',
      email: false,
    });
  }
  res.status(201).json({ comment: publicComment(comment) });
});

router.delete('/community/:id/comments/:commentId', requireAuth, async (req, res) => {
  const comment = await Comment.findOne({ _id: req.params.commentId, post: req.params.id });
  if (!comment) throw notFound('That comment does not exist.');
  const post = await Post.findById(req.params.id);
  const course = post?.courseId ? await Course.findById(post.courseId).select('instructor').lean() : null;
  const moderator = course && String(course.instructor) === String(req.user._id);
  if (String(comment.user) !== String(req.user._id) && !moderator && String(post?.user) !== String(req.user._id)) {
    throw forbidden('You cannot delete that comment.');
  }
  await comment.deleteOne();
  if (post) await Post.updateOne({ _id: post._id, commentCount: { $gt: 0 } }, { $inc: { commentCount: -1 } });
  res.status(204).end();
});

export default router;
