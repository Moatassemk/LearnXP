// Instructor analytics, computed from saved learner progress.
// A learner counts as enrolled once they enrol, or as soon as they have any progress in the course.
import { Progress } from '../models/Progress.js';
import { User } from '../models/User.js';
import { Enrollment } from '../models/Enrollment.js';

const array = (value) => (Array.isArray(value) ? value : []);
const lessonPrefix = (courseId) => `${courseId}: `;

// Point-biserial correlation: does getting this question right go with doing well overall? A question where strong
// learners miss and weak learners pass is usually ambiguous or has the wrong answer key.
function discrimination(vectors, index) {
  const pairs = vectors.filter(vector => index < vector.answers.length).map(vector => ({ x: vector.answers[index] ? 1 : 0, y: vector.score }));
  if (pairs.length < 5) return null;
  const mean = (list, key) => list.reduce((sum, item) => sum + item[key], 0) / list.length;
  const mx = mean(pairs, 'x');
  const my = mean(pairs, 'y');
  let cov = 0; let vx = 0; let vy = 0;
  for (const pair of pairs) {
    cov += (pair.x - mx) * (pair.y - my);
    vx += (pair.x - mx) ** 2;
    vy += (pair.y - my) ** 2;
  }
  if (!vx || !vy) return null;
  return Math.round((cov / Math.sqrt(vx * vy)) * 100) / 100;
}

function courseProgressFor(course, data) {
  if (!data) return { enrolled: false, completed: false, passed: false, percent: 0, score: null, answers: [] };
  const completedLessons = array(data.completedLessons).filter(key => key.startsWith(lessonPrefix(course.id))).length;
  const completed = array(data.completedCourses).includes(course.id);
  const quizId = `${course.id}-quiz`;
  const passed = array(data.completedQuizzes).includes(quizId);
  const enrolled = array(data.enrolledCourses).includes(course.id) || completedLessons > 0 || passed;
  const total = course.lessonTitles.length + 1;
  const percent = completed ? 100 : Math.min(100, Math.round(((completedLessons + (passed ? 1 : 0)) / total) * 100));
  const score = Number.isFinite(data.bestScores?.[quizId]) ? data.bestScores[quizId] : null;
  return { enrolled, completed, passed, percent, score, answers: array(data.lastAnswers?.[quizId]) };
}

// One query for all of an instructor's courses, so the Teach page stays fast.
export async function analyticsForCourses(courses) {
  if (!courses.length) return new Map();
  const courseIds = courses.map(course => String(course._id));
  const [docs, enrollments] = await Promise.all([
    Progress.find({}).lean(),
    Enrollment.find({ courseId: { $in: courseIds } }).select('courseId user enrolledAt lastActivityAt').lean(),
  ]);
  const names = new Map();
  const learners = docs.filter(doc => doc.data && Object.keys(doc.data).length);
  const dataByUser = new Map(learners.map(doc => [String(doc.user), doc]));
  // Enrollment is the source of truth: someone who joined but has not opened a lesson yet is still on the roster.
  const enrollmentsByCourse = new Map();
  for (const row of enrollments) {
    const courseId = String(row.courseId);
    if (!enrollmentsByCourse.has(courseId)) enrollmentsByCourse.set(courseId, new Map());
    enrollmentsByCourse.get(courseId).set(String(row.user), row);
  }

  const unknownIds = [...new Set([...learners.map(doc => String(doc.user)), ...enrollments.map(row => String(row.user))])];
  if (unknownIds.length) {
    const users = await User.find({ _id: { $in: unknownIds } }, 'name').lean();
    users.forEach(user => names.set(String(user._id), user.name));
  }

  const since = new Date(Date.now() - 13 * 24 * 60 * 60 * 1000);
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const result = new Map();
  for (const course of courses) {
    const courseId = String(course._id);
    const target = { id: courseId, lessonTitles: course.lessons.map(lesson => lesson.title) };
    const enrolledRows = enrollmentsByCourse.get(courseId) || new Map();
    const totalQuestions = course.quiz.length || 0;
    let enrolled = 0; let completed = 0; let passed = 0; let active = 0; let progressTotal = 0;
    const scores = [];
    const answersByQuestion = new Map();
    const topics = new Map();
    const vectors = [];
    const roster = [];

    // Everyone this course knows about: its enrollments plus any learner with progress in it (progress documents
    // predate the enrollment collection, so existing learners keep their place).
    const userIds = new Set(enrolledRows.keys());
    for (const [userId, doc] of dataByUser) {
      if (courseProgressFor(target, doc.data).enrolled) userIds.add(userId);
    }

    for (const userId of userIds) {
      if (course.instructor && userId === String(course.instructor)) continue;   // the author's own previews do not count
      const doc = dataByUser.get(userId);
      const info = courseProgressFor(target, doc?.data);
      const enrollment = enrolledRows.get(userId);
      enrolled += 1;
      progressTotal += info.percent;
      if (info.completed) completed += 1;
      if (info.passed) passed += 1;
      // An enroll-only learner is active on the strength of the enrollment itself.
      const lastSeen = doc ? new Date(doc.updatedAt).getTime() : new Date(enrollment.lastActivityAt || enrollment.enrolledAt).getTime();
      if (lastSeen >= weekAgo) active += 1;
      if (info.score != null) scores.push(info.score);
      if (info.answers.length) vectors.push({ answers: info.answers, score: info.answers.filter(Boolean).length });
      info.answers.forEach((correct, index) => {
        const bucket = answersByQuestion.get(index) || { attempts: 0, correct: 0 };
        bucket.attempts += 1;
        if (correct) bucket.correct += 1;
        answersByQuestion.set(index, bucket);
        const topic = course.quiz[index]?.topic || 'General';
        const topicBucket = topics.get(topic) || { attempts: 0, correct: 0 };
        topicBucket.attempts += 1;
        if (correct) topicBucket.correct += 1;
        topics.set(topic, topicBucket);
      });
      roster.push({
        id: userId, name: names.get(userId) || 'Learner', percent: info.percent, done: info.completed,
        lastSeen: new Date(lastSeen).toISOString(), inactive: lastSeen < weekAgo,
      });
    }

    result.set(courseId, {
      enrolled,
      completed,
      completionRate: enrolled ? Math.round((completed / enrolled) * 100) : 0,
      dropOffRate: enrolled ? Math.round(((enrolled - completed) / enrolled) * 100) : 0,
      passRate: enrolled ? Math.round((passed / enrolled) * 100) : 0,
      activeLearners: active,
      avgProgress: enrolled ? Math.round(progressTotal / enrolled) : 0,
      enrollmentTrend: Array.from({ length: 14 }, (_, index) => {
        const day = new Date(since.getTime() + index * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        return { date: day, count: enrollments.filter(item => String(item.courseId) === courseId && new Date(item.enrolledAt).toISOString().slice(0, 10) === day).length };
      }),
      topicAccuracy: [...topics.entries()].map(([topic, bucket]) => ({
        topic, attempts: bucket.attempts, correctPct: bucket.attempts ? Math.round((bucket.correct / bucket.attempts) * 100) : null,
      })).sort((a, b) => (a.correctPct ?? 101) - (b.correctPct ?? 101)),
      avgScore: scores.length && totalQuestions ? Math.min(100, Math.round((scores.reduce((a, b) => a + b, 0) / scores.length / totalQuestions) * 100)) : null,
      questions: course.quiz.map((question, index) => {
        const bucket = answersByQuestion.get(index);
        const value = discrimination(vectors, index);
        return {
          question: question.question,
          attempts: bucket?.attempts || 0,
          correctPct: bucket?.attempts ? Math.round((bucket.correct / bucket.attempts) * 100) : null,
          discrimination: value,
          flag: value != null && value < 0.1,
        };
      }),
      inactiveLearners: roster.filter(entry => entry.inactive && !entry.done).length,
      learners: roster.sort((a, b) => b.percent - a.percent),
    });
  }
  return result;
}
