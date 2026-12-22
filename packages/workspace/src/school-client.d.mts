export type SchoolUser = { login: string; name: string; role: 'student' | 'teacher' };
export type SchoolState = { phase: 'off' | 'on' | 'offline'; user: SchoolUser | null; sync: 'idle' | 'busy' | 'done' | 'failed'; version: number };
export const school: { start(): void; snapshot(): SchoolState; subscribe(listener: () => void): () => void };
export function useSchool(): SchoolState;
