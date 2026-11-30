// The quiz countdown is per question; the API's timed deadline is the longest an attempt can legitimately take at
// that pace. The grace covers network round trips and the explanations a learner reads between questions.
export const QUIZ_SECONDS = 30;
const QUIZ_GRACE_MS = 60_000;
// The browser's attempt clock sends its final answers at the deadline; this short window covers that request
// and one retry without allowing arbitrary answers to be graded long after the deadline.
export const QUIZ_EXPIRY_MS = 30_000;

export const quizWindowMs = (questionCount) => Math.max(0, Math.floor(Number(questionCount) || 0)) * QUIZ_SECONDS * 1000 + QUIZ_GRACE_MS;
