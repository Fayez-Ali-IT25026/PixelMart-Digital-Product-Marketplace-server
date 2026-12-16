import dotenv from 'dotenv';

dotenv.config();

interface EnvConfig {
  PORT: number;
  NODE_ENV: 'development' | 'production' | 'test';
    DATABASE_URL: string;
}
const env: EnvConfig = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV:
    (process.env.NODE_ENV as EnvConfig['NODE_ENV']) || 'development',
    DATABASE_URL: process.env.DATABASE_URL || '',
};
export default env;