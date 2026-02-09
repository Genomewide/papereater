import { Job } from 'bullmq';
import { prisma } from '../lib/prisma.js';
import { env } from '../env.js';
import {
  buildHighLevelSummaryPrompt,
  buildFigureWalkthroughPrompt,
  type PromptContext,
} from '@papereater/prompts';

// Inline mock LLM for worker (avoids circular deps with API's llm service)
async function generateLLM(prompt: string): Promise<string> {
  if (env.LLM_PROVIDER === 'mock') {
    await new Promise(r => setTimeout(r, 200));
    if (prompt.includes('Core Takeaways') || prompt.includes('high-level summary')) {
      return `## Core Takeaways

1. **Main Finding**: The study demonstrates significant results [RESULTS]
2. **Methodology**: A robust experimental approach was employed [METHODS]
3. **Clinical Relevance**: Findings have therapeutic implications [DISCUSSION]
4. **Novel Contribution**: Extends previous understanding [INTRODUCTION]
5. **Reproducibility**: Key experiments validated [RESULTS]

## Key Claims with Evidence

- **Claim**: Primary endpoint achieved → **Evidence**: "Statistical significance observed" [RESULTS]
- **Claim**: Proposed mechanism via pathway X → **Evidence**: "Pathway analysis confirmed" [RESULTS]

## Limitations

- Sample size limitations [METHODS]
- Long-term effects not assessed [DISCUSSION]

## Suggested Next Steps

- Review Figure 3 for mechanistic data
- Check Methods for protocol details`;
    }
    if (prompt.includes('figure-by-figure') || prompt.includes('Figure Walkthrough')) {
      return `## Figure Walkthrough

### Figure 1: Study Overview
- **Summary**: Experimental design schematic
- **Key finding**: Multi-step approach [METHODS]
- **Limitations**: Conceptual only

### Figure 2: Primary Results
- **Summary**: Treatment effects across conditions
- **Key finding**: Significant improvement over control [RESULTS]
- **Limitations**: Individual data points not shown`;
    }
    return `## Generated Artifact

This artifact was generated based on the paper content. Key findings and evidence are cited from the original paper sections.

**Summary**: The paper presents important findings [RESULTS] supported by rigorous methodology [METHODS].`;
  }

  // Real LLM call
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${env.OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-4o',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
    }),
  });
  const data = await response.json() as any;
  return data.choices[0].message.content;
}

export async function generateArtifact(job: Job) {
  const { artifactId, type, paperId, projectId } = job.data;

  try {
    let paper: any = null;
    if (paperId) {
      paper = await prisma.paper.findUnique({
        where: { id: paperId },
        include: {
          sections: { orderBy: { orderIndex: 'asc' } },
          figures: true,
          chunks: { take: 30 },
        },
      });
    }

    const promptCtx: PromptContext = {
      paperTitle: paper?.title || undefined,
      sections: (paper?.sections || []).map((s: any) => ({
        type: s.sectionType,
        heading: s.heading || undefined,
        text: s.text,
      })),
      figures: (paper?.figures || []).map((f: any) => ({
        label: f.figureLabel,
        caption: f.captionText || undefined,
      })),
      chunks: (paper?.chunks || []).map((c: any) => ({
        text: c.text,
        sectionType: c.sourceKind,
      })),
    };

    let prompt: string;
    switch (type) {
      case 'PAPER_SUMMARY':
        prompt = buildHighLevelSummaryPrompt(promptCtx);
        break;
      case 'FIGURE_WALKTHROUGH':
        prompt = buildFigureWalkthroughPrompt(promptCtx);
        break;
      default:
        prompt = buildHighLevelSummaryPrompt(promptCtx);
    }

    const content = await generateLLM(prompt);

    await prisma.artifact.update({
      where: { id: artifactId },
      data: {
        content,
        sources: paper ? {
          paperId: paper.id,
          paperTitle: paper.title,
          sectionCount: paper.sections.length,
        } : undefined,
      },
    });
  } catch (error: any) {
    await prisma.artifact.update({
      where: { id: artifactId },
      data: { content: `Error generating artifact: ${error.message}` },
    });
  }
}
