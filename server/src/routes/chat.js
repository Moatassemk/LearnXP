import { Router } from 'express';
import { z } from 'zod';
import { ChatMessage } from '../models/ChatMessage.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, notFound } from '../lib/errors.js';
import { courseTarget } from '../lib/targets.js';
import { broadcast, presenceCount, subscribe } from '../lib/chat.js';

const router = Router();
const streamBody = z.object({ body: z.string().trim().min(1, 'Write a message.').max(1000) });

async function roomFor(req) {
  const raw = String(req.params.room || '');
  if (raw === 'community') return { id: 'community', title: 'Community' };
  const course = await courseTarget(raw, req.user);
  return { id: course.id, title: course.title };
}

const publicMessage = (message) => ({
  id: String(message._id),
  room: message.room,
  body: message.body,
  author: { id: String(message.user?._id || message.user), name: message.user?.name || 'Learner' },
  createdAt: message.createdAt,
});

router.get('/chat/:room/messages', requireAuth, async (req, res) => {
  const room = await roomFor(req);
  const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
  const pageSize = Math.max(1, Math.min(50, Number.parseInt(req.query.pageSize, 10) || 30));
  const [messages, total] = await Promise.all([
    ChatMessage.find({ room: room.id }).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).populate('user', 'name'),
    ChatMessage.countDocuments({ room: room.id }),
  ]);
  res.set('Cache-Control', 'no-store');
  res.json({ room: { id: room.id, title: room.title }, messages: messages.reverse().map(publicMessage), total, page, pageSize, hasMore: page * pageSize < total });
});

router.post('/chat/:room/messages', requireAuth, async (req, res) => {
  const parsed = streamBody.safeParse(req.body ?? {});
  if (!parsed.success) throw badRequest('That message could not be read.', parsed.error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })));
  const room = await roomFor(req);
  const message = await ChatMessage.create({ room: room.id, user: req.user._id, body: parsed.data.body });
  await message.populate('user', 'name');
  const payload = publicMessage(message);
  broadcast(room.id, 'message', payload);
  res.status(201).json({ message: payload });
});

router.get('/chat/:room/stream', requireAuth, async (req, res) => {
  const room = await roomFor(req).catch(() => null);
  if (!room) throw notFound('That chat room does not exist.');
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  subscribe(room.id, res, req.user);
});

router.get('/chat/:room/presence', requireAuth, async (req, res) => {
  const room = await roomFor(req);
  res.set('Cache-Control', 'no-store');
  res.json({ room: room.id, count: presenceCount(room.id) });
});

export default router;
