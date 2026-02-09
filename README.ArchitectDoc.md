Below is a concrete, buildable architecture plan for a **React + TypeScript** front end and a **Node.js + TypeScript** backend that's optimized for "research analyst workflow": users focusing deeply on *1–a few papers at a time*, rapidly extracting meaning, capturing notes, and synthesizing project-level summaries and reports.

---

## 1) Product principles that drive the architecture

These are not "nice to have"; they directly shape how you structure data, pipelines, and UI:

1. **Everything should be referenceable**

   * Every LLM output should link back to *where it came from* (section, paragraph, figure caption, page number, supplemental file).
   * Notes should retain provenance (paper → source spans → assistant response → note).

2. **Low-latency interaction beats "perfect extraction"**

   * You want a "fast first parse" (usable within seconds) plus "progressive enrichment" (figures, tables, structured sections, embeddings, entity lists).

3. **Paper is the center of the UI**

   * Users are not "chatting with an LLM"; they are *reading a paper* with an assistant.
   * The UI layout should keep the paper content visible while the assistant and notes remain "one click away."

4. **Artifacts are first-class**

   * Summaries, figure walkthroughs, concept cards, and report drafts are not ephemeral chat messages—they are stored artifacts that can be re-opened, edited, and reused.

---

## 2) High-level system architecture

### Core services (Node-first, but with optional extraction helpers)

You can do everything in Node, but scientific PDF parsing is where you'll benefit from specialized tooling. The clean architecture is:

* **Web App** (React TS)
* **API Server** (Node TS)
* **Worker / Ingestion Pipeline** (Node TS; runs background jobs)
* **Document Processing Toolchain** (containerized utilities; called by the worker)
* **Storage + DB + Queue**

### Suggested components diagram (logical)

```
[React Web App]
   | tRPC/REST (streaming + json)
   v
[Node API Server] -----> [Auth Provider/OAuth]
   |                         |
   | enqueues jobs           |
   v                         v
[Queue (Redis/BullMQ)]   [Email/ORCID optional]
   |
   v
[Node Worker: ingestion + LLM artifacts]
   |        |        |
   |        |        +--> [LLM Provider(s) + Embeddings]
   |        |
   |        +--> [Doc Processing Containers]
   |                 - structured text parsing
   |                 - figure extraction
   |                 - table extraction (optional)
   |
   +--> [Object Storage (S3/R2/MinIO)]
   |
   +--> [Postgres + pgvector]
```

---

## 3) Tech stack choices (optimized for hot reload + developer speed)

### Monorepo (strongly recommended)

Use a monorepo so UI types, API types, and validation schemas stay aligned.

* **pnpm workspaces** (fast install, good DX)
* **Turborepo** (fast incremental builds and caching)
* (Alternative: Nx, but Turbo is simpler to start)

### Front end

* **React + TypeScript**
* **Vite** (fast HMR; "hot start" is excellent)
* **TanStack Router** (or React Router; TanStack Router pairs nicely with TanStack Query)
* **TanStack Query** for caching + background refresh + optimistic updates
* **Zustand** for local UI state (panels, selection, reading position)
* **TipTap** (or Slate) for rich notes editing
* **PDF.js** based viewer (via `react-pdf` or your own wrapper)
* **Virtualized lists** (paper outline, figure list) via `react-virtual`

### Backend

* **Node.js + TypeScript**
* **Fastify** (high perf, great plugin ecosystem)
* **tRPC** (end-to-end type safety with React; fantastic for velocity)

  * Alternative: REST + OpenAPI + codegen, but tRPC is faster to iterate.

### Database + storage

* **Postgres** as the system of record
* **pgvector** for embeddings and semantic search (keeps infra minimal)
* **S3-compatible object storage** (AWS S3, Cloudflare R2, or MinIO locally)
* **Redis** for queue + caching

### Background jobs

* **BullMQ** on Redis for ingestion + LLM generation pipelines

### Hot reload / "hot start" setup

* Web: Vite HMR
* API + Worker: **`tsx watch`** (very fast reloads)
* Turbo: `turbo dev` to run web/api/worker concurrently with caching

---

## 4) Repository layout (concrete)

```
repo/
  apps/
    web/                 # React + Vite
    api/                 # Fastify + tRPC
    worker/              # BullMQ worker (ingestion + LLM artifacts)
  packages/
    shared/              # zod schemas + shared types + constants
    ui/                  # component library (optional but helpful)
    prompts/             # prompt templates + prompt builders (versioned)
    doc-processing/      # wrappers for calling containers/CLIs
  infra/
    docker-compose.yml   # postgres, redis, minio, grobid/pdftools
  turbo.json
  pnpm-workspace.yaml
```

**Key idea:** `packages/shared` defines Zod schemas that become your "source of truth" for:

* API request/response shapes
* DB-safe types
* UI forms validation
* LLM artifact schemas (structured outputs)

---

## 5) Data model (Postgres) designed for UX + traceability

### Core tables (MVP)

**users**

* id, email, hashed_password (or external auth id), created_at

**projects**

* id, owner_user_id, name, description, created_at, updated_at

**project_members** (if collaboration later)

* project_id, user_id, role

**papers**

* id, project_id, title, doi, pmid, pmcid, source_type (`upload|pmc|url`), status
* status fields: `uploaded → parsing → ready → error`
* created_at, updated_at

**paper_files**

* id, paper_id, kind (`main_pdf|supplement|extracted_xml|image_zip`…)
* storage_key, filename, mime_type, size, checksum, created_at

**paper_sections**

* id, paper_id, section_type (`abstract|intro|methods|results|discussion|refs|other`)
* heading, order_index, text
* page_start, page_end (optional)
* char_start/char_end (optional for precise anchoring)

**figures**

* id, paper_id, figure_label (`Figure 1`, `Fig. S2`)
* caption_text
* image_storage_key
* page_number, bbox_json (optional)
* created_at

**notes**

* id, project_id, user_id
* paper_id NULLABLE (project-level notes)
* title, content_richtext_json, created_at, updated_at

**note_sources**

* note_id
* source_type (`section|figure|assistant_message|chunk`)
* source_id
* quote_span_json (optional: offsets)

**assistant_sessions**

* id, project_id, user_id, paper_id NULLABLE
* mode (`high_level|figure_review|concept_builder|report_builder`)
* created_at, updated_at

**assistant_messages**

* id, session_id, role (`user|assistant|system`)
* content_text
* citations_json (links to sections/figures/chunks)
* created_at

**artifacts**

* id, project_id, user_id, paper_id NULLABLE
* type (`paper_summary|figure_walkthrough|concept_card|project_summary|report_draft`)
* title
* content_markdown (or richtext json)
* sources_json (provenance)
* version, created_at, updated_at

### Retrieval/semantic tables

**chunks**

* id, paper_id, section_id NULLABLE, figure_id NULLABLE
* text
* embedding VECTOR
* metadata_json (page, offsets, etc.)

**entities** (optional early, great for concept builder)

* id, paper_id
* entity_type (`gene|protein|method|disease|compound|other`)
* canonical_name, synonyms_json
* evidence_json (where found)

**entity_relations** (optional)

* paper_id, entity_a_id, entity_b_id, relation_type, evidence_json

This schema supports:

* "Save to notes" with citations
* Per-paper artifacts (summary modes)
* Project synthesis artifacts (project summary, report drafts)
* Concept builder driven by extracted entities

---

## 6) Document ingestion pipeline (PDF + PMC + supplemental)

### Goals

* Get usable text fast
* Preserve structure (sections, captions)
* Extract figures as images
* Support multiple files (supplementals)
* Provide progressive enrichment

### Ingestion states

`NEW → FETCHING → QUICK_PARSE → STRUCTURE_PARSE → FIGURES → EMBEDDINGS → READY`
(and `ERROR` with failure reason)

### Pipeline steps

#### A) Paper acquisition

1. **Upload**

   * Client uploads PDF(s) directly to object storage via signed URL (best UX, avoids API bottleneck).
   * API receives metadata + storage keys and creates `paper` + `paper_files`.

2. **PMC acquisition (PMCID or PMC link)**

   * Worker fetches structured full text (prefer **JATS XML** if available; it's ideal for sectioning + figure refs).
   * Downloads:

     * primary full text (XML/HTML)
     * figure images (if available)
     * supplemental files linked from PMC record

3. **Supplemental ingestion**

   * Support PDF/CSV/XLSX/ZIP
   * Store original files
   * If CSV/XLSX: parse into previews (first N rows/columns) for UI and retrieval
   * If PDF: run the same parse pipeline, but tag as `supplement`

#### B) Quick parse (fast first view)

Within seconds:

* Extract plain text using a fast extractor (even if messy)
* Extract title/abstract heuristically
* Populate a minimal "Reading View" so the user can start

#### C) Structured parse (scientific-optimized)

Use a containerized parser that returns a structured representation (sections, captions). This is where you address:

* **two-column text**
* heading detection
* references
* figure captions

You store results in:

* `paper_sections`
* `figures` (captions + references)
* `paper_files` for extracted XML/TEI if you keep it

#### D) Figure extraction

Best UX is figure thumbnails + click-to-expand:

* Use a dedicated figure extraction step
* Output:

  * figure image files (PNG)
  * caption text
  * page number / bounding boxes if available

Store:

* `figures.image_storage_key`
* link to caption + page

#### E) Embeddings and chunking

* Chunk per section (plus special handling for captions and tables)
* Store embeddings in `chunks` (pgvector)
* Enables:

  * "Ask about Gene A" grounded in the paper
  * "Find evidence for claim X"
  * "Compare papers in a project" later

#### F) LLM artifact pre-generation (optional but great UX)

Once READY (or earlier progressively):

* Generate:

  * High-level summary artifact
  * Figure walkthrough artifact (even if partial)
  * Entity list artifact (genes/proteins/methods)
* Users see a "Prepared insights" tab when they open the paper.

---

## 7) Handling the hard PDF cases (your list, addressed)

### Two-column text

**Approach:** avoid naive "extract text and hope" as the main pipeline. Two-column requires layout-aware parsing.

Architecture decision:

* The worker runs a **layout-aware parser** and stores structured sections.
* The UI displays sections from `paper_sections` rather than raw PDF text extraction.

Still, you should keep the PDF viewer for authenticity and page reference.

### Images extraction and "cut out from PDF"

Two strategies:

1. **Automated extraction** (default)

   * Extract figures via pipeline → store as images.
2. **User-assisted cropping** (fallback)

   * In UI, user draws a crop box on the PDF page
   * Backend stores cropped image as a new `figure` or `paper_asset`
   * This handles cases where automated figure detection fails.

### Multiple files per paper (supplemental)

Model supplementals explicitly:

* Each supplemental is a `paper_file`
* For each supplemental:

  * determine type
  * parse into searchable chunks if possible
  * display in "Supplementals" tab with preview

### PMC scraping + saving images + supplementals

Treat PMC as a *separate ingestion adapter*:

* `PMCID → fetch XML/HTML → extract sections → extract figure list → download figures → find supplemental links`
* Store everything as files + structured DB rows, same as PDF ingestion.
* Result: the rest of the app doesn't care whether the source was "upload" or "PMC".

---

## 8) LLM orchestration architecture (prompt strategies as product features)

You will have multiple "interaction modes." Architect them as **tools + artifact generators**, not just prompt strings.

### Create a "Prompt/Mode Registry" (server-side)

A versioned registry that defines:

* Mode name
* Input requirements (paper only vs paper+project)
* Retrieval strategy (which chunks, which sections)
* Output schema (structured JSON or markdown sections)
* Post-processing (citations, note-snippet creation)

Example modes:

1. **High-level summary**

   * Inputs: abstract + discussion + conclusion + key results
   * Output schema:

     * 5-bullet core takeaways
     * "Claim → Evidence" pairs with citations
     * Limitations
     * What to read next (sections/figures)

2. **Figure-by-figure walkthrough**

   * Inputs: captions + referenced paragraphs + (optional) figure image to a vision-capable model
   * Output:

     * Figure summary
     * What the figure supports
     * Caveats / what the figure does *not* show

3. **Concept builder**

   * Inputs: entity mentions + relevant chunks
   * Interaction:

     * Start with Gene A "card"
     * Add Gene B and generate a "relationship delta"
     * Keep a persistent "story state" in the session

### Implementation detail (important)

* Store every LLM output as:

  * `assistant_message` (chat continuity)
  * and optionally as an `artifact` (reusable/editable deliverable)
* Attach citations in machine-readable form (`citations_json`) so the UI can highlight sources.

### Streaming

Use streaming responses (SSE or WebSocket):

* UX: user sees answer being built
* "Save to notes" can be enabled only once the message finalizes

---

## 9) Frontend UI architecture (UX-first for deep work)

### Primary workspace layout (recommended)

A three-pane layout that mirrors analyst workflow:

* **Left sidebar:** Project → paper list, filters, status (Ready/Parsing)
* **Center:** Reading view (structured sections + PDF page viewer toggle)
* **Right:** Assistant + Notes (tabbed or split)

#### Center pane: "Reading View"

* Section outline (click jumps)
* Abstract / Results / Discussion quick tabs
* Inline figure callouts (thumbnail + caption)
* Citation highlights that jump to source

#### Right pane: "Assistant"

* Mode selector (High-level / Figures / Concept Builder / Report Builder)
* Context chips (what the assistant is using: Abstract, Discussion, Fig 2, Supplement S1)
* Output with citations and "Save snippet to notes" buttons

#### Right pane: "Notes"

* Project notes + paper notes (toggle)
* Drag/drop or one-click add from assistant outputs
* Tags and backlinks (a note shows which paper sections it references)

### Key UX flows

1. **Open paper → instant usability**

   * Show quick parse text immediately
   * Show parsing progress unobtrusively
   * Upgrade the view when structured parse finishes

2. **Figure-first navigation**

   * A "Figures" strip or tab with thumbnails
   * Clicking a figure opens:

     * image
     * caption
     * "Where discussed" links (paragraphs in Results/Discussion)

3. **Concept builder as progressive story**

   * Start with a search/select (Gene A)
   * Show "Concept Card"
   * Add another entity → show relationship analysis
   * Maintain a session "story state" visible in UI (like breadcrumbs)

4. **Report builder**

   * "Template editor" (sections list, reorderable)
   * For each section: guidance prompt + linked sources + generated draft
   * Export as Markdown/Docx/PDF

---

## 10) API design (tRPC-first, still deployable anywhere)

### Why tRPC here

* You want extremely fast iteration and shared types.
* You'll have many small, UX-driven endpoints (save snippet, link citation, pin figure, update artifact title, etc.)
* tRPC reduces friction and keeps your client/server in sync.

### Example procedure groups

**auth**

* `register`, `login`, `logout`, `me`

**projects**

* `list`, `create`, `update`, `delete`
* `addPaper`, `removePaper`
* `getProjectSummary`, `updateProjectSummary`

**papers**

* `createUploadUrl`
* `createPaperFromUpload`
* `createPaperFromPMCID`
* `getPaper`
* `getPaperSections`
* `getFigures`
* `getSupplementals`
* `searchWithinPaper` (keyword + semantic)

**notes**

* `listNotes`
* `createNote`
* `updateNote`
* `addSourcesToNote`
* `createNoteFromAssistantMessage`

**assistant**

* `startSession`
* `sendMessage` (streaming)
* `generateArtifact` (summary, figure walkthrough, concept card)
* `regenerateArtifactVersion`

**reports**

* `createTemplate`
* `updateTemplate`
* `generateReportDraft`
* `exportReport`

---

## 11) Worker architecture (BullMQ) for ingestion + LLM work

### Queue separation

Use multiple queues to keep UX responsive:

* `ingestion` (download/parse/extract)
* `embeddings` (chunk + embed)
* `artifacts` (summaries, figure walkthroughs)
* `exports` (PDF/docx generation)

### Job idempotency

Papers and supplementals will be retried; ensure:

* each step writes a "step completed" record
* jobs can resume without duplicating outputs
* store checksums for files

### Progress updates to UI

* Worker emits progress events (`paper.status`, step percent) stored in DB
* Web app polls or subscribes via WebSocket/SSE
* UI shows:

  * "Parsing figures…"
  * "Extracting supplementals…"
  * "Ready"

---

## 12) Development workflow for "hot start" + fast reload

### Local infrastructure

Use `docker-compose` for:

* Postgres + pgvector
* Redis
* MinIO (S3-compatible storage)
* Document parsers (containers)

### Commands (typical)

* `pnpm dev` → turbo runs:

  * `apps/web:dev` (Vite HMR)
  * `apps/api:dev` (`tsx watch src/index.ts`)
  * `apps/worker:dev` (`tsx watch src/worker.ts`)

### Type sharing

* Put Zod schemas in `packages/shared`
* Both web and api import them
* DB models via Prisma (generate types) or Drizzle

### Fast builds

* `tsup` for building shared packages quickly
* Turbo caches builds/tests

---

## 13) Deployment (scales with your needs)

### Minimal production deployment

* 1 API server
* 1 worker (can scale horizontally later)
* Postgres (managed)
* Redis (managed)
* S3/R2

### Scaling points

* Increase workers for ingestion/artifact generation
* Add separate "LLM worker" queue if LLM workloads dominate
* If vector search grows: keep pgvector until it becomes painful; then swap to a dedicated vector DB

### Observability (don't skip)

* Structured logs (pino on Fastify)
* Error tracking (Sentry)
* Job monitoring UI for BullMQ
* Cost tracking per user/project for LLM calls

---

## 14) Suggested MVP build sequence (to keep scope realistic)

1. **Auth + Projects + Paper upload**
2. **Quick parse + reading view + notes**
3. **Structured parse + sections**
4. **Figure extraction + figure tab**
5. **High-level summary mode with citations + save to notes**
6. **Figure walkthrough mode**
7. **Concept builder mode (start simple: retrieval-based)**
8. **Project summary + report builder + exports**
9. **PMC ingestion adapter + supplemental discovery**

---

## 15) One concrete "gold standard" user journey (what your architecture supports)

1. User opens Project "Kinase inhibitors"
2. Adds a paper via upload or PMCID
3. Within seconds: can read quick text + see PDF
4. Within a minute: sections and figures appear
5. Clicks "High-level summary" → gets claim/evidence bullets with citations
6. Saves two bullets to notes, adds personal annotation
7. Opens Figures tab → runs figure walkthrough, saves "Fig 3 interpretation"
8. Uses Concept Builder: "Gene A" → add "Gene B" → relationship view
9. At project level: generates a report template and drafts a literature summary

---

If you want, I can also provide:

* a **sample Prisma schema** matching the tables above,
* an example **tRPC router layout** (with streaming),
* and a **document ingestion job spec** (step-by-step job payloads and outputs),
  all aligned to this architecture.
