import express, { type RequestHandler } from 'express';

import { corsMiddleware } from './config/cors.js';
import connectDB from './config/db.js';
import { errorHandler, notFound } from './middleware/error-handler.js';
import cartRoutes from './modules/cart/cart.route.js';
import categoryRoutes from './modules/categories/category.route.js';
import contactRoutes from './modules/contact/contact.route.js';
import checkoutRoutes from './modules/checkout/checkout.route.js';
import adminDashboardRoutes from './modules/dashboard/admin-dashboard.route.js';
import dashboardRoutes from './modules/dashboard/dashboard.route.js';
import homeRoutes from './modules/home/home.route.js';
import sellerDashboardRoutes from './modules/dashboard/seller-dashboard.route.js';
import downloadRoutes from './modules/downloads/download.route.js';
import { handleStripeWebhook } from './modules/orders/order.controller.js';
import adminOrderRoutes from './modules/orders/admin-order.route.js';
import orderRoutes from './modules/orders/order.route.js';
import paymentRoutes from './modules/payments/payment.route.js';
import adminProductRoutes from './modules/products/admin-product.route.js';
import productRoutes from './modules/products/product.route.js';
import publicProductRoutes from './modules/products/public-product.route.js';
import profileRoutes from './modules/profile/profile.route.js';
import adminReviewRoutes from './modules/reviews/admin-review.route.js';
import publicReviewRoutes from './modules/reviews/public-review.route.js';
import reviewRoutes from './modules/reviews/review.route.js';
import adminSellerApplicationRoutes from './modules/seller-applications/admin-seller-application.route.js';
import sellerApplicationRoutes from './modules/seller-applications/seller-application.route.js';
import publicSellerRoutes from './modules/users/public-seller.route.js';
import adminUserRoutes from './modules/users/user.route.js';
import wishlistRoutes from './modules/wishlist/wishlist.route.js';
import { chatRoute } from './modules/chat/chat.route.js';

const app = express();

app.disable('x-powered-by');

/**
 * Serverless platforms (Vercel) invoke this app directly, so the MongoDB
 * connection must be ensured here as well - server.ts still connects first
 * for local development.
 */
const ensureDB: RequestHandler = async (_req, _res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    next(error);
  }
};

// Stripe signs the exact raw request body, so this route must be registered
// before express.json() parses it. It uses signature auth, not JWT.
app.post(
  '/api/v1/orders/webhook',
  ensureDB,
  express.raw({ type: 'application/json' }),
  handleStripeWebhook
);

// The only CORS middleware in the app - origin policy lives in config/cors.ts.
app.use(corsMiddleware);
// Every API route below needs a database connection.
app.use(ensureDB);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'PixelMart API is running',
  });
});

app.use('/api/v1/products', productRoutes);
app.use('/api/v1/profile', profileRoutes);
app.use('/api/v1/cart', cartRoutes);
app.use('/api/v1/orders', orderRoutes);
app.use('/api/v1/admin/orders', adminOrderRoutes);
app.use('/api/v1/admin/payments', paymentRoutes);
app.use('/api/v1/downloads', downloadRoutes);
app.use('/api/v1/buyer/dashboard', dashboardRoutes);
app.use('/api/v1/admin/dashboard', adminDashboardRoutes);
app.use('/api/v1/seller/dashboard', sellerDashboardRoutes);
app.use('/api/v1/wishlist', wishlistRoutes);
app.use('/api/v1/checkout', checkoutRoutes);
app.use('/api/v1/reviews', reviewRoutes);
app.use('/api/v1/admin/reviews', adminReviewRoutes);
app.use('/api/v1/public/products', publicProductRoutes);
app.use('/api/v1/public/categories', categoryRoutes);
app.use('/api/v1/public/home', homeRoutes);
app.use('/api/v1/public/contact', contactRoutes);
app.use('/api/v1/public', publicReviewRoutes);
app.use('/api/v1/admin/products', adminProductRoutes);
app.use('/api/v1/seller-applications', sellerApplicationRoutes);
app.use('/api/v1/admin/users', adminUserRoutes);
app.use('/api/v1/public/sellers', publicSellerRoutes);
app.use('/api/v1/admin/sellers', adminSellerApplicationRoutes);
app.use('/api/v1/chat', chatRoute);

app.use(notFound);
app.use(errorHandler);

export default app;
