import dotenv from 'dotenv';

dotenv.config();

interface EnvConfig {
  PORT: number;
  NODE_ENV: 'development' | 'production' | 'test';
  DB_URI: string;
  /** Origin of the Better Auth app (web) - used for JWKS and CORS. */
  AUTH_URL: string;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const env: EnvConfig = {
  // The web client defaults to http://localhost:8000/api/v1.
  PORT: Number(process.env.PORT) || 8000,
  NODE_ENV:
    (process.env.NODE_ENV as EnvConfig['NODE_ENV']) || 'development',
  DB_URI: required('DB_URI'),
  AUTH_URL: process.env.AUTH_URL || 'http://localhost:3000',
};

export default env;
