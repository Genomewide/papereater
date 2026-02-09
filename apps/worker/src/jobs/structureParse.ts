import { Job } from 'bullmq';
import { prisma } from '../lib/prisma.js';

// Section heading patterns for scientific papers
const SECTION_PATTERNS: Array<{ type: string; patterns: RegExp[] }> = [
  { type: 'ABSTRACT', patterns: [/^abstract\b/i, /^summary\b/i] },
  { type: 'INTRODUCTION', patterns: [/^introduction\b/i, /^background\b/i, /^\d+\.?\s*introduction/i] },
  { type: 'METHODS', patterns: [/^methods?\b/i, /^materials?\s*(and|&)\s*methods?\b/i, /^experimental\b/i, /^\d+\.?\s*methods/i] },
  { type: 'RESULTS', patterns: [/^results?\b/i, /^\d+\.?\s*results/i] },
  { type: 'DISCUSSION', patterns: [/^discussion\b/i, /^\d+\.?\s*discussion/i] },
  { type: 'CONCLUSION', patterns: [/^conclusions?\b/i, /^concluding\b/i, /^\d+\.?\s*conclusions?/i] },
  { type: 'REFERENCES', patterns: [/^references?\b/i, /^bibliography\b/i, /^literature\s*cited\b/i] },
];

function detectSectionType(heading: string): string {
  const trimmed = heading.trim();
  for (const { type, patterns } of SECTION_PATTERNS) {
    for (const pat of patterns) {
      if (pat.test(trimmed)) return type;
    }
  }
  return 'OTHER';
}

export async function structureParse(job: Job) {
  const { paperId } = job.data;

  const jobRun = await prisma.jobRun.create({
    data: { paperId, queue: 'ingestion', jobName: 'paper.structure_parse', status: 'RUNNING' },
  });

  try {
    await prisma.paper.update({
      where: { id: paperId },
      data: { status: 'STRUCTURE_PARSE' },
    });

    // Get the quick-parse text
    const existingSections = await prisma.paperSection.findMany({
      where: { paperId },
      orderBy: { orderIndex: 'asc' },
    });

    const fullText = existingSections.map(s => s.text).join('\n\n');

    if (!fullText || fullText.length < 20) {
      await prisma.jobRun.update({
        where: { id: jobRun.id },
        data: { status: 'COMPLETED', progress: { message: 'No text to parse' } },
      });
      return { paperId, nextStep: 'figures' };
    }

    // Split by potential section headings
    // Look for lines that are likely headings: short, possibly numbered, uppercase or title case
    const lines = fullText.split('\n');
    const sections: Array<{ heading: string; type: string; text: string }> = [];
    let currentSection: { heading: string; type: string; lines: string[] } | null = null;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Detect heading: short line (< 100 chars), looks like a section header
      const isHeading = trimmed.length < 100 &&
        trimmed.length > 2 &&
        (
          /^[A-Z][A-Z\s]{3,}$/.test(trimmed) || // ALL CAPS
          /^\d+\.?\s+[A-Z]/.test(trimmed) || // Numbered
          SECTION_PATTERNS.some(sp => sp.patterns.some(p => p.test(trimmed)))
        );

      if (isHeading) {
        // Save previous section
        if (currentSection && currentSection.lines.length > 0) {
          sections.push({
            heading: currentSection.heading,
            type: currentSection.type,
            text: currentSection.lines.join('\n').trim(),
          });
        }
        const sType = detectSectionType(trimmed);
        currentSection = { heading: trimmed, type: sType, lines: [] };
      } else if (currentSection) {
        currentSection.lines.push(trimmed);
      } else {
        // Before first heading — treat as abstract or intro
        currentSection = { heading: 'Opening', type: 'ABSTRACT', lines: [trimmed] };
      }
    }

    // Save last section
    if (currentSection && currentSection.lines.length > 0) {
      sections.push({
        heading: currentSection.heading,
        type: currentSection.type,
        text: currentSection.lines.join('\n').trim(),
      });
    }

    // If no sections detected, keep the full text as one section
    if (sections.length === 0) {
      sections.push({
        heading: 'Full Text',
        type: 'OTHER',
        text: fullText,
      });
    }

    // Delete old sections and create new structured ones
    await prisma.paperSection.deleteMany({ where: { paperId } });

    for (let i = 0; i < sections.length; i++) {
      await prisma.paperSection.create({
        data: {
          paperId,
          sectionType: sections[i].type as any,
          heading: sections[i].heading,
          orderIndex: i,
          text: sections[i].text.substring(0, 100000),
        },
      });
    }

    await prisma.jobRun.update({
      where: { id: jobRun.id },
      data: { status: 'COMPLETED', progress: { sectionsFound: sections.length } },
    });

    return { paperId, nextStep: 'figures' };
  } catch (error: any) {
    await prisma.jobRun.update({
      where: { id: jobRun.id },
      data: { status: 'FAILED', error: { message: error.message } },
    });
    throw error;
  }
}
