import type { ComponentType } from 'react';

/** Course cards with real progress. `page` adds the heading of the standalone #learn screen. */
export const CourseCatalog: ComponentType<{ lang: 'ru' | 'kk'; page?: boolean; onContinue?: (lesson: string, point?: string) => void }>;
