import { Job } from 'bullmq';
import { prisma } from '../lib/prisma.js';
import { getObject } from '../lib/storage.js';

export async function quickParse(job: Job) {
  const { paperId, storageKey } = job.data;

  const jobRun = await prisma.jobRun.create({
    data: { paperId, queue: 'ingestion', jobName: 'paper.quick_parse', status: 'RUNNING' },
  });

  try {
    await prisma.paper.update({
      where: { id: paperId },
      data: { status: 'QUICK_PARSE' },
    });

    let text = '';

    if (storageKey) {
      const buffer = await getObject(storageKey);

      // Use pdf-parse for quick text extraction
      try {
        const pdfParse = (await import('pdf-parse')).default;
        const data = await pdfParse(buffer);
        text = data.text;
      } catch (err) {
        console.warn('PDF parse failed, using raw buffer text extraction');
        text = buffer.toString('utf-8').replace(/[^\x20-\x7E\n\r\t]/g, ' ').trim();
      }
    }

    if (!text || text.length < 10) {
      text = 'Text extraction was unsuccessful. The paper content could not be parsed from the uploaded file. Please try re-uploading or using a different format.';
    }

    // Extract title from first meaningful line
    const lines = text.split('\n').filter(l => l.trim().length > 5);
    const title = lines[0]?.trim().substring(0, 300) || 'Untitled Paper';

    await prisma.paper.update({
      where: { id: paperId },
      data: { title },
    });

    // Store as a single section initially
    await prisma.paperSection.create({
      data: {
        paperId,
        sectionType: 'OTHER',
        heading: 'Full Text (Quick Parse)',
        orderIndex: 0,
        text: text.substring(0, 100000), // Limit to 100k chars
      },
    });

    await prisma.jobRun.update({
      where: { id: jobRun.id },
      data: { status: 'COMPLETED' },
    });

    return { paperId, nextStep: 'structure_parse' };
  } catch (error: any) {
    await prisma.jobRun.update({
      where: { id: jobRun.id },
      data: { status: 'FAILED', error: { message: error.message } },
    });
    await prisma.paper.update({
      where: { id: paperId },
      data: { status: 'ERROR', errorMsg: error.message },
    });
    throw error;
  }
}
