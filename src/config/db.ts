import mongoose from 'mongoose';

import env from './env.js';

/**
 * Cached connection promise. Serverless platforms reuse a warm process for
 * many requests, so the connect() call must only run once per process.
 */
let connection: Promise<void> | null = null;

/**
 * Connects Mongoose to the PixelMart database.
 * Reuses the cached promise on warm invocations and retries after a failure
 * (a rejected promise is cleared from the cache).
 */
const connectDB = async (): Promise<void> => {
  if (mongoose.connection.readyState === 1) return;

  if (!connection) {
    connection = mongoose
      .connect(env.DB_URI, {
        dbName: 'PIXELMART',
      })
      .then(() => {
        console.log('MongoDB connected successfully');
      })
      .catch((error) => {
        // Never cache a failed attempt - the next request may succeed.
        connection = null;
        console.error('MongoDB connection failed:', error);
        throw error;
      });
  }

  await connection;
};

export default connectDB;
