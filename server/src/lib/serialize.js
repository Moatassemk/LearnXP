import { XP_PER_LESSON, XP_PER_QUIZ_ANSWER } from './points.js';

export function serializeLesson(lesson, index, category) {
  return {
    id: String(lesson._id),
    index,
    title: lesson.title,
    minutes: lesson.minutes,
    lead: lesson.lead,
    sections: lesson.sections.map(section => ({ heading: section.heading, text: section.text })),
    code: lesson.code,
    lang: lesson.lang,
    key: lesson.key,
    media: (lesson.media || []).map(item => ({ type: item.type, url: item.url, title: item.title })),
    module: `LESSON ${index + 1} · ${String(category || 'COURSE').toUpperCase()}`,
  };
}

// The answer key and the explanation are only sent to the course's author (the studio needs them to edit the quiz).
// Learners get questions, options and a stable question id, so grading has to happen on the server.
export function serializeQuestion(question, { withAnswers = false } = {}) {
  return {
    id: String(question._id),
    question: question.question,
    options: question.options,
    topic: question.topic,
    ...(withAnswers ? { correct: question.correct, explanation: question.explanation } : {}),
  };
}

export function serializeCourse(doc, { stats = null, includeContent = true, includeAnswers = false } = {}) {
  const counts = {
    lessons: doc.lessons.length,
    questions: doc.quiz.length,
    minutes: doc.lessons.reduce((sum, lesson) => sum + (Number(lesson.minutes) || 0), 0) + 5,
    xp: doc.lessons.length * XP_PER_LESSON + doc.quiz.length * XP_PER_QUIZ_ANSWER,
    milestones: doc.lessons.length + 1,
  };
  return {
    id: String(doc._id),
    slug: doc.slug,
    title: doc.title,
    category: doc.category,
    level: doc.level,
    color: doc.color,
    description: doc.description,
    objectives: doc.objectives || [],
    tags: doc.tags || [],
    status: doc.status,
    settings: {
      passPercent: doc.settings?.passPercent ?? 60,
      shuffleQuiz: Boolean(doc.settings?.shuffleQuiz),
      quizTimer: Boolean(doc.settings?.quizTimer),
    },
    version: doc.version,
    instructor: { id: String(doc.instructor), name: doc.instructorName },
    counts,
    ...(includeContent ? {
      lessons: doc.lessons.map((lesson, index) => serializeLesson(lesson, index, doc.category)),
      quiz: doc.quiz.map(question => serializeQuestion(question, { withAnswers: includeAnswers })),
    } : {}),
    publishedAt: doc.publishedAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    ...(stats ? { stats } : {}),
  };
}
