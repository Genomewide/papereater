import { Job } from 'bullmq';
import { prisma } from '../lib/prisma.js';

const CHUNK_SIZE = 800;
const CHUNK_OVERLAP = 100;

function chunkText(text: string, size = CHUNK_SIZE, overlap = CHUNK_OVERLAP): string[] {
  const chunks: string[] = [];
  const sentences = text.split(/(?<=[.!?])\s+/);
  let current = '';

  for (const sentence of sentences) {
    if (current.length + sentence.length > size && current.length > 0) {
      chunks.push(current.trim());
      // Keep overlap
      const words = current.split(' ');
      const overlapWords = words.slice(-Math.floor(overlap / 5));
      current = overlapWords.join(' ') + ' ' + sentence;
    } else {
      current += (current ? ' ' : '') + sentence;
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
}

export async function chunkAndEmbed(job: Job) {
  const { paperId } = job.data;

  const jobRun = await prisma.jobRun.create({
    data: { paperId, queue: 'embeddings', jobName: 'paper.chunk_and_embed', status: 'RUNNING' },
  });

  try {
    await prisma.paper.update({
      where: { id: paperId },
      data: { status: 'EMBEDDINGS' },
    });

    const sections = await prisma.paperSection.findMany({
      where: { paperId },
      orderBy: { orderIndex: 'asc' },
    });

    const figures = await prisma.figure.findMany({
      where: { paperId },
    });

    // Delete existing chunks
    await prisma.chunk.deleteMany({ where: { paperId } });

    let totalChunks = 0;

    // Chunk sections
    for (const section of sections) {
      const chunks = chunkText(section.text);
      for (const chunkText of chunks) {
        if (chunkText.length < 20) continue;

        await prisma.chunk.create({
          data: {
            paperId,
            sectionId: section.id,
            sourceKind: 'SECTION',
            text: chunkText,
            metadata: {
              sectionType: section.sectionType,
              heading: section.heading,
            },
          },
        });
        totalChunks++;
      }
    }

    // Chunk figure captions
    for (const figure of figures) {
      if (figure.captionText && figure.captionText.length > 10) {
        await prisma.chunk.create({
          data: {
            paperId,
            figureId: figure.id,
            sourceKind: 'FIGURE_CAPTION',
            text: `${figure.figureLabel}: ${figure.captionText}`,
            metadata: {
              figureLabel: figure.figureLabel,
            },
          },
        });
        totalChunks++;
      }
    }

    // Extract entities (best-effort)
    await extractEntities(paperId, sections);

    // Mark as READY
    await prisma.paper.update({
      where: { id: paperId },
      data: { status: 'READY' },
    });

    await prisma.jobRun.update({
      where: { id: jobRun.id },
      data: { status: 'COMPLETED', progress: { totalChunks } },
    });

    return { paperId, totalChunks };
  } catch (error: any) {
    await prisma.jobRun.update({
      where: { id: jobRun.id },
      data: { status: 'FAILED', error: { message: error.message } },
    });
    throw error;
  }
}

async function extractEntities(paperId: string, sections: any[]) {
  const fullText = sections.map(s => s.text).join(' ');

  // Simple gene/protein pattern detection
  const genePatterns = [
    /\b([A-Z][A-Z0-9]{1,8}(?:-[A-Z0-9]+)?)\b/g, // BRCA1, TP53, HER2, etc.
  ];

  const potentialGenes = new Set<string>();
  for (const pattern of genePatterns) {
    let match;
    while ((match = pattern.exec(fullText)) !== null) {
      const candidate = match[1];
      // Filter common words and abbreviations
      if (candidate.length >= 2 && candidate.length <= 10 &&
          !['THE', 'AND', 'FOR', 'BUT', 'NOT', 'WITH', 'THIS', 'THAT', 'FROM',
            'ARE', 'WAS', 'WERE', 'HAS', 'HAD', 'HAVE', 'BEEN', 'WILL',
            'PDF', 'RNA', 'DNA', 'PCR', 'WHO', 'USA', 'NIH', 'IRB',
            'ALL', 'PMC', 'DOI', 'BMI', 'HIV', 'SEM', 'AUC'].includes(candidate)) {
        // Check it appears multiple times (likely a real entity)
        const count = (fullText.match(new RegExp(`\\b${candidate}\\b`, 'g')) || []).length;
        if (count >= 3) {
          potentialGenes.add(candidate);
        }
      }
    }
  }

  // Store top entities (limit to 20)
  const entities = Array.from(potentialGenes).slice(0, 20);
  for (const name of entities) {
    try {
      await prisma.entity.create({
        data: {
          paperId,
          entityType: 'GENE',
          canonicalName: name,
          evidence: { mentionCount: (fullText.match(new RegExp(`\\b${name}\\b`, 'g')) || []).length },
        },
      });
    } catch {
      // Ignore duplicates
    }
  }
}
