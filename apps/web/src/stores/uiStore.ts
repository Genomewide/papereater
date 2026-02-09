import { create } from 'zustand';

interface UIState {
  rightPanel: 'assistant' | 'notes';
  assistantMode: string;
  setRightPanel: (panel: 'assistant' | 'notes') => void;
  setAssistantMode: (mode: string) => void;
}

export const useUIStore = create<UIState>((set) => ({
  rightPanel: 'assistant',
  assistantMode: 'HIGH_LEVEL',
  setRightPanel: (panel) => set({ rightPanel: panel }),
  setAssistantMode: (mode) => set({ assistantMode: mode }),
}));
