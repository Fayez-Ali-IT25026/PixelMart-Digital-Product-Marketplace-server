// import app from './app'

import app from "./app.js"
import connectDB from "./config/db.js";
import env from "./config/env.js";

const port = env.PORT;



const server = app.listen(port, () => {
  console.log(`Example app listening on port ${port}`)
})






const startServer = async (): Promise<void> => {
  try {
    await connectDB();
    app.listen(env.PORT, () => {
      console.log(`Server running on port ${env.PORT}`);
    });
  } catch (error) {
    console.error('Application startup failed:', error);
    process.exit(1);
  }
};
startServer();