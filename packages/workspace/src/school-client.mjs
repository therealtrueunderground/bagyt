import { useSyncExternalStore } from 'react';
import { createSchool } from './school-sync.mjs';

const none = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const local = () => { try { return globalThis.localStorage ?? none; } catch { return none; } };
/** One account per page. It stays off until the Web app starts it; desktop and mobile never do. */
export const school = createSchool({ storage: { getItem: key => local().getItem(key), setItem: (key, value) => local().setItem(key, value), removeItem: key => local().removeItem(key) } });
export const useSchool = () => useSyncExternalStore(school.subscribe, school.snapshot, school.snapshot);
