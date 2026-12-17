import mongoose from 'mongoose';

import env from './env.js';

/** Connects Mongoose to the PixelMart database. Throws when the URI is unreachable. */
const connectDB = async (): Promise<void> => {
  try {
    await mongoose.connect(env.DB_URI, {
      dbName: 'PIXELMART',
    });
    console.log('MongoDB connected successfully');
  } catch (error) {
    console.error('MongoDB connection failed:', error);
    throw error;
  }
};

export default connectDB;
