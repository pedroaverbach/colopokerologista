/** IndexedDB: um registro de estado e quatro coleções. Cada gravação é uma única transação. */
import type { Db, PlayerState } from '../engine/types';

const COLLECTIONS = ['rounds', 'ledger', 'attempts', 'flags'] as const;
const STATE_KEY = 'main';

function open(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('state');
      for (const c of COLLECTIONS) db.createObjectStore(c, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const done = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transação abortada'));
  });
const result = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

export async function readRev(name: string): Promise<number | null> {
  const idb = await open(name);
  try {
    const state = await result<PlayerState | undefined>(idb.transaction('state').objectStore('state').get(STATE_KEY));
    return state ? state.rev : null;
  } finally {
    idb.close();
  }
}

export async function loadDb(name: string): Promise<Db | null> {
  const idb = await open(name);
  try {
    const tx = idb.transaction(['state', ...COLLECTIONS]);
    const [state, rounds, ledger, attempts, flags] = await Promise.all([
      result<PlayerState | undefined>(tx.objectStore('state').get(STATE_KEY)),
      ...COLLECTIONS.map((c) => result<any[]>(tx.objectStore(c).getAll())),
    ]);
    if (!state) return null;
    const byTime = (a: { at?: string; id: string }, b: { at?: string; id: string }) => (a.at ?? '').localeCompare(b.at ?? '') || a.id.localeCompare(b.id);
    return {
      state,
      rounds: (rounds as Db['rounds']).sort((a, b) => a.number - b.number),
      ledger: (ledger as Db['ledger']).sort((a, b) => a.at.localeCompare(b.at)),
      attempts: (attempts as Db['attempts']).sort(byTime),
      flags: (flags as Db['flags']).sort(byTime),
    };
  } finally {
    idb.close();
  }
}

/** Grava o estado e só os itens novos das coleções (são somente-acréscimo; sinalizações mudam de status). */
export async function saveDb(name: string, prev: Db | null, next: Db): Promise<void> {
  const idb = await open(name);
  try {
    const tx = idb.transaction(['state', ...COLLECTIONS], 'readwrite');
    tx.objectStore('state').put(next.state, STATE_KEY);
    for (const c of COLLECTIONS) {
      const store = tx.objectStore(c);
      const known = c === 'flags' || !prev ? new Set<unknown>() : new Set<unknown>(prev[c]);
      for (const item of next[c]) if (!known.has(item)) store.put(item);
    }
    await done(tx);
  } finally {
    idb.close();
  }
}

/** Substitui todo o conteúdo (importação de backup). */
export async function replaceDb(name: string, db: Db): Promise<void> {
  const idb = await open(name);
  try {
    const tx = idb.transaction(['state', ...COLLECTIONS], 'readwrite');
    tx.objectStore('state').clear();
    tx.objectStore('state').put(db.state, STATE_KEY);
    for (const c of COLLECTIONS) {
      const store = tx.objectStore(c);
      store.clear();
      for (const item of db[c]) store.put(item);
    }
    await done(tx);
  } finally {
    idb.close();
  }
}

export function deleteDb(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}
