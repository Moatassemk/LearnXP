import { config } from '../config.js';
import { readSession } from '../lib/tokens.js';
import { forbidden, unauthorized } from '../lib/errors.js';
import { User } from '../models/User.js';

// The cookie is the only thing trusted for identity; the role always comes from the database record,
// so a tampered client cannot promote itself.
export async function requireAuth(req, _res, next) {
  try {
    const token = req.cookies?.[config.sessionCookie];
    if (!token) throw unauthorized();
    const session = readSession(token);
    if (!session) throw unauthorized('Your session has expired. Please sign in again.');
    const user = await User.findById(session.userId);
    if (!user) throw unauthorized('Your session has expired. Please sign in again.');
    if (user.suspended) throw forbidden('This account has been suspended. Contact support.');
    // Changing a password revokes every cookie issued before the change, on every device.
    if (session.sessionVersion !== (Number(user.sessionVersion) || 0)) {
      throw unauthorized('Your password changed. Please sign in again.');
    }
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireInstructor(req, _res, next) {
  if (!['instructor', 'admin'].includes(req.user?.role)) return next(forbidden('Only teacher accounts can manage courses.'));
  next();
}

export function requireAdmin(req, _res, next) {
  if (req.user?.role !== 'admin') return next(forbidden('Only platform moderators can do that.'));
  next();
}

// Belt and braces against cross-site requests: browsers send Origin on non-GET requests, so if one is present
// it must be one of ours. Same-origin requests from the built app are always allowed.
export function originGuard(req, _res, next) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (!origin) return next();
  const host = req.headers.host;
  const sameOrigin = origin === `http://${host}` || origin === `https://${host}`;
  if (sameOrigin || config.clientOrigins.includes(origin)) return next();
  next(forbidden('Requests from this origin are not allowed.'));
}
