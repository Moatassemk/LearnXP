// Idempotent demo data: a teacher, a learner, one published course and some progress to show analytics.
// Run with `npm run seed` from the server folder.
import { pathToFileURL } from 'node:url';
import { config } from './config.js';
import { connectDatabase, disconnectDatabase } from './db.js';
import { hashPassword } from './lib/password.js';
import { uniqueSlug } from './lib/slug.js';
import { Course } from './models/Course.js';
import { Progress } from './models/Progress.js';
import { User } from './models/User.js';

const TEACHER = { name: 'Dana Instructor', email: 'teacher@learnxp.dev', password: 'Teach1234' };
const LEARNER = { name: 'Sam Learner', email: 'learner@learnxp.dev', password: 'Learn1234' };

export async function upsertUser({ name, email, password }, role) {
  const existing = await User.findOne({ email });
  if (existing) {
    // Seeding demo data must never rewrite an account's role, name or password. In particular it must not
    // demote a moderator who happens to share an email with a demo account.
    console.log(`[seed] Kept existing ${existing.role}: ${email}`);
    return existing;
  }
  const user = await User.create({ name, email, passwordHash: await hashPassword(password), role });
  console.log(`[seed] Created ${role}: ${email}`);
  return user;
}

// A moderator is deliberately created, never promoted. Reusing an existing email would otherwise turn an ordinary
// account into a platform-wide moderator without that person asking for it. Passwords are never logged.
export async function ensureAdmin({ email, password, name = 'Platform Moderator' } = {}) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) throw new Error('ADMIN_EMAIL is required to create the first moderator.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) throw new Error('ADMIN_EMAIL must be a valid email address.');
  if (String(password || '').length < 8 || String(password || '').length > 128) {
    throw new Error('ADMIN_PASSWORD must be between 8 and 128 characters.');
  }

  const existing = await User.findOne({ email: normalized });
  if (existing) {
    if (existing.role === 'admin') {
      console.log(`[seed] Admin already exists: ${normalized}`);
      return existing;
    }
    throw new Error(`Refusing to promote existing ${existing.role} account ${normalized}. Use a different ADMIN_EMAIL.`);
  }

  const admin = await User.create({
    name, email: normalized, passwordHash: await hashPassword(password), role: 'admin', emailVerified: true,
  });
  console.log(`[seed] Created admin: ${normalized}`);
  return admin;
}

const sampleCourse = (instructor) => ({
  instructor: instructor._id,
  instructorName: instructor.name,
  title: 'MongoDB Essentials',
  titleLower: 'mongodb essentials',
  category: 'Database',
  level: 'Beginner',
  color: 'blue',
  description: 'Model, query and ship data with MongoDB — documents, indexes and the aggregation pipeline without the guesswork.',
  objectives: [
    'Explain how documents and collections differ from tables',
    'Model one-to-many data without duplicating it everywhere',
    'Write filtered queries and use indexes to keep them fast',
  ],
  tags: ['mongodb', 'database', 'nosql'],
  settings: { passPercent: 60, shuffleQuiz: false },
  status: 'published',
  publishedAt: new Date(),
  lessons: [
    {
      title: 'Documents and collections',
      minutes: 7,
      lead: 'MongoDB stores JSON-like documents in collections. Here is what that unlocks.',
      sections: [
        { heading: 'One document, one record', text: 'A document is a JSON-like object. Related fields live together, so reading a course also returns its lessons without a join.' },
        { heading: 'Collections are the table', text: 'A collection groups documents of the same kind. Unlike SQL, two documents may have different shapes — use that carefully.' },
      ],
      code: 'db.courses.insertOne({ title: "MongoDB Essentials", level: "Beginner" });',
      lang: 'MONGO',
      key: 'Documents nest related data, which removes many joins but makes unbounded arrays a trap.',
    },
    {
      title: 'Modelling relationships',
      minutes: 9,
      lead: 'Embed when the data is read together and bounded; reference when it grows without limit.',
      sections: [
        { heading: 'Embed the small stuff', text: 'A lesson belongs to exactly one course, is always read with it, and there are only a few dozen. That is a good embedding candidate.' },
        { heading: 'Reference the growing stuff', text: 'Learner progress grows forever and is read on its own. Store it in its own collection, keyed by the learner id.' },
      ],
      code: 'db.progress.createIndex({ user: 1 }, { unique: true });',
      lang: 'MONGO',
      key: 'Embed bounded, co-read data; reference data that grows or is read independently.',
    },
    {
      title: 'Indexes that actually help',
      minutes: 6,
      lead: 'An index is a sorted shortcut. Design it around the queries you run, not every field you have.',
      sections: [
        { heading: 'The ESR rule', text: 'For compound indexes, order keys Equality, then Sort, then Range. That keeps a single index useful for filtering and sorting at once.' },
      ],
      code: 'db.courses.createIndex({ status: 1, publishedAt: -1 });',
      lang: 'MONGO',
      key: 'Index for the query: equality first, then sort, then range.',
    },
  ],
  quiz: [
    { question: 'What is a MongoDB collection most similar to?', options: ['A table', 'A column', 'A database server', 'An index'], correct: 0, explanation: 'A collection holds documents, much like a table holds rows.', topic: 'Basics' },
    { question: 'When should you embed data instead of referencing it?', options: ['When it grows forever', 'When it is read with the parent and bounded', 'Never', 'Only for numbers'], correct: 1, explanation: 'Embedding suits small, co-read data; unbounded arrays should be referenced.', topic: 'Modelling' },
    { question: 'In a compound index, which field comes first?', options: ['Range', 'Sort', 'Equality', 'Whatever is longest'], correct: 2, explanation: 'Equality first, then sort, then range — often called ESR.', topic: 'Indexes' },
    { question: 'Which operation adds a single document?', options: ['insertOne', 'findOne', 'updateMany', 'aggregate'], correct: 0, explanation: 'insertOne adds one document to a collection.', topic: 'Basics' },
  ],
});

async function main() {
  await connectDatabase(config.mongoUri);
  const adminEmail = String(process.env.ADMIN_EMAIL || '').trim();
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (adminEmail || adminPassword) {
    if (!adminEmail || !adminPassword) throw new Error('Set both ADMIN_EMAIL and ADMIN_PASSWORD, or neither.');
    // Create the moderator before demo accounts, so a shared email cannot be rewritten by the demo upsert.
    await ensureAdmin({ email: adminEmail, password: adminPassword, name: process.env.ADMIN_NAME || 'Platform Moderator' });
  }
  const teacher = await upsertUser(TEACHER, 'instructor');
  const learner = await upsertUser(LEARNER, 'learner');

  let course = await Course.findOne({ instructor: teacher._id, titleLower: 'mongodb essentials' });
  if (!course) {
    course = await Course.create({ ...sampleCourse(teacher), slug: await uniqueSlug(teacher._id, 'MongoDB Essentials') });
    console.log(`[seed] Created course: ${course.title}`);
  }

  const courseId = String(course._id);
  const [first, second] = course.lessons.map(lesson => lesson.title);
  await Progress.findOneAndUpdate(
    { user: learner._id },
    {
      $set: {
        data: {
          xp: 250,
          completedLessons: [`${courseId}: ${first}`, `${courseId}: ${second}`],
          completedQuizzes: [],
          completedCourses: [],
          enrolledCourses: [courseId],
          bestScores: {},
          lastAnswers: {},
          notes: {},
          bookmarks: [],
          seenAchievements: [],
          activityDates: [],
          completionDates: {},
        },
      },
      $inc: { version: 1 },
    },
    { upsert: true, setDefaultsOnInsert: true },
  );
  console.log('[seed] Seeded learner progress so the Teach dashboard has data.');

  await disconnectDatabase();
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) {
  main().catch(async (error) => {
    console.error('[seed] Failed:', error.message);
    await disconnectDatabase().catch(() => {});
    process.exit(1);
  });
}
