import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../src/content';
import * as G from '../src/engine/game';
import type { Db } from '../src/engine/types';
import { StaleError, loadDb, saveDb } from '../src/store/idb';
import { clock } from './helpers';

const content = loadContent('demo');
const bump = (db: Db) => ({ ...db, state: { ...db.state, rev: db.state.rev + 1 } });

describe('persistência sem trava entre abas', () => {
  it('grava em sequência e relê o mesmo estado', async () => {
    const a = G.newDb(clock());
    await saveDb('t1', null, a);
    const b = bump(G.startRound(a, content, 'bronze', clock(1)));
    await saveDb('t1', a, b);
    const c = bump(G.setBet(b, 0, 2000));
    await saveDb('t1', b, c);
    const disk = await loadDb('t1');
    expect(disk?.state.rev).toBe(c.state.rev);
    expect(disk?.state.activeRound?.cards[0].betCents).toBe(2000);
  });

  it('recusa gravação feita a partir de cópia desatualizada (outra aba gravou antes)', async () => {
    const a = G.newDb(clock());
    await saveDb('t2', null, a);
    const fromTabA = bump(G.startRound(a, content, 'bronze', clock(1)));
    await saveDb('t2', a, fromTabA);
    const fromTabB = bump(G.startRound(a, content, 'bronze', clock(2)));
    await expect(saveDb('t2', a, fromTabB)).rejects.toBeInstanceOf(StaleError);
    expect((await loadDb('t2'))?.state.activeRound?.id).toBe(fromTabA.state.activeRound?.id);
  });

  it('não cria o banco duas vezes quando duas abas abrem juntas', async () => {
    await saveDb('t3', null, G.newDb(clock()));
    await expect(saveDb('t3', null, G.newDb(clock(1)))).rejects.toBeInstanceOf(StaleError);
  });
});
