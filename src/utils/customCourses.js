// Instructor courses: the editable draft model, validation, API mapping and conversion to the app's course shape.
// The API is the source of truth; these helpers keep the studio responsive and give instant feedback.
import { Code2, Zap, Database, Globe, BookOpen } from 'lucide-react';

export const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
export const CATEGORIES = ['Programming', 'Web Development', 'Database', 'Design', 'Data Science', 'Other'];
export const COLORS = { purple: Code2, yellow: Zap, blue: Database, green: Globe, orange: BookOpen };
export const LIMITS = { title: 80, description: 800, lessons: 30, questions: 30, text: 4000, code: 6000, objectives: 6, tags: 8, summary: 140 };
export const RESERVED_LESSON = 'Final Quiz';

export const emptySection = () => ({ heading: 'Overview', text: '' });
export const emptyLesson = () => ({ title: '', minutes: 5, lead: '', sections: [emptySection()], code: '', lang: 'CODE', key: '', media: [] });
export const emptyMedia = () => ({ type: 'link', url: '', title: '' });
export const emptyQuestion = () => ({ question: '', options: ['', '', '', ''], correct: 0, explanation: '', topic: '' });

export function emptyDraft(user) {
  return {
    id: null,
    version: 0,
    status: 'draft',
    title: '',
    category: 'Programming',
    level: 'Beginner',
    color: 'purple',
    description: '',
    objectives: [],
    tags: [],
    settings: { passPercent: 60, shuffleQuiz: false, quizTimer: false },
    lessons: [emptyLesson()],
    quiz: [emptyQuestion(), emptyQuestion(), emptyQuestion()],
    instructorId: user?.id || null,
    instructorName: user?.name || 'Instructor',
  };
}

// ---- API <-> draft ---------------------------------------------------------

export function draftFromCourse(course) {
  return {
    id: course.id,
    slug: course.slug,
    version: course.version,
    status: course.status,
    title: course.title || '',
    category: course.category || 'Programming',
    level: course.level || 'Beginner',
    color: course.color || 'purple',
    description: course.description || '',
    objectives: [...(course.objectives || [])],
    tags: [...(course.tags || [])],
    settings: { passPercent: course.settings?.passPercent ?? 60, shuffleQuiz: Boolean(course.settings?.shuffleQuiz), quizTimer: Boolean(course.settings?.quizTimer) },
    lessons: (course.lessons || []).map(lesson => ({
      id: lesson.id,
      title: lesson.title || '',
      minutes: lesson.minutes ?? 5,
      lead: lesson.lead || '',
      sections: (lesson.sections?.length ? lesson.sections : [emptySection()]).map(section => ({ heading: section.heading || '', text: section.text || '' })),
      code: lesson.code || '',
      lang: lesson.lang || 'CODE',
      key: lesson.key || '',
      media: (lesson.media || []).map(item => ({ type: item.type || 'link', url: item.url || '', title: item.title || '' })),
    })),
    quiz: (course.quiz || []).map(question => ({
      // Kept so the server can grade this question; never sent back in the save payload.
      id: question.id,
      question: question.question || '',
      options: [...(question.options?.length ? question.options : ['', '', '', ''])],
      correct: Number.isInteger(question.correct) ? question.correct : 0,
      explanation: question.explanation || '',
      topic: question.topic || '',
    })),
    instructorId: course.instructor?.id,
    instructorName: course.instructor?.name,
    counts: course.counts,
    stats: course.stats || null,
    publishedAt: course.publishedAt,
    updatedAt: course.updatedAt,
  };
}

export const payloadFromDraft = (draft) => ({
  title: draft.title,
  category: draft.category,
  level: draft.level,
  color: draft.color,
  description: draft.description,
  objectives: draft.objectives,
  tags: draft.tags,
  settings: draft.settings,
  lessons: draft.lessons.map(({ id, title, minutes, lead, sections, code, lang, key, media }) => ({
    ...(id ? { _id: id } : {}),
    title,
    minutes: Number(minutes) || 5,
    lead,
    sections,
    code,
    lang,
    key,
    media: media || [],
  })),
  quiz: draft.quiz.map(({ id, question, options, correct, explanation, topic }) => ({
    ...(id ? { _id: id } : {}),
    question,
    options,
    correct,
    explanation,
    topic,
  })),
});

// ---- validation (mirrors the server) --------------------------------------

const filled = (value) => String(value || '').trim().length > 0;

export function validateCourse(draft, { publish = false, allCourses = [] } = {}) {
  const errors = [];
  const title = draft.title.trim();
  if (title.length < 3) errors.push('Give the course a title (at least 3 characters).');
  else if (allCourses.some(course => course.id !== draft.id && course.title.trim().toLowerCase() === title.toLowerCase())) errors.push('Another course already uses this title. Choose a different one.');
  if (!publish) return errors;

  if (draft.description.trim().length < 10) errors.push('Add a short description (at least 10 characters).');
  if (!draft.lessons.length) errors.push('Add at least one lesson.');
  const seen = new Set();
  draft.lessons.forEach((lesson, index) => {
    const n = index + 1;
    const lessonTitle = lesson.title.trim();
    if (!lessonTitle) errors.push(`Lesson ${n}: add a title.`);
    else if (lessonTitle.toLowerCase() === RESERVED_LESSON.toLowerCase()) errors.push(`Lesson ${n}: “${RESERVED_LESSON}” is reserved for the quiz.`);
    else if (seen.has(lessonTitle.toLowerCase())) errors.push(`Lesson ${n}: titles must be unique (“${lessonTitle}” is used twice).`);
    seen.add(lessonTitle.toLowerCase());
    if (!lesson.lead.trim()) errors.push(`Lesson ${n}: write a short introduction.`);
    if (!lesson.sections.some(section => filled(section.text))) errors.push(`Lesson ${n}: add the lesson explanation.`);
  });
  if (draft.quiz.length < 3) errors.push('Add at least 3 quiz questions.');
  draft.quiz.forEach((question, index) => {
    const n = index + 1;
    const options = question.options.map(option => option.trim());
    const filledOptions = options.filter(Boolean);
    if (!question.question.trim()) errors.push(`Question ${n}: write the question.`);
    if (filledOptions.length < 2) errors.push(`Question ${n}: provide at least 2 answer options.`);
    else if (!options[question.correct]) errors.push(`Question ${n}: the correct answer must not be empty.`);
    if (new Set(filledOptions.map(option => option.toLowerCase())).size !== filledOptions.length) errors.push(`Question ${n}: answer options must be different.`);
  });
  return errors;
}

// The publish checklist: recommended items never block publishing.
export function readiness(draft) {
  const problems = validateCourse(draft, { publish: true });
  const fails = (pattern) => problems.some(problem => pattern.test(problem));
  return [
    { key: 'title', label: 'A descriptive title', ok: !fails(/title/i) },
    { key: 'description', label: 'A description (at least 10 characters)', ok: !fails(/description/i) },
    { key: 'objectives', label: 'Two or more learning objectives', ok: draft.objectives.filter(Boolean).length >= 2, recommended: true },
    { key: 'lessons', label: 'Lessons with an introduction and explanation', ok: !fails(/^Lesson \d/i) },
    { key: 'quiz', label: 'At least three valid quiz questions', ok: !fails(/^(Question \d+:|Add at least 3 quiz)/i) },
    { key: 'explanation', label: 'An explanation for every quiz answer', ok: draft.quiz.every(question => filled(question.explanation)), recommended: true },
  ];
}

// ---- app course shape ------------------------------------------------------

export function toCourse(raw) {
  const lessons = (raw.lessons || []).filter(lesson => lesson.title.trim());
  const quiz = (raw.quiz || []).map(question => {
    const options = question.options.map(option => option.trim());
    const kept = options.map((text, index) => ({ text, index })).filter(option => option.text);
    return {
      // The id lets the server grade this question. Empty options are dropped from the choices shown, so their
      // original positions travel too: the API grades by the stored option index.
      id: question.id || null,
      topic: (question.topic || '').trim() || 'General',
      question: question.question.trim(),
      options: kept.map(option => option.text),
      optionIndexes: kept.map(option => option.index),
    };
  });
  const content = {
    lessonTitles: lessons.map(lesson => lesson.title.trim()),
    lessons: Object.fromEntries(lessons.map((lesson, index) => [lesson.title.trim(), {
      module: `LESSON ${index + 1} · ${raw.category.toUpperCase()}`,
      duration: `${lesson.minutes} min`,
      lang: lesson.lang || 'CODE',
      file: raw.slug || 'example',
      lead: lesson.lead.trim(),
      sections: (lesson.sections || []).map(section => [section.heading.trim() || 'Overview', section.text.trim()]).filter(([, text]) => text),
      code: lesson.code,
      key: (lesson.key || '').trim(),
      media: (lesson.media || []).filter(item => item.url),
    }])),
    quiz,
  };
  return {
    id: raw.id,
    key: raw.id,
    title: raw.title.trim(),
    category: raw.category,
    level: raw.level,
    lessons: lessons.length,
    milestones: lessons.length + 1,
    xpAvailable: lessons.length * 50 + quiz.length * 100,
    icon: COLORS[raw.color] || Code2,
    color: raw.color,
    description: raw.description.trim(),
    quizId: `${raw.id}-quiz`,
    lessonTitles: content.lessonTitles,
    content,
    custom: true,
    // The instructor's assessment rules travel with the course so the learner quiz honours them.
    settings: { passPercent: raw.settings?.passPercent ?? 60, shuffleQuiz: Boolean(raw.settings?.shuffleQuiz), quizTimer: Boolean(raw.settings?.quizTimer) },
    status: raw.status,
    instructorId: raw.instructorId,
    instructorName: raw.instructorName || 'Instructor',
    objectives: raw.objectives || [],
    stats: raw.stats || null,
    version: raw.version,
  };
}

// Which instructor courses a given user may see: everything published, plus their own drafts.
export const visibleCustomCourses = (list, user) => (list || []).filter(course => course.status === 'published' || (user && course.instructorId === user.id));
