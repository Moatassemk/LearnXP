// What a graded quiz attempt says about the learner: how well their self-rated confidence matched the result, and how
// each topic is trending. These are observations, never rewards — XP and passes stay in the reward rules. The API and
// the test double import this one module, so their numbers cannot drift apart.
export const CONFIDENCE_LEVELS = ['low', 'medium', 'high'];

export const emptyConfidenceStats = () => Object.fromEntries(CONFIDENCE_LEVELS.map(level => [level, { attempts: 0, correct: 0 }]));

const topicOf = (item) => String(item?.topic || '').trim() || 'General';
const count = (value) => Math.max(0, Math.floor(Number(value) || 0));

export function observeAnswers(progress, graded) {
  const confidenceStats = { ...(progress.confidenceStats || emptyConfidenceStats()) };
  const topicMastery = { ...progress.topicMastery };
  for (const item of graded?.answerReview || []) {
    if (CONFIDENCE_LEVELS.includes(item?.confidence)) {
      const bucket = confidenceStats[item.confidence] || { attempts: 0, correct: 0 };
      confidenceStats[item.confidence] = {
        attempts: count(bucket.attempts) + 1,
        correct: count(bucket.correct) + (item.isCorrect ? 1 : 0),
      };
    }
    const topic = topicOf(item);
    const previous = topicMastery[topic];
    const score = Number.isFinite(previous?.score) ? previous.score : 0.5;
    topicMastery[topic] = {
      score: Math.round((score * 0.65 + (item.isCorrect ? 0.35 : 0)) * 100) / 100,
      attempts: count(previous?.attempts) + 1,
      correct: count(previous?.correct) + (item.isCorrect ? 1 : 0),
    };
  }
  return { confidenceStats, topicMastery };
}
