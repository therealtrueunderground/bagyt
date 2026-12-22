import { countGuestWork, dropPersonalWork, projectMirror, takeGuestWork, useProjectOwner } from '@bagyt/project-store';
import { createProjectSync } from './project-sync.mjs';
import { dropDrafts, useDraftOwner } from './local-draft-store';
import { dropRecords, takeRecords, useRecordsOwner } from './contest-storage';
import { school } from './school-client.mjs';

// Notes, bookmarks and other traces stay in this browser, but each person has their own. Everything
// named here belongs to the computer or is already kept apart; the rest moves with the person.
const shared = /^bagyt(?:-language$|-help-mode$|-engineering-length-display|-active-guest-project|\.account\.|\.kept\.|\.own\.|\.projects\.|\.learning\.progress\.|\.review\.|\.reading\.v1\.body\.|:person:|:guest:draft:)/;
const ownRoot = (login: string) => 'bagyt.own.' + encodeURIComponent(login || '-guest') + '|';
function changeTraces(before: string, after: string, keep: boolean) {
  const keys = Object.keys(localStorage), root = ownRoot(before), next = ownRoot(after);
  const move = (from: string, to: string) => { const value = localStorage.getItem(from)!; localStorage.removeItem(from); localStorage.setItem(to, value); };
  if (!keep) for (const key of keys) if (key.startsWith('bagyt') && !shared.test(key)) move(key, root + key);
  for (const key of keys) if (key.startsWith(next)) {
    const name = key.slice(next.length);
    // The person already has a trace of this kind: the guest one is set aside, not overwritten.
    if (localStorage.getItem(name) !== null) move(name, root + name);
    move(key, name);
  }
  for (const key of Object.keys(sessionStorage)) if (key.startsWith('bagyt')) sessionStorage.removeItem(key);
}

type Request = (method: string, path: string, body?: unknown) => Promise<unknown>;
type Desk = { busy(slot: string): boolean; changed(slots: string[]): void };
let desk: Desk | undefined;
/** The open workspace tells which project is being edited and hears about versions from other devices. */
export function attachDesk(next: Desk) {
  desk = next;
  return () => { if (desk === next) desk = undefined; };
}
const suffix = () => document.documentElement.lang === 'kk' ? ' · осы құрылғы' : ' · с этого устройства';
const syncFor = (login: string, request: Request) =>
  createProjectSync({ storage: localStorage, shelf: projectMirror(login, suffix), request, login, busy: slot => desk?.busy(slot) ?? false });

export const accountProjects = {
  use(login: string | null) { useProjectOwner(login, login ? school.projectEdited : undefined); useDraftOwner(login); useRecordsOwner(login); },
  handOver: changeTraces,
  count: countGuestWork,
  async take(login: string) { await takeGuestWork(login); await takeRecords(login); },
  async sync(login: string, request: Request) {
    const result = await syncFor(login, request).run();
    if (result.pulled.length) desk?.changed(result.pulled);
    return result;
  },
  /** Unsaved drafts stay for the next sign-in; only deleting the account removes them. */
  async drop(login: string, forever: boolean) {
    syncFor(login, async () => undefined).forget();
    if (forever) {
      dropDrafts(login);
      for (const key of Object.keys(localStorage)) if (key.startsWith(ownRoot(login))) localStorage.removeItem(key);
      await dropRecords(login);
    }
    await dropPersonalWork(login);
  },
};
