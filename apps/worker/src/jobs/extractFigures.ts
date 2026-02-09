import { Job } from 'bullmq';
import { prisma } from '../lib/prisma.js';

// Best-effort figure extraction from parsed text
// Looks for figure references and captions in the paper text
const FIGURE_PATTERNS = [
  /(?:Figure|Fig\.?)\s*(\d+[A-Za-z]?)[\s.:]+([^\n]{10,200})/gi,
  /(?:Figure|Fig\.?)\s*(\d+[A-Za-z]?)\s*[-–—]\s*([^\n]{10,200})/gi,
  /(?:Figure|Fig\.?)\s*(S?\d+[A-Za-z]?)[\s.:]+([^\n]{10,200})/gi,
];

export async function extractFigures(job: Job) {
  const { paperId } = job.data;

  const jobRun = await prisma.jobRun.create({
    data: { paperId, queue: 'ingestion', jobName: 'paper.extract_figures', status: 'RUNNING' },
  });

  try {
    await prisma.paper.update({
      where: { id: paperId },
      data: { status: 'FIGURES' },
    });

    const sections = await prisma.paperSection.findMany({
      where: { paperId },
    });

    const fullText = sections.map(s => s.text).join('\n\n');
    const figureMap = new Map<string, string>();

    for (const pattern of FIGURE_PATTERNS) {
      let match;
      const regex = new RegExp(pattern.source, pattern.flags);
      while ((match = regex.exec(fullText)) !== null) {
        const label = `Figure ${match[1]}`;
        const caption = match[2].trim();
        if (!figureMap.has(label) || caption.length > (figureMap.get(label)?.length || 0)) {
          figureMap.set(label, caption);
        }
      }
    }

    // Delete existing figures for this paper
    await prisma.figure.deleteMany({ where: { paperId } });

    const figures = Array.from(figureMap.entries());
    for (const [label, caption] of figures) {
      await prisma.figure.create({
        data: {
          paperId,
          figureLabel: label,
          captionText: caption,
        },
      });
    }

    // If no figures found, that's ok - still mark as complete
    await prisma.jobRun.update({
      where: { id: jobRun.id },
      data: { status: 'COMPLETED', progress: { figuresFound: figures.length } },
    });

    return { paperId, nextStep: 'embeddings', figuresFound: figures.length };
  } catch (error: any) {
    await prisma.jobRun.update({
      where: { id: jobRun.id },
      data: { status: 'FAILED', error: { message: error.message } },
    });
    throw error;
  }
}
