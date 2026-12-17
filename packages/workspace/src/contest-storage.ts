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
