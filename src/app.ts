import cors from 'cors';
import express from 'express';

import env from './config/env.js';
import { errorHandler, notFound } from './middleware/error-handler.js';
import productRoutes from './modules/products/product.route.js';
import adminUserRoutes from './modules/users/user.route.js';

const app = express();

app.disable('x-powered-by');

// Only the PixelMart web client may call this API from a browser.
app.use(cors({ origin: env.AUTH_URL }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'PixelMart API is running',
  });
});

app.use('/api/v1/products', productRoutes);
app.use('/api/v1/admin/users', adminUserRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
