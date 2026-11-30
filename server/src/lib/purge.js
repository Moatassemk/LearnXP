// Deleting a course or an account must not leave records pointing at something that no longer exists.
import { Course } from '../models/Course.js';
import { Review } from '../models/Review.js';
import { Question } from '../models/Question.js';
import { Answer } from '../models/Answer.js';
import { Cohort } from '../models/Cohort.js';
import { ReviewItem } from '../models/ReviewItem.js';
import { Enrollment } from '../models/Enrollment.js';
import { QuizAttempt } from '../models/QuizAttempt.js';
import { Progress } from '../models/Progress.js';
import { Notification } from '../models/Notification.js';
import { QuestionBank } from '../models/QuestionBank.js';
import { Report } from '../models/Report.js';
import { Post } from '../models/Post.js';
import { Comment } from '../models/Comment.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { ActionToken } from '../models/ActionToken.js';
import { AiUsage } from '../models/AiUsage.js';

// Progress documents keep a few course-scoped keys. Remove only those, so deleting one course never touches another.
async function cleanCourseProgress(courseId) {
  const quizId = `${courseId}-quiz`;
  const prefix = `${courseId}: `;
  const docs = await Progress.find({
    $or: [
      { 'data.enrolledCourses': courseId },
      { 'data.completedCourses': courseId },
      { 'data.completedLessons': { $regex: `^${courseId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}: ` } },
    ],
  });
  for (const doc of docs) {
    const data = doc.data || {};
    data.enrolledCourses = (data.enrolledCourses || []).filter(id => id !== courseId);
    data.completedCourses = (data.completedCourses || []).filter(id => id !== courseId);
    data.completedLessons = (data.completedLessons || []).filter(key => !String(key).startsWith(prefix));
    if (data.completionDates) delete data.completionDates[courseId];
    if (data.bestScores) delete data.bestScores[quizId];
    if (data.lastAnswers) delete data.lastAnswers[quizId];
    doc.markModified('data');
    await doc.save();
  }
}

export async function purgeCourse(courseId) {
  const id = String(courseId);
  const questions = await Question.find({ courseId: id }).select('_id').lean();
  const questionIds = questions.map(question => question._id);
  const answers = await Answer.find({ question: { $in: questionIds } }).select('_id').lean();
  const posts = await Post.find({ courseId: id }).select('_id').lean();
  const postIds = posts.map(post => post._id);
  const comments = await Comment.find({ post: { $in: postIds } }).select('_id').lean();

  await Report.deleteMany({
    $or: [
      { courseId: id },
      { targetType: 'question', targetId: { $in: questionIds.map(String) } },
      { targetType: 'answer', targetId: { $in: answers.map(String) } },
      { targetType: 'post', targetId: { $in: postIds.map(String) } },
      { targetType: 'comment', targetId: { $in: comments.map(String) } },
    ],
  });
  await Promise.all([
    Answer.deleteMany({ question: { $in: questionIds } }),
    Comment.deleteMany({ post: { $in: postIds } }),
    Post.deleteMany({ courseId: id }),
    Question.deleteMany({ courseId: id }),
    Review.deleteMany({ courseId: id }),
    Cohort.deleteMany({ courseId: id }),
    ReviewItem.deleteMany({ courseId: id }),
    Enrollment.deleteMany({ courseId: id }),
    QuizAttempt.deleteMany({ courseId: id }),
    ChatMessage.deleteMany({ room: id }),
  ]);
  await cleanCourseProgress(id);
}

export async function purgeUser(user) {
  const id = user._id;
  const owned = await Course.find({ instructor: id }).select('_id').lean();
  for (const course of owned) await purgeCourse(course._id);
  await Promise.all([Course.deleteMany({ instructor: id }), Cohort.deleteMany({ instructor: id })]);

  const asked = await Question.find({ user: id }).select('_id').lean();
  const askedIds = asked.map(question => question._id);
  const myAnswers = await Answer.find({ user: id }).select('_id').lean();
  const myPosts = await Post.find({ user: id }).select('_id').lean();
  const myComments = await Comment.find({ user: id }).select('_id post').lean();
  const myBanks = await QuestionBank.find({ instructor: id }).select('_id').lean();
  const commentCounts = myComments.reduce((counts, comment) => {
    const key = String(comment.post);
    counts.set(key, (counts.get(key) || 0) + 1);
    return counts;
  }, new Map());

  await Report.deleteMany({
    $or: [
      { reporter: id }, { targetAuthor: id },
      { targetType: 'question', targetId: { $in: askedIds.map(String) } },
      { targetType: 'answer', targetId: { $in: myAnswers.map(answer => String(answer._id)) } },
      { targetType: 'post', targetId: { $in: myPosts.map(post => String(post._id)) } },
      { targetType: 'comment', targetId: { $in: myComments.map(comment => String(comment._id)) } },
    ],
  });
  await Report.updateMany({ resolvedBy: id }, { $set: { resolvedBy: null } });
  await Answer.updateMany({ upvotes: id }, { $pull: { upvotes: id } });
  await Post.updateMany({ likes: id }, { $pull: { likes: id } });
  await Comment.deleteMany({ post: { $in: myPosts.map(post => post._id) } });
  // Comments by this account on other people's posts must not leave a stale comment count behind.
  for (const [postId, count] of commentCounts) {
    await Post.updateOne({ _id: postId, commentCount: { $gte: count } }, { $inc: { commentCount: -count } });
  }
  await Comment.deleteMany({ user: id });
  await Promise.all([
    QuestionBank.deleteMany({ _id: { $in: myBanks.map(bank => bank._id) } }),
    Post.deleteMany({ user: id }),
    Question.deleteMany({ user: id }),
    Answer.deleteMany({ question: { $in: askedIds } }),
    Answer.deleteMany({ user: id }),
    Review.deleteMany({ user: id }),
    ReviewItem.deleteMany({ user: id }),
    Enrollment.deleteMany({ user: id }),
    QuizAttempt.deleteMany({ user: id }),
    Progress.deleteMany({ user: id }),
    Notification.deleteMany({ user: id }),
    ChatMessage.deleteMany({ user: id }),
    ActionToken.deleteMany({ user: id }),
    AiUsage.deleteMany({ user: id }),
    Cohort.updateMany({ members: id }, { $pull: { members: id } }),
  ]);
  await user.deleteOne();
}
