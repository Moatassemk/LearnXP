// Portable course files: a teacher can export a course, keep it as a backup, or import it into another account.
// Only content is carried — ids, versions and publication state belong to the account that owns the course.
import { draftFromCourse } from './customCourses.js';

export const COURSE_FILE_FORMAT = 'LearnXP-course';

const content = (draft) => ({
  title: draft.title,
  category: draft.category,
  level: draft.level,
  color: draft.color,
  description: draft.description,
  objectives: [...draft.objectives],
  tags: [...draft.tags],
  settings: { ...draft.settings },
  lessons: draft.lessons.map(({ title, minutes, lead, sections, code, lang, key, media }) => ({
    title, minutes, lead, sections: [...sections], code, lang, key, media: [...(media || [])],
  })),
  quiz: draft.quiz.map(({ question, options, correct, explanation, topic }) => ({
    question, options: [...options], correct, explanation, topic,
  })),
});

export const exportCourseFile = (draft) => ({
  format: COURSE_FILE_FORMAT,
  version: 1,
  exportedAt: new Date().toISOString(),
  course: content(draft),
});

export function parseCourseFile(text) {
  let data;
  try { data = JSON.parse(text); } catch { return { error: 'This file is not valid JSON.' }; }
  if (!data || data.format !== COURSE_FILE_FORMAT || !data.course || typeof data.course !== 'object') {
    return { error: 'This is not a LearnXP course file.' };
  }
  const course = data.course;
  if (!Array.isArray(course.lessons) || !Array.isArray(course.quiz)) {
    return { error: 'The course file is missing its lessons or quiz.' };
  }
  const withIds = (items) => items.map(item => {
    if (!item || typeof item !== 'object') return item;
    const { _id, ...rest } = item;
    return { ...rest, id: item.id || _id };
  });
  const draft = draftFromCourse({
    ...course,
    id: null,
    version: 0,
    status: 'draft',
    lessons: withIds(course.lessons),
    quiz: withIds(course.quiz),
    instructor: { id: null, name: '' },
  });
  return { draft: { ...draft, id: null, slug: undefined, version: 0, status: 'draft', publishedAt: null, updatedAt: null, counts: undefined, stats: null } };
}
