import { Queue } from 'bullmq';
import { redis } from './redis.js';

export const ingestionQueue = new Queue('ingestion', { connection: redis });
export const embeddingsQueue = new Queue('embeddings', { connection: redis });
export const artifactsQueue = new Queue('artifacts', { connection: redis });
export const exportsQueue = new Queue('exports', { connection: redis });
