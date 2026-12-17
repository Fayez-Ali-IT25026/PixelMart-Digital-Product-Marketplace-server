# PixelMart - Server (Express API)

The backend of **PixelMart**, a digital product marketplace. It exposes a REST API
that the Next.js client in the sibling `web/` project consumes.

## Tech stack

- Node.js + Express 5 + TypeScript
- MongoDB with Mongoose
- Better Auth JWT verification via `jose` (JWKS published by the web app)
- Zod for request validation

## Getting started

```bash
npm install
cp .env.example .env   # then fill in the values
npm run dev
```

The API runs at http://localhost:8000 by default. The web client expects it at
`http://localhost:8000/api/v1`.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Development server with tsx watch |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run start` | Run the compiled server |
| `npm run type-check` | TypeScript check without emitting |

## Project structure

```text
src/
├── config/                 # Environment and database connection
├── middleware/
│   ├── verify-token.ts     # Verifies the Better Auth JWT (JWKS)
│   ├── verify-seller.ts    # Role-based authorization
│   └── error-handler.ts    # 404 + centralized error handling
├── modules/
│   └── products/           # model, interface, validation, service, controller, route
├── types/                  # Express request augmentation
├── utils/                  # Shared helpers (AppError)
├── app.ts                  # Express app configuration
└── server.ts               # Startup: connect to MongoDB, listen
```

Each module keeps its own model, validation, service, controller and route so
features stay independent as the marketplace grows.

## API

All product endpoints require a `Bearer` JWT from the web app and the seller role.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Health message |
| `POST` | `/api/v1/products` | Create a product |
| `GET` | `/api/v1/products` | List the seller's products (`search`, `category`, `status`, `page`, `limit`) |
| `GET` | `/api/v1/products/:id` | Get one owned product |
| `PATCH` | `/api/v1/products/:id` | Update an owned product |
| `DELETE` | `/api/v1/products/:id` | Delete an owned product |

## Environment variables

See `.env.example`. `DB_URI` is required; the server refuses to start without it.
