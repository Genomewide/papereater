Below are the **three requested documents**, written as if they would live in your repo under `/docs` (or directly used as source files). They are **implementation‑ready**, opinionated, and aligned with the UX and architecture we discussed.

---

# Document 1 — `schema.prisma`

**Purpose:** System of record for projects, papers, ingestion, LLM artifacts, notes, and provenance.

> Notes
> • Designed for Postgres
> • Uses `pgvector` for embeddings (via `Unsupported("vector(1536)")`)
> • All LLM outputs and notes preserve provenance

```prisma
// prisma/schema.prisma
// Enable pgvector in a migration:
//   CREATE EXTENSION IF NOT EXISTS vector;

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum ProjectRole { OWNER EDITOR VIEWER }

enum PaperSourceType { UPLOAD PMC URL }

enum PaperStatus {
  NEW FETCHING QUICK_PARSE STRUCTURE_PARSE FIGURES EMBEDDINGS READY ERROR
}

enum PaperFileKind {
  MAIN_PDF SUPPLEMENT EXTRACTED_XML IMAGE TABLE OTHER
}

enum SectionType {
  ABSTRACT INTRODUCTION METHODS RESULTS DISCUSSION CONCLUSION REFERENCES OTHER
}

enum AssistantMode {
  HIGH_LEVEL FIGURE_REVIEW CONCEPT_BUILDER REPORT_BUILDER
}

enum MessageRole { SYSTEM USER ASSISTANT }

enum ArtifactType {
  PAPER_SUMMARY FIGURE_WALKTHROUGH CONCEPT_CARD PROJECT_SUMMARY REPORT_DRAFT
}

enum NoteSourceType { SECTION FIGURE ASSISTANT_MESSAGE CHUNK }

enum ChunkSourceKind { SECTION FIGURE_CAPTION TABLE SUPPLEMENT OTHER }

enum EntityType { GENE PROTEIN METHOD DISEASE COMPOUND OTHER }

enum RelationType {
  INTERACTS_WITH REGULATES ASSOCIATED_WITH NOT_RELATED UNKNOWN
}

enum JobStatus { QUEUED RUNNING COMPLETED FAILED }

model User {
  id        String   @id @default(cuid())
  email     String   @unique
  passwordHash String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  ownedProjects Project[] @relation("OwnedProjects")
  memberships   ProjectMember[]
  notes         Note[]
  artifacts     Artifact[]
}

model Project {
  id          String   @id @default(cuid())
  ownerId     String
  name        String
  description String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  owner     User @relation("OwnedProjects", fields: [ownerId], references: [id])
  members   ProjectMember[]
  papers    Paper[]
  notes     Note[]
  artifacts Artifact[]
}

model ProjectMember {
  id        String @id @default(cuid())
  projectId String
  userId    String
  role      ProjectRole

  project Project @relation(fields: [projectId], references: [id])
  user    User    @relation(fields: [userId], references: [id])

  @@unique([projectId, userId])
}

model Paper {
  id          String   @id @default(cuid())
  projectId   String
  title       String?
  doi         String?
  pmid        String?
  pmcid       String?
  sourceType  PaperSourceType
  status      PaperStatus @default(NEW)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  project  Project @relation(fields: [projectId], references: [id])
  files    PaperFile[]
  sections PaperSection[]
  figures  Figure[]
  chunks   Chunk[]
  entities Entity[]
  artifacts Artifact[]
  jobs     JobRun[]

  @@unique([projectId, doi])
  @@unique([projectId, pmcid])
}

model PaperFile {
  id         String @id @default(cuid())
  paperId    String
  kind       PaperFileKind
  storageKey String
  filename   String
  mimeType   String
  size       Int
  checksum   String?

  paper Paper @relation(fields: [paperId], references: [id])
}

model PaperSection {
  id          String @id @default(cuid())
  paperId     String
  sectionType SectionType
  heading     String?
  orderIndex  Int
  text        String
  pageStart   Int?
  pageEnd     Int?

  paper Paper @relation(fields: [paperId], references: [id])
}

model Figure {
  id          String @id @default(cuid())
  paperId     String
  figureLabel String
  captionText String?
  imageKey    String?
  pageNumber  Int?

  paper Paper @relation(fields: [paperId], references: [id])
}

model Chunk {
  id         String @id @default(cuid())
  paperId    String
  sectionId  String?
  figureId   String?
  sourceKind ChunkSourceKind
  text       String
  embedding  Unsupported("vector(1536)")?
  metadata   Json?

  paper Paper @relation(fields: [paperId], references: [id])
}

model Entity {
  id            String @id @default(cuid())
  paperId       String
  entityType    EntityType
  canonicalName String
  evidence      Json?

  paper Paper @relation(fields: [paperId], references: [id])

  @@unique([paperId, entityType, canonicalName])
}

model Note {
  id        String @id @default(cuid())
  projectId String
  paperId   String?
  userId    String
  title     String?
  content   Json

  project Project @relation(fields: [projectId], references: [id])
  paper   Paper?  @relation(fields: [paperId], references: [id])
  user    User    @relation(fields: [userId], references: [id])
  sources NoteSource[]
}

model NoteSource {
  id        String @id @default(cuid())
  noteId    String
  sourceType NoteSourceType
  refId     String?
  span      Json?

  note Note @relation(fields: [noteId], references: [id])
}

model Artifact {
  id        String @id @default(cuid())
  projectId String
  paperId   String?
  userId    String
  type      ArtifactType
  title     String
  content   String
  sources   Json?
  version   Int

  project Project @relation(fields: [projectId], references: [id])
  paper   Paper?  @relation(fields: [paperId], references: [id])
  user    User    @relation(fields: [userId], references: [id])
}

model JobRun {
  id        String @id @default(cuid())
  paperId   String
  queue     String
  jobName   String
  status    JobStatus
  progress  Json?
  error     Json?

  paper Paper @relation(fields: [paperId], references: [id])
}
```

---

# Document 2 — tRPC Router Layout (with Streaming)

**Purpose:** Typed API surface with fast iteration, strong UX guarantees, and LLM streaming.

## Key Design Choice

**Streaming is handled via tRPC subscriptions + Redis Pub/Sub**
This scales across instances and preserves end‑to‑end type safety.

---

## Router Structure

```
apps/api/src/trpc/
  context.ts
  trpc.ts
  router.ts
  routers/
    projects.ts
    papers.ts
    notes.ts
    assistant.ts
```

---

## `trpc.ts`

```ts
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { Context } from "./context";

const t = initTRPC.context<Context>().create({
  transformer: superjson,
});

export const router = t.router;
export const publicProcedure = t.procedure;

export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED" });
  return next({ ctx });
});
```

---

## Streaming Assistant Router

### Stream Event Schema (shared)

```ts
import { z } from "zod";

export const AssistantStreamEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("token"), value: z.string() }),
  z.object({ type: z.literal("citation"), value: z.any() }),
  z.object({ type: z.literal("done") }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);
```

---

### `assistant.ts`

```ts
import { observable } from "@trpc/server/observable";
import { z } from "zod";
import { router, protectedProcedure } from "../trpc";

export const assistantRouter = router({
  sendMessage: protectedProcedure
    .input(z.object({
      sessionId: z.string(),
      content: z.string(),
    }))
    .mutation(async ({ ctx, input }) => {
      const msg = await ctx.prisma.assistantMessage.create({
        data: {
          sessionId: input.sessionId,
          role: "USER",
          content: input.content,
        },
      });

      const runId = `run_${msg.id}`;
      await ctx.redis.publish(
        "assistant:enqueue",
        JSON.stringify({ runId, sessionId: input.sessionId })
      );

      return { runId };
    }),

  stream: protectedProcedure
    .input(z.object({ runId: z.string() }))
    .subscription(({ ctx, input }) =>
      observable((emit) => {
        const channel = `assistant:${input.runId}`;

        const handler = (raw: string) => {
          emit.next(JSON.parse(raw));
        };

        ctx.redis.subscribe(channel, handler);

        return () => ctx.redis.unsubscribe(channel, handler);
      })
    ),
});
```

---

## Client Usage (WebSocket)

```ts
const wsClient = createWSClient({ url: "ws://localhost:3001/trpc" });

const trpc = createTRPCProxyClient<AppRouter>({
  links: [wsLink({ client: wsClient })],
});

trpc.assistant.stream.subscribe(
  { runId },
  { onData: (event) => console.log(event) }
);
```

---

# Document 3 — Document Ingestion Job Spec

**Purpose:** Reliable, resumable, progressive paper digestion pipeline.

---

## Queues

| Queue        | Responsibility                   |
| ------------ | -------------------------------- |
| `ingestion`  | PDF / PMC fetching and parsing   |
| `embeddings` | Chunking + vectorization         |
| `artifacts`  | LLM summaries, figures, concepts |
| `exports`    | Report generation                |

---

## Paper Lifecycle

```
NEW
 → FETCHING
 → QUICK_PARSE
 → STRUCTURE_PARSE
 → FIGURES
 → EMBEDDINGS
 → READY
```

---

## Core Jobs

### 1. `paper.fetch`

**Input**

```json
{ "paperId": "...", "source": "PMC", "pmcid": "PMC123456" }
```

**Output**

* Main PDF or XML saved
* `PaperFile(MAIN_PDF | EXTRACTED_XML)`
* Status → `FETCHING`

---

### 2. `paper.quick_parse`

**Goal:** Usable text in seconds

**Actions**

* Fast text extraction
* Store as `PaperSection(OTHER)`
* Status → `QUICK_PARSE`

---

### 3. `paper.structure_parse`

**Goal:** Analyst‑grade structure

**Actions**

* Section detection
* Caption extraction
* References mapped
* Status → `STRUCTURE_PARSE`

---

### 4. `paper.extract_figures`

**Actions**

* Extract figure images
* Save captions + page refs
* Create `Figure` rows
* Status → `FIGURES`

---

### 5. `paper.chunk_and_embed`

**Actions**

* Chunk by section + caption
* Embed with LLM provider
* Store vectors
* Status → `EMBEDDINGS`

---

### 6. `artifact.generate`

Triggered jobs:

* `artifact.paper_summary`
* `artifact.figure_walkthrough`
* `artifact.entity_index`

Each produces **editable artifacts**, not chat logs.

---

## Idempotency Rules

* Every job checks for existing outputs
* Jobs are safe to retry
* Partial success is persisted
* Failures record `JobRun.error`

---

## Storage Layout (S3/R2)

```
projects/{projectId}/papers/{paperId}/
  original/
  extracted/
    figures/
    tables/
  artifacts/
```

---

## Why This Pipeline Works for Analysts

* **Fast first read**
* **Progressive enrichment**
* **Every insight is traceable**
* **Artifacts persist and evolve**

---

If you want, next I can:

* Generate a **reference React UI layout** for the reading workspace
* Provide **prompt templates** for each assistant mode
* Or design the **entity‑driven concept builder state machine**

Just tell me which layer you want to tackle next.
