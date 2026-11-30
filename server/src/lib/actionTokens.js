import crypto from 'node:crypto';
import { ActionToken } from '../models/ActionToken.js';

const hash = (raw) => crypto.createHash('sha256').update(String(raw)).digest('hex');

export async function createActionToken(userId, purpose, minutes = 30) {
  const raw = crypto.randomBytes(32).toString('base64url');
  await ActionToken.deleteMany({ user: userId, purpose, usedAt: null });
  await ActionToken.create({
    user: userId, purpose, tokenHash: hash(raw), expiresAt: new Date(Date.now() + minutes * 60 * 1000),
  });
  return raw;
}

export async function consumeActionToken(raw, purpose) {
  if (!raw) return null;
  const token = await ActionToken.findOneAndUpdate(
    { tokenHash: hash(raw), purpose, usedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: new Date() } },
    { new: true },
  );
  return token;
}
