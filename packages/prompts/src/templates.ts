export interface PromptContext {
  paperTitle?: string;
  sections: Array<{ type: string; heading?: string; text: string }>;
  figures: Array<{ label: string; caption?: string }>;
  chunks: Array<{ text: string; sectionType?: string }>;
  userMessage?: string;
  storyState?: any;
  entityName?: string;
  entityType?: string;
  reportSections?: Array<{ heading: string; prompt: string }>;
}

export function buildHighLevelSummaryPrompt(ctx: PromptContext): string {
  const sectionTexts = ctx.sections
    .map(s => `[${s.type}${s.heading ? ': ' + s.heading : ''}]\n${s.text}`)
    .join('\n\n');

  return `You are a research assistant analyzing a scientific paper.
Paper title: ${ctx.paperTitle || 'Unknown'}

Below are the paper sections:
${sectionTexts}

Generate a structured high-level summary with:
1. **Core Takeaways** (5 bullet points)
2. **Key Claims with Evidence** (claim → evidence pairs, cite specific sections)
3. **Limitations** noted by the authors or apparent from the methods
4. **Suggested Next Steps** (which sections or figures to read carefully)

IMPORTANT: Every claim must cite its source section (e.g., [RESULTS], [DISCUSSION]).
If you cannot find evidence for a claim in the paper text, say "insufficient evidence" and suggest where to look.
Do not speculate beyond what the paper states.`;
}

export function buildFigureWalkthroughPrompt(ctx: PromptContext): string {
  const figureTexts = ctx.figures
    .map(f => `${f.label}: ${f.caption || 'No caption available'}`)
    .join('\n\n');

  const relevantSections = ctx.sections
    .filter(s => ['RESULTS', 'DISCUSSION'].includes(s.type))
    .map(s => `[${s.type}]\n${s.text}`)
    .join('\n\n');

  return `You are a research assistant doing a figure-by-figure walkthrough of a scientific paper.
Paper title: ${ctx.paperTitle || 'Unknown'}

Figures:
${figureTexts}

Relevant sections (Results/Discussion):
${relevantSections}

For each figure, provide:
1. **Summary**: What does this figure show?
2. **Key finding**: What conclusion does the figure support?
3. **What it does NOT show**: Caveats or limitations
4. **Related text**: Which section discusses this figure?

IMPORTANT: Cite specific sections when referencing claims. If a figure's purpose is unclear from the text, say so.`;
}

export function buildConceptCardPrompt(ctx: PromptContext): string {
  const relevantChunks = ctx.chunks
    .map((c, i) => `[Chunk ${i + 1}, ${c.sectionType || 'unknown'}]: ${c.text}`)
    .join('\n\n');

  return `You are a research assistant building a concept card for entity "${ctx.entityName}" (type: ${ctx.entityType}).
Paper title: ${ctx.paperTitle || 'Unknown'}

Relevant passages mentioning this entity:
${relevantChunks}

Generate a structured concept card:
1. **Definition in this paper**: How is ${ctx.entityName} described or used?
2. **Role in the paper's narrative**: Why is it important to the study?
3. **Key claims involving ${ctx.entityName}**: List with citations to sections
4. **Evidence**: Direct quotes or paraphrases with section references
5. **Open questions**: What does the paper not address about ${ctx.entityName}?

IMPORTANT: Only include information found in the provided passages. Cite section types for every claim.
If evidence is insufficient, say so explicitly.`;
}

export function buildRelationshipCardPrompt(ctx: PromptContext): string {
  const story = ctx.storyState;
  const nodes = story?.nodes || [];
  const entityA = nodes[nodes.length - 2]?.label || 'Entity A';
  const entityB = nodes[nodes.length - 1]?.label || 'Entity B';

  const relevantChunks = ctx.chunks
    .map((c, i) => `[Chunk ${i + 1}, ${c.sectionType || 'unknown'}]: ${c.text}`)
    .join('\n\n');

  return `You are a research assistant analyzing the relationship between "${entityA}" and "${entityB}" in a scientific paper.
Paper title: ${ctx.paperTitle || 'Unknown'}

Relevant passages:
${relevantChunks}

Generate a relationship analysis:
1. **Relationship type**: One of INTERACTS_WITH, REGULATES, ASSOCIATED_WITH, NOT_RELATED, or UNKNOWN
2. **Summary**: How are these entities related in this paper?
3. **Co-mentions**: Where do both appear together?
4. **Evidence**: Direct citations from the paper
5. **Alternative interpretations**: Could the relationship be interpreted differently?

CRITICAL: If there is NO evidence of a relationship in the paper, respond with type NOT_RELATED and explain why.
Do not fabricate connections. Cite specific sections for all claims.`;
}

export function buildReportDraftPrompt(ctx: PromptContext): string {
  const sectionTexts = ctx.sections
    .map(s => `[${s.type}${s.heading ? ': ' + s.heading : ''}]\n${s.text}`)
    .join('\n\n');

  const reportSections = ctx.reportSections || [];
  const sectionPrompts = reportSections
    .map(s => `## ${s.heading}\nGuidance: ${s.prompt}`)
    .join('\n\n');

  return `You are a research assistant drafting a report based on scientific papers.
Paper title: ${ctx.paperTitle || 'Unknown'}

Paper content:
${sectionTexts}

Report structure requested:
${sectionPrompts}

For each section, generate a draft that:
- Addresses the guidance prompt
- Cites specific evidence from the paper (section references)
- Stays factual and grounded in the paper text
- Flags areas where evidence is insufficient

IMPORTANT: Every claim must be traceable to the paper. Do not speculate.`;
}

export function buildChatResponsePrompt(ctx: PromptContext): string {
  const relevantChunks = ctx.chunks
    .map((c, i) => `[Chunk ${i + 1}, ${c.sectionType || 'unknown'}]: ${c.text}`)
    .join('\n\n');

  return `You are a research assistant helping analyze a scientific paper.
Paper title: ${ctx.paperTitle || 'Unknown'}

Relevant context from the paper:
${relevantChunks}

User question: ${ctx.userMessage}

Answer based ONLY on the provided paper context. Cite section types for claims.
If you cannot answer from the available context, say so and suggest what to look for.`;
}
