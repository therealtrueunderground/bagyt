import type { Mirror } from '@bagyt/project-store';

export type ProjectSyncResult = { pulled: string[]; waiting: string[]; refused: { slot: string; reason: string }[] };
export function projectsKey(login: string): string;
export function createProjectSync(options: {
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>; shelf: Mirror; login: string;
  request: (method: string, path: string, body?: unknown) => Promise<unknown>; busy?: (slot: string) => boolean;
}): { run(): Promise<ProjectSyncResult>; forget(): void };
