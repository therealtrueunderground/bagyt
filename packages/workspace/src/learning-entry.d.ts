import type { ComponentType } from 'react';

export const LearningEntry: ComponentType<{
  lang: 'ru' | 'kk';
  onLearn: () => void;
  onExplore: (id: string) => void;
  resume?: { title: string; open: () => void } | null;
}>;
