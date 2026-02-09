import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { router, protectedProcedure } from '../trpc.js';
import { CreateReportTemplateInput, GenerateReportDraftInput } from '@papereater/shared';
import { getLLMProvider } from '../../services/llm.js';
import { buildReportDraftPrompt, type PromptContext } from '@papereater/prompts';
import { redisPub } from '../../lib/redis.js';

export const reportsRouter = router({
  createTemplate: protectedProcedure
    .input(CreateReportTemplateInput)
    .mutation(async ({ ctx, input }) => {
      const artifact = await ctx.prisma.artifact.create({
        data: {
          projectId: input.projectId,
          userId: ctx.user.id,
          type: 'REPORT_DRAFT',
          title: input.title,
          content: JSON.stringify({ sections: input.sections }),
          version: 1,
        },
      });
      return artifact;
    }),

  generateDraft: protectedProcedure
    .input(GenerateReportDraftInput)
    .mutation(async ({ ctx, input }) => {
      const project = await ctx.prisma.project.findFirst({
        where: { id: input.projectId, ownerId: ctx.user.id },
        include: {
          papers: {
            where: { status: 'READY' },
            include: {
              sections: true,
              figures: true,
              chunks: { take: 30 },
            },
          },
        },
      });
      if (!project) throw new TRPCError({ code: 'NOT_FOUND' });

      const runId = `run_report_${Date.now()}`;
      const channel = `assistant:${runId}`;

      const artifact = await ctx.prisma.artifact.create({
        data: {
          projectId: input.projectId,
          userId: ctx.user.id,
          type: 'REPORT_DRAFT',
          title: input.title,
          content: 'Generating...',
          version: 1,
        },
      });

      setImmediate(async () => {
        try {
          let fullContent = '';

          for (const paper of project.papers) {
            const promptCtx: PromptContext = {
              paperTitle: paper.title || undefined,
              sections: paper.sections.map(s => ({
                type: s.sectionType,
                heading: s.heading || undefined,
                text: s.text,
              })),
              figures: [],
              chunks: paper.chunks.map(c => ({
                text: c.text,
                sectionType: c.sourceKind,
              })),
              reportSections: input.sections,
            };

            const prompt = buildReportDraftPrompt(promptCtx);
            const llm = getLLMProvider();
            const response = await llm.generateStreaming(prompt, channel);
            fullContent += response + '\n\n---\n\n';
          }

          if (project.papers.length === 0) {
            const promptCtx: PromptContext = {
              sections: [],
              figures: [],
              chunks: [],
              reportSections: input.sections,
            };
            const prompt = buildReportDraftPrompt(promptCtx);
            const llm = getLLMProvider();
            fullContent = await llm.generateStreaming(prompt, channel);
          }

          await ctx.prisma.artifact.update({
            where: { id: artifact.id },
            data: { content: fullContent },
          });

          await redisPub.publish(channel, JSON.stringify({
            type: 'done',
            messageId: artifact.id,
          }));
        } catch (error: any) {
          await redisPub.publish(channel, JSON.stringify({
            type: 'error',
            message: error.message || 'Report generation failed',
          }));
        }
      });

      return { artifactId: artifact.id, runId };
    }),

  listDrafts: protectedProcedure
    .input(z.object({ projectId: z.string() }))
    .query(async ({ ctx, input }) => {
      return ctx.prisma.artifact.findMany({
        where: {
          projectId: input.projectId,
          userId: ctx.user.id,
          type: 'REPORT_DRAFT',
        },
        orderBy: { updatedAt: 'desc' },
      });
    }),

  updateDraft: protectedProcedure
    .input(z.object({
      id: z.string(),
      title: z.string().optional(),
      content: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const artifact = await ctx.prisma.artifact.findFirst({
        where: { id: input.id, userId: ctx.user.id, type: 'REPORT_DRAFT' },
      });
      if (!artifact) throw new TRPCError({ code: 'NOT_FOUND' });

      return ctx.prisma.artifact.update({
        where: { id: input.id },
        data: {
          ...(input.title && { title: input.title }),
          ...(input.content && { content: input.content }),
          version: artifact.version + 1,
        },
      });
    }),
});
