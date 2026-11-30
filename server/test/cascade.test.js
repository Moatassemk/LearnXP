import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase, setupDatabase, signedIn, teardownDatabase, validCourse } from './helpers.js';
import { Course } from '../src/models/Course.js';
import { Progress } from '../src/models/Progress.js';
import { Enrollment } from '../src/models/Enrollment.js';
import { Review } from '../src/models/Review.js';
import { Question } from '../src/models/Question.js';
import { Answer } from '../src/models/Answer.js';
import { ReviewItem } from '../src/models/ReviewItem.js';
import { QuizAttempt } from '../src/models/QuizAttempt.js';
import { Cohort } from '../src/models/Cohort.js';
import { Post } from '../src/models/Post.js';
import { Comment } from '../src/models/Comment.js';
import { Report } from '../src/models/Report.js';
import { QuestionBank } from '../src/models/QuestionBank.js';
import { Notification } from '../src/models/Notification.js';

beforeAll(setupDatabase);
beforeEach(resetDatabase);
afterAll(teardownDatabase);

async function published(teacher) {
  const draft = await teacher.post('/api/instructor/courses');
  const saved = await teacher.put(`/api/instructor/courses/${draft.body.course.id}`).send({ course: validCourse, version: 0 });
  const response = await teacher.post(`/api/instructor/courses/${saved.body.course.id}/publish`);
  return response.body.course;
}

describe('deletion cascade audit', () => {
  it('leaves no course-scoped records or stale progress keys behind', async () => {
    const teacher = await signedIn('teacher');
    const course = await published(teacher.client);
    const learner = await signedIn('learner');
    const reporter = await signedIn('learner', { email: 'reporter@example.com' });
    const userId = learner.user.id;
    const courseId = course.id;
    const question = await Question.create({ courseId, lesson: 'Your first test', user: userId, body: 'A question to cascade.' });
    const answer = await Answer.create({ question: question._id, user: reporter.user.id, body: 'An answer to cascade.' });
    const post = await Post.create({ user: userId, body: 'A course post to cascade.', courseId, courseTitle: course.title });
    await Comment.create({ post: post._id, user: reporter.user.id, body: 'A comment to cascade.' });
    await Promise.all([
      Progress.create({ user: userId, data: {
        enrolledCourses: [courseId], completedCourses: [courseId], completedLessons: [`${courseId}: Your first test`],
        completionDates: { [courseId]: new Date().toISOString() }, bestScores: { [`${courseId}-quiz`]: 3 }, lastAnswers: { [`${courseId}-quiz`]: [true, true, true] },
      } }),
      Enrollment.create({ user: userId, courseId, courseTitle: course.title }),
      Review.create({ user: userId, courseId, rating: 5 }),
      ReviewItem.create({ user: userId, courseId, questionId: String(question._id), dueAt: new Date() }),
      QuizAttempt.create({ user: userId, courseId, courseTitle: course.title }),
      Cohort.create({ instructor: teacher.user.id, name: 'Cascade group', code: 'CAS123', courseId }),
      Report.create({ reporter: reporter.user.id, targetType: 'post', targetId: String(post._id), courseId, targetLabel: post.body, targetAuthor: userId, reason: 'spam' }),
    ]);

    expect((await teacher.client.delete(`/api/instructor/courses/${courseId}`)).status).toBe(204);

    const counts = await Promise.all([
      Course.countDocuments({ _id: courseId }), Enrollment.countDocuments({ courseId }), Review.countDocuments({ courseId }),
      Question.countDocuments({ _id: question._id }), Answer.countDocuments({ _id: answer._id }), ReviewItem.countDocuments({ courseId }),
      QuizAttempt.countDocuments({ courseId }), Cohort.countDocuments({ courseId }), Post.countDocuments({ courseId }),
      Comment.countDocuments({ post: post._id }), Report.countDocuments({ courseId }),
    ]);
    expect(counts).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const progress = await Progress.findOne({ user: userId }).lean();
    expect(progress.data.enrolledCourses).toEqual([]);
    expect(progress.data.completedCourses).toEqual([]);
    expect(progress.data.completedLessons).toEqual([]);
    expect(progress.data.bestScores || {}).toEqual({});
    expect(progress.data.lastAnswers || {}).toEqual({});
  });

  it('removes an account’s own content, reports and question banks', async () => {
    const teacher = await signedIn('teacher');
    const course = await published(teacher.client);
    const learner = await signedIn('learner');
    const post = await Post.create({ user: learner.user.id, body: 'Account content' });
    await Comment.create({ post: post._id, user: learner.user.id, body: 'Own comment' });
    await Post.updateOne({ _id: post._id }, { $set: { commentCount: 1 } });
    await QuestionBank.create({ instructor: learner.user.id, title: 'Account bank', questions: validCourse.quiz });
    await Notification.create({ user: learner.user.id, type: 'test', title: 'Hello' });
    await Report.create({ reporter: learner.user.id, targetType: 'course', targetId: course.id, courseId: course.id, reason: 'other' });

    expect((await learner.client.delete('/api/auth/me').send({ password: 'secret123' })).status).toBe(204);
    expect(await Post.countDocuments({ user: learner.user.id })).toBe(0);
    expect(await Comment.countDocuments({ user: learner.user.id })).toBe(0);
    expect(await QuestionBank.countDocuments({ instructor: learner.user.id })).toBe(0);
    expect(await Notification.countDocuments({ user: learner.user.id })).toBe(0);
    expect(await Report.countDocuments({ reporter: learner.user.id })).toBe(0);
  });
});
