import type { CreateFastifyContextOptions } from '@trpc/server/adapters/fastify';
import { prisma } from '../lib/prisma.js';
import { redis, redisPub, redisSub } from '../lib/redis.js';
import { verifyToken } from '../services/auth.js';

export async function createContext({ req }: CreateFastifyContextOptions) {
  let user: { id: string; email: string } | null = null;

  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    const payload = verifyToken(token);
    if (payload) {
      const dbUser = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: { id: true, email: true },
      });
      if (dbUser) user = dbUser;
    }
  }

  return { prisma, redis, redisPub, redisSub, user };
}

export type Context = Awaited<ReturnType<typeof createContext>>;
