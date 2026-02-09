-- CreateExtension
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateEnum
CREATE TYPE "ProjectRole" AS ENUM ('OWNER', 'EDITOR', 'VIEWER');
CREATE TYPE "PaperSourceType" AS ENUM ('UPLOAD', 'PMC', 'URL');
CREATE TYPE "PaperStatus" AS ENUM ('NEW', 'FETCHING', 'QUICK_PARSE', 'STRUCTURE_PARSE', 'FIGURES', 'EMBEDDINGS', 'READY', 'ERROR');
CREATE TYPE "PaperFileKind" AS ENUM ('MAIN_PDF', 'SUPPLEMENT', 'EXTRACTED_XML', 'IMAGE', 'TABLE', 'OTHER');
CREATE TYPE "SectionType" AS ENUM ('ABSTRACT', 'INTRODUCTION', 'METHODS', 'RESULTS', 'DISCUSSION', 'CONCLUSION', 'REFERENCES', 'OTHER');
CREATE TYPE "AssistantMode" AS ENUM ('HIGH_LEVEL', 'FIGURE_REVIEW', 'CONCEPT_BUILDER', 'REPORT_BUILDER');
CREATE TYPE "MessageRole" AS ENUM ('SYSTEM', 'USER', 'ASSISTANT');
CREATE TYPE "ArtifactType" AS ENUM ('PAPER_SUMMARY', 'FIGURE_WALKTHROUGH', 'CONCEPT_CARD', 'PROJECT_SUMMARY', 'REPORT_DRAFT');
CREATE TYPE "NoteSourceType" AS ENUM ('SECTION', 'FIGURE', 'ASSISTANT_MESSAGE', 'CHUNK');
CREATE TYPE "ChunkSourceKind" AS ENUM ('SECTION', 'FIGURE_CAPTION', 'TABLE', 'SUPPLEMENT', 'OTHER');
CREATE TYPE "EntityType" AS ENUM ('GENE', 'PROTEIN', 'METHOD', 'DISEASE', 'COMPOUND', 'OTHER');
CREATE TYPE "RelationType" AS ENUM ('INTERACTS_WITH', 'REGULATES', 'ASSOCIATED_WITH', 'NOT_RELATED', 'UNKNOWN');
CREATE TYPE "JobStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED');

-- CreateTable: User
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateTable: Project
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Project_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Project_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable: ProjectMember
CREATE TABLE "ProjectMember" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "ProjectRole" NOT NULL,
    CONSTRAINT "ProjectMember_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ProjectMember_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ProjectMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ProjectMember_projectId_userId_key" ON "ProjectMember"("projectId", "userId");

-- CreateTable: Paper
CREATE TABLE "Paper" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "title" TEXT,
    "doi" TEXT,
    "pmid" TEXT,
    "pmcid" TEXT,
    "sourceType" "PaperSourceType" NOT NULL,
    "status" "PaperStatus" NOT NULL DEFAULT 'NEW',
    "errorMsg" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Paper_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Paper_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Paper_projectId_idx" ON "Paper"("projectId");

-- CreateTable: PaperFile
CREATE TABLE "PaperFile" (
    "id" TEXT NOT NULL,
    "paperId" TEXT NOT NULL,
    "kind" "PaperFileKind" NOT NULL,
    "storageKey" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "checksum" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PaperFile_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PaperFile_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "Paper"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "PaperFile_paperId_idx" ON "PaperFile"("paperId");

-- CreateTable: PaperSection
CREATE TABLE "PaperSection" (
    "id" TEXT NOT NULL,
    "paperId" TEXT NOT NULL,
    "sectionType" "SectionType" NOT NULL,
    "heading" TEXT,
    "orderIndex" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "pageStart" INTEGER,
    "pageEnd" INTEGER,
    "charStart" INTEGER,
    "charEnd" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PaperSection_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PaperSection_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "Paper"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "PaperSection_paperId_idx" ON "PaperSection"("paperId");

-- CreateTable: Figure
CREATE TABLE "Figure" (
    "id" TEXT NOT NULL,
    "paperId" TEXT NOT NULL,
    "figureLabel" TEXT NOT NULL,
    "captionText" TEXT,
    "imageKey" TEXT,
    "pageNumber" INTEGER,
    "bboxJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Figure_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Figure_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "Paper"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Figure_paperId_idx" ON "Figure"("paperId");

-- CreateTable: Chunk
CREATE TABLE "Chunk" (
    "id" TEXT NOT NULL,
    "paperId" TEXT NOT NULL,
    "sectionId" TEXT,
    "figureId" TEXT,
    "sourceKind" "ChunkSourceKind" NOT NULL,
    "text" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Chunk_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Chunk_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "Paper"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Chunk_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "PaperSection"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Chunk_figureId_fkey" FOREIGN KEY ("figureId") REFERENCES "Figure"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "Chunk_paperId_idx" ON "Chunk"("paperId");

-- CreateTable: Entity
CREATE TABLE "Entity" (
    "id" TEXT NOT NULL,
    "paperId" TEXT NOT NULL,
    "entityType" "EntityType" NOT NULL,
    "canonicalName" TEXT NOT NULL,
    "synonyms" JSONB,
    "evidence" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Entity_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Entity_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "Paper"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Entity_paperId_entityType_canonicalName_key" ON "Entity"("paperId", "entityType", "canonicalName");
CREATE INDEX "Entity_paperId_idx" ON "Entity"("paperId");

-- CreateTable: EntityRelation
CREATE TABLE "EntityRelation" (
    "id" TEXT NOT NULL,
    "paperId" TEXT NOT NULL,
    "entityAId" TEXT NOT NULL,
    "entityBId" TEXT NOT NULL,
    "relationType" "RelationType" NOT NULL,
    "evidence" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EntityRelation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EntityRelation_entityAId_fkey" FOREIGN KEY ("entityAId") REFERENCES "Entity"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EntityRelation_entityBId_fkey" FOREIGN KEY ("entityBId") REFERENCES "Entity"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "EntityRelation_paperId_idx" ON "EntityRelation"("paperId");

-- CreateTable: Note
CREATE TABLE "Note" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "paperId" TEXT,
    "userId" TEXT NOT NULL,
    "title" TEXT,
    "content" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Note_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Note_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Note_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "Paper"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Note_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Note_projectId_idx" ON "Note"("projectId");
CREATE INDEX "Note_paperId_idx" ON "Note"("paperId");

-- CreateTable: NoteSource
CREATE TABLE "NoteSource" (
    "id" TEXT NOT NULL,
    "noteId" TEXT NOT NULL,
    "sourceType" "NoteSourceType" NOT NULL,
    "refId" TEXT,
    "span" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NoteSource_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "NoteSource_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "Note"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "NoteSource_noteId_idx" ON "NoteSource"("noteId");

-- CreateTable: AssistantSession
CREATE TABLE "AssistantSession" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "paperId" TEXT,
    "userId" TEXT NOT NULL,
    "mode" "AssistantMode" NOT NULL,
    "storyState" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AssistantSession_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AssistantSession_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AssistantSession_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "Paper"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AssistantSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "AssistantSession_projectId_idx" ON "AssistantSession"("projectId");
CREATE INDEX "AssistantSession_paperId_idx" ON "AssistantSession"("paperId");

-- CreateTable: AssistantMessage
CREATE TABLE "AssistantMessage" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "role" "MessageRole" NOT NULL,
    "content" TEXT NOT NULL,
    "citations" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AssistantMessage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AssistantMessage_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "AssistantSession"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "AssistantMessage_sessionId_idx" ON "AssistantMessage"("sessionId");

-- CreateTable: Artifact
CREATE TABLE "Artifact" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "paperId" TEXT,
    "userId" TEXT NOT NULL,
    "type" "ArtifactType" NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "sources" JSONB,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Artifact_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Artifact_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Artifact_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "Paper"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Artifact_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Artifact_projectId_idx" ON "Artifact"("projectId");
CREATE INDEX "Artifact_paperId_idx" ON "Artifact"("paperId");

-- CreateTable: JobRun
CREATE TABLE "JobRun" (
    "id" TEXT NOT NULL,
    "paperId" TEXT NOT NULL,
    "queue" TEXT NOT NULL,
    "jobName" TEXT NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'QUEUED',
    "progress" JSONB,
    "error" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "JobRun_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "JobRun_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "Paper"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "JobRun_paperId_idx" ON "JobRun"("paperId");
