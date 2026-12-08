// غلاف بسيط وآمن لـ IndexedDB. كل عملية حفظ لمستند تتم في معاملة واحدة
// (ذرّية): إما أن تُحفظ الملفات والسجل معاً أو لا يُحفظ شيء، لحماية الأرشيف من التلف عند الانقطاع.

const DB_NAME = 'arshifi-smart';
const DB_VERSION = 1;

export type StoreName = 'folders' | 'docs' | 'blobs' | 'reminders' | 'rules' | 'jobs' | 'kv';
export const STORES: StoreName[] = ['folders', 'docs', 'blobs', 'reminders', 'rules', 'jobs', 'kv'];

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('folders')) db.createObjectStore('folders', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('docs')) {
        const s = db.createObjectStore('docs', { keyPath: 'id' });
        s.createIndex('folderId', 'folderId');
        s.createIndex('createdAt', 'createdAt');
      }
      if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('reminders')) db.createObjectStore('reminders', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('rules')) db.createObjectStore('rules', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('jobs')) db.createObjectStore('jobs', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'key' });
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB blocked'));
  });
  return dbPromise;
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

export async function get<T>(store: StoreName, key: string): Promise<T | undefined> {
  const db = await openDB();
  return wrap(db.transaction(store).objectStore(store).get(key)) as Promise<T | undefined>;
}

export async function getAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDB();
  return wrap(db.transaction(store).objectStore(store).getAll()) as Promise<T[]>;
}

export async function getAllKeys(store: StoreName): Promise<string[]> {
  const db = await openDB();
  return wrap(db.transaction(store).objectStore(store).getAllKeys()) as Promise<string[]>;
}

export async function put<T>(store: StoreName, value: T): Promise<void> {
  const db = await openDB();
  await wrap(db.transaction(store, 'readwrite').objectStore(store).put(value));
}

export async function del(store: StoreName, key: string): Promise<void> {
  const db = await openDB();
  await wrap(db.transaction(store, 'readwrite').objectStore(store).delete(key));
}

export async function clearStore(store: StoreName): Promise<void> {
  const db = await openDB();
  await wrap(db.transaction(store, 'readwrite').objectStore(store).clear());
}

export interface TxOps {
  put: Array<{ store: StoreName; value: unknown }>;
  del?: Array<{ store: StoreName; key: string }>;
}

/** معاملة ذرية متعددة المخازن */
export async function atomic(ops: TxOps): Promise<void> {
  const db = await openDB();
  const names = Array.from(new Set([...ops.put.map(o => o.store), ...(ops.del || []).map(o => o.store)]));
  if (!names.length) return;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(names, 'readwrite', { durability: 'strict' } as IDBTransactionOptions);
    for (const o of ops.put) tx.objectStore(o.store).put(o.value);
    for (const o of ops.del || []) tx.objectStore(o.store).delete(o.key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('aborted'));
  });
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  const r = await get<{ key: string; value: T }>('kv', key);
  return r?.value;
}
export async function kvSet<T>(key: string, value: T): Promise<void> {
  await put('kv', { key, value });
}

export async function deleteDatabase(): Promise<void> {
  if (dbPromise) { (await dbPromise).close(); dbPromise = null; }
  await new Promise<void>((res, rej) => {
    const r = indexedDB.deleteDatabase(DB_NAME);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
    r.onblocked = () => res();
  });
}

export async function countDocsByFolder(): Promise<Map<string, { count: number; size: number }>> {
  const docs = await getAll<{ folderId: string; size: number; deletedAt: number | null }>('docs');
  const m = new Map<string, { count: number; size: number }>();
  for (const d of docs) {
    if (d.deletedAt) continue;
    const e = m.get(d.folderId) || { count: 0, size: 0 };
    e.count++; e.size += d.size || 0;
    m.set(d.folderId, e);
  }
  return m;
}
