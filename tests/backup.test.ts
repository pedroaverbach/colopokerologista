import { describe, expect, it } from 'vitest';
import { loadContent } from '../src/content';
import * as G from '../src/engine/game';
import { parseBackup, serializeBackup } from '../src/store/backup';
import { clock, iso } from './helpers';

const demo = loadContent('demo');

describe('backup (critério 37)', () => {
  it('exporta e importa preservando ledger, domínio, revisão e rodada ativa', () => {
    let db = G.startRound(G.newDb(clock()), demo, 'bronze', clock());
    db = G.lockBets(G.revealQuestions(db, iso(0)), iso(0));
    db.state.activeRound!.cards.forEach((_c, i) => (db = G.setAnswer(db, i, { kind: 'unknown' })));
    db = G.closeRound(G.submitRound(db, iso(0)), iso(0));
    db = G.setBet(G.startRound(db, demo, 'bronze', clock(1)), 2, 2000);
    const restored = parseBackup(serializeBackup(db, 'demo', iso(1)));
    expect(restored.mode).toBe('demo');
    expect(restored.db).toEqual(db);
    expect(restored.db.state.activeRound!.cards[2].betCents).toBe(2000);
    expect(new Set(restored.db.ledger.map((t) => t.id)).size).toBe(db.ledger.length);
  });
  it('rejeita arquivo estranho, versão desconhecida e saldo que não confere', () => {
    const db = G.newDb(clock());
    const good = JSON.parse(serializeBackup(db, 'normal', iso(0)));
    expect(() => parseBackup('não é json')).toThrow(/JSON/);
    expect(() => parseBackup(JSON.stringify({ foo: 1 }))).toThrow(/não é um backup/);
    expect(() => parseBackup(JSON.stringify({ ...good, version: 99 }))).toThrow(/Versão/);
    expect(() => parseBackup(JSON.stringify({ ...good, db: { ...good.db, ledger: 'x' } }))).toThrow(/estrutura/);
    const tampered = structuredClone(good);
    tampered.db.state.profile.balanceCents = 99999900;
    expect(() => parseBackup(JSON.stringify(tampered))).toThrow(/saldo/);
    const dup = structuredClone(good);
    dup.db.ledger.push(dup.db.ledger[0]);
    expect(() => parseBackup(JSON.stringify(dup))).toThrow(/duplicados/);
  });
});
