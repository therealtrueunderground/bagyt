// Keeps laboratory projects in the browser and in the account the same. The browser copy stays
// the working one. Two devices never overwrite each other: when both changed a project, the
// account version keeps its place and this device's version becomes a separate project.
export const projectsKey = login => 'bagyt.projects.' + login;
const plain = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/**
 * @param storage localStorage or a stand-in; remembers what was exchanged, never project content
 * @param shelf local projects of one person:
 *   heads() -> [{ slot, stamp, trashed }], read(slot) -> { stamp, trashed, text },
 *   write(slot, expectedStamp | null, text, trashed) -> stamp (rejects when the slot changed meanwhile),
 *   copy(text) -> slot
 * @param busy tells whether a project is being edited right now; it is then left for later
 */
export function createProjectSync({ storage, shelf, request, login, busy = () => false }) {
  const key = projectsKey(login);
  const read = () => { try { const data = JSON.parse(storage.getItem(key) ?? '{}'); return plain(data) ? data : {}; } catch { return {}; } };
  const settle = (slot, rev, stamp) => storage.setItem(key, JSON.stringify({ ...read(), [slot]: { rev, stamp } }));

  /** Resolves with what happened: slots changed here, slots that wait and the first refusal. */
  async function run() {
    const pulled = [], waiting = [], refused = [];
    const push = async (slot, base) => {
      const mine = await shelf.read(slot);
      const { rev } = await request('PUT', '/api/projects/' + slot, { base, trashed: mine.trashed, body: mine.text });
      settle(slot, rev, mine.stamp);
    };
    const pull = async (slot, stamp, remote) => { settle(slot, remote.rev, await shelf.write(slot, stamp, remote.body, remote.trashed)); pulled.push(slot); };
    const both = async (slot, remote) => {
      const mine = await shelf.read(slot);
      if (mine.text === remote.body) {
        // Only the bin differs. A project that somebody still wants stays on the shelf.
        if (mine.trashed === remote.trashed) return settle(slot, remote.rev, mine.stamp);
        return mine.trashed ? pull(slot, mine.stamp, remote) : push(slot, remote.rev);
      }
      const copy = await shelf.copy(mine.text);
      pulled.push(copy);
      await pull(slot, mine.stamp, remote);
      await push(copy, 0);
    };
    const one = async (slot, local, remote) => {
      const last = read()[slot], edited = Boolean(local) && local.stamp !== last?.stamp, newer = Boolean(remote) && remote.rev !== (last?.rev ?? 0);
      if (local && !remote) return push(slot, 0);
      if (!edited && !newer) return;
      if (newer && busy(slot)) return void waiting.push(slot);
      if (!newer) {
        try { return await push(slot, remote.rev); }
        catch (error) { if (error?.reason !== 'conflict') throw error; return busy(slot) ? void waiting.push(slot) : both(slot, error.data); }
      }
      const full = await request('GET', '/api/projects/' + slot);
      return edited ? both(slot, full) : pull(slot, local?.stamp ?? null, full);
    };
    const remote = new Map((await request('GET', '/api/projects')).projects.map(row => [row.slot, row])), local = new Map((await shelf.heads()).map(row => [row.slot, row]));
    for (const slot of new Set([...local.keys(), ...remote.keys()])) {
      try { await one(slot, local.get(slot), remote.get(slot)); }
      catch (error) {
        if (error?.status === 401 || error?.reason === 'network' || error?.reason === 'absent' || error?.reason === 'slow-down') throw error;
        // An edit made during the exchange, or one project the account cannot take, must not stop the others.
        if (error?.name === 'VersionError') waiting.push(slot); else refused.push({ slot, reason: error?.reason ?? 'unreadable' });
      }
    }
    return { pulled, waiting, refused };
  }
  return { run, forget: () => storage.removeItem(key) };
}
