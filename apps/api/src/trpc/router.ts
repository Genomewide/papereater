import { router } from './trpc.js';
import { authRouter } from './routers/auth.js';
import { projectsRouter } from './routers/projects.js';
import { papersRouter } from './routers/papers.js';
import { notesRouter } from './routers/notes.js';
import { assistantRouter } from './routers/assistant.js';
import { reportsRouter } from './routers/reports.js';

export const appRouter = router({
  auth: authRouter,
  projects: projectsRouter,
  papers: papersRouter,
  notes: notesRouter,
  assistant: assistantRouter,
  reports: reportsRouter,
});

export type AppRouter = typeof appRouter;
