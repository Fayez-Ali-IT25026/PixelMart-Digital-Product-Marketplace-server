import dotenv from 'dotenv';

dotenv.config();

interface EnvConfig {
  PORT: number;
  NODE_ENV: 'development' | 'production' | 'test';
  DB_URI: string;
  /** Base URL of the Better Auth app (web) - used to fetch its JWKS. */
  AUTH_URL: string;
}

const env: EnvConfig = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV:
    (process.env.NODE_ENV as EnvConfig['NODE_ENV']) || 'development',
  DB_URI: process.env.DB_URI || '',
  AUTH_URL: process.env.AUTH_URL || 'http://localhost:3000',
};

export default env;
