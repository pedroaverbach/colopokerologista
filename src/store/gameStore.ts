/**
 * Estado do jogo em memória + persistência. Toda mudança passa por `mutate`:
 * trava entre abas, confere se a cópia em memória está atual, aplica a função pura e grava em uma transação.
 */
import { useSyncExternalStore } from 'react';
import { loadContent } from '../content';
import * as G from '../engine/game';
import type { Answer, ContentBundle, ContentMode, Db } from '../engine/types';
import { parseBackup, serializeBackup } from './backup';
import { StaleError, deleteDb, loadDb, replaceDb, saveDb } from './idb';

const MODE_KEY = 'colopoker.mode';
const DB_NAME: Record<ContentMode, string> = { normal: 'colopoker', demo: 'colopoker-demo' };

export interface Snapshot {
  status: 'loading' | 'ready' | 'error';
  error?: string;
  mode: ContentMode;
  content: ContentBundle;
  db: Db;
}

/** A demonstração saiu da interface quando o banco do livro entrou: o app sempre abre no jogo real. */
function readMode(): ContentMode {
  try {
    localStorage.removeItem(MODE_KEY);
  } catch {
    /* sem armazenamento: segue no jogo real */
  }
  return 'normal';
}

export function makeClock(): G.Clock {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  return { now: new Date().toISOString(), id: `${Date.now().toString(36)}${seed.toString(36)}`, seed };
}

let snapshot: Snapshot = { status: 'loading', mode: readMode(), content: loadContent(readMode()), db: G.newDb(makeClock()) };
const listeners = new Set<() => void>();
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('colopoker') : null;

function set(next: Partial<Snapshot>): void {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((l) => l());
}

/**
 * Fila dentro da aba: uma operação por vez. Entre abas não há trava (uma aba congelada pelo Android
 * segurava a trava e o app inteiro parava); a consistência vem do comparar-e-gravar de saveDb.
 */
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

async function loadNow(): Promise<void> {
  const mode = readMode();
  const name = DB_NAME[mode];
  try {
    let db = await loadDb(name);
    if (!db) {
      db = G.newDb(makeClock());
      try {
        await saveDb(name, null, db);
      } catch (e) {
        if (!(e instanceof StaleError)) throw e;
        db = (await loadDb(name)) ?? db; // outra aba criou ao mesmo tempo
      }
    }
    set({ status: 'ready', error: undefined, mode, content: loadContent(mode), db });
  } catch (e) {
    set({ status: 'error', error: e instanceof Error ? e.message : String(e) });
  }
}
const load = (): Promise<void> => serial(loadNow);

/** Aplica uma operação pura do motor e grava. Erros de regra (GameError) sobem para a tela. */
export function mutate(fn: (db: Db) => Db): Promise<void> {
  const name = DB_NAME[snapshot.mode];
  return serial(async () => {
    for (let attempt = 0; ; attempt++) {
      const current = snapshot.db;
      const applied = fn(current);
      if (applied === current) return;
      const next = { ...applied, state: { ...applied.state, rev: current.state.rev + 1 } };
      try {
        await saveDb(name, current, next);
      } catch (e) {
        if (!(e instanceof StaleError) || attempt >= 2) throw e;
        // outra aba gravou antes: parte do que está no disco e reaplica a regra
        const fresh = await loadDb(name);
        if (fresh) set({ db: fresh });
        continue;
      }
      set({ db: next });
      channel?.postMessage('changed');
      return;
    }
  });
}

channel?.addEventListener('message', () => void load());

export const actions = {
  startRound: (tableId: string) => mutate((db) => G.startRound(db, snapshot.content, tableId, makeClock())),
  setBet: (index: number, cents: number) => mutate((db) => G.setBet(db, index, cents)),
  reveal: () => mutate((db) => G.revealQuestions(db, makeClock().now)),
  buy: (index: number) => mutate((db) => G.buyOptions(db, index)),
  lock: () => mutate((db) => G.lockBets(db, makeClock().now)),
  answer: (index: number, answer: Answer | null) => mutate((db) => G.setAnswer(db, index, answer)),
  submit: () => mutate((db) => G.submitRound(db, makeClock().now)),
  forfeit: () => mutate((db) => G.forfeitRound(db, makeClock().now)),
  closeResults: () => mutate((db) => G.closeRound(db, makeClock().now)),
  restart: () => mutate((db) => G.restartAfterBankruptcy(db, makeClock())),
  flag: (questionId: string, questionVersion: number, roundId: string, note: string) =>
    mutate((db) => {
      const c = makeClock();
      return G.flagQuestion(db, { id: `f_${c.id}`, at: c.now, questionId, questionVersion, roundId, note });
    }),
  confirmDefect: (flagId: string) => mutate((db) => G.confirmDefect(db, flagId, makeClock().now)),
  dismissFlag: (flagId: string) => mutate((db) => G.dismissFlag(db, flagId)),

  async setMode(mode: ContentMode): Promise<void> {
    localStorage.setItem(MODE_KEY, mode);
    set({ status: 'loading' });
    await load();
    channel?.postMessage('changed');
  },
  /** Só a demonstração pode ser zerada: no jogo real não existe reinício gratuito. */
  async resetDemo(): Promise<void> {
    if (snapshot.mode !== 'demo') return;
    await deleteDb(DB_NAME.demo);
    await load();
    channel?.postMessage('changed');
  },
  exportBackup(): string {
    return serializeBackup(snapshot.db, snapshot.mode, new Date().toISOString());
  },
  /** Substitui o progresso do modo correspondente ao backup. */
  async importBackup(text: string): Promise<ContentMode> {
    const backup = parseBackup(text);
    await replaceDb(DB_NAME[backup.mode], backup.db);
    await actions.setMode(backup.mode);
    return backup.mode;
  },
};

export function useGame(): Snapshot {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snapshot,
  );
}

export function initStore(): void {
  void load();
}

/** Tela de erro: tenta abrir os dados de novo. */
export function retryLoad(): void {
  set({ status: 'loading', error: undefined });
  void load();
}
