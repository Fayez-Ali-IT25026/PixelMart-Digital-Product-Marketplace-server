import dotenv from 'dotenv';

dotenv.config();

interface EnvConfig {
  PORT: number;
  NODE_ENV: 'development' | 'production' | 'test';
  DB_URI: string;
  /** Origin of the Better Auth app (web) - used to fetch its JWKS. */
  AUTH_URL: string;
  /** Browser origins allowed to call this API (CORS allowlist). */
  CLIENT_ORIGINS: string[];
  /** Stripe signing secret for webhook verification (empty when not set). */
  STRIPE_WEBHOOK_SECRET: string;
  /** Gemini API key for AI product recommendations (empty when not set). */
  GEMINI_API_KEY: string;
  GEMINI_MODEL: string;
  /** Cloudflare R2 (S3-compatible) private file storage. */
  R2_ACCOUNT_ID: string;
  R2_ACCESS_KEY_ID: string;
  R2_SECRET_ACCESS_KEY: string;
  R2_BUCKET_NAME: string;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/** "http://a.com, http://b.com/" -> ["http://a.com", "http://b.com"] */
function parseOrigins(value?: string): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

const env: EnvConfig = {
  // The web client defaults to http://localhost:8000/api/v1.
  PORT: Number(process.env.PORT) || 8000,
  NODE_ENV:
    (process.env.NODE_ENV as EnvConfig['NODE_ENV']) || 'development',
  DB_URI: required('DB_URI'),
  AUTH_URL: process.env.AUTH_URL || 'http://localhost:3000',
  CLIENT_ORIGINS: parseOrigins(process.env.CLIENT_ORIGINS),
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || '',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-helium',
  R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID || '',
  R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID || '',
  R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY || '',
  R2_BUCKET_NAME: process.env.R2_BUCKET_NAME || '',
};

export default env;
