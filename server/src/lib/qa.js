// Lesson Q&A rules and shaping. One place decides who may join a discussion and what a question looks like on the
// wire, so the list, the ask response and the vote response cannot drift apart.
import { hasStartedCourse } from './enrollment.js';

const publicAuthor = (doc) => ({
  id: String(doc.user?._id || doc.user),
  name: doc.user?.name || 'Learner',
  role: doc.user?.role === 'instructor' ? 'instructor' : 'learner',
});

export const publicAnswer = (doc, viewerId) => {
  const author = publicAuthor(doc);
  const upvotes = (doc.upvotes || []).map(String);
  return {
    id: String(doc._id),
    body: doc.body,
    author,
    instructor: author.role === 'instructor',
    upvotes: upvotes.length,
    voted: upvotes.includes(String(viewerId)),
    accepted: Boolean(doc.accepted),
    createdAt: doc.createdAt,
  };
};

// The accepted answer leads, then the most upvoted; ties keep the conversation in the order it happened.
const sortAnswers = (answers) => [...answers].sort((a, b) => Number(b.accepted) - Number(a.accepted)
  || b.upvotes - a.upvotes
  || new Date(a.createdAt) - new Date(b.createdAt)
  || a.id.localeCompare(b.id));

export const publicQuestion = (doc, answers, viewerId) => {
  const author = publicAuthor(doc);
  return {
    id: String(doc._id),
    body: doc.body,
    author,
    instructor: author.role === 'instructor',
    createdAt: doc.createdAt,
    answers: sortAnswers(answers.map(answer => publicAnswer(answer, viewerId))),
  };
};

// Choosing the solution belongs to the learner whose question it is, or the instructor who owns the course. Any other
// teacher account is a bystander, even though it may answer.
export const canAcceptAnswer = (course, question, user) => String(question.user?._id || question.user) === String(user._id)
  || course.instructorId === String(user._id);

// Learners may join a discussion once they have started the course — the same bar as leaving a review. Instructors
// may always answer: only teacher accounts can author a course, so this also covers the course's own author.
export async function canParticipate(course, user) {
  if (user.role === 'instructor') return { allowed: true, reason: '' };

  return await hasStartedCourse(user._id, course)
    ? { allowed: true, reason: '' }
    : { allowed: false, reason: 'Start this course before joining the discussion — finish a lesson or the quiz first.' };
}
