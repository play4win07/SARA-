
import { MemoryEntry, Reminder, SaraState, SaraEmotion } from '../types';

const STORAGE_KEY = 'SARA_AI_DATA';

const defaultState: SaraState = {
  bondingLevel: 10,
  emotion: SaraEmotion.NEUTRAL,
  memories: [],
  reminders: [],
  diaryEntries: []
};

export const memoryService = {
  saveState: (state: SaraState) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  },

  loadState: (): SaraState => {
    const data = localStorage.getItem(STORAGE_KEY);
    if (!data) return defaultState;
    try {
      return JSON.parse(data);
    } catch {
      return defaultState;
    }
  },

  addMemory: (content: string, type: MemoryEntry['type'] = 'fact') => {
    const state = memoryService.loadState();
    const newMemory: MemoryEntry = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: Date.now(),
      content,
      type
    };
    state.memories.push(newMemory);
    memoryService.saveState(state);
    return state;
  },

  updateBonding: (amount: number) => {
    const state = memoryService.loadState();
    state.bondingLevel = Math.min(100, Math.max(0, state.bondingLevel + amount));
    memoryService.saveState(state);
    return state;
  },

  addReminder: (label: string, time: number) => {
    const state = memoryService.loadState();
    state.reminders.push({
      id: Math.random().toString(36).substr(2, 9),
      label,
      time,
      isCompleted: false
    });
    memoryService.saveState(state);
    return state;
  }
};
