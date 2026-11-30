import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { Notification } from '../models/Notification.js';
import { publicNotification } from '../lib/notifications.js';
import { notFound } from '../lib/errors.js';

const router = Router();

router.get('/me/notifications', requireAuth, async (req, res) => {
  const docs = await Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50).lean();
  const unread = await Notification.countDocuments({ user: req.user._id, readAt: null });
  res.set('Cache-Control', 'no-store');
  res.json({ notifications: docs.map(publicNotification), unread });
});

router.patch('/me/notifications/:id/read', requireAuth, async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { $set: { readAt: new Date() } },
    { new: true },
  );
  if (!notification) throw notFound('That notification does not exist.');
  const unread = await Notification.countDocuments({ user: req.user._id, readAt: null });
  res.json({ notification: publicNotification(notification), unread });
});

router.post('/me/notifications/read-all', requireAuth, async (req, res) => {
  await Notification.updateMany({ user: req.user._id, readAt: null }, { $set: { readAt: new Date() } });
  res.json({ unread: 0 });
});

export default router;
