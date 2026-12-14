import {useEffect, useMemo, useSyncExternalStore} from "react";
import {
  COMMUNITY_KEY, PackageError, activeComponents, changeInstalled, encodeInstalled, parseInstalled,
  type CommunityAction, type CommunityComponent, type InstalledPackage,
} from "./community-schema";

export type {CommunityComponent, CommunityPrimitive} from "./community-schema";

export interface CommunityStorage {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

const browserStorage: CommunityStorage = {
  async get(key) { return window.localStorage.getItem(key); },
  async set(key, value) { window.localStorage.setItem(key, value); },
};

type State = {
  installed: InstalledPackage[];
  phase: "loading" | "ready" | "saving" | "storage" | "corrupt";
};
const initial: State = {installed: [], phase: "loading"};

/**
 * A failed read must never become an empty collection that overwrites the user's files.
 * Only publish a change to lab consumers after the host confirms the write.
 */
function makeRegistry(storage: CommunityStorage) {
  let current: State = initial;
  let revision = 0;
  const listeners = new Set<() => void>();
  const publish = (next: State) => {
    current = next;
    listeners.forEach(notify => notify());
  };
  const reload = async () => {
    if (current.phase === "saving") return;
    const ticket = ++revision;
    try {
      const source = await storage.get(COMMUNITY_KEY);
      if (ticket !== revision) return;
      try {
        const installed = parseInstalled(source);
        publish({installed, phase: "ready"});
      } catch {
        publish({installed: [], phase: "corrupt"});
      }
    } catch {
      if (ticket === revision) publish({installed: [], phase: "storage"});
    }
  };
  const commit = async (action: CommunityAction) => {
    if (current.phase !== "ready") throw new PackageError("busy");
    const previous = current;
    revision++;
    const pending: State = {...previous, phase: "saving"};
    publish(pending);
    try {
      const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
      const write = async () => {
        const read = async () => {
          const source = await storage.get(COMMUNITY_KEY);
          try {return {source, entries:parseInstalled(source)};}
          catch {throw new PackageError("corrupt");}
        };
        const before = await read();
        const conflict = (entries:InstalledPackage[]):never => {
          publish({installed:entries,phase:"ready"});
          throw new PackageError("busy");
        };
        if (encodeInstalled(before.entries) !== encodeInstalled(previous.installed)) conflict(before.entries);
        const installed = changeInstalled(before.entries,action);
        const payload = encodeInstalled(installed);
        // A host without Web Locks provides optimistic conflict detection only.
        if (!locks) {
          const current = await read();
          if (current.source !== before.source) conflict(current.entries);
        }
        await storage.set(COMMUNITY_KEY,payload);
        const after = await read();
        if (after.source !== payload) conflict(after.entries);
        publish({installed:after.entries,phase:"ready"});
      };
      if (locks) await locks.request(COMMUNITY_KEY,write);
      else await write();
    } catch (error) {
      if (error instanceof PackageError && error.code === "corrupt") {
        publish({installed: [], phase: "corrupt"});
      } else if (current === pending) {
        publish(previous);
      }
      throw error instanceof PackageError ? error : new PackageError("storage");
    }
  };
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {listeners.delete(listener);};
    },
    read: () => current,
    commit,
    reload,
  };
}

const stores = new WeakMap<CommunityStorage, ReturnType<typeof makeRegistry>>();
function registry(storage: CommunityStorage) {
  let result = stores.get(storage);
  if (!result) {
    result = makeRegistry(storage);
    stores.set(storage, result);
  }
  return result;
}

export function useCommunityRegistry(storage: CommunityStorage = browserStorage) {
  const db = registry(storage);
  const state = useSyncExternalStore(db.subscribe, db.read, () => initial);
  useEffect(() => {
    void db.reload();
    if (typeof window === "undefined") return;
    function onStorage(event: StorageEvent) {
      if (event.key === COMMUNITY_KEY || event.key === null) void db.reload();
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [db]);
  return {...state, commit: db.commit, reload: db.reload};
}

export function useCommunityComponents(storage?: CommunityStorage): CommunityComponent[] {
  const {installed} = useCommunityRegistry(storage);
  return useMemo(() => activeComponents(installed), [installed]);
}
