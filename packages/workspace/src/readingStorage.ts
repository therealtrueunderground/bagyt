import { bookKey } from './readingCore'
import type { ReadingStorage } from './readingCore'

/** Keep the existing small shelf key and previously imported TXT books readable.
 * New bodies use IndexedDB when available, not the much smaller localStorage
 * quota. No cross-device sync, external data, service worker or network calls.
 * A host-provided storage adapter always takes precedence over this default.
 */
const storeName = 'bodies'
const isImport = (key: string) => key.startsWith(bookKey('local-'))

async function body(key: string, value?: string): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open('bagyt.reading.local.v1', 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(storeName)) db.createObjectStore(storeName)
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('busy'))
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      try {
        const tx = db.transaction(storeName, value === undefined ? 'readonly' : 'readwrite')
        const table = tx.objectStore(storeName)
        const operation = value === undefined ? table.get(key) : table.put(value, key)
        tx.oncomplete = () => {
          db.close()
          const item: unknown = operation.result
          resolve(value === undefined && typeof item === 'string' ? item : null)
        }
        tx.onabort = () => { db.close(); reject(tx.error ?? new Error('storage')) }
      } catch (error) { db.close(); reject(error) }
    }
  })
}

export const browserReadingStorage: ReadingStorage = {
  async update(key, transform) {
    const commit = () => window.localStorage.setItem(key, transform(window.localStorage.getItem(key)))
    if (navigator.locks) await navigator.locks.request(key, commit)
    else commit()
  },
  get: async key => {
    const local = window.localStorage.getItem(key)
    if (local !== null || !isImport(key) || !window.indexedDB) return local
    return body(key)
  },
  set: async (key, value) => {
    if (isImport(key) && window.indexedDB) {
      await body(key, value)
      return
    }
    window.localStorage.setItem(key, value)
  },
}
