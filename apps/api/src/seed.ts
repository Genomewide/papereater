import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // Create demo user
  const passwordHash = await bcrypt.hash('password123', 12);
  const user = await prisma.user.upsert({
    where: { email: 'demo@papereater.dev' },
    update: {},
    create: {
      email: 'demo@papereater.dev',
      passwordHash,
      name: 'Demo User',
    },
  });
  console.log('Created user:', user.email);

  // Create demo project
  const project = await prisma.project.create({
    data: {
      ownerId: user.id,
      name: 'Kinase Inhibitor Research',
      description: 'Investigating novel kinase inhibitors for cancer therapy',
    },
  });
  console.log('Created project:', project.name);

  // Create a demo paper with sections (simulating a parsed paper)
  const paper = await prisma.paper.create({
    data: {
      projectId: project.id,
      title: 'Novel EGFR Kinase Inhibitors: A Comprehensive Study of Resistance Mechanisms',
      sourceType: 'UPLOAD',
      status: 'READY',
      doi: '10.1234/example.2024.001',
    },
  });
  console.log('Created paper:', paper.title);

  // Create sections
  const sections = [
    {
      sectionType: 'ABSTRACT' as const,
      heading: 'Abstract',
      orderIndex: 0,
      text: 'Epidermal growth factor receptor (EGFR) kinase inhibitors have transformed the treatment of non-small cell lung cancer (NSCLC). However, acquired resistance remains a significant clinical challenge. This study investigates the molecular mechanisms underlying resistance to third-generation EGFR inhibitors, focusing on the C797S mutation and bypass signaling pathways. Using a combination of in vitro cell-based assays, structural analysis, and patient-derived xenograft models, we demonstrate that dual pathway inhibition targeting both EGFR and MET amplification can overcome resistance in approximately 60% of cases. Our findings suggest that combination therapy approaches may extend progression-free survival in patients who develop resistance to osimertinib.',
    },
    {
      sectionType: 'INTRODUCTION' as const,
      heading: 'Introduction',
      orderIndex: 1,
      text: 'EGFR mutations are found in approximately 15-20% of NSCLC patients in Western populations and up to 50% in Asian populations. First-generation EGFR tyrosine kinase inhibitors (TKIs) such as gefitinib and erlotinib showed remarkable initial responses, but most patients develop acquired resistance within 9-14 months. The T790M gatekeeper mutation accounts for approximately 60% of resistance cases to first-generation TKIs. Third-generation TKIs, including osimertinib, were designed to target both activating mutations and T790M. Despite their improved efficacy, resistance to osimertinib inevitably emerges through various mechanisms including the C797S tertiary mutation, MET amplification, HER2 amplification, and small cell transformation. Understanding these resistance mechanisms is critical for developing effective therapeutic strategies. In this study, we systematically characterize resistance mechanisms in a cohort of 150 patients and evaluate novel combination approaches.',
    },
    {
      sectionType: 'METHODS' as const,
      heading: 'Materials and Methods',
      orderIndex: 2,
      text: 'Cell lines: We utilized H1975 (L858R/T790M), PC9 (del19), and HCC827 (del19) NSCLC cell lines. Resistant clones were generated through chronic exposure to increasing concentrations of osimertinib over 6 months. Genomic analysis: Whole-exome sequencing was performed on resistant clones and matched parental lines. Targeted sequencing panels covering 500 cancer-relevant genes were applied to patient samples. Structural analysis: Crystal structures of EGFR kinase domain bound to various inhibitors were obtained and analyzed using molecular dynamics simulations. In vivo studies: Patient-derived xenograft (PDX) models were established from resistant tumors and treated with single-agent and combination regimens. Statistical analysis: Progression-free survival was analyzed using Kaplan-Meier methods with log-rank test for comparisons. P-values less than 0.05 were considered significant.',
    },
    {
      sectionType: 'RESULTS' as const,
      heading: 'Results',
      orderIndex: 3,
      text: 'Resistance mechanism characterization: Among 150 patients who progressed on osimertinib, we identified C797S mutations in 25% (n=38), MET amplification in 20% (n=30), HER2 amplification in 8% (n=12), BRAF V600E in 5% (n=7), PIK3CA mutations in 7% (n=10), small cell transformation in 4% (n=6), and unknown mechanisms in 31% (n=47). Notably, 15% of patients harbored concurrent resistance mechanisms. In vitro combination studies: Dual EGFR/MET inhibition with osimertinib plus crizotinib restored sensitivity in MET-amplified resistant cells, reducing IC50 by 15-fold compared to osimertinib alone (p < 0.001). C797S-mutant cells showed sensitivity to first-generation TKIs when T790M was lost in cis, but remained resistant when mutations were in trans. PDX model results: Combination therapy achieved tumor regression in 8 of 12 MET-amplified PDX models (67%), compared to 1 of 12 with osimertinib alone. The median progression-free survival in the combination arm was 18.5 weeks versus 6.2 weeks (HR 0.35, p = 0.002). EGFR-C797S PDX models showed partial response to the allosteric EGFR inhibitor EAI045 in combination with cetuximab (4 of 6 models).',
    },
    {
      sectionType: 'DISCUSSION' as const,
      heading: 'Discussion',
      orderIndex: 4,
      text: 'Our comprehensive analysis reveals the heterogeneity of osimertinib resistance mechanisms and provides evidence for rational combination strategies. The finding that MET amplification accounts for 20% of resistance cases, and that dual EGFR/MET inhibition can restore sensitivity, has immediate clinical implications. Several phase II trials are currently testing this approach (NCT02468661, NCT03940703). The C797S mutation presents a more complex challenge, as therapeutic options depend on the configuration relative to T790M. When C797S occurs in trans with T790M, first-generation plus third-generation TKI combinations may be effective, though this remains to be validated in larger cohorts. The high proportion of patients (31%) with unknown resistance mechanisms highlights the need for more comprehensive genomic profiling approaches, including whole-genome sequencing and transcriptomic analysis. Our study has limitations including the retrospective nature of the clinical cohort and the relatively short follow-up period. Additionally, our PDX models may not fully recapitulate the tumor microenvironment. Future studies should focus on longitudinal monitoring of resistance evolution using circulating tumor DNA and the development of fourth-generation EGFR inhibitors that can overcome C797S-mediated resistance.',
    },
    {
      sectionType: 'CONCLUSION' as const,
      heading: 'Conclusions',
      orderIndex: 5,
      text: 'This study provides a comprehensive characterization of osimertinib resistance mechanisms and demonstrates that rational combination strategies, particularly dual EGFR/MET inhibition, can overcome resistance in a significant proportion of patients. These findings support the ongoing clinical development of combination approaches and highlight the importance of molecular profiling to guide treatment selection in resistant NSCLC.',
    },
  ];

  for (const section of sections) {
    await prisma.paperSection.create({
      data: { paperId: paper.id, ...section },
    });
  }
  console.log(`Created ${sections.length} sections`);

  // Create figures
  const figures = [
    { figureLabel: 'Figure 1', captionText: 'Distribution of osimertinib resistance mechanisms in 150 NSCLC patients. C797S (25%), MET amplification (20%), HER2 amplification (8%), BRAF V600E (5%), PIK3CA (7%), SCLC transformation (4%), Unknown (31%).' },
    { figureLabel: 'Figure 2', captionText: 'In vitro dose-response curves for osimertinib alone versus osimertinib plus crizotinib in MET-amplified resistant cell lines. IC50 values reduced 15-fold with combination treatment (p < 0.001).' },
    { figureLabel: 'Figure 3', captionText: 'Kaplan-Meier progression-free survival curves in PDX models treated with osimertinib alone (median 6.2 weeks) versus osimertinib plus crizotinib (median 18.5 weeks, HR 0.35, p = 0.002).' },
    { figureLabel: 'Figure 4', captionText: 'Crystal structure analysis of EGFR kinase domain showing C797S mutation impact on drug binding. The mutation disrupts the covalent bond formation site critical for third-generation TKI activity.' },
  ];

  for (const fig of figures) {
    await prisma.figure.create({
      data: { paperId: paper.id, ...fig },
    });
  }
  console.log(`Created ${figures.length} figures`);

  // Create chunks
  for (const section of sections) {
    const dbSection = await prisma.paperSection.findFirst({
      where: { paperId: paper.id, sectionType: section.sectionType },
    });
    if (dbSection) {
      const words = section.text.split(' ');
      const chunkSize = 100;
      for (let i = 0; i < words.length; i += chunkSize - 20) {
        const chunk = words.slice(i, i + chunkSize).join(' ');
        if (chunk.length > 20) {
          await prisma.chunk.create({
            data: {
              paperId: paper.id,
              sectionId: dbSection.id,
              sourceKind: 'SECTION',
              text: chunk,
              metadata: { sectionType: section.sectionType },
            },
          });
        }
      }
    }
  }
  console.log('Created chunks');

  // Create entities
  const entities = [
    { entityType: 'GENE' as const, canonicalName: 'EGFR', evidence: { mentionCount: 45 } },
    { entityType: 'GENE' as const, canonicalName: 'MET', evidence: { mentionCount: 18 } },
    { entityType: 'GENE' as const, canonicalName: 'HER2', evidence: { mentionCount: 8 } },
    { entityType: 'GENE' as const, canonicalName: 'BRAF', evidence: { mentionCount: 5 } },
    { entityType: 'GENE' as const, canonicalName: 'PIK3CA', evidence: { mentionCount: 7 } },
    { entityType: 'COMPOUND' as const, canonicalName: 'osimertinib', evidence: { mentionCount: 32 } },
    { entityType: 'COMPOUND' as const, canonicalName: 'crizotinib', evidence: { mentionCount: 12 } },
    { entityType: 'DISEASE' as const, canonicalName: 'NSCLC', evidence: { mentionCount: 15 } },
    { entityType: 'METHOD' as const, canonicalName: 'PDX', evidence: { mentionCount: 8 } },
  ];

  for (const ent of entities) {
    await prisma.entity.create({
      data: { paperId: paper.id, ...ent },
    });
  }
  console.log(`Created ${entities.length} entities`);

  // Create an artifact (paper summary)
  const artifact = await prisma.artifact.create({
    data: {
      projectId: project.id,
      paperId: paper.id,
      userId: user.id,
      type: 'PAPER_SUMMARY',
      title: 'High-Level Summary: EGFR Kinase Inhibitors',
      content: `## Core Takeaways

1. **Resistance is heterogeneous**: Osimertinib resistance occurs through multiple mechanisms including C797S (25%), MET amplification (20%), and others [RESULTS]
2. **Combination therapy works**: Dual EGFR/MET inhibition restores sensitivity in MET-amplified cases with 15-fold IC50 reduction [RESULTS]
3. **PDX models validate approach**: Combination therapy achieved tumor regression in 67% of MET-amplified models [RESULTS]
4. **Significant unknowns remain**: 31% of patients have uncharacterized resistance mechanisms [RESULTS]
5. **Clinical trials underway**: Phase II trials are testing the dual inhibition approach [DISCUSSION]

## Key Claims with Evidence

- **Claim**: MET amplification is the second most common resistance mechanism → **Evidence**: Found in 20% (n=30) of 150 resistant patients [RESULTS]
- **Claim**: Combination therapy extends PFS → **Evidence**: Median PFS 18.5 vs 6.2 weeks (HR 0.35, p=0.002) in PDX models [RESULTS]

## Limitations

- Retrospective clinical cohort [DISCUSSION]
- Short follow-up period [DISCUSSION]
- PDX models may not fully recapitulate tumor microenvironment [DISCUSSION]`,
      version: 1,
      sources: { paperId: paper.id },
    },
  });
  console.log('Created artifact:', artifact.title);

  // Create a note
  const note = await prisma.note.create({
    data: {
      projectId: project.id,
      paperId: paper.id,
      userId: user.id,
      title: 'Key resistance mechanisms to follow up',
      content: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'The C797S mutation in 25% of cases is particularly interesting. Need to look into the cis vs trans configuration implications for combination therapy.' },
            ],
          },
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'MET amplification (20%) seems most actionable with current drugs. Check NCT02468661 and NCT03940703 trial results.' },
            ],
          },
        ],
      },
      sources: {
        create: [
          {
            sourceType: 'SECTION',
            refId: (await prisma.paperSection.findFirst({ where: { paperId: paper.id, sectionType: 'RESULTS' } }))?.id,
          },
        ],
      },
    },
  });
  console.log('Created note:', note.title);

  console.log('\n--- Seed complete ---');
  console.log('Login credentials:');
  console.log('  Email: demo@papereater.dev');
  console.log('  Password: password123');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
