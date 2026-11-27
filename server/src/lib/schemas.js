// Request validation and the rules a course must satisfy before learners can see it.
import { z } from 'zod';
import { CATEGORIES, COLORS, LEVELS, RESERVED_LESSON } from '../models/Course.js';
import { limits } from '../config.js';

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
const lessonInput = z.object({
  title: trimmed(80),
  minutes: z.coerce.number().int().min(1).max(120).default(5),
  lead: text(2000),
  sections: z.array(sectionInput).max(5).default([]),
  code: text(6000),
  lang: trimmed(12, 'CODE'),
  key: text(300),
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

// A checklist the studio can render: one row per requirement, in reading order.
export function readinessReport(course) {
  const problems = publishProblems(course);
  const has = (prefix) => problems.some(problem => problem.path === prefix || problem.path.startsWith(`${prefix}.`));
  return [
    { key: 'title', label: 'A descriptive title', ok: !has('title') },
    { key: 'description', label: 'A description of at least 10 characters', ok: !has('description') },
    { key: 'objectives', label: 'Learning objectives (recommended)', ok: course.objectives.filter(Boolean).length >= 2, recommended: true },
    { key: 'lessons', label: `Lessons with content (${course.lessons.length} added)`, ok: !has('lessons') },
    { key: 'quiz', label: `At least 3 quiz questions (${course.quiz.length} added)`, ok: !has('quiz') },
    { key: 'explanation', label: 'An explanation after each quiz answer (recommended)', ok: course.quiz.every(question => filled(question.explanation)), recommended: true },
  ];
}

export const progressSchema = z.object({ progress: z.record(z.string(), z.unknown()) });

// Quiz submissions: a question id plus the index of the chosen option (-1 or null when unanswered).
const selectedOption = z.number().nullable().optional().default(null);     // graded code rejects anything that is not a real option
const questionId = z.string().trim().min(1).max(64);

export const quizAnswerSchema = z.object({ questionId, selected: selectedOption });
export const quizAttemptSchema = z.object({
  answers: z.array(z.object({ id: questionId, selected: selectedOption })).max(limits.questionsPerCourse).default([]),
});
