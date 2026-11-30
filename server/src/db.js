import mongoose from 'mongoose';
import { QuizAttempt } from './models/QuizAttempt.js';
import { Enrollment } from './models/Enrollment.js';

// One connection for the whole process; Mongoose queues queries until it is ready.
export async function connectDatabase(uri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  // The old TTL index on `createdAt` deleted every attempt after a day, including submitted ones. Syncing replaces
  // it with the partial index that only cleans up abandoned attempts.
  await Promise.all([QuizAttempt.syncIndexes(), Enrollment.syncIndexes()]);
  return mongoose.connection;
}

export async function disconnectDatabase() {
  await mongoose.connection.close();
}
