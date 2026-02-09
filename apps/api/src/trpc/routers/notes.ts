import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { router, protectedProcedure } from '../trpc.js';
import { CreateNoteInput, UpdateNoteInput, CreateNoteFromAssistantInput, NoteSourceInput } from '@papereater/shared';

export const notesRouter = router({
  list: protectedProcedure
    .input(z.object({
      projectId: z.string(),
      paperId: z.string().optional(),
    }))
    .query(async ({ ctx, input }) => {
      return ctx.prisma.note.findMany({
        where: {
          projectId: input.projectId,
          userId: ctx.user.id,
          ...(input.paperId ? { paperId: input.paperId } : {}),
        },
        include: {
          sources: true,
          paper: { select: { id: true, title: true } },
        },
        orderBy: { updatedAt: 'desc' },
      });
    }),

  get: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const note = await ctx.prisma.note.findFirst({
        where: { id: input.id, userId: ctx.user.id },
        include: { sources: true },
      });
      if (!note) throw new TRPCError({ code: 'NOT_FOUND' });
      return note;
    }),

  create: protectedProcedure
    .input(CreateNoteInput)
    .mutation(async ({ ctx, input }) => {
      return ctx.prisma.note.create({
        data: {
          projectId: input.projectId,
          paperId: input.paperId,
          userId: ctx.user.id,
          title: input.title,
          content: input.content || {},
        },
        include: { sources: true },
      });
    }),

  update: protectedProcedure
    .input(UpdateNoteInput)
    .mutation(async ({ ctx, input }) => {
      const note = await ctx.prisma.note.findFirst({
        where: { id: input.id, userId: ctx.user.id },
      });
      if (!note) throw new TRPCError({ code: 'NOT_FOUND' });

      return ctx.prisma.note.update({
        where: { id: input.id },
        data: {
          ...(input.title !== undefined && { title: input.title }),
          ...(input.content !== undefined && { content: input.content }),
        },
        include: { sources: true },
      });
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const note = await ctx.prisma.note.findFirst({
        where: { id: input.id, userId: ctx.user.id },
      });
      if (!note) throw new TRPCError({ code: 'NOT_FOUND' });

      await ctx.prisma.note.delete({ where: { id: input.id } });
      return { success: true };
    }),

  createFromAssistant: protectedProcedure
    .input(CreateNoteFromAssistantInput)
    .mutation(async ({ ctx, input }) => {
      const message = await ctx.prisma.assistantMessage.findUnique({
        where: { id: input.messageId },
        include: { session: true },
      });
      if (!message) throw new TRPCError({ code: 'NOT_FOUND', message: 'Message not found' });

      const note = await ctx.prisma.note.create({
        data: {
          projectId: input.projectId,
          paperId: input.paperId || message.session.paperId,
          userId: ctx.user.id,
          title: input.title || 'Note from assistant',
          content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: message.content }] }] },
          sources: {
            create: {
              sourceType: 'ASSISTANT_MESSAGE',
              refId: message.id,
              span: message.citations || undefined,
            },
          },
        },
        include: { sources: true },
      });

      return note;
    }),

  addSource: protectedProcedure
    .input(z.object({
      noteId: z.string(),
      source: NoteSourceInput,
    }))
    .mutation(async ({ ctx, input }) => {
      const note = await ctx.prisma.note.findFirst({
        where: { id: input.noteId, userId: ctx.user.id },
      });
      if (!note) throw new TRPCError({ code: 'NOT_FOUND' });

      return ctx.prisma.noteSource.create({
        data: {
          noteId: input.noteId,
          sourceType: input.source.sourceType,
          refId: input.source.refId,
          span: input.source.span || undefined,
        },
      });
    }),
});
