# PixelMart - Server (Express API)

The backend of **PixelMart**, a multi-vendor digital product marketplace. It exposes a
REST API consumed by the Next.js client in `web/`, owns the MongoDB data, verifies
Better Auth JWTs, and integrates Stripe, Gemini AI and Cloudflare R2.

## Tech stack

- Node.js + Express 5 + TypeScript
- MongoDB with Mongoose
- Better Auth JWT verification with `jose` (JWKS published by the web app)
- Stripe (Checkout + signed webhooks)
- Google Gemini (`@google/genai`) for AI product recommendations
- Cloudflare R2 (S3-compatible) for private digital product files
- Zod for request validation, `multer` for file uploads

## Environment variables

Copy `.env.example` to `.env`:

| Variable | Description |
| --- | --- |
| `PORT` | API port (default `8000`) |
| `NODE_ENV` | `development` / `production` / `test` |
| `DB_URI` | MongoDB connection string (required) |
| `AUTH_URL` | Origin of the Next.js app - used to fetch the Better Auth JWKS |
| `CLIENT_ORIGINS` | Comma-separated browser origins allowed by CORS |
| `STRIPE_SECRET_KEY` | Stripe secret key (`sk_test_...` in development) |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for the webhook endpoint (`whsec_...`) |
| `GEMINI_API_KEY` | Google Gemini API key for AI recommendations |
| `GEMINI_MODEL` | Gemini model name |
| `R2_ACCOUNT_ID` | Cloudflare account id |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | R2 API token credentials |
| `R2_BUCKET_NAME` | Private R2 bucket for product files |

Never commit real keys - `.env` is gitignored.

## Installation and development

```bash
npm install
cp .env.example .env   # fill in the values
npm run dev           # tsx watch, http://localhost:8000
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Development server with tsx watch |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run start` | Run the compiled server |
| `npm run type-check` | TypeScript check without emitting |

## Database configuration

MongoDB is configured with `DB_URI`; the database name is `PIXELMART` (see
`src/config/db.ts`). Main collections: `user`, `session`, `account`, `verification`,
`jwks` (Better Auth), `products`, `orders`, `reviews`, `carts`, `wishlists`,
`seller_applications`, `download_accesses`, `contact_messages` and
`admin_operation_lock`.

## Authentication and authorization

- The web app hosts Better Auth and issues a JWT for the signed-in user
  (`GET /api/auth/token`).
- The API verifies that JWT against Better Auth's public keys
  (`${AUTH_URL}/api/auth/jwks`) with `jose` in `middleware/verify-token.ts`.
- After verification, `verifyToken` reloads the account from MongoDB, rejects blocked
  accounts (403) and takes the role from the database - never from the token claims or
  the request body.
- Role guards: `requireAdmin`, `requireSeller`, `requireBuyer`. Resource ownership is
  checked in each service (e.g. a seller only sees their own products).

## API overview

All routes are under `/api/v1`. Protected routes expect `Authorization: Bearer <JWT>`.

| Area | Endpoints |
| --- | --- |
| Health | `GET /` |
| Profile | `GET/PATCH /profile` (self only) |
| Products (seller) | `GET/POST /products`, `GET/PATCH/DELETE /products/:id`, `POST /products/:id/file` |
| Public catalogue | `GET /public/products`, `GET /public/products/:id`, `GET /public/categories`, `GET /public/sellers/:id`, `GET /public/home`, `GET /public/products/:id/reviews` |
| Contact | `POST /public/contact` |
| Cart / checkout | `GET /cart`, `POST /cart/items`, `PATCH/DELETE /cart/items/:productId`, `DELETE /cart`, `GET /checkout/quote`, `POST /checkout/buy-now` |
| Orders | `GET /orders`, `GET /orders/:orderId`, `POST /orders/checkout`, `GET /orders/checkout-status?session_id=`, `POST /orders/webhook` (Stripe) |
| Downloads | `GET /downloads/:productId` (paid purchase required) |
| Wishlist | `GET /wishlist`, `POST/DELETE /wishlist/:productId`, `GET /wishlist/check/:productId` |
| Reviews | `POST /reviews`, `PATCH/DELETE /reviews/:id`, `GET /reviews/eligibility/:productId`, `GET /reviews/mine`, `GET /reviews/eligible-products` |
| Seller applications | `POST /seller-applications`, `GET /seller-applications/me` |
| Dashboards | `GET /buyer/dashboard/overview`, `GET /seller/dashboard/overview`, `GET /seller/dashboard/sales`, `GET /seller/dashboard/reviews`, `GET /admin/dashboard/overview` |
| Admin | `/admin/users`, `/admin/sellers`, `/admin/products`, `/admin/orders`, `/admin/payments`, `/admin/reviews` |
| AI | `POST /chat/recommend` |

Successful responses use `{ success: true, data, meta? }`; errors use
`{ success: false, message, errors? }` with the matching HTTP status.

## Stripe configuration and webhook testing

1. Put your test `STRIPE_SECRET_KEY` in `.env`.
2. Forward webhook events locally with the Stripe CLI:
   ```bash
   stripe login
   stripe listen --forward-to localhost:8000/api/v1/orders/webhook
   ```
3. Copy the `whsec_...` signing secret it prints into `STRIPE_WEBHOOK_SECRET` and restart
   the API (env vars are read at startup).
4. Start a checkout from the app as a buyer and pay with the test card
   `4242 4242 4242 4242` (any future expiry, any CVC).

The webhook route is registered **before** `express.json()` because Stripe signs the raw
body. It verifies the signature, checks the session id, payment status, currency and
amount against the stored order, then marks the order paid idempotently. A CLI
`stripe trigger checkout.session.completed` event is acknowledged but cannot mark a real
order paid because it has no PixelMart `orderId` metadata.

Checkout redirects to `/payment/success?session_id=...` and `/payment/cancelled` on the
web app.

## Private file storage (Cloudflare R2)

Create a private R2 bucket and an API token with object read/write access, then set the
four `R2_*` variables. Sellers upload a product file through the Add/Edit form; the API
stores only the object key and metadata in MongoDB. Buyers with a paid order receive a
five-minute signed URL from `GET /downloads/:productId`.

## AI recommendations (Gemini)

`POST /chat/recommend` with `{ "query": "a cheap camera for vlogging" }` sends the query
plus the approved product catalogue to Gemini and returns matching real products. Set
`GEMINI_API_KEY` (and optionally `GEMINI_MODEL`).
