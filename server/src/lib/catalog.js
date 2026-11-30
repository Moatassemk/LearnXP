// The courses that ship with the app. The API reads the same content files as the browser so it can grade their
// quizzes and award XP itself; nothing about a bundled course's result depends on the client.
import { reactContent } from '../../../src/data/reactContent.js';
import { javascriptContent, databaseContent, webContent, gitContent } from '../../../src/data/otherCourses.js';
import { DEFAULT_PASS_PERCENT } from './points.js';

// The id/title/quizId list repeats data/learningData.js on purpose: that file imports React icons, which Node cannot
// load, so the API names the bundled courses here. Keep the two lists in step when a course is added.
const bundled = [
  { id: 'react', title: 'React Fundamentals', quizId: 'react-fundamentals-quiz', content: reactContent },
  { id: 'javascript', title: 'JavaScript Basics', quizId: 'javascript-basics-quiz', content: javascriptContent },
  { id: 'database', title: 'Database Fundamentals', quizId: 'database-fundamentals-quiz', content: databaseContent },
  { id: 'web', title: 'Web Development', quizId: 'web-development-quiz', content: webContent },
  { id: 'git', title: 'Git & GitHub', quizId: 'git-github-quiz', content: gitContent },
];

// Certificates are keyed by the course key (a bundled course uses its title), so verification needs the reverse lookup.
export function bundledCourseByKey(key) {
  const entry = bundled.find(course => course.title === key);
  return entry ? bundledCourse(entry.id) : null;
}

export function bundledCourse(id) {
  const entry = bundled.find(course => course.id === id);
  if (!entry) return null;
  return {
    id: entry.id,
    key: entry.title,
    title: entry.title,                       // built-in progress keys use the title, so older saves keep working
    quizId: entry.quizId,
    lessonTitles: entry.content.lessonTitles,
    passPercent: DEFAULT_PASS_PERCENT,
    quizTimer: false,                    // built-in courses keep the learner's own pace
    questions: entry.content.quiz.map((question, index) => ({ id: `${entry.id}-q${index + 1}`, ...question })),
  };
}
