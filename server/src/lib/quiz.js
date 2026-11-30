// Server-side quiz grading. The answer key never leaves the server for learners: the client sends the choices it
// collected and gets back only the verdict, the right option and the explanation.
import { DEFAULT_PASS_PERCENT } from './points.js';
import { CONFIDENCE_LEVELS } from '../../../src/utils/insightsRules.js';

export const passPercentOf = (settings) => {
  const value = Number(settings?.passPercent);
  return Number.isFinite(value) && value >= 50 && value <= 100 ? Math.round(value) : DEFAULT_PASS_PERCENT;
};

const topicOf = (question) => String(question.topic || '').trim() || 'General';
const validChoice = (selected, optionCount) => (Number.isInteger(selected) && selected >= 0 && selected < optionCount ? selected : null);

// One question, one verdict. Used for the instant "Correct / Not quite" feedback during a quiz.
export function gradeQuestion(questions, questionId, selected) {
  const question = questions.find(item => item.id === questionId);
  if (!question) return null;
  const choice = validChoice(selected, question.options.length);
  return { correct: choice !== null && choice === question.correct, correctIndex: question.correct, explanation: question.explanation || '' };
}

// A whole attempt, graded against the stored questions in the course's own order. Questions the learner did not
// answer count as wrong, so a dropped request or an expired timer can never earn points.
export function gradeAttempt(questions, answers = [], passPercent = DEFAULT_PASS_PERCENT) {
  const submitted = new Map();
  for (const answer of answers) {
    if (answer && typeof answer.id === 'string' && !submitted.has(answer.id)) submitted.set(answer.id, answer);
  }

  const answerReview = questions.map(question => {
    const answer = submitted.get(question.id);
    const choice = validChoice(answer?.selected, question.options.length);
    return {
      topic: topicOf(question),
      question: question.question,
      options: question.options,
      correct: question.correct,
      explanation: question.explanation || '',
      isCorrect: choice !== null && choice === question.correct,
      confidence: CONFIDENCE_LEVELS.includes(answer?.confidence) ? answer.confidence : null,
    };
  });

  const total = answerReview.length;
  const score = answerReview.filter(item => item.isCorrect).length;
  // A percentage of the questions, rounded up (60% of 5 is 3), never more than all of them.
  const passScore = Math.max(1, Math.ceil((total * passPercent) / 100));

  const topics = [...new Set(answerReview.map(item => item.topic))];
  const topicBreakdown = topics.map(topic => {
    const items = answerReview.filter(item => item.topic === topic);
    const correct = items.filter(item => item.isCorrect).length;
    return { topic, correct, total: items.length, percentage: Math.round((correct / items.length) * 100) };
  });

  return { score, total, passed: total > 0 && score >= passScore, topicBreakdown, answerReview };
}
