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
  /** Gemini API key for fetching crypto prices (empty when not set). */
  GEMINI_API_KEY: string;
  /** Gemini API secret for fetching crypto prices (empty when not set). */
  // GEMINI_API_SECRET: string;
  GEMINI_MODEL: string;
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
  // GEMINI_API_SECRET: process.env.GEMINI_API_SECRET || '',
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-helium',
};

export default env;
