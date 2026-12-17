import app from './app.js';
import connectDB from './config/db.js';
import env from './config/env.js';

async function startServer(): Promise<void> {
  try {
    await connectDB();
    app.listen(env.PORT, () => {
      console.log(`PixelMart API running on http://localhost:${env.PORT}`);
    });
  } catch (error) {
    console.error('Application startup failed:', error);
    process.exit(1);
  }
}

void startServer();
