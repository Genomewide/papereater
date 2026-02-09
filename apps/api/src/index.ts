import Fastify from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import ws from '@fastify/websocket';
import { fastifyTRPCPlugin } from '@trpc/server/adapters/fastify';
import { env } from './env.js';
import { appRouter } from './trpc/router.js';
import { createContext } from './trpc/context.js';
import { prisma } from './lib/prisma.js';
import { redis, redisSub } from './lib/redis.js';

const app = Fastify({ logger: true });

async function start() {
  await app.register(cors, {
    origin: ['http://localhost:5173', 'http://localhost:3000'],
    credentials: true,
  });

  await app.register(cookie, { secret: env.COOKIE_SECRET });
  await app.register(ws);

  // SSE endpoint for streaming assistant responses
  app.get('/api/stream/:runId', async (request, reply) => {
    const { runId } = request.params as { runId: string };
    const channel = `assistant:${runId}`;

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'Access-Control-Allow-Origin': '*',
    });

    const subscriber = redis.duplicate();
    await subscriber.subscribe(channel);

    subscriber.on('message', (_ch: string, message: string) => {
      reply.raw.write(`data: ${message}\n\n`);

      try {
        const parsed = JSON.parse(message);
        if (parsed.type === 'done' || parsed.type === 'error') {
          setTimeout(() => {
            subscriber.unsubscribe(channel);
            subscriber.quit();
            reply.raw.end();
          }, 100);
        }
      } catch {}
    });

    request.raw.on('close', () => {
      subscriber.unsubscribe(channel);
      subscriber.quit();
    });
  });

  await app.register(fastifyTRPCPlugin, {
    prefix: '/trpc',
    trpcOptions: {
      router: appRouter,
      createContext,
    },
  });

  // Health check
  app.get('/api/health', async () => ({ status: 'ok' }));

  await app.listen({ port: env.API_PORT, host: '0.0.0.0' });
  console.log(`API server running on http://localhost:${env.API_PORT}`);
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

// Graceful shutdown
const shutdown = async () => {
  await app.close();
  await prisma.$disconnect();
  redis.quit();
  redisSub.quit();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
