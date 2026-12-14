// Contest labs keep their own records in an origin-local database. This never
// rewrites a legacy BAĞYT project, and a write resolves only on commit.
const dbName = 'bagyt-learning-records-v1';
const table = 'records';
let opening: Promise<IDBDatabase> | undefined;

function database(): Promise<IDBDatabase> {
  if (opening) return opening;
  const attempt = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(table)) request.result.createObjectStore(table);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => { blocked = true; reject(new Error('Storage is blocked')); };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; }
      db.onversionchange = () => { db.close(); opening = undefined; };
      resolve(db);
    };
  });
  opening = attempt;
  void attempt.catch(() => { if (opening === attempt) opening = undefined; });
  return attempt;
}

export const contestStorage = {
  async get(key: string): Promise<string | null> {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(table, 'readonly');
      const req = tx.objectStore(table).get(key);
      tx.onabort = () => reject(tx.error ?? new Error('Read aborted'));
      tx.oncomplete = () => {
        const value: unknown = req.result;
        if (value === undefined) resolve(null);
        else if (typeof value === 'string') resolve(value);
        else reject(new Error('Unknown record format'));
      };
    });
  },
  async set(key: string, value: string): Promise<void> {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(table, 'readwrite');
      tx.onabort = () => reject(tx.error ?? new Error('Write aborted'));
      tx.oncomplete = () => resolve();
      tx.objectStore(table).put(value, key);
    });
  },
};
