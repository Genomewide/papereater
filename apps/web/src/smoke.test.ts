import { describe, it, expect, beforeAll } from 'vitest';

// Mock localStorage for Node environment
beforeAll(() => {
  const store: Record<string, string> = {};
  (globalThis as any).localStorage = {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => { store[key] = value; },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { Object.keys(store).forEach(k => delete store[k]); },
    get length() { return Object.keys(store).length; },
    key: (i: number) => Object.keys(store)[i] ?? null,
  };
});

describe('Web Smoke Tests', () => {
  it('shared constants are available', async () => {
    const { PAPER_STATUS_LABELS, ASSISTANT_MODE_LABELS } = await import('@papereater/shared');

    expect(PAPER_STATUS_LABELS['READY']).toBe('Ready');
    expect(PAPER_STATUS_LABELS['ERROR']).toBe('Error');
    expect(ASSISTANT_MODE_LABELS['HIGH_LEVEL']).toBe('High-Level Summary');
    expect(ASSISTANT_MODE_LABELS['CONCEPT_BUILDER']).toBe('Concept Builder');
  });

  it('auth store works', async () => {
    const { useAuthStore } = await import('./stores/authStore');
    const store = useAuthStore.getState();

    store.logout(); // reset
    expect(useAuthStore.getState().token).toBe(null);

    store.setAuth('test-token', { id: '1', email: 'test@test.com', name: 'Test' });
    expect(useAuthStore.getState().token).toBe('test-token');
    expect(useAuthStore.getState().user?.email).toBe('test@test.com');

    store.logout();
    expect(useAuthStore.getState().token).toBe(null);
  });

  it('UI store works', async () => {
    const { useUIStore } = await import('./stores/uiStore');
    const store = useUIStore.getState();

    expect(store.rightPanel).toBe('assistant');
    expect(store.assistantMode).toBe('HIGH_LEVEL');

    store.setRightPanel('notes');
    expect(useUIStore.getState().rightPanel).toBe('notes');

    store.setAssistantMode('CONCEPT_BUILDER');
    expect(useUIStore.getState().assistantMode).toBe('CONCEPT_BUILDER');
  });
});
