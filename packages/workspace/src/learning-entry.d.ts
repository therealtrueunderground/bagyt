import type { ComponentType } from 'react';

export const LearningEntry: ComponentType<{
  lang: 'ru' | 'kk';
  onLearn: () => void;
  onExplore: (id: string) => void;
  pathResume?: { question: boolean; interest: boolean } | null;
  resume?: { title: string; open: () => void } | null;
}>;
