// Instructor analytics, computed from saved learner progress.
// A learner counts as enrolled once they enrol, or as soon as they have any progress in the course.
import { Progress } from '../models/Progress.js';
import { User } from '../models/User.js';

const array = (value) => (Array.isArray(value) ? value : []);
const lessonPrefix = (courseId) => `${courseId}: `;

function courseProgressFor(course, data) {
  if (!data) return { enrolled: false, completed: false, percent: 0, score: null, answers: null };
  const completedLessons = array(data.completedLessons).filter(key => key.startsWith(lessonPrefix(course.id))).length;
  const completed = array(data.completedCourses).includes(course.id);
  const quizId = `${course.id}-quiz`;
  const passed = array(data.completedQuizzes).includes(quizId);
  const enrolled = array(data.enrolledCourses).includes(course.id) || completedLessons > 0 || passed;
  const total = course.lessonTitles.length + 1;
  const percent = completed ? 100 : Math.min(100, Math.round(((completedLessons + (passed ? 1 : 0)) / total) * 100));
  const score = Number.isFinite(data.bestScores?.[quizId]) ? data.bestScores[quizId] : null;
  return { enrolled, completed, percent, score, answers: array(data.lastAnswers?.[quizId]) };
}

// One query for all of an instructor's courses, so the Teach page stays fast.
export async function analyticsForCourses(courses) {
  if (!courses.length) return new Map();
  const docs = await Progress.find({}).lean();
  const names = new Map();
  const learners = docs.filter(doc => doc.data && Object.keys(doc.data).length);

  const unknownIds = learners.map(doc => String(doc.user)).filter(id => !names.has(id));
  if (unknownIds.length) {
    const users = await User.find({ _id: { $in: unknownIds } }, 'name').lean();
    users.forEach(user => names.set(String(user._id), user.name));
  }

  const result = new Map();
  for (const course of courses) {
    const courseId = String(course._id);
    const totalQuestions = course.quiz.length || 0;
    let enrolled = 0; let completed = 0;
    const scores = [];
    const answersByQuestion = new Map();
    const roster = [];

    for (const doc of learners) {
      const info = courseProgressFor({ id: courseId, lessonTitles: course.lessons.map(lesson => lesson.title) }, doc.data);
      if (!info.enrolled) continue;
      const userId = String(doc.user);
      if (course.instructor && String(doc.user) === String(course.instructor)) continue;   // the author's own previews do not count
      enrolled += 1;
      if (info.completed) completed += 1;
      if (info.score != null) scores.push(info.score);
      info.answers.forEach((correct, index) => {
        const bucket = answersByQuestion.get(index) || { attempts: 0, correct: 0 };
        bucket.attempts += 1;
        if (correct) bucket.correct += 1;
        answersByQuestion.set(index, bucket);
      });
      roster.push({ id: userId, name: names.get(userId) || 'Learner', percent: info.percent, done: info.completed });
    }

    result.set(courseId, {
      enrolled,
      completed,
      completionRate: enrolled ? Math.round((completed / enrolled) * 100) : 0,
      avgScore: scores.length && totalQuestions ? Math.min(100, Math.round((scores.reduce((a, b) => a + b, 0) / scores.length / totalQuestions) * 100)) : null,
      questions: course.quiz.map((question, index) => {
        const bucket = answersByQuestion.get(index);
        return {
          question: question.question,
          attempts: bucket?.attempts || 0,
          correctPct: bucket?.attempts ? Math.round((bucket.correct / bucket.attempts) * 100) : null,
        };
      }),
      learners: roster.sort((a, b) => b.percent - a.percent),
    });
  }
  return result;
}
