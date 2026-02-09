import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { router, protectedProcedure } from '../trpc.js';
import { CreateProjectInput, UpdateProjectInput } from '@papereater/shared';

export const projectsRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    return ctx.prisma.project.findMany({
      where: { ownerId: ctx.user.id },
      include: {
        _count: { select: { papers: true, notes: true, artifacts: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }),

  get: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const project = await ctx.prisma.project.findFirst({
        where: { id: input.id, ownerId: ctx.user.id },
        include: {
          papers: {
            orderBy: { createdAt: 'desc' },
            select: {
              id: true, title: true, status: true, sourceType: true,
              doi: true, pmcid: true, createdAt: true, updatedAt: true,
            },
          },
          _count: { select: { notes: true, artifacts: true } },
        },
      });
      if (!project) throw new TRPCError({ code: 'NOT_FOUND' });
      return project;
    }),

  create: protectedProcedure
    .input(CreateProjectInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.prisma.project.create({
        data: {
          ownerId: ctx.user.id,
          name: input.name,
          description: input.description,
        },
      });
    }),

  update: protectedProcedure
    .input(UpdateProjectInput)
    .mutation(async ({ ctx, input }) => {
      const project = await ctx.prisma.project.findFirst({
        where: { id: input.id, ownerId: ctx.user.id },
      });
      if (!project) throw new TRPCError({ code: 'NOT_FOUND' });

      return ctx.prisma.project.update({
        where: { id: input.id },
        data: {
          ...(input.name && { name: input.name }),
          ...(input.description !== undefined && { description: input.description }),
        },
      });
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const project = await ctx.prisma.project.findFirst({
        where: { id: input.id, ownerId: ctx.user.id },
      });
      if (!project) throw new TRPCError({ code: 'NOT_FOUND' });

      await ctx.prisma.project.delete({ where: { id: input.id } });
      return { success: true };
    }),
});
