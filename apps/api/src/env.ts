import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export const env = {
  DATABASE_URL: process.env.DATABASE_URL || 'postgresql://papereater:papereater@localhost:5432/papereater',
  REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
  S3_ENDPOINT: process.env.S3_ENDPOINT || 'http://localhost:9000',
  S3_ACCESS_KEY: process.env.S3_ACCESS_KEY || 'minioadmin',
  S3_SECRET_KEY: process.env.S3_SECRET_KEY || 'minioadmin',
  S3_BUCKET: process.env.S3_BUCKET || 'papereater',
  S3_REGION: process.env.S3_REGION || 'us-east-1',
  JWT_SECRET: process.env.JWT_SECRET || 'papereater-dev-secret',
  COOKIE_SECRET: process.env.COOKIE_SECRET || 'papereater-cookie-secret',
  LLM_PROVIDER: process.env.LLM_PROVIDER || 'mock',
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY || '',
  API_PORT: parseInt(process.env.API_PORT || '3001', 10),
  NODE_ENV: process.env.NODE_ENV || 'development',
};
