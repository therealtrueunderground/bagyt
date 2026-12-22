// Contest labs keep their own records in an origin-local database. This never
// rewrites a legacy BAĞYT project, and a write resolves only on commit.
const guestName = 'bagyt-learning-records-v1';
let dbName = guestName;
const table = 'records';
let opening: Promise<IDBDatabase> | undefined;

/** Own components belong to a person, not to the computer. The historical name stays with guests. */
export function useRecordsOwner(login: string | null) {
  const next = login ? guestName + ':' + login : guestName;
  if (next === dbName) return;
  dbName = next;
  void opening?.then(db => db.close(), () => {});
  opening = undefined;
}
export const dropRecords = (login: string) => new Promise<void>(resolve => {
  const request = indexedDB.deleteDatabase(guestName + ':' + login);
  request.onsuccess = request.onerror = request.onblocked = () => resolve();
});

const openRecords = (name: string) => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open(name, 1);
  request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(table)) request.result.createObjectStore(table); };
  request.onerror = () => reject(request.error);
  request.onsuccess = () => resolve(request.result);
});
/** Copies guest components to a person. What the person already has stays as it is. */
export async function takeRecords(login: string) {
  const from = await openRecords(guestName), rows: [IDBValidKey, unknown][] = [];
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = from.transaction(table, 'readonly'), cursor = tx.objectStore(table).openCursor();
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Read aborted'));
      cursor.onsuccess = () => { const row = cursor.result; if (row) { rows.push([row.key, row.value]); row.continue(); } };
    });
  } finally { from.close(); }
  if (!rows.length) return;
  const to = await openRecords(guestName + ':' + login);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = to.transaction(table, 'readwrite'), store = tx.objectStore(table);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Write aborted'));
      for (const [key, value] of rows) { const own = store.get(key); own.onsuccess = () => { if (own.result === undefined) store.put(value, key); }; }
    });
  } finally { to.close(); }
}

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
      const released=()=>{if(opening===attempt)opening=undefined;};
      db.onversionchange = () => { db.close(); released(); };
      db.onclose = released; // A backing-store fault must not poison every retry.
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
  // A read and the derived write share one serial IndexedDB transaction.
  // Do not resolve until commit; a transform error aborts without a write.
  async update(key: string, transform: (previous: string | null) => string, options?:IDBTransactionOptions): Promise<void> {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(table, 'readwrite', options);
      const records = tx.objectStore(table);
      const read = records.get(key);
      let failure: unknown;
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(failure ?? tx.error ?? new Error('Write aborted'));
      read.onsuccess = () => {
        try {
          const value: unknown = read.result;
          if (value !== undefined && typeof value !== 'string') throw new Error('Unknown record format');
          records.put(transform(value ?? null), key);
        } catch (error) {
          failure = error;
          tx.abort();
        }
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
