// One copy of the spaced-repetition curve. The API schedules reviews and the in-memory test double has to match it;
// importing the same function is what keeps the two from drifting apart.
export const REVIEW_INTERVALS = [1, 3, 7, 21, 45];

export function reviewStep(previousStreak, correct) {
  if (!correct) return { streak: 0, interval: REVIEW_INTERVALS[0] };
  const streak = Math.min((previousStreak || 0) + 1, REVIEW_INTERVALS.length);
  return { streak, interval: REVIEW_INTERVALS[streak - 1] };
}
