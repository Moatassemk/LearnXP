// Achievement definitions and the rule that decides which ones a learner has earned.
export const MILESTONES = [
  { key: 'firstStep', icon: '🌱', title: 'First Step', detail: 'Complete your first lesson', goal: 1, metric: 'lesson', color: 'gold' },
  { key: 'quizMaster', icon: '🧠', title: 'Quiz Starter', detail: 'Pass your first quiz', goal: 1, metric: 'quiz', color: 'purple' },
  { key: 'lessonCollector', icon: '📚', title: 'Lesson Collector', detail: 'Complete 5 lessons', goal: 5, metric: 'lessons', color: 'blue' },
  { key: 'xpHunter', icon: '⚡', title: 'XP Hunter', detail: 'Earn 500 XP', goal: 500, metric: 'xp', color: 'purple' },
  { key: 'courseCompleted', icon: '🏆', title: 'Course Finisher', detail: 'Complete a full course', goal: 1, metric: 'course', color: 'green' },
  { key: 'reactBeginner', icon: '✨', title: 'Getting Started', detail: 'Make your first learning progress', goal: 1, metric: 'activity', color: 'orange' },
  { key: 'deepDiver', icon: '🌊', title: 'Deep Diver', detail: 'Complete 10 lessons', goal: 10, metric: 'lessons', color: 'blue' },
  { key: 'quizVeteran', icon: '🎯', title: 'Quiz Veteran', detail: 'Pass 5 quizzes', goal: 5, metric: 'quiz', color: 'green' },
  { key: 'xpChampion', icon: '🔥', title: 'XP Champion', detail: 'Earn 2,000 XP', goal: 2000, metric: 'xp', color: 'orange' },
  { key: 'courseCollector', icon: '🗺️', title: 'Course Collector', detail: 'Complete 3 full courses', goal: 3, metric: 'course', color: 'purple' },
];

export function getStats(progress) {
  return { xp: progress.xp, completedLessons: progress.completedLessons.length, completedQuizzes: progress.completedQuizzes.length, completedCourses: progress.completedCourses.length };
}

export function computeEarned(progress) {
  const s = getStats(progress);
  return {
    firstStep: s.completedLessons > 0, quizMaster: s.completedQuizzes > 0, lessonCollector: s.completedLessons >= 5,
    xpHunter: s.xp >= 500, reactBeginner: s.completedLessons > 0 || s.completedQuizzes > 0, courseCompleted: s.completedCourses > 0,
    deepDiver: s.completedLessons >= 10, quizVeteran: s.completedQuizzes >= 5, xpChampion: s.xp >= 2000, courseCollector: s.completedCourses >= 3,
  };
}

export const earnedKeys = (progress) => Object.entries(computeEarned(progress)).filter(([, earned]) => earned).map(([key]) => key);
