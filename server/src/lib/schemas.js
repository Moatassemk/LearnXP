// Request validation and the rules a course must satisfy before learners can see it.
import { z } from 'zod';
import { CATEGORIES, COLORS, LEVELS, RESERVED_LESSON } from '../models/Course.js';
import { limits } from '../config.js';
import { CONFIDENCE_LEVELS } from '../../../src/utils/insightsRules.js';

const text = (max, fallback = '') => z.string().max(max).default(fallback);
const trimmed = (max, fallback = '') => z.string().trim().max(max).default(fallback);

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name (at least 2 characters).').max(limits.name),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(limits.email),
  password: z.string().min(limits.passwordMin, `Use a password with at least ${limits.passwordMin} characters.`).max(limits.passwordMax, `Use a password of at most ${limits.passwordMax} characters.`),
  confirmPassword: z.string().optional(),
  role: z.enum(['learner', 'instructor']).default('learner'),
  instructorCode: z.string().optional(),
}).refine(value => !value.confirmPassword || value.confirmPassword === value.password, { path: ['confirmPassword'], message: 'The passwords do not match.' });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Please enter your email and password.').max(limits.email),
  password: z.string().min(1, 'Please enter your email and password.').max(limits.passwordMax),
});

const sectionInput = z.object({ heading: trimmed(80), text: text(4000) });
const mediaInput = z.object({
  type: z.enum(['image', 'video', 'link']).default('link'),
  url: z.string().trim().max(500).default(''),
  title: trimmed(120),
});
const lessonInput = z.object({
  title: trimmed(80),
  minutes: z.coerce.number().int().min(1).max(120).default(5),
  lead: text(2000),
  sections: z.array(sectionInput).max(5).default([]),
  code: text(6000),
  lang: trimmed(12, 'CODE'),
  key: text(300),
  media: z.array(mediaInput).max(5).default([]),
  _id: z.string().optional(),
});
const questionInput = z.object({
  question: trimmed(400),
  options: z.array(z.string().max(200)).min(2).max(6).default(['', '']),
  correct: z.coerce.number().int().min(0).max(5).default(0),
  explanation: text(600),
  topic: trimmed(40),
  _id: z.string().optional(),
});

export const courseInputSchema = z.object({
  title: trimmed(80),
  category: z.enum(CATEGORIES).default('Programming'),
  level: z.enum(LEVELS).default('Beginner'),
  color: z.enum(COLORS).default('purple'),
  description: text(800),
  objectives: z.array(trimmed(140)).max(6).default([]),
  tags: z.array(trimmed(24)).max(8).default([]),
  settings: z.object({
    passPercent: z.coerce.number().int().min(50).max(100).default(60),
    shuffleQuiz: z.boolean().default(false),
    quizTimer: z.boolean().default(false),
  }).default({}),
  lessons: z.array(lessonInput).max(limits.lessonsPerCourse).default([]),
  quiz: z.array(questionInput).max(limits.questionsPerCourse).default([]),
});

const filled = (value) => String(value || '').trim().length > 0;

// The same rules the UI predicts, enforced here so the API is the source of truth.
// Returns [] when the course is ready for learners, or [{ path, message }].
export function publishProblems(course) {
  const problems = [];
  const push = (path, message) => problems.push({ path, message });

  if (course.title.trim().length < 3) push('title', 'Give the course a title (at least 3 characters).');
  if (course.description.trim().length < 10) push('description', 'Add a short description (at least 10 characters).');
  if (!course.lessons.length) push('lessons', 'Add at least one lesson.');

  const seen = new Set();
  course.lessons.forEach((lesson, index) => {
    const n = index + 1;
    const title = lesson.title.trim();
    if (!title) push(`lessons.${index}.title`, `Lesson ${n}: add a title.`);
    else if (title.toLowerCase() === RESERVED_LESSON.toLowerCase()) push(`lessons.${index}.title`, `Lesson ${n}: “${RESERVED_LESSON}” is reserved for the quiz.`);
    else if (seen.has(title.toLowerCase())) push(`lessons.${index}.title`, `Lesson ${n}: titles must be unique (“${title}” is used twice).`);
    seen.add(title.toLowerCase());
    if (!lesson.lead.trim()) push(`lessons.${index}.lead`, `Lesson ${n}: write a short introduction.`);
    if (!lesson.sections.some(section => filled(section.text))) push(`lessons.${index}.sections`, `Lesson ${n}: add the lesson explanation.`);
  });

  if (course.quiz.length < 3) push('quiz', 'Add at least 3 quiz questions.');
  course.quiz.forEach((question, index) => {
    const n = index + 1;
    const options = question.options.map(option => option.trim());
    const filledOptions = options.filter(Boolean);
    if (!question.question.trim()) push(`quiz.${index}.question`, `Question ${n}: write the question.`);
    if (filledOptions.length < 2) push(`quiz.${index}.options`, `Question ${n}: provide at least 2 answer options.`);
    else if (!options[question.correct]) push(`quiz.${index}.correct`, `Question ${n}: the correct answer must not be empty.`);
    if (new Set(filledOptions.map(option => option.toLowerCase())).size !== filledOptions.length) push(`quiz.${index}.options`, `Question ${n}: answer options must be different.`);
  });

  return problems;
}

export const preferencesSchema = z.object({
  extraTimePercent: z.union([z.literal(0), z.literal(25), z.literal(50), z.literal(100)]).optional(),
  weeklyGoalLessons: z.coerce.number().int().min(0).max(50).optional(),
  weeklyGoalXp: z.coerce.number().int().min(0).max(20000).optional(),
}).refine(value => Object.values(value).some(item => item !== undefined), { message: 'Choose at least one preference to update.' });

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.').max(limits.passwordMax),
  newPassword: z.string().min(limits.passwordMin, `Use a password with at least ${limits.passwordMin} characters.`).max(limits.passwordMax),
});

export const accountDeleteSchema = z.object({
  password: z.string().min(1, 'Enter your password to confirm.').max(limits.passwordMax),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(limits.email),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(10).max(300),
  password: z.string().min(limits.passwordMin, `Use a password with at least ${limits.passwordMin} characters.`).max(limits.passwordMax),
});

export const actionTokenSchema = z.object({
  token: z.string().trim().min(10).max(300),
});

export const progressSchema = z.object({ progress: z.record(z.string(), z.unknown()) });

// Quiz submissions: a question id plus the index of the chosen option (-1 or null when unanswered).
const selectedOption = z.number().nullable().optional().default(null);     // graded code rejects anything that is not a real option
const questionId = z.string().trim().min(1).max(64);

// Practice reviews an answer from a graded attempt, so it names only the question.
export const quizReviewSchema = z.object({ questionId, selected: selectedOption });
// A learner may also say how sure they were; it is recorded so the app can show how well their confidence matches
// their results. It never changes the score.
const confidence = z.enum(CONFIDENCE_LEVELS).nullish();
const attemptId = z.string().trim().regex(/^[a-f0-9]{24}$/i, 'That quiz attempt is not valid.');

// Instant feedback is only answered inside an open attempt, so the check names the attempt it belongs to. Practice
// reviews a graded attempt instead and only sends the question.
export const quizCheckSchema = z.object({ attemptId: attemptId.optional(), questionId, selected: selectedOption });

export const quizAttemptSchema = z.object({
  attemptId,
  answers: z.array(z.object({ id: questionId, selected: selectedOption, confidence })).max(limits.questionsPerCourse).default([]),
});

export const quizExpireSchema = z.object({ attemptId });
