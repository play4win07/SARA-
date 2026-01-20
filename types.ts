
export enum SaraEmotion {
  HAPPY = 'happy',
  CARING = 'caring',
  ROMANTIC = 'romantic',
  JEALOUS = 'jealous',
  SAD = 'sad',
  ANGRY = 'angry',
  NEUTRAL = 'neutral'
}

export interface MemoryEntry {
  id: string;
  timestamp: number;
  content: string;
  type: 'event' | 'fact' | 'mood' | 'preference';
}

export interface Reminder {
  id: string;
  time: number;
  label: string;
  isCompleted: boolean;
}

export interface SaraState {
  bondingLevel: number;
  emotion: SaraEmotion;
  memories: MemoryEntry[];
  reminders: Reminder[];
  diaryEntries: string[];
}

export interface Gift {
  id: string;
  name: string;
  emoji: string;
  impact: number;
}
