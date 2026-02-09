import { Worker, Queue } from 'bullmq';
import Redis from 'ioredis';
import { env } from './env.js';
import { prisma } from './lib/prisma.js';
import { quickParse } from './jobs/quickParse.js';
import { structureParse } from './jobs/structureParse.js';
import { extractFigures } from './jobs/extractFigures.js';
import { chunkAndEmbed } from './jobs/chunkAndEmbed.js';
import { fetchPMC } from './jobs/fetchPMC.js';
import { generateArtifact } from './jobs/generateArtifact.js';

const connection = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });

// Create queue instances for chaining jobs
const ingestionQueue = new Queue('ingestion', { connection });
const embeddingsQueue = new Queue('embeddings', { connection });

console.log('Starting Paper Eater worker...');

// Ingestion worker - handles the pipeline chain
const ingestionWorker = new Worker('ingestion', async (job) => {
  console.log(`Processing job: ${job.name} for paper ${job.data.paperId}`);

  switch (job.name) {
    case 'paper.fetch': {
      const result = await fetchPMC(job);
      await ingestionQueue.add('paper.quick_parse', {
        paperId: result.paperId,
        storageKey: result.storageKey,
      });
      break;
    }
    case 'paper.quick_parse': {
      const result = await quickParse(job);
      await ingestionQueue.add('paper.structure_parse', {
        paperId: result.paperId,
      });
      break;
    }
    case 'paper.structure_parse': {
      const result = await structureParse(job);
      await ingestionQueue.add('paper.extract_figures', {
        paperId: result.paperId,
      });
      break;
    }
    case 'paper.extract_figures': {
      const result = await extractFigures(job);
      await embeddingsQueue.add('paper.chunk_and_embed', {
        paperId: result.paperId,
      });
      break;
    }
    default:
      console.warn(`Unknown ingestion job: ${job.name}`);
  }
}, {
  connection,
  concurrency: 2,
});

// Embeddings worker
const embeddingsWorker = new Worker('embeddings', async (job) => {
  console.log(`Processing job: ${job.name} for paper ${job.data.paperId}`);

  switch (job.name) {
    case 'paper.chunk_and_embed':
      await chunkAndEmbed(job);
      break;
    default:
      console.warn(`Unknown embeddings job: ${job.name}`);
  }
}, {
  connection,
  concurrency: 2,
});

// Artifacts worker
const artifactsWorker = new Worker('artifacts', async (job) => {
  console.log(`Processing job: ${job.name} for artifact ${job.data.artifactId}`);

  switch (job.name) {
    case 'artifact.generate':
      await generateArtifact(job);
      break;
    default:
      console.warn(`Unknown artifacts job: ${job.name}`);
  }
}, {
  connection,
  concurrency: 2,
});

// Error handlers
ingestionWorker.on('failed', (job, err) => {
  console.error(`Ingestion job ${job?.name} failed:`, err.message);
});

embeddingsWorker.on('failed', (job, err) => {
  console.error(`Embeddings job ${job?.name} failed:`, err.message);
});

artifactsWorker.on('failed', (job, err) => {
  console.error(`Artifacts job ${job?.name} failed:`, err.message);
});

ingestionWorker.on('completed', (job) => {
  console.log(`Ingestion job ${job.name} completed`);
});

embeddingsWorker.on('completed', (job) => {
  console.log(`Embeddings job ${job.name} completed`);
});

artifactsWorker.on('completed', (job) => {
  console.log(`Artifacts job ${job.name} completed`);
});

console.log('Worker started. Listening for jobs on: ingestion, embeddings, artifacts');

// Graceful shutdown
const shutdown = async () => {
  console.log('Shutting down worker...');
  await ingestionWorker.close();
  await embeddingsWorker.close();
  await artifactsWorker.close();
  await ingestionQueue.close();
  await embeddingsQueue.close();
  await prisma.$disconnect();
  connection.quit();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
