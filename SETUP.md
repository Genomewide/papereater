# Paper Eater — Setup Guide

Step-by-step instructions to clone, configure, and run this project from scratch. Written to be unambiguous for both humans and AI assistants.

## Prerequisites

Verify each of these before proceeding:

```bash
node --version    # Must be >= 20.0.0
pnpm --version    # Must be >= 9.0.0 (install: npm install -g pnpm)
docker --version  # Any recent version
docker compose version  # Must support "docker compose" (v2 syntax)
```

If `pnpm` is not installed: `npm install -g pnpm`

## Step 1: Clone the repository

```bash
git clone https://github.com/Genomewide/papereater.git
cd papereater
```

## Step 2: Create the `.env` file

Create a file called `.env` in the project root (`papereater/.env`) with this exact content:

```
# Database
DATABASE_URL="postgresql://papereater:papereater@localhost:5432/papereater?schema=public"

# Redis
REDIS_URL="redis://localhost:6379"

# MinIO / S3
S3_ENDPOINT="http://localhost:9000"
S3_ACCESS_KEY="minioadmin"
S3_SECRET_KEY="minioadmin"
S3_BUCKET="papereater"
S3_REGION="us-east-1"

# Auth
JWT_SECRET="papereater-dev-secret-change-in-production"
COOKIE_SECRET="papereater-cookie-secret-change-in-production"

# LLM (set to "mock" for dev without API keys)
LLM_PROVIDER="mock"
# OPENAI_API_KEY=""
# ANTHROPIC_API_KEY=""

# API
API_PORT=3001
API_URL="http://localhost:3001"

# Web
WEB_PORT=5173
VITE_API_URL="http://localhost:3001"
```

These defaults work out of the box with the Docker services. No changes needed for local development.

To use a real LLM instead of mock responses, change `LLM_PROVIDER="openai"` and set `OPENAI_API_KEY`.

## Step 3: Install dependencies

```bash
pnpm install
```

Expected: Completes with no errors. You may see peer dependency warnings — these are safe to ignore (`.npmrc` is configured for this).

## Step 4: Start infrastructure services

```bash
pnpm infra:up
```

This runs `docker compose -f infra/docker-compose.yml up -d` which starts:
- **PostgreSQL** (port 5432) with pgvector extension
- **Redis** (port 6379)
- **MinIO** (port 9000 for S3 API, port 9001 for web console)
- A one-shot container that creates the `papereater` S3 bucket

Verify services are running:

```bash
docker compose -f infra/docker-compose.yml ps
```

Expected: `postgres`, `redis`, and `minio` should show as running/healthy. The `createbucket` container will show as exited (0) — that is correct.

### Troubleshooting: Port conflicts

If any port is already in use, either stop the conflicting service or edit `infra/docker-compose.yml` to change the host port mapping (left side of the colon).

## Step 5: Generate Prisma client

```bash
pnpm db:generate
```

Expected output includes: `✔ Generated Prisma Client`

## Step 6: Run database migrations

```bash
pnpm db:migrate
```

When prompted for a migration name, type anything (e.g., `init`) or just press Enter. If the migration `0001_init` is already present, it will apply it automatically.

Expected: Creates all tables and enables the `vector` extension. Output includes `Your database is now in sync with your schema.`

### Troubleshooting: Migration fails with connection error

If you see `Can't reach database server at localhost:5432`, the Postgres container may not be ready yet. Wait a few seconds and retry. You can check with:

```bash
docker compose -f infra/docker-compose.yml logs postgres
```

## Step 7: Seed demo data

```bash
pnpm db:seed
```

Expected output:
```
Seeding database...
Created user: demo@papereater.dev
Created project: Kinase Inhibitor Research
Created paper: Novel EGFR Kinase Inhibitors: A Comprehensive Study of Resistance Mechanisms
Created 6 sections
Created 4 figures
Created chunks
Created 9 entities
Created artifact: High-Level Summary: EGFR Kinase Inhibitors
Created note: Key resistance mechanisms to follow up

--- Seed complete ---
Login credentials:
  Email: demo@papereater.dev
  Password: password123
```

## Step 8: Start the application

```bash
pnpm dev
```

This runs three services concurrently via Turborepo:
- **Web** (Vite dev server): http://localhost:5173
- **API** (Fastify + tRPC): http://localhost:3001
- **Worker** (BullMQ job processor): runs in background

Wait until you see output from all three services. The web server is ready when you see `Local: http://localhost:5173/`. The API is ready when you see `Server listening at http://0.0.0.0:3001`.

## Step 9: Verify it works

### 9a. Check the API health endpoint

```bash
curl http://localhost:3001/api/health
```

Expected: `{"status":"ok"}`

### 9b. Open the web app

Open http://localhost:5173 in a browser. You should see the Paper Eater login page.

### 9c. Log in with demo credentials

- Email: `demo@papereater.dev`
- Password: `password123`

After login you should see the Projects page with "Kinase Inhibitor Research".

### 9d. Run the test suite

```bash
pnpm test
```

Expected: 9 tests pass (6 in API, 3 in web).

## Demo Walkthrough (after setup)

1. **Log in** with `demo@papereater.dev` / `password123`
2. **Click "Kinase Inhibitor Research"** project — you'll see the seeded paper
3. **Click the paper** to open the 3-pane workspace:
   - Left: section outline and entity list
   - Center: paper sections (Abstract, Introduction, Methods, Results, Discussion, Conclusion)
   - Right: Assistant panel
4. **Use the Assistant**:
   - The mode selector defaults to "High-Level Summary"
   - Type "Generate a high-level summary" and press Enter (or click Send)
   - Watch the streamed response with section citations like [RESULTS], [DISCUSSION]
   - Click "Save to notes" on the response
5. **Try Concept Builder**:
   - Switch the mode dropdown to "Concept Builder"
   - Click "EGFR" from the entity chips, then click "Add"
   - See a concept card generated with citations
   - Type "MET" and click "Relate" — see a relationship analysis
6. **Check Notes**: Click the "Notes" tab to see saved notes with provenance
7. **Report Builder**: Navigate to Projects → Kinase Inhibitor Research → Reports
   - Default template sections are pre-filled
   - Click "Generate Report Draft" to see streamed output

## Stopping the application

- Press `Ctrl+C` in the terminal running `pnpm dev`
- Stop infrastructure: `pnpm infra:down`
- Stop and remove volumes (full reset): `docker compose -f infra/docker-compose.yml down -v`

## Full Reset (start over)

```bash
pnpm infra:down
docker compose -f infra/docker-compose.yml down -v  # removes all data
pnpm infra:up
pnpm db:migrate
pnpm db:seed
pnpm dev
```

## Project Structure Reference

```
papereater/
├── .env                          # Environment variables (not in git)
├── package.json                  # Root workspace scripts
├── pnpm-workspace.yaml           # Workspace package list
├── turbo.json                    # Turborepo task config
├── infra/
│   └── docker-compose.yml        # Postgres, Redis, MinIO
├── apps/
│   ├── api/                      # Fastify + tRPC API server
│   │   ├── prisma/
│   │   │   ├── schema.prisma     # Database schema (source of truth)
│   │   │   └── migrations/       # SQL migrations
│   │   └── src/
│   │       ├── index.ts          # Server entry point + SSE streaming
│   │       ├── seed.ts           # Demo data seeder
│   │       ├── env.ts            # Environment config
│   │       ├── lib/              # Prisma, Redis, Queue instances
│   │       ├── services/         # Auth, Storage, LLM providers
│   │       └── trpc/
│   │           ├── router.ts     # Root router (combines all routers)
│   │           ├── trpc.ts       # tRPC init + auth middleware
│   │           ├── context.ts    # Request context (user, prisma, redis)
│   │           └── routers/      # auth, projects, papers, notes, assistant, reports
│   ├── web/                      # React + Vite frontend
│   │   └── src/
│   │       ├── main.tsx          # App entry point
│   │       ├── App.tsx           # Routes
│   │       ├── lib/trpc.ts       # tRPC client setup
│   │       ├── stores/           # Zustand stores (auth, UI state)
│   │       ├── hooks/            # useStream (SSE hook)
│   │       ├── pages/            # Login, Signup, Projects, Project, Paper, Reports
│   │       └── components/       # assistant/, notes/, papers/, layout/
│   └── worker/                   # BullMQ background job processor
│       └── src/
│           ├── index.ts          # Worker entry (ingestion, embeddings, artifacts queues)
│           └── jobs/             # quickParse, structureParse, extractFigures, chunkAndEmbed, fetchPMC, generateArtifact
└── packages/
    ├── shared/                   # Zod schemas, TypeScript types, constants
    │   └── src/
    │       ├── schemas.ts        # All input validation schemas
    │       ├── types.ts          # Derived TypeScript types
    │       └── constants.ts      # Status labels, mode labels, limits
    └── prompts/                  # LLM prompt templates
        └── src/
            ├── templates.ts      # Prompt builders for each mode
            └── mode-registry.ts  # Mode config: inputs, retrieval, prompts, artifacts
```

## Key Technical Details

- **tRPC v10** requires **@tanstack/react-query v4** (not v5)
- **Streaming** uses SSE (`/api/stream/:runId`) backed by Redis pub/sub, not WebSockets
- **LLM mock mode** returns deterministic responses with realistic section citations — no API keys needed for development
- **PDF parsing** uses `pdf-parse` (Node library) for quick extraction; section detection is heuristic-based
- **The web app imports API types** across workspaces via `import type { AppRouter }` — the web `tsconfig.json` uses `strict: false` to allow this
- **BullMQ job chaining**: each pipeline step adds the next job to the queue on completion (using separate Queue instances, not `job.queue`)
- **Demo credentials**: `demo@papereater.dev` / `password123`
