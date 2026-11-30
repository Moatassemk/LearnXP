import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { courseTarget } from '../lib/targets.js';
import { Course } from '../models/Course.js';
import { HttpError, badRequest, forbidden, notFound } from '../lib/errors.js';
import { releaseAiQuota, reserveAiQuota } from '../lib/aiQuota.js';

const router = Router();
const draftSchema = z.object({
  courseId: z.string().trim().min(1).max(100),
  lessonTitle: z.string().trim().min(1, 'Choose a lesson first.').max(80),
  count: z.coerce.number().int().min(1).max(5).default(3),
});
const askSchema = z.object({
  courseId: z.string().trim().min(1).max(100),
  lessonTitle: z.string().trim().max(160).default(''),
  question: z.string().trim().min(3, 'Ask a slightly longer question.').max(1500),
});

router.post('/ai/tutor', requireAuth, async (req, res) => {
  const parsed = askSchema.safeParse(req.body ?? {});
  if (!parsed.success) throw badRequest('That question could not be read.', parsed.error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })));
  if (!config.ai.apiKey) throw new HttpError(503, 'AI_SETUP', 'The AI tutor is not configured yet. Ask the site owner to set OPENAI_API_KEY.', { setup: 'OPENAI_API_KEY' });
  if (!config.ai.models.includes(config.ai.model)) throw new HttpError(503, 'AI_SETUP', 'The configured AI model is not in the allowed model list.', { setup: 'AI_MODELS' });

  const course = await courseTarget(parsed.data.courseId, req.user);
  const premium = Boolean(req.user.premiumUntil && req.user.premiumUntil > new Date());
  const limit = premium ? config.ai.premiumDailyLimit : config.ai.freeDailyLimit;
  const day = new Date().toISOString().slice(0, 10);
  const reservation = await reserveAiQuota(req.user._id, day, limit);
  if (!reservation) throw new HttpError(429, 'AI_LIMIT', `You have reached today’s ${limit} tutor questions. Try again tomorrow.`, { limit });

  let response;
  try {
    response = await fetch(`${config.ai.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.ai.apiKey}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        model: config.ai.model,
        temperature: 0.3,
        max_tokens: 550,
        messages: [
          { role: 'system', content: 'You are LearnXP Tutor, a concise, encouraging programming tutor. Explain the next step rather than dumping a full solution. Use the lesson context supplied. Never claim to have run code. If the question is unrelated to learning, redirect to the lesson.' },
          { role: 'user', content: `Course: ${course.title}\nLevel: ${course.level || 'beginner'}\nCategory: ${course.category || 'programming'}\nLesson: ${parsed.data.lessonTitle || 'the current lesson'}\n\nLearner question: ${parsed.data.question}` },
        ],
      }),
    });
  } catch {
    await releaseAiQuota(reservation).catch(() => {});
    throw new HttpError(502, 'AI_UNAVAILABLE', 'The tutor could not answer right now. Please try again.');
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    await releaseAiQuota(reservation).catch(() => {});
    throw new HttpError(502, 'AI_UNAVAILABLE', payload?.error?.message || 'The tutor could not answer right now. Please try again.');
  }
  const rawAnswer = payload?.choices?.[0]?.message?.content;
  const answer = typeof rawAnswer === 'string' ? rawAnswer.trim() : '';
  if (!answer) {
    await releaseAiQuota(reservation).catch(() => {});
    throw new HttpError(502, 'AI_UNAVAILABLE', 'The tutor returned an empty answer.');
  }

  res.set('Cache-Control', 'no-store');
  res.json({ answer, remaining: Math.max(0, limit - reservation.count) });
});

// Drafting quiz questions from a lesson the teacher owns. Every draft is reviewed in the studio before publishing.
router.post('/ai/draft-questions', requireAuth, async (req, res) => {
  const parsed = draftSchema.safeParse(req.body ?? {});
  if (!parsed.success) throw badRequest('That request could not be read.', parsed.error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })));
  if (!config.ai.apiKey) throw new HttpError(503, 'AI_SETUP', 'The AI author is not configured yet. Ask the site owner to set OPENAI_API_KEY.', { setup: 'OPENAI_API_KEY' });
  if (!config.ai.models.includes(config.ai.model)) throw new HttpError(503, 'AI_SETUP', 'The configured AI model is not in the allowed model list.', { setup: 'AI_MODELS' });

  const isObjectId = /^[a-f0-9]{24}$/i.test(parsed.data.courseId);
  const course = isObjectId ? await Course.findById(parsed.data.courseId) : null;
  if (!course) throw notFound('This course does not exist.');
  if (String(course.instructor) !== String(req.user._id)) throw forbidden('Only the course owner can draft questions for it.');
  const lesson = course.lessons.find(item => item.title === parsed.data.lessonTitle);
  if (!lesson) throw notFound('That lesson is not part of this course.');

  const premium = Boolean(req.user.premiumUntil && req.user.premiumUntil > new Date());
  const limit = premium ? config.ai.premiumDailyLimit : config.ai.freeDailyLimit;
  const day = new Date().toISOString().slice(0, 10);
  const reservation = await reserveAiQuota(req.user._id, day, limit);
  if (!reservation) throw new HttpError(429, 'AI_LIMIT', `You have reached today’s ${limit} AI requests. Try again tomorrow.`, { limit });

  const lessonText = [lesson.lead, ...(lesson.sections || []).map(section => `${section.heading}: ${section.text}`)].join('\n').slice(0, 4000);
  let response;
  try {
    response = await fetch(`${config.ai.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.ai.apiKey}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        model: config.ai.model,
        temperature: 0.5,
        max_tokens: 900,
        messages: [
          { role: 'system', content: 'You write multiple-choice quiz questions for a programming course. Use only the supplied lesson. Return JSON only, with no markdown fences. Each question needs 2-4 plausible options, exactly one correct index, a short explanation and a topic.' },
          { role: 'user', content: `Course: ${course.title}\nLesson: ${lesson.title}\nLesson text:\n${lessonText}\n\nWrite ${parsed.data.count} questions. JSON shape: {"questions":[{"question":"...","options":["..."],"correct":0,"explanation":"...","topic":"..."}]}` },
        ],
      }),
    });
  } catch {
    await releaseAiQuota(reservation).catch(() => {});
    throw new HttpError(502, 'AI_UNAVAILABLE', 'The question draft could not be generated right now.');
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    await releaseAiQuota(reservation).catch(() => {});
    throw new HttpError(502, 'AI_UNAVAILABLE', payload?.error?.message || 'The question draft could not be generated right now.');
  }
  const raw = payload?.choices?.[0]?.message?.content;
  const cleaned = typeof raw === 'string' ? raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim() : '';
  let data = null;
  try { data = JSON.parse(cleaned); } catch { data = null; }
  const offered = Array.isArray(data?.questions) ? data.questions : [];
  const questions = offered.map(item => ({
    question: String(item?.question || '').trim().slice(0, 400),
    options: (Array.isArray(item?.options) ? item.options : []).map(option => String(option).trim().slice(0, 200)).filter(Boolean).slice(0, 6),
    correct: Number.isInteger(item?.correct) ? item.correct : 0,
    explanation: String(item?.explanation || '').trim().slice(0, 600),
    topic: String(item?.topic || lesson.title).trim().slice(0, 40),
  })).filter(item => item.question && item.options.length >= 2 && item.correct >= 0 && item.correct < item.options.length).slice(0, parsed.data.count);
  if (!questions.length) {
    await releaseAiQuota(reservation).catch(() => {});
    throw new HttpError(502, 'AI_UNAVAILABLE', 'The AI author returned no usable questions. Try again.');
  }

  res.set('Cache-Control', 'no-store');
  res.json({ questions, remaining: Math.max(0, limit - reservation.count) });
});

export default router;
