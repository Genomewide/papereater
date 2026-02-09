import {
  buildHighLevelSummaryPrompt,
  buildFigureWalkthroughPrompt,
  buildConceptCardPrompt,
  buildRelationshipCardPrompt,
  buildReportDraftPrompt,
  buildChatResponsePrompt,
  type PromptContext,
} from './templates.js';

export type AssistantMode = 'HIGH_LEVEL' | 'FIGURE_REVIEW' | 'CONCEPT_BUILDER' | 'REPORT_BUILDER';

export interface ModeConfig {
  name: string;
  description: string;
  requiredInputs: ('paper' | 'project' | 'entity' | 'reportTemplate')[];
  retrievalStrategy: 'all_sections' | 'results_discussion' | 'semantic_search' | 'entity_search';
  buildPrompt: (ctx: PromptContext) => string;
  outputArtifactType?: string;
}

export const MODE_REGISTRY: Record<AssistantMode, ModeConfig> = {
  HIGH_LEVEL: {
    name: 'High-Level Summary',
    description: 'Generate a structured summary with claims, evidence, and limitations',
    requiredInputs: ['paper'],
    retrievalStrategy: 'all_sections',
    buildPrompt: buildHighLevelSummaryPrompt,
    outputArtifactType: 'PAPER_SUMMARY',
  },
  FIGURE_REVIEW: {
    name: 'Figure Walkthrough',
    description: 'Analyze each figure with context from Results/Discussion',
    requiredInputs: ['paper'],
    retrievalStrategy: 'results_discussion',
    buildPrompt: buildFigureWalkthroughPrompt,
    outputArtifactType: 'FIGURE_WALKTHROUGH',
  },
  CONCEPT_BUILDER: {
    name: 'Concept Builder',
    description: 'Build concept cards and relationship maps grounded in the paper',
    requiredInputs: ['paper', 'entity'],
    retrievalStrategy: 'entity_search',
    buildPrompt: buildConceptCardPrompt,
    outputArtifactType: 'CONCEPT_CARD',
  },
  REPORT_BUILDER: {
    name: 'Report Builder',
    description: 'Generate report drafts from templates with section prompts',
    requiredInputs: ['project', 'reportTemplate'],
    retrievalStrategy: 'all_sections',
    buildPrompt: buildReportDraftPrompt,
    outputArtifactType: 'REPORT_DRAFT',
  },
};

export function getChatPrompt(ctx: PromptContext): string {
  return buildChatResponsePrompt(ctx);
}

export { buildRelationshipCardPrompt };
