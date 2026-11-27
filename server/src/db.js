import mongoose from 'mongoose';

// One connection for the whole process; Mongoose queues queries until it is ready.
export async function connectDatabase(uri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  return mongoose.connection;
}

export async function disconnectDatabase() {
  await mongoose.connection.close();
}
