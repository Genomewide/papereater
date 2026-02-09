export const PAPER_STATUS_ORDER = [
  'NEW',
  'FETCHING',
  'QUICK_PARSE',
  'STRUCTURE_PARSE',
  'FIGURES',
  'EMBEDDINGS',
  'READY',
] as const;

export const PAPER_STATUS_LABELS: Record<string, string> = {
  NEW: 'New',
  FETCHING: 'Fetching...',
  QUICK_PARSE: 'Quick parsing...',
  STRUCTURE_PARSE: 'Analyzing structure...',
  FIGURES: 'Extracting figures...',
  EMBEDDINGS: 'Building search index...',
  READY: 'Ready',
  ERROR: 'Error',
};

export const ASSISTANT_MODE_LABELS: Record<string, string> = {
  HIGH_LEVEL: 'High-Level Summary',
  FIGURE_REVIEW: 'Figure Walkthrough',
  CONCEPT_BUILDER: 'Concept Builder',
  REPORT_BUILDER: 'Report Builder',
};

export const MAX_UPLOAD_SIZE = 100 * 1024 * 1024; // 100MB
export const ALLOWED_PAPER_TYPES = ['application/pdf'];
export const ALLOWED_SUPPLEMENT_TYPES = [
  'application/pdf',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/zip',
];
