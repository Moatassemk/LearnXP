import { Router } from 'express';
import { z } from 'zod';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { badRequest, notFound } from '../lib/errors.js';

const router = Router();
const suspendSchema = z.object({ suspended: z.boolean() });

router.get('/admin/users', requireAuth, requireAdmin, async (req, res) => {
  const search = String(req.query.search || '').trim().slice(0, 80);
  const filter = search ? { $or: [{ name: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }, { email: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }] } : {};
  const users = await User.find(filter).sort({ createdAt: -1 }).limit(50).select('name email role suspended emailVerified createdAt lastLoginAt').lean();
  res.set('Cache-Control', 'no-store');
  res.json({ users: users.map(user => ({ ...user, id: String(user._id), _id: undefined })) });
});

router.patch('/admin/users/:id', requireAuth, requireAdmin, async (req, res) => {
  const parsed = suspendSchema.safeParse(req.body ?? {});
  if (!parsed.success) throw badRequest('Choose whether the account should be suspended.');
  if (String(req.user._id) === String(req.params.id)) throw badRequest('You cannot suspend your own account.');
  const user = await User.findById(req.params.id);
  if (!user) throw notFound('That account does not exist.');
  user.suspended = parsed.data.suspended;
  await user.save();
  res.json({ user: { id: String(user._id), name: user.name, email: user.email, suspended: user.suspended } });
});

export default router;
