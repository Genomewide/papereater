import { describe, it, expect } from 'vitest';

describe('API Smoke Tests', () => {
  it('shared schemas import correctly', async () => {
    const { SignupInput, LoginInput, CreateProjectInput } = await import('@papereater/shared');
    expect(SignupInput).toBeDefined();
    expect(LoginInput).toBeDefined();
    expect(CreateProjectInput).toBeDefined();
  });

  it('SignupInput validates correctly', async () => {
    const { SignupInput } = await import('@papereater/shared');

    const valid = SignupInput.safeParse({ email: 'test@test.com', password: 'password123' });
    expect(valid.success).toBe(true);

    const invalid = SignupInput.safeParse({ email: 'notanemail', password: '123' });
    expect(invalid.success).toBe(false);
  });

  it('LoginInput validates correctly', async () => {
    const { LoginInput } = await import('@papereater/shared');

    const valid = LoginInput.safeParse({ email: 'test@test.com', password: 'x' });
    expect(valid.success).toBe(true);

    const invalid = LoginInput.safeParse({ email: '', password: '' });
    expect(invalid.success).toBe(false);
  });

  it('prompts build correctly', async () => {
    const { buildHighLevelSummaryPrompt, buildConceptCardPrompt } = await import('@papereater/prompts');

    const prompt = buildHighLevelSummaryPrompt({
      paperTitle: 'Test Paper',
      sections: [{ type: 'ABSTRACT', text: 'This is a test abstract.' }],
      figures: [],
      chunks: [],
    });

    expect(prompt).toContain('Test Paper');
    expect(prompt).toContain('Core Takeaways');

    const conceptPrompt = buildConceptCardPrompt({
      paperTitle: 'Test Paper',
      sections: [],
      figures: [],
      chunks: [{ text: 'BRCA1 is involved in DNA repair', sectionType: 'RESULTS' }],
      entityName: 'BRCA1',
      entityType: 'GENE',
    });

    expect(conceptPrompt).toContain('BRCA1');
    expect(conceptPrompt).toContain('concept card');
  });

  it('auth service works', async () => {
    const { hashPassword, verifyPassword, signToken, verifyToken } = await import('./services/auth.js');

    const hash = await hashPassword('test123');
    expect(hash).toBeTruthy();
    expect(hash).not.toBe('test123');

    const valid = await verifyPassword('test123', hash);
    expect(valid).toBe(true);

    const invalid = await verifyPassword('wrong', hash);
    expect(invalid).toBe(false);

    const token = signToken('user123');
    expect(token).toBeTruthy();

    const payload = verifyToken(token);
    expect(payload).toBeTruthy();
    expect(payload?.userId).toBe('user123');

    const badPayload = verifyToken('invalid-token');
    expect(badPayload).toBeNull();
  });

  it('PAPER_STATUS_LABELS contains all states', async () => {
    const { PAPER_STATUS_LABELS, PAPER_STATUS_ORDER } = await import('@papereater/shared');

    for (const status of PAPER_STATUS_ORDER) {
      expect(PAPER_STATUS_LABELS[status]).toBeTruthy();
    }
    expect(PAPER_STATUS_LABELS['ERROR']).toBeTruthy();
  });
});
