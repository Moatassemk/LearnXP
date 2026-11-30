import { reactContent } from './reactContent.js';
import { javascriptContent, databaseContent, webContent, gitContent } from './otherCourses.js';
import { getPassScore, passPercentFor } from '../utils/progress.js';

export const courseContent = {
  react: reactContent,
  javascript: javascriptContent,
  database: databaseContent,
  web: webContent,
  git: gitContent,
};

export const FINAL_QUIZ = 'Final Quiz';

// Built-in courses live in courseContent; instructor courses carry their own `content`.
export const getContent = (course) => course.content || courseContent[course.id];
export const getSyllabus = (course) => [...course.lessonTitles, FINAL_QUIZ];

// Lesson content, with a generated "Final Quiz" checkpoint page for every course.
export function getLessonContent(course, lessonTitle) {
  const content = getContent(course);
  if (lessonTitle === FINAL_QUIZ) {
    if (content.lessons[FINAL_QUIZ]) return content.lessons[FINAL_QUIZ];
    const topics = [...new Set(content.quiz.map(q => q.topic))];
    return {
      module: 'COURSE CHECKPOINT', duration: `${content.quiz.length} questions`, lang: 'RECAP', file: `${course.title} recap`,
      lead: 'You have reached the checkpoint. Review the main ideas, then test your knowledge.',
      sections: [
        ['Before you begin', `The quiz covers ${topics.join(', ')}. You need at least ${getPassScore(content.quiz.length, passPercentFor(course))} correct answers out of ${content.quiz.length} to pass.`],
        ['Ready to test yourself?', 'Your quiz result will be saved to this account. Pass the quiz to unlock the course completion status.'],
      ],
      code: course.lessonTitles.map(t => `• ${t}`).join('\n'), key: 'Review each lesson above, then take the quiz whenever you feel ready.',
    };
  }
  return content.lessons[lessonTitle] || content.lessons[course.lessonTitles[0]];
}

export function getCourseMinutes(course) {
  const content = getContent(course);
  const lessons = course.lessonTitles.reduce((sum, t) => sum + (parseInt(content.lessons[t]?.duration, 10) || 0), 0);
  return lessons + 5;
}
