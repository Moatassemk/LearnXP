// Verifiable certificates: a token anyone can check without an account. The payload names the learner and the course,
// the signature proves LearnXP issued it, and the API re-checks that the completion really exists.
import crypto from 'node:crypto';
import { config } from '../config.js';

const sign = (payload) => crypto.createHmac('sha256', config.certificateSecret || config.jwtSecret)
  .update(payload)
  .digest('base64url')
  .slice(0, 32);

export function issueCertificateToken(userId, courseKey) {
  const payload = `${Buffer.from(String(userId)).toString('base64url')}.${Buffer.from(String(courseKey)).toString('base64url')}`;
  return `${payload}.${sign(payload)}`;
}

export function readCertificateToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3 || !parts[2]) return null;
  const payload = `${parts[0]}.${parts[1]}`;
  const expected = sign(payload);
  const given = parts[2];
  if (given.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected))) return null;
  return {
    userId: Buffer.from(parts[0], 'base64url').toString(),
    courseKey: Buffer.from(parts[1], 'base64url').toString(),
  };
}
