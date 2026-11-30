// Session tokens: a short-lived signed JWT carried in an httpOnly cookie (never readable by page scripts).
import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export function signSession(user) {
  return jwt.sign({ sub: String(user._id), role: user.role, ver: Number(user.sessionVersion) || 0 }, config.jwtSecret, {
    expiresIn: `${config.sessionDays}d`,
    issuer: 'learnxp',
    audience: 'learnxp-web',
  });
}

export function readSession(token) {
  try {
    const payload = jwt.verify(token, config.jwtSecret, { issuer: 'learnxp', audience: 'learnxp-web' });
    return payload && typeof payload.sub === 'string' ? { userId: payload.sub, role: payload.role, sessionVersion: Number(payload.ver) || 0, issuedAt: Number(payload.iat) || 0 } : null;
  } catch {
    return null;
  }
}

export const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: config.isProduction,
  path: '/',
  maxAge: config.sessionDays * 24 * 60 * 60 * 1000,
};
