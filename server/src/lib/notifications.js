import { Notification } from '../models/Notification.js';

// Email is optional: without RESEND_API_KEY notifications are still durable in the app. This avoids making local
// development or tests depend on an external provider.
async function sendEmail(to, subject, text, link) {
  const key = process.env.RESEND_API_KEY;
  if (!key || !to) return;
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || 'LearnXP <notifications@learnxp.dev>',
        to: [to],
        subject,
        text: link ? `${text}\n\n${link}` : text,
      }),
    });
  } catch {
    // A failed email must never roll back the in-app notification.
  }
}

export async function notify(user, { type, title, body = '', link = '', email = true }) {
  if (!user?._id && !user?.id) return null;
  const userId = user._id || user.id;
  const notification = await Notification.create({ user: userId, type, title, body, link });
  if (email && user.email) {
    const base = String(process.env.APP_ORIGIN || process.env.CLIENT_ORIGIN?.split(',')[0] || 'http://localhost:5173').replace(/\/$/, '');
    await sendEmail(user.email, title, body || title, link ? `${base}/${link.replace(/^#?\/?/, '')}` : '');
  }
  return notification;
}

export const publicNotification = (doc) => ({
  id: String(doc._id),
  type: doc.type,
  title: doc.title,
  body: doc.body,
  link: doc.link,
  read: Boolean(doc.readAt),
  createdAt: doc.createdAt,
});
