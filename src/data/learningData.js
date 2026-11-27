import { Code2, Zap, Database, Globe, BookOpen } from 'lucide-react';


const baseCourses = [
  { id: 'react', title: 'React Fundamentals', category: 'Web Development', level: 'Beginner', lessons: 7, milestones: 8, xpAvailable: 850, icon: Code2, color: 'purple', description: 'Build a strong foundation in modern React and learn how to create reusable interfaces.', quizId: 'react-fundamentals-quiz', lessonTitles: ['Introduction to React', 'Understanding Components', 'Introduction to JSX', 'Understanding Props', 'State and Events', 'React Hooks', 'Working with Forms'] },
  { id: 'javascript', title: 'JavaScript Basics', category: 'Programming', level: 'Beginner', lessons: 5, milestones: 6, xpAvailable: 750, icon: Zap, color: 'yellow', description: 'Learn the core concepts of JavaScript, from variables to functions and arrays.', quizId: 'javascript-basics-quiz', lessonTitles: ['Variables and Data Types', 'Functions', 'Conditions and Loops', 'Arrays', 'Objects'] },
  { id: 'database', title: 'Database Fundamentals', category: 'Database', level: 'Intermediate', lessons: 5, milestones: 6, xpAvailable: 750, icon: Database, color: 'blue', description: 'Understand relational databases, SQL queries, and data modelling.', quizId: 'database-fundamentals-quiz', lessonTitles: ['What is a Database?', 'Tables and Keys', 'Querying with SELECT', 'Filtering and Sorting', 'Joining Tables'] },
  { id: 'web', title: 'Web Development', category: 'Web Development', level: 'Intermediate', lessons: 5, milestones: 6, xpAvailable: 750, icon: Globe, color: 'green', description: 'Explore the essential building blocks behind the modern web.', quizId: 'web-development-quiz', lessonTitles: ['How the Web Works', 'HTML Structure', 'Styling with CSS', 'Responsive Layouts', 'Adding JavaScript'] },
  { id: 'git', title: 'Git & GitHub', category: 'Programming', level: 'Beginner', lessons: 5, milestones: 6, xpAvailable: 750, icon: BookOpen, color: 'orange', description: 'Learn version control and collaborate confidently on software projects.', quizId: 'git-github-quiz', lessonTitles: ['What is Version Control?', 'Your First Commit', 'Branching', 'Merging and Conflicts', 'GitHub and Remotes'] },
];
// `key` identifies a course inside saved progress. Built-in courses keep their title (so older saves still work);
// instructor courses use their immutable id, so renaming or re-creating a course can never mix up progress.
export const courses = baseCourses.map(course => ({ ...course, key: course.title }));

export const achievements = [
  { icon: '🌱', title: 'First Step', detail: 'Complete your first lesson', color: 'gold', key: 'firstStep' },
  { icon: '🧠', title: 'Quiz Starter', detail: 'Pass your first quiz', color: 'purple', key: 'quizMaster' },
  { icon: '📚', title: 'Lesson Collector', detail: 'Complete 5 lessons', color: 'blue', key: 'lessonCollector' },
  { icon: '⚡', title: 'XP Hunter', detail: 'Earn 500 XP', color: 'orange', key: 'xpHunter' },
  { icon: '✨', title: 'Getting Started', detail: 'Make your first learning progress', color: 'green', key: 'reactBeginner' },
  { icon: '🏆', title: 'Course Finisher', detail: 'Complete a full course', color: 'gold', key: 'courseCompleted' },
];


