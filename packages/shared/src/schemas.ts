import { z } from 'zod';

// ─── Auth ───────────────────────────────────────────────
export const SignupInput = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1).optional(),
});

export const LoginInput = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

// ─── Projects ───────────────────────────────────────────
export const CreateProjectInput = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
});

export const UpdateProjectInput = z.object({
  id: z.string(),
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
});

// ─── Papers ─────────────────────────────────────────────
export const PaperSourceTypeEnum = z.enum(['UPLOAD', 'PMC', 'URL']);

export const CreatePaperFromUploadInput = z.object({
  projectId: z.string(),
  filename: z.string(),
  mimeType: z.string(),
  size: z.number(),
});

export const CreatePaperFromPMCInput = z.object({
  projectId: z.string(),
  pmcid: z.string().regex(/^PMC\d+$/, 'Must be a valid PMCID (e.g., PMC1234567)'),
});

export const UploadSupplementalInput = z.object({
  paperId: z.string(),
  filename: z.string(),
  mimeType: z.string(),
  size: z.number(),
});

// ─── Notes ──────────────────────────────────────────────
export const CreateNoteInput = z.object({
  projectId: z.string(),
  paperId: z.string().optional(),
  title: z.string().optional(),
  content: z.any(),
});

export const UpdateNoteInput = z.object({
  id: z.string(),
  title: z.string().optional(),
  content: z.any(),
});

export const CreateNoteFromAssistantInput = z.object({
  projectId: z.string(),
  paperId: z.string().optional(),
  messageId: z.string(),
  title: z.string().optional(),
});

export const NoteSourceInput = z.object({
  sourceType: z.enum(['SECTION', 'FIGURE', 'ASSISTANT_MESSAGE', 'CHUNK']),
  refId: z.string().optional(),
  span: z.any().optional(),
});

// ─── Assistant ──────────────────────────────────────────
export const AssistantModeEnum = z.enum([
  'HIGH_LEVEL',
  'FIGURE_REVIEW',
  'CONCEPT_BUILDER',
  'REPORT_BUILDER',
]);

export const StartSessionInput = z.object({
  projectId: z.string(),
  paperId: z.string().optional(),
  mode: AssistantModeEnum,
});

export const SendMessageInput = z.object({
  sessionId: z.string(),
  content: z.string().min(1),
});

export const GenerateArtifactInput = z.object({
  projectId: z.string(),
  paperId: z.string().optional(),
  type: z.enum([
    'PAPER_SUMMARY',
    'FIGURE_WALKTHROUGH',
    'CONCEPT_CARD',
    'PROJECT_SUMMARY',
    'REPORT_DRAFT',
  ]),
  title: z.string().optional(),
  config: z.any().optional(),
});

// ─── Concept Builder ────────────────────────────────────
export const SelectConceptInput = z.object({
  sessionId: z.string(),
  entityName: z.string().min(1),
  entityType: z.enum(['GENE', 'PROTEIN', 'METHOD', 'DISEASE', 'COMPOUND', 'OTHER']),
});

export const StoryStateSchema = z.object({
  projectId: z.string(),
  paperIds: z.array(z.string()),
  focus: z.object({
    sections: z.array(z.string()).optional(),
    includeSupplementals: z.boolean().optional(),
  }).optional(),
  nodes: z.array(z.object({
    id: z.string(),
    type: z.string(),
    label: z.string(),
    conceptCardArtifactId: z.string().optional(),
  })),
  edges: z.array(z.object({
    a: z.string(),
    b: z.string(),
    relationType: z.string(),
    relationshipArtifactId: z.string().optional(),
  })),
});

// ─── Reports ────────────────────────────────────────────
export const CreateReportTemplateInput = z.object({
  projectId: z.string(),
  title: z.string().min(1),
  sections: z.array(z.object({
    heading: z.string(),
    prompt: z.string(),
    sourceIds: z.array(z.string()).optional(),
  })),
});

export const GenerateReportDraftInput = z.object({
  projectId: z.string(),
  templateArtifactId: z.string().optional(),
  title: z.string().min(1),
  sections: z.array(z.object({
    heading: z.string(),
    prompt: z.string(),
  })),
});

// ─── Streaming Events ───────────────────────────────────
export const AssistantStreamEvent = z.discriminatedUnion('type', [
  z.object({ type: z.literal('token'), value: z.string() }),
  z.object({ type: z.literal('citation'), value: z.any() }),
  z.object({ type: z.literal('done'), messageId: z.string().optional() }),
  z.object({ type: z.literal('error'), message: z.string() }),
  z.object({ type: z.literal('status'), value: z.string() }),
]);

export type AssistantStreamEventType = z.infer<typeof AssistantStreamEvent>;
