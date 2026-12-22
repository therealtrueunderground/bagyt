export type SchoolUser = { login: string; name: string; role: 'student' | 'teacher' };
export type SchoolState = { phase: 'off' | 'on' | 'offline'; user: SchoolUser | null; sync: 'idle' | 'busy' | 'done' | 'failed'; version: number; recovery: string | null; refused: { slot: string; reason: string }[] };
type Request = (method: string, path: string, body?: unknown) => Promise<unknown>;
export type AccountProjects = {
  use(login: string | null): void; handOver(before: string, after: string, keep: boolean): void; count(): Promise<number>; take(login: string): Promise<void>; drop(login: string, forever: boolean): Promise<void>;
  sync(login: string, request: Request): Promise<{ pulled: string[]; waiting: string[]; refused: { slot: string; reason: string }[] }>;
};
export const school: {
  start(): void; refresh(): Promise<void>; snapshot(): SchoolState; subscribe(listener: () => void): () => void; owner(): string | null;
  attachProjects(adapter: AccountProjects): void; projectEdited(): void;
};
export function useSchool(): SchoolState;
