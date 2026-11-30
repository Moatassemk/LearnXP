// One description of a course the API can grade or award XP for, whether it is bundled with the app or stored in the
// database. `awards` is false for an author previewing their own unpublished course: grading works, XP does not.
import { Course } from '../models/Course.js';
import { bundledCourse } from './catalog.js';
import { passPercentOf } from './quiz.js';
import { serializeQuestion } from './serialize.js';
import { notFound } from './errors.js';

const isObjectId = (value) => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);

export async function courseTarget(courseId, user) {
  const bundled = bundledCourse(courseId);
  if (bundled) return { ...bundled, awards: true, instructorId: null };

  const doc = isObjectId(courseId) ? await Course.findById(courseId) : null;
  const mine = doc && String(doc.instructor) === String(user._id);
  if (!doc || (doc.status !== 'published' && !mine)) {
    throw notFound('This course does not exist, or it is no longer published.');
  }

  const id = String(doc._id);
  return {
    id,
    key: id,
    // Who may moderate this course's discussion. Bundled courses have no author, so they expose none.
    instructorId: String(doc.instructor),
    title: doc.title,
    quizId: `${id}-quiz`,
    lessonTitles: doc.lessons.map(lesson => lesson.title),
    passPercent: passPercentOf(doc.settings),
    quizTimer: Boolean(doc.settings?.quizTimer),
    questions: doc.quiz.map(question => serializeQuestion(question, { withAnswers: true })),
    awards: doc.status === 'published',                            // the only other case here is the author's own draft

  };
}
