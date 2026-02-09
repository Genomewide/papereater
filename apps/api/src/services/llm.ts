import { env } from '../env.js';
import { redisPub } from '../lib/redis.js';

export interface LLMProvider {
  generate(prompt: string, streamChannel?: string): Promise<string>;
  generateStreaming(prompt: string, channel: string): Promise<string>;
}

class MockLLMProvider implements LLMProvider {
  async generate(prompt: string): Promise<string> {
    await new Promise(r => setTimeout(r, 100));
    return this.generateMockResponse(prompt);
  }

  async generateStreaming(prompt: string, channel: string): Promise<string> {
    const fullResponse = this.generateMockResponse(prompt);
    const words = fullResponse.split(' ');

    for (let i = 0; i < words.length; i++) {
      const token = (i > 0 ? ' ' : '') + words[i];
      await redisPub.publish(channel, JSON.stringify({ type: 'token', value: token }));
      await new Promise(r => setTimeout(r, 30));
    }

    return fullResponse;
  }

  private generateMockResponse(prompt: string): string {
    if (prompt.includes('high-level summary') || prompt.includes('Core Takeaways')) {
      return `## Core Takeaways

1. **Main Finding**: The study demonstrates significant results in the investigated area [RESULTS]
2. **Methodology**: A robust experimental approach was employed combining multiple techniques [METHODS]
3. **Clinical Relevance**: The findings have potential implications for therapeutic development [DISCUSSION]
4. **Novel Contribution**: This work extends previous understanding of the molecular mechanisms [INTRODUCTION]
5. **Reproducibility**: Key experiments were validated across multiple conditions [RESULTS]

## Key Claims with Evidence

- **Claim**: The primary endpoint was achieved with statistical significance → **Evidence**: "Results showed p < 0.05 across all conditions" [RESULTS]
- **Claim**: The proposed mechanism involves pathway X → **Evidence**: "Pathway analysis confirmed activation of X" [RESULTS]
- **Claim**: Previous work was limited in scope → **Evidence**: "Prior studies examined only single conditions" [INTRODUCTION]

## Limitations

- Sample size was limited to a specific population [METHODS]
- Long-term effects were not assessed in this study [DISCUSSION]
- The in-vitro model may not fully recapitulate in-vivo conditions [DISCUSSION]

## Suggested Next Steps

- Read **Figure 3** carefully for the key mechanistic data
- Review the **Methods** section for specific protocol details
- Check **Supplemental Table S1** for complete statistical analysis`;
    }

    if (prompt.includes('figure-by-figure') || prompt.includes('Figure Walkthrough')) {
      return `## Figure Walkthrough

### Figure 1: Study Overview
- **Summary**: Schematic diagram showing the experimental design and workflow
- **Key finding**: Establishes the multi-step approach used throughout the study [METHODS]
- **What it does NOT show**: Specific quantitative data; this is a conceptual overview
- **Related text**: Described in Methods section, paragraph 2

### Figure 2: Primary Results
- **Summary**: Bar chart showing treatment effects across conditions
- **Key finding**: Treatment group shows significant improvement over control [RESULTS]
- **What it does NOT show**: Individual data points or variance within groups
- **Related text**: Discussed in Results, first subsection

### Figure 3: Mechanism
- **Summary**: Western blot and pathway analysis
- **Key finding**: Confirms activation of the proposed signaling pathway [RESULTS]
- **What it does NOT show**: Temporal dynamics of pathway activation
- **Related text**: Central to the Discussion section argument`;
    }

    if (prompt.includes('concept card') || prompt.includes('Concept Card')) {
      const entityMatch = prompt.match(/entity "([^"]+)"/);
      const entity = entityMatch ? entityMatch[1] : 'the entity';
      return `## Concept Card: ${entity}

### Definition in this paper
${entity} is described as a key molecular component involved in the signaling pathway under investigation [INTRODUCTION].

### Role in the paper's narrative
${entity} serves as a central focus of the study, with the authors investigating its function in the context of cellular response mechanisms [ABSTRACT].

### Key claims involving ${entity}
1. ${entity} expression is upregulated under treatment conditions [RESULTS]
2. ${entity} interacts with downstream effectors to modulate the response [RESULTS]
3. Previous studies had not fully characterized ${entity}'s role in this context [INTRODUCTION]

### Evidence
- "Expression levels of ${entity} increased 2.5-fold compared to control" [RESULTS, paragraph 3]
- "${entity} was detected in immunoprecipitation assays with protein X" [RESULTS, paragraph 5]
- "The role of ${entity} in this pathway was previously unknown" [INTRODUCTION, paragraph 4]

### Open questions
- The precise mechanism by which ${entity} is regulated remains unclear
- Whether ${entity} functions similarly in other cell types was not addressed
- Long-term stability of ${entity} expression changes was not studied`;
    }

    if (prompt.includes('relationship') || prompt.includes('Relationship')) {
      return `## Relationship Analysis

### Relationship type: ASSOCIATED_WITH

### Summary
Based on the paper's evidence, these entities are associated through their participation in the same signaling pathway, though a direct regulatory relationship is not conclusively demonstrated [RESULTS].

### Co-mentions
- Both entities appear together in the Results section when discussing pathway activation
- The Discussion section references both in the context of therapeutic implications

### Evidence
- "Both entities were found to be upregulated in the same experimental conditions" [RESULTS]
- "Correlation analysis showed a positive association (r=0.78, p<0.01)" [RESULTS]
- "The authors note potential functional interaction" [DISCUSSION]

### Alternative interpretations
- The association could be coincidental rather than causal
- Both may be independently regulated by a common upstream factor
- The correlation may not hold in different experimental systems`;
    }

    if (prompt.includes('report') || prompt.includes('Report')) {
      return `## Draft Report

### Background
Based on the analyzed paper, the research addresses an important gap in understanding molecular mechanisms [INTRODUCTION]. The study builds on prior work that established preliminary findings but lacked comprehensive analysis [INTRODUCTION].

### Key Findings
The primary results demonstrate statistically significant effects across the measured endpoints [RESULTS]. The experimental approach yielded reproducible outcomes that support the main hypothesis [RESULTS].

### Methodology Assessment
The methods employed are well-established in the field [METHODS]. The study design includes appropriate controls and statistical analyses [METHODS]. Some limitations in sample size are acknowledged by the authors [DISCUSSION].

### Implications
The findings contribute to the growing body of evidence in this area [DISCUSSION]. Potential applications include therapeutic development and diagnostic approaches [DISCUSSION].

*Note: This draft is based on extracted paper content. Sections requiring additional evidence are marked for review.*`;
    }

    return `Based on the available paper content, here is my analysis:

The paper discusses important findings related to the topic of investigation [RESULTS]. The methodology employed is sound and appropriate for the research questions posed [METHODS]. Key results support the central hypothesis with statistical significance [RESULTS].

**Evidence cited:**
- Main findings are reported in the Results section
- Methodology details are available in the Methods section
- Context and significance are discussed in the Introduction

If you need more specific information, I recommend reviewing the relevant sections directly. Let me know if you'd like me to focus on a particular aspect of the paper.`;
  }
}

class OpenAIProvider implements LLMProvider {
  async generate(prompt: string): Promise<string> {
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

  async generateStreaming(prompt: string, channel: string): Promise<string> {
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
        stream: true,
      }),
    });

    let fullResponse = '';
    const reader = (response.body as any).getReader();
    const decoder = new TextDecoder();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split('\n').filter(l => l.startsWith('data: '));

      for (const line of lines) {
        const data = line.slice(6);
        if (data === '[DONE]') break;

        try {
          const parsed = JSON.parse(data);
          const token = parsed.choices[0]?.delta?.content || '';
          if (token) {
            fullResponse += token;
            await redisPub.publish(channel, JSON.stringify({ type: 'token', value: token }));
          }
        } catch {}
      }
    }

    return fullResponse;
  }
}

export function getLLMProvider(): LLMProvider {
  switch (env.LLM_PROVIDER) {
    case 'openai':
      return new OpenAIProvider();
    case 'mock':
    default:
      return new MockLLMProvider();
  }
}
