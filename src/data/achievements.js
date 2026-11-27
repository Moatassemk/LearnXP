// Achievement definitions and the rule that decides which ones a learner has earned.
export const MILESTONES = [
  { key: 'firstStep', icon: '🌱', title: 'First Step', detail: 'Complete your first lesson', goal: 1, metric: 'lesson', color: 'gold' },
  { key: 'quizMaster', icon: '🧠', title: 'Quiz Starter', detail: 'Pass your first quiz', goal: 1, metric: 'quiz', color: 'purple' },
  { key: 'lessonCollector', icon: '📚', title: 'Lesson Collector', detail: 'Complete 5 lessons', goal: 5, metric: 'lessons', color: 'blue' },
  { key: 'xpHunter', icon: '⚡', title: 'XP Hunter', detail: 'Earn 500 XP', goal: 500, metric: 'xp', color: 'purple' },
  { key: 'courseCompleted', icon: '🏆', title: 'Course Finisher', detail: 'Complete a full course', goal: 1, metric: 'course', color: 'green' },
  { key: 'reactBeginner', icon: '✨', title: 'Getting Started', detail: 'Make your first learning progress', goal: 1, metric: 'activity', color: 'orange' },
];

export function getStats(progress) {
  return { xp: progress.xp, completedLessons: progress.completedLessons.length, completedQuizzes: progress.completedQuizzes.length, completedCourses: progress.completedCourses.length };
}

export function computeEarned(progress) {
  const s = getStats(progress);
  return { firstStep: s.completedLessons > 0, quizMaster: s.completedQuizzes > 0, lessonCollector: s.completedLessons >= 5, xpHunter: s.xp >= 500, reactBeginner: s.completedLessons > 0 || s.completedQuizzes > 0, courseCompleted: s.completedCourses > 0 };
}

export const earnedKeys = (progress) => Object.entries(computeEarned(progress)).filter(([, earned]) => earned).map(([key]) => key);
