import { Job } from 'bullmq';
import { prisma } from '../lib/prisma.js';
import { uploadBuffer } from '../lib/storage.js';

export async function fetchPMC(job: Job) {
  const { paperId, pmcid } = job.data;

  const jobRun = await prisma.jobRun.create({
    data: { paperId, queue: 'ingestion', jobName: 'paper.fetch', status: 'RUNNING' },
  });

  try {
    await prisma.paper.update({
      where: { id: paperId },
      data: { status: 'FETCHING' },
    });

    const paper = await prisma.paper.findUnique({
      where: { id: paperId },
      include: { project: true },
    });
    if (!paper) throw new Error('Paper not found');

    // Fetch from PMC OA API (JATS XML)
    const apiUrl = `https://www.ncbi.nlm.nih.gov/research/bionlp/RESTful/pmcoa.cgi/BioC_xml/${pmcid}/unicode`;
    let text = '';
    let title = pmcid;

    try {
      const response = await fetch(apiUrl, {
        signal: AbortSignal.timeout(30000),
      });

      if (response.ok) {
        text = await response.text();

        // Extract title from XML
        const titleMatch = text.match(/<passage>.*?<infon key="type">front.*?<text>(.*?)<\/text>/s);
        if (titleMatch) {
          title = titleMatch[1].substring(0, 300);
        }

        // Extract plain text from BioC XML passages
        const passages: string[] = [];
        const passageRegex = /<text>(.*?)<\/text>/gs;
        let match;
        while ((match = passageRegex.exec(text)) !== null) {
          passages.push(match[1]);
        }
        text = passages.join('\n\n');
      }
    } catch (fetchError) {
      console.warn(`PMC fetch failed for ${pmcid}, trying efetch API`);
    }

    // Fallback: try PubMed efetch
    if (!text || text.length < 100) {
      try {
        const efetchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=${pmcid.replace('PMC', '')}&rettype=xml`;
        const response = await fetch(efetchUrl, {
          signal: AbortSignal.timeout(30000),
        });
        if (response.ok) {
          const xml = await response.text();

          // Extract text content
          const bodyMatch = xml.match(/<body>(.*?)<\/body>/s);
          if (bodyMatch) {
            text = bodyMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          }

          const titleMatch = xml.match(/<article-title>(.*?)<\/article-title>/);
          if (titleMatch) {
            title = titleMatch[1].replace(/<[^>]+>/g, '').trim();
          }
        }
      } catch {
        console.warn(`eFetch also failed for ${pmcid}`);
      }
    }

    if (!text || text.length < 50) {
      text = `Content for ${pmcid} could not be fetched automatically. The PMC API may be unavailable or this article may not be in the Open Access subset. You can try uploading the PDF manually.`;
    }

    await prisma.paper.update({
      where: { id: paperId },
      data: { title, pmcid },
    });

    // Store fetched text
    const storageKey = `projects/${paper.projectId}/papers/${paperId}/original/${pmcid}.txt`;
    await uploadBuffer(storageKey, Buffer.from(text, 'utf-8'), 'text/plain');

    await prisma.paperFile.create({
      data: {
        paperId,
        kind: 'EXTRACTED_XML',
        storageKey,
        filename: `${pmcid}.txt`,
        mimeType: 'text/plain',
        size: Buffer.byteLength(text),
      },
    });

    await prisma.jobRun.update({
      where: { id: jobRun.id },
      data: { status: 'COMPLETED' },
    });

    return { paperId, nextStep: 'quick_parse', storageKey };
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
