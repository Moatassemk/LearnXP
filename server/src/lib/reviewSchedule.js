// Spaced repetition, owned by the server. A wrong answer comes back tomorrow; each right answer in a row pushes the
// next review further out, so the queue stays short and the questions that need work keep returning.
import { ReviewItem } from '../models/ReviewItem.js';
import { reviewStep } from '../../../src/utils/reviewIntervals.js';

const DAY = 24 * 60 * 60 * 1000;

export function nextSchedule(previous, correct, now = Date.now()) {
  const step = reviewStep(previous?.streak || 0, correct);
  return { ...step, dueAt: new Date(now + step.interval * DAY) };
}

// Called after a graded attempt. `graded.answerReview` is in the course's question order, so the nth review belongs to
// the nth question.
export async function scheduleAttempt(userId, course, graded, now = Date.now()) {
  const questions = course.questions.filter((question, index) => graded.answerReview[index]);
  if (!questions.length) return;
  const existing = await ReviewItem.find({ user: userId, courseId: course.id, questionId: { $in: questions.map(question => question.id) } }).lean();
  const byQuestion = new Map(existing.map(item => [item.questionId, item]));

  await ReviewItem.bulkWrite(questions.map((question, index) => {
    const item = graded.answerReview[index];
    const next = nextSchedule(byQuestion.get(question.id), item.isCorrect, now);
    return {
      updateOne: {
        filter: { user: userId, courseId: course.id, questionId: question.id },
        update: { $set: { ...next, topic: item.topic, lastResult: item.isCorrect } },
        upsert: true,
      },
    };
  }));
}

export const dueReviewItems = (userId, limit = 12) => ReviewItem.find({ user: userId, dueAt: { $lte: new Date() } })
  .sort({ dueAt: 1 })
  .limit(limit)
  .lean();
