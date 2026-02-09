import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { router, protectedProcedure } from '../trpc.js';
import { CreatePaperFromUploadInput, CreatePaperFromPMCInput, UploadSupplementalInput } from '@papereater/shared';
import { getUploadUrl, getDownloadUrl, buildStorageKey } from '../../services/storage.js';
import { ingestionQueue } from '../../lib/queue.js';

export const papersRouter = router({
  get: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const paper = await ctx.prisma.paper.findFirst({
        where: { id: input.id },
        include: {
          project: { select: { id: true, ownerId: true } },
          files: true,
          sections: { orderBy: { orderIndex: 'asc' } },
          figures: { orderBy: { figureLabel: 'asc' } },
          entities: true,
          jobs: { orderBy: { createdAt: 'desc' } },
        },
      });
      if (!paper || paper.project.ownerId !== ctx.user.id) {
        throw new TRPCError({ code: 'NOT_FOUND' });
      }
      return paper;
    }),

  getStatus: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const paper = await ctx.prisma.paper.findFirst({
        where: { id: input.id },
        include: {
          project: { select: { ownerId: true } },
          jobs: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
      });
      if (!paper || paper.project.ownerId !== ctx.user.id) {
        throw new TRPCError({ code: 'NOT_FOUND' });
      }
      return { status: paper.status, errorMsg: paper.errorMsg, jobs: paper.jobs };
    }),

  createUploadUrl: protectedProcedure
    .input(CreatePaperFromUploadInput)
    .mutation(async ({ ctx, input }) => {
      const project = await ctx.prisma.project.findFirst({
        where: { id: input.projectId, ownerId: ctx.user.id },
      });
      if (!project) throw new TRPCError({ code: 'NOT_FOUND', message: 'Project not found' });

      const paper = await ctx.prisma.paper.create({
        data: {
          projectId: input.projectId,
          sourceType: 'UPLOAD',
          status: 'NEW',
          title: input.filename.replace(/\.pdf$/i, ''),
        },
      });

      const storageKey = buildStorageKey(input.projectId, paper.id, 'original', input.filename);

      await ctx.prisma.paperFile.create({
        data: {
          paperId: paper.id,
          kind: 'MAIN_PDF',
          storageKey,
          filename: input.filename,
          mimeType: input.mimeType,
          size: input.size,
        },
      });

      const uploadUrl = await getUploadUrl(storageKey, input.mimeType);

      return { paperId: paper.id, uploadUrl, storageKey };
    }),

  confirmUpload: protectedProcedure
    .input(z.object({ paperId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const paper = await ctx.prisma.paper.findFirst({
        where: { id: input.paperId },
        include: { project: { select: { ownerId: true } }, files: true },
      });
      if (!paper || paper.project.ownerId !== ctx.user.id) {
        throw new TRPCError({ code: 'NOT_FOUND' });
      }

      await ctx.prisma.paper.update({
        where: { id: input.paperId },
        data: { status: 'FETCHING' },
      });

      await ingestionQueue.add('paper.quick_parse', {
        paperId: input.paperId,
        storageKey: paper.files[0]?.storageKey,
      });

      return { success: true };
    }),

  createFromPMC: protectedProcedure
    .input(CreatePaperFromPMCInput)
    .mutation(async ({ ctx, input }) => {
      const project = await ctx.prisma.project.findFirst({
        where: { id: input.projectId, ownerId: ctx.user.id },
      });
      if (!project) throw new TRPCError({ code: 'NOT_FOUND', message: 'Project not found' });

      const paper = await ctx.prisma.paper.create({
        data: {
          projectId: input.projectId,
          sourceType: 'PMC',
          pmcid: input.pmcid,
          status: 'NEW',
          title: `PMC Paper: ${input.pmcid}`,
        },
      });

      await ingestionQueue.add('paper.fetch', {
        paperId: paper.id,
        pmcid: input.pmcid,
      });

      return { paperId: paper.id };
    }),

  getSections: protectedProcedure
    .input(z.object({ paperId: z.string() }))
    .query(async ({ ctx, input }) => {
      return ctx.prisma.paperSection.findMany({
        where: { paperId: input.paperId },
        orderBy: { orderIndex: 'asc' },
      });
    }),

  getFigures: protectedProcedure
    .input(z.object({ paperId: z.string() }))
    .query(async ({ ctx, input }) => {
      const figures = await ctx.prisma.figure.findMany({
        where: { paperId: input.paperId },
        orderBy: { figureLabel: 'asc' },
      });

      const withUrls = await Promise.all(
        figures.map(async (fig) => ({
          ...fig,
          imageUrl: fig.imageKey ? await getDownloadUrl(fig.imageKey) : null,
        }))
      );

      return withUrls;
    }),

  getSupplementals: protectedProcedure
    .input(z.object({ paperId: z.string() }))
    .query(async ({ ctx, input }) => {
      const files = await ctx.prisma.paperFile.findMany({
        where: { paperId: input.paperId, kind: 'SUPPLEMENT' },
      });

      const withUrls = await Promise.all(
        files.map(async (f) => ({
          ...f,
          downloadUrl: await getDownloadUrl(f.storageKey),
        }))
      );

      return withUrls;
    }),

  uploadSupplemental: protectedProcedure
    .input(UploadSupplementalInput)
    .mutation(async ({ ctx, input }) => {
      const paper = await ctx.prisma.paper.findFirst({
        where: { id: input.paperId },
        include: { project: { select: { ownerId: true, id: true } } },
      });
      if (!paper || paper.project.ownerId !== ctx.user.id) {
        throw new TRPCError({ code: 'NOT_FOUND' });
      }

      const storageKey = buildStorageKey(
        paper.project.id, paper.id, 'supplementals', input.filename
      );

      const file = await ctx.prisma.paperFile.create({
        data: {
          paperId: input.paperId,
          kind: 'SUPPLEMENT',
          storageKey,
          filename: input.filename,
          mimeType: input.mimeType,
          size: input.size,
        },
      });

      const uploadUrl = await getUploadUrl(storageKey, input.mimeType);
      return { fileId: file.id, uploadUrl, storageKey };
    }),

  searchWithin: protectedProcedure
    .input(z.object({ paperId: z.string(), query: z.string() }))
    .query(async ({ ctx, input }) => {
      const chunks = await ctx.prisma.chunk.findMany({
        where: {
          paperId: input.paperId,
          text: { contains: input.query, mode: 'insensitive' },
        },
        take: 20,
        include: { section: true, figure: true },
      });
      return chunks;
    }),

  getFileUrl: protectedProcedure
    .input(z.object({ fileId: z.string() }))
    .query(async ({ ctx, input }) => {
      const file = await ctx.prisma.paperFile.findUnique({ where: { id: input.fileId } });
      if (!file) throw new TRPCError({ code: 'NOT_FOUND' });
      const url = await getDownloadUrl(file.storageKey);
      return { url };
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const paper = await ctx.prisma.paper.findFirst({
        where: { id: input.id },
        include: { project: { select: { ownerId: true } } },
      });
      if (!paper || paper.project.ownerId !== ctx.user.id) {
        throw new TRPCError({ code: 'NOT_FOUND' });
      }
      await ctx.prisma.paper.delete({ where: { id: input.id } });
      return { success: true };
    }),
});
