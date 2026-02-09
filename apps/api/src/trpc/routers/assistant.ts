import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { router, protectedProcedure } from '../trpc.js';
import {
  StartSessionInput, SendMessageInput, GenerateArtifactInput,
  SelectConceptInput, StoryStateSchema,
} from '@papereater/shared';
import { getLLMProvider } from '../../services/llm.js';
import {
  MODE_REGISTRY, buildRelationshipCardPrompt,
  type PromptContext,
} from '@papereater/prompts';
import { redisPub } from '../../lib/redis.js';
import { artifactsQueue } from '../../lib/queue.js';

export const assistantRouter = router({
  startSession: protectedProcedure
    .input(StartSessionInput)
    .mutation(async ({ ctx, input }) => {
      const session = await ctx.prisma.assistantSession.create({
        data: {
          projectId: input.projectId,
          paperId: input.paperId,
          userId: ctx.user.id,
          mode: input.mode,
          storyState: input.mode === 'CONCEPT_BUILDER' ? {
            projectId: input.projectId,
            paperIds: input.paperId ? [input.paperId] : [],
            nodes: [],
            edges: [],
          } : undefined,
        },
      });
      return session;
    }),

  getSession: protectedProcedure
    .input(z.object({ sessionId: z.string() }))
    .query(async ({ ctx, input }) => {
      const session = await ctx.prisma.assistantSession.findFirst({
        where: { id: input.sessionId, userId: ctx.user.id },
        include: {
          messages: { orderBy: { createdAt: 'asc' } },
        },
      });
      if (!session) throw new TRPCError({ code: 'NOT_FOUND' });
      return session;
    }),

  sendMessage: protectedProcedure
    .input(SendMessageInput)
    .mutation(async ({ ctx, input }) => {
      const session = await ctx.prisma.assistantSession.findFirst({
        where: { id: input.sessionId, userId: ctx.user.id },
        include: {
          paper: {
            include: {
              sections: true,
              figures: true,
              chunks: { take: 50 },
            },
          },
        },
      });
      if (!session) throw new TRPCError({ code: 'NOT_FOUND' });

      const userMsg = await ctx.prisma.assistantMessage.create({
        data: {
          sessionId: input.sessionId,
          role: 'USER',
          content: input.content,
        },
      });

      const runId = `run_${userMsg.id}`;
      const channel = `assistant:${runId}`;

      // Build context
      const paper = session.paper;
      const promptCtx: PromptContext = {
        paperTitle: paper?.title || undefined,
        sections: (paper?.sections || []).map(s => ({
          type: s.sectionType,
          heading: s.heading || undefined,
          text: s.text,
        })),
        figures: (paper?.figures || []).map(f => ({
          label: f.figureLabel,
          caption: f.captionText || undefined,
        })),
        chunks: (paper?.chunks || []).map(c => ({
          text: c.text,
          sectionType: c.sourceKind,
        })),
        userMessage: input.content,
        storyState: session.storyState,
      };

      const modeConfig = MODE_REGISTRY[session.mode as keyof typeof MODE_REGISTRY];
      const prompt = modeConfig
        ? modeConfig.buildPrompt(promptCtx)
        : `Answer the following question about the paper: ${input.content}`;

      // Generate response async
      setImmediate(async () => {
        try {
          const llm = getLLMProvider();
          const fullResponse = await llm.generateStreaming(prompt, channel);

          const citations = extractCitations(fullResponse, paper?.sections || []);

          const assistantMsg = await ctx.prisma.assistantMessage.create({
            data: {
              sessionId: input.sessionId,
              role: 'ASSISTANT',
              content: fullResponse,
              citations: citations.length > 0 ? citations : undefined,
            },
          });

          await redisPub.publish(channel, JSON.stringify({
            type: 'done',
            messageId: assistantMsg.id,
          }));
        } catch (error: any) {
          await redisPub.publish(channel, JSON.stringify({
            type: 'error',
            message: error.message || 'Generation failed',
          }));
        }
      });

      return { runId };
    }),

  selectConcept: protectedProcedure
    .input(SelectConceptInput)
    .mutation(async ({ ctx, input }) => {
      const session = await ctx.prisma.assistantSession.findFirst({
        where: { id: input.sessionId, userId: ctx.user.id },
        include: {
          paper: {
            include: {
              sections: true,
              figures: true,
              chunks: { take: 50 },
              entities: true,
            },
          },
        },
      });
      if (!session) throw new TRPCError({ code: 'NOT_FOUND' });
      if (session.mode !== 'CONCEPT_BUILDER') {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Session is not in concept builder mode' });
      }

      const storyState = (session.storyState as any) || {
        projectId: session.projectId,
        paperIds: session.paperId ? [session.paperId] : [],
        nodes: [],
        edges: [],
      };

      const runId = `run_concept_${Date.now()}`;
      const channel = `assistant:${runId}`;

      const existingNodes = storyState.nodes || [];
      const isRelationship = existingNodes.length > 0;

      // Add new node
      const newNode = {
        id: `entity_${Date.now()}`,
        type: input.entityType,
        label: input.entityName,
      };

      // Find relevant chunks
      const paper = session.paper;
      const relevantChunks = (paper?.chunks || []).filter(c =>
        c.text.toLowerCase().includes(input.entityName.toLowerCase())
      );

      const promptCtx: PromptContext = {
        paperTitle: paper?.title || undefined,
        sections: (paper?.sections || []).map(s => ({
          type: s.sectionType,
          heading: s.heading || undefined,
          text: s.text,
        })),
        figures: (paper?.figures || []).map(f => ({
          label: f.figureLabel,
          caption: f.captionText || undefined,
        })),
        chunks: relevantChunks.map(c => ({
          text: c.text,
          sectionType: c.sourceKind,
        })),
        entityName: input.entityName,
        entityType: input.entityType,
        storyState,
      };

      const prompt = isRelationship
        ? buildRelationshipCardPrompt(promptCtx)
        : MODE_REGISTRY.CONCEPT_BUILDER.buildPrompt(promptCtx);

      setImmediate(async () => {
        try {
          const llm = getLLMProvider();
          const fullResponse = await llm.generateStreaming(prompt, channel);

          const citations = extractCitations(fullResponse, paper?.sections || []);

          const assistantMsg = await ctx.prisma.assistantMessage.create({
            data: {
              sessionId: input.sessionId,
              role: 'ASSISTANT',
              content: fullResponse,
              citations: citations.length > 0 ? citations : undefined,
            },
          });

          // Update story state
          storyState.nodes.push(newNode);

          if (isRelationship) {
            const lastNode = existingNodes[existingNodes.length - 1];
            const relationType = detectRelationType(fullResponse);
            storyState.edges.push({
              a: lastNode.id,
              b: newNode.id,
              relationType,
            });
          }

          await ctx.prisma.assistantSession.update({
            where: { id: session.id },
            data: { storyState },
          });

          await redisPub.publish(channel, JSON.stringify({
            type: 'done',
            messageId: assistantMsg.id,
          }));
        } catch (error: any) {
          await redisPub.publish(channel, JSON.stringify({
            type: 'error',
            message: error.message || 'Generation failed',
          }));
        }
      });

      return { runId, storyState: { ...storyState, nodes: [...storyState.nodes, newNode] } };
    }),

  generateArtifact: protectedProcedure
    .input(GenerateArtifactInput)
    .mutation(async ({ ctx, input }) => {
      const artifact = await ctx.prisma.artifact.create({
        data: {
          projectId: input.projectId,
          paperId: input.paperId,
          userId: ctx.user.id,
          type: input.type,
          title: input.title || `${input.type} Draft`,
          content: 'Generating...',
          version: 1,
        },
      });

      await artifactsQueue.add('artifact.generate', {
        artifactId: artifact.id,
        type: input.type,
        paperId: input.paperId,
        projectId: input.projectId,
        config: input.config,
      });

      return artifact;
    }),

  listArtifacts: protectedProcedure
    .input(z.object({
      projectId: z.string(),
      paperId: z.string().optional(),
    }))
    .query(async ({ ctx, input }) => {
      return ctx.prisma.artifact.findMany({
        where: {
          projectId: input.projectId,
          userId: ctx.user.id,
          ...(input.paperId ? { paperId: input.paperId } : {}),
        },
        orderBy: { updatedAt: 'desc' },
      });
    }),

  getArtifact: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const artifact = await ctx.prisma.artifact.findFirst({
        where: { id: input.id, userId: ctx.user.id },
      });
      if (!artifact) throw new TRPCError({ code: 'NOT_FOUND' });
      return artifact;
    }),
});

function extractCitations(text: string, sections: any[]): any[] {
  const citations: any[] = [];
  const sectionTypes = ['ABSTRACT', 'INTRODUCTION', 'METHODS', 'RESULTS', 'DISCUSSION', 'CONCLUSION', 'REFERENCES'];

  for (const sType of sectionTypes) {
    const regex = new RegExp(`\\[${sType}[^\\]]*\\]`, 'gi');
    const matches = text.match(regex);
    if (matches) {
      const section = sections.find(s => s.sectionType === sType);
      citations.push({
        sectionType: sType,
        sectionId: section?.id,
        text: `Referenced from ${sType} section`,
      });
    }
  }

  return [...new Map(citations.map(c => [c.sectionType, c])).values()];
}

function detectRelationType(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('not_related') || lower.includes('no evidence')) return 'NOT_RELATED';
  if (lower.includes('regulates')) return 'REGULATES';
  if (lower.includes('interacts_with') || lower.includes('interacts with')) return 'INTERACTS_WITH';
  if (lower.includes('associated_with') || lower.includes('associated with')) return 'ASSOCIATED_WITH';
  return 'UNKNOWN';
}
