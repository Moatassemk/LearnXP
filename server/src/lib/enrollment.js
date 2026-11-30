import { Enrollment } from '../models/Enrollment.js';
import { readOrEmpty } from './progressStore.js';

// Creating an enrollment is idempotent: joining, enrolling twice, or starting a lesson all end in one record. The
// caller also learns whether this call created the record, so only a first enrollment announces itself to the learner.
export async function ensureEnrollment(userId, course) {
  if (!course?.awards) return { enrollment: null, created: false };
  const result = await Enrollment.findOneAndUpdate(
    { user: userId, courseId: course.id },
    { $set: { courseTitle: course.title, lastActivityAt: new Date() }, $setOnInsert: { enrolledAt: new Date() } },
    { new: true, upsert: true, setDefaultsOnInsert: true, includeResultMetadata: true },
  );
  return { enrollment: result.value, created: Boolean(result.lastErrorObject?.upserted) };
}

// Legacy progress documents predate the enrollment collection. They remain readable so existing learners keep their
// access, while every new enrollment is written here.
export async function hasStartedCourse(userId, course) {
  if (await Enrollment.exists({ user: userId, courseId: course.id })) return true;
  const progress = await readOrEmpty(userId);
  return progress.enrolledCourses.includes(course.id)
    || progress.completedQuizzes.includes(course.quizId)
    || progress.completedLessons.some(key => key.startsWith(`${course.key}: `));
}

export const enrollmentFor = (userId, courseId) => Enrollment.findOne({ user: userId, courseId });
