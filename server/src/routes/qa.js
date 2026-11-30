import { Router } from 'express';
import { z } from 'zod';
import { Question } from '../models/Question.js';
import { Answer } from '../models/Answer.js';
import { requireAuth } from '../middleware/auth.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { courseTarget } from '../lib/targets.js';
import { canAcceptAnswer, canParticipate, publicAnswer, publicQuestion } from '../lib/qa.js';
import { notify } from '../lib/notifications.js';

const router = Router();

const BODY_LIMIT = 800;
const bodyText = (message) => z.string().trim()
  .min(5, 'Write at least 5 characters.')
  .max(BODY_LIMIT, message);

const askSchema = z.object({
  lesson: z.string().trim().min(1, 'Choose a lesson.').max(80),
  body: bodyText('Keep your question to 800 characters or fewer.'),
});
const answerSchema = z.object({
  body: bodyText('Keep your answer to 800 characters or fewer.'),
});

const parse = (schema, body, message) => {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  throw badRequest(message, result.error.issues.map(issue => ({ path: issue.path.join('.'), message: issue.message })));
};

// The lesson has to be one the course actually has, so a discussion cannot be attached to a made-up title.
const lessonOf = (course, raw) => {
  const lesson = String(raw ?? '').trim();
  if (!course.lessonTitles.includes(lesson)) throw notFound('That lesson is not part of this course.');
  return lesson;
};

async function participant(course, user) {
  const gate = await canParticipate(course, user);
  if (!gate.allowed) throw forbidden(gate.reason);
}

router.get('/courses/:id/questions', requireAuth, async (req, res) => {
  const course = await courseTarget(req.params.id, req.user);
  const lesson = lessonOf(course, req.query.lesson);
  const gate = await canParticipate(course, req.user);

  const questions = await Question.find({ courseId: course.id, lesson })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate('user', 'name role');
  const answers = await Answer.find({ question: { $in: questions.map(question => question._id) } })
    .sort({ createdAt: 1 })
    .limit(500)
    .populate('user', 'name role');

  const grouped = new Map();
  for (const answer of answers) {
    const key = String(answer.question);
    grouped.set(key, [...(grouped.get(key) || []), answer]);
  }

  res.set('Cache-Control', 'no-store');
  res.json({
    lesson,
    canPost: gate.allowed,
    reason: gate.reason,
    questions: questions.map(question => ({
      ...publicQuestion(question, grouped.get(String(question._id)) || [], req.user._id),
      canAccept: canAcceptAnswer(course, question, req.user),
    })),
  });
});

router.post('/courses/:id/questions', requireAuth, async (req, res) => {
  const input = parse(askSchema, req.body, 'That question could not be read.');
  const course = await courseTarget(req.params.id, req.user);
  const lesson = lessonOf(course, input.lesson);
  await participant(course, req.user);

  const question = await Question.create({ courseId: course.id, lesson, user: req.user._id, body: input.body });
  await question.populate('user', 'name role');

  res.set('Cache-Control', 'no-store');
  res.status(201).json({ question: { ...publicQuestion(question, [], req.user._id), canAccept: true } });
});

router.post('/questions/:id/answers', requireAuth, async (req, res) => {
  const input = parse(answerSchema, req.body, 'That answer could not be read.');
  const question = await Question.findById(req.params.id);
  if (!question) throw notFound('That question does not exist.');
  const course = await courseTarget(question.courseId, req.user);
  await participant(course, req.user);

  const answer = await Answer.create({
    question: question._id,
    user: req.user._id,
    body: input.body,
  });
  await answer.populate('user', 'name role');
  await question.populate('user', 'name email');
  if (String(question.user?._id || question.user) !== String(req.user._id)) {
    await notify(question.user, {
      type: 'qa-answer',
      title: 'Someone answered your question',
      body: `${req.user.name} answered “${question.body.slice(0, 80)}”.`,
      link: `#/courses/${course.id}/lessons/${encodeURIComponent(question.lesson)}`,
    });
  }

  res.set('Cache-Control', 'no-store');
  res.status(201).json({ answer: publicAnswer(answer, req.user._id) });
});

// One vote per account. The count comes from the stored voters, never from the request body, so sending a number of
// upvotes does nothing.
router.put('/answers/:id/vote', requireAuth, async (req, res) => {
  const answer = await Answer.findById(req.params.id)
    .populate('question', 'courseId')
    .populate('user', 'name role');
  if (!answer?.question) throw notFound('That answer does not exist.');
  const course = await courseTarget(answer.question.courseId, req.user);
  await participant(course, req.user);

  if (String(answer.user._id) === String(req.user._id)) throw forbidden('You cannot upvote your own answer.');

  const mine = answer.upvotes.some(id => String(id) === String(req.user._id));
  if (mine) answer.upvotes.pull(req.user._id);
  else answer.upvotes.push(req.user._id);
  await answer.save();

  res.set('Cache-Control', 'no-store');
  res.json({ answer: publicAnswer(answer, req.user._id) });
});

// Mark one answer as the one that solved it. The asker and instructors may do this; accepting again clears it.
router.put('/answers/:id/accept', requireAuth, async (req, res) => {
  const answer = await Answer.findById(req.params.id).populate('question');
  if (!answer?.question) throw notFound('That answer does not exist.');
  const question = answer.question;
  const course = await courseTarget(question.courseId, req.user);
  if (!canAcceptAnswer(course, question, req.user)) {
    throw forbidden('Only the learner who asked, or this course’s instructor, can accept an answer.');
  }

  const accepting = !answer.accepted;
  await Answer.updateMany({ question: question._id }, { $set: { accepted: false } });
  if (accepting) {
    answer.accepted = true;
    await answer.save();
    if (String(answer.user) !== String(req.user._id)) {
      await notify({ _id: answer.user }, {
        type: 'qa-accepted',
        title: 'Your answer was accepted',
        body: `Your answer to “${question.body.slice(0, 80)}” was marked as the solution.`,
        link: `#/courses/${question.courseId}`,
        email: false,
      });
    }
  }

  const [answers, fresh] = await Promise.all([
    Answer.find({ question: question._id }).populate('user', 'name role'),
    Question.findById(question._id).populate('user', 'name role'),
  ]);
  res.set('Cache-Control', 'no-store');
  res.json({ question: { ...publicQuestion(fresh, answers, req.user._id), canAccept: canAcceptAnswer(course, fresh, req.user) } });
});

export default router;
