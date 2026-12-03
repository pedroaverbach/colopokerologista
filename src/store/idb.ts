/** IndexedDB: um registro de estado e quatro coleções. Cada gravação é uma única transação. */
import type { Db, PlayerState } from '../engine/types';

const COLLECTIONS = ['rounds', 'ledger', 'attempts', 'flags'] as const;
const STATE_KEY = 'main';

/** Prazo de cada operação: uma aba congelada pelo sistema não pode deixar o app esperando para sempre. */
const TIMEOUT_MS = 8000;

/** Gravação recusada porque outra aba gravou antes (rev diferente do esperado). */
export class StaleError extends Error {
  constructor() {
    super('Os dados mudaram em outra aba.');
  }
}

function withTimeout<T>(p: Promise<T>, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`o armazenamento do navegador não respondeu (${what}). Feche outras abas do jogo e tente de novo.`)), TIMEOUT_MS);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

function open(name: string): Promise<IDBDatabase> {
  const p = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('state');
      for (const c of COLLECTIONS) db.createObjectStore(c, { keyPath: 'id' });
    };
    req.onsuccess = () => {
      const db = req.result;
      // outra aba pedindo nova versão ou apagando: libera em vez de travá-la
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
  // se o prazo estourar e a conexão abrir depois, fecha-a para não segurar o banco
  p.catch(() => undefined);
  return withTimeout(p, 'abertura').catch((e) => {
    void p.then((db) => db.close(), () => undefined);
    throw e;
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

export async function loadDb(name: string): Promise<Db | null> {
  const idb = await open(name);
  try {
    const tx = idb.transaction(['state', ...COLLECTIONS]);
    const [state, rounds, ledger, attempts, flags] = await withTimeout(Promise.all([
      result<PlayerState | undefined>(tx.objectStore('state').get(STATE_KEY)),
      ...COLLECTIONS.map((c) => result<any[]>(tx.objectStore(c).getAll())),
    ]), 'leitura');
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

/**
 * Grava o estado e só os itens novos das coleções (são somente-acréscimo; sinalizações mudam de status).
 * Comparar-e-gravar na mesma transação: se o rev no disco não é o de `prev` (outra aba gravou), aborta com StaleError.
 * Transações de escrita no mesmo banco são serializadas pelo navegador, então isto substitui a trava entre abas.
 */
export async function saveDb(name: string, prev: Db | null, next: Db): Promise<void> {
  const idb = await open(name);
  try {
    const tx = idb.transaction(['state', ...COLLECTIONS], 'readwrite');
    const stateStore = tx.objectStore('state');
    let stale = false;
    const check = stateStore.get(STATE_KEY);
    check.onsuccess = () => {
      const onDisk = (check.result as PlayerState | undefined)?.rev ?? null;
      if (onDisk !== (prev ? prev.state.rev : null)) {
        stale = true;
        tx.abort();
        return;
      }
      stateStore.put(next.state, STATE_KEY);
      for (const c of COLLECTIONS) {
        const store = tx.objectStore(c);
        const known = c === 'flags' || !prev ? new Set<unknown>() : new Set<unknown>(prev[c]);
        for (const item of next[c]) if (!known.has(item)) store.put(item);
      }
    };
    try {
      await withTimeout(done(tx), 'gravação');
    } catch (e) {
      if (stale) throw new StaleError();
      try {
        tx.abort();
      } catch {
        /* já terminou */
      }
      throw e;
    }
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
    await withTimeout(done(tx), 'importação');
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
