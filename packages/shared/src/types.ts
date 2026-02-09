import { z } from 'zod';
import {
  SignupInput, LoginInput, CreateProjectInput, UpdateProjectInput,
  CreatePaperFromUploadInput, CreatePaperFromPMCInput,
  CreateNoteInput, UpdateNoteInput, CreateNoteFromAssistantInput,
  StartSessionInput, SendMessageInput, GenerateArtifactInput,
  SelectConceptInput, StoryStateSchema,
  CreateReportTemplateInput, GenerateReportDraftInput,
  AssistantStreamEvent,
} from './schemas.js';

export type SignupInputType = z.infer<typeof SignupInput>;
export type LoginInputType = z.infer<typeof LoginInput>;
export type CreateProjectInputType = z.infer<typeof CreateProjectInput>;
export type UpdateProjectInputType = z.infer<typeof UpdateProjectInput>;
export type CreatePaperFromUploadInputType = z.infer<typeof CreatePaperFromUploadInput>;
export type CreatePaperFromPMCInputType = z.infer<typeof CreatePaperFromPMCInput>;
export type CreateNoteInputType = z.infer<typeof CreateNoteInput>;
export type UpdateNoteInputType = z.infer<typeof UpdateNoteInput>;
export type CreateNoteFromAssistantInputType = z.infer<typeof CreateNoteFromAssistantInput>;
export type StartSessionInputType = z.infer<typeof StartSessionInput>;
export type SendMessageInputType = z.infer<typeof SendMessageInput>;
export type GenerateArtifactInputType = z.infer<typeof GenerateArtifactInput>;
export type SelectConceptInputType = z.infer<typeof SelectConceptInput>;
export type StoryState = z.infer<typeof StoryStateSchema>;
export type CreateReportTemplateInputType = z.infer<typeof CreateReportTemplateInput>;
export type GenerateReportDraftInputType = z.infer<typeof GenerateReportDraftInput>;
export type StreamEvent = z.infer<typeof AssistantStreamEvent>;

export type PaperStatusType =
  | 'NEW' | 'FETCHING' | 'QUICK_PARSE' | 'STRUCTURE_PARSE'
  | 'FIGURES' | 'EMBEDDINGS' | 'READY' | 'ERROR';

export type AssistantModeType =
  | 'HIGH_LEVEL' | 'FIGURE_REVIEW' | 'CONCEPT_BUILDER' | 'REPORT_BUILDER';

export interface UserPublic {
  id: string;
  email: string;
  name: string | null;
}

export interface Citation {
  sectionId?: string;
  figureId?: string;
  chunkId?: string;
  text: string;
  sectionType?: string;
  pageNumber?: number;
}
