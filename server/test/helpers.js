import mongoose from 'mongoose';
import request from 'supertest';
import { connectDatabase, disconnectDatabase } from '../src/db.js';
import { createApp } from '../src/app.js';
import { Course } from '../src/models/Course.js';
import { Progress } from '../src/models/Progress.js';
import { Review } from '../src/models/Review.js';
import { Question } from '../src/models/Question.js';
import { Answer } from '../src/models/Answer.js';
import { ReviewItem } from '../src/models/ReviewItem.js';
import { Cohort } from '../src/models/Cohort.js';
import { QuizAttempt } from '../src/models/QuizAttempt.js';
import { Enrollment } from '../src/models/Enrollment.js';
import { Notification } from '../src/models/Notification.js';
import { QuestionBank } from '../src/models/QuestionBank.js';
import { Report } from '../src/models/Report.js';
import { Post } from '../src/models/Post.js';
import { Comment } from '../src/models/Comment.js';
import { ChatMessage } from '../src/models/ChatMessage.js';
import { ActionToken } from '../src/models/ActionToken.js';
import { AiUsage } from '../src/models/AiUsage.js';
import { BillingEvent } from '../src/models/BillingEvent.js';
import { User } from '../src/models/User.js';
import { hashPassword } from '../src/lib/password.js';

// Each test file runs in its own worker process, so it also gets its own database. Sharing one would let the files
// delete each other's documents mid-request.
const suffix = `${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
export const TEST_URI = process.env.MONGO_URI_TEST
  ? `${process.env.MONGO_URI_TEST.replace(/\/[^/]*$/, '')}/learnxp_test_${suffix}`
  : `mongodb://127.0.0.1:27017/learnxp_test_${suffix}`;
export const app = createApp();
export const agent = () => request.agent(app);

export async function setupDatabase() {
  await connectDatabase(TEST_URI);
  await Promise.all([User.init(), Course.init(), Progress.init(), Review.init(), Question.init(), Answer.init(), ReviewItem.init(), Cohort.init(), QuizAttempt.init(), Enrollment.init(), Notification.init(), QuestionBank.init(), Report.init(), Post.init(), Comment.init(), ChatMessage.init(), ActionToken.init(), AiUsage.init(), BillingEvent.init()]);
}

export async function resetDatabase() {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map(collection => collection.deleteMany({})));
}

export async function teardownDatabase() {
  await mongoose.connection.dropDatabase();
  await disconnectDatabase();
}

export const learner = { name: 'Sam Learner', email: 'sam@example.com', password: 'secret123' };
export const teacher = { name: 'Dana Teacher', email: 'dana@example.com', password: 'secret123', role: 'instructor', instructorCode: 'TEACH2026' };

export async function signedIn(kind = 'learner', overrides = {}) {
  const client = agent();
  const details = { ...(kind === 'teacher' ? teacher : learner), ...overrides };
  const response = await client.post('/api/auth/register').send(details);
  if (response.status !== 201) throw new Error(`register failed: ${response.status} ${JSON.stringify(response.body)}`);
  return { client, user: response.body.user };
}

export async function signedInAdmin(overrides = {}) {
  const email = overrides.email || 'admin@example.com';
  await User.create({
    name: 'Platform Moderator', email, passwordHash: await hashPassword('secret123'), role: 'admin', emailVerified: true,
  });
  const client = agent();
  const login = await client.post('/api/auth/login').send({ email, password: 'secret123' });
  if (login.status !== 200) throw new Error(`admin login failed: ${login.status} ${JSON.stringify(login.body)}`);
  return { client, user: login.body.user };
}

export async function startAttempt(client, courseId) {
  const response = await client.post(`/api/courses/${courseId}/quiz/start`);
  if (response.status !== 201) throw new Error(`quiz start failed: ${response.status} ${JSON.stringify(response.body)}`);
  return response.body;
}

export const validCourse = {
  title: 'Testing with Vitest',
  category: 'Programming',
  level: 'Beginner',
  color: 'green',
  description: 'Write tests that fail for the right reason and pass with confidence.',
  objectives: ['Write a test', 'Read a failure'],
  tags: ['testing'],
  settings: { passPercent: 60, shuffleQuiz: false, quizTimer: false },
  lessons: [
    {
      title: 'Your first test',
      minutes: 6,
      lead: 'A test is an assertion with a name.',
      sections: [{ heading: 'Arrange, act, assert', text: 'Set up the data, run the code, then check the result.' }],
      code: "expect(add(1, 2)).toBe(3);",
      lang: 'JS',
      key: 'A good test reads like a sentence about behaviour.',
    },
  ],
  quiz: [1, 2, 3].map(n => ({
    question: `Question ${n}?`,
    options: ['Right', 'Wrong', 'Also wrong', 'Still wrong'],
    correct: 0,
    explanation: 'Because that is how it works.',
    topic: 'Basics',
  })),
};
