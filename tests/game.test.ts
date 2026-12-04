import { describe, expect, it } from 'vitest';
import { ECONOMY } from '../src/config/economy';
import { loadContent } from '../src/content';
import * as G from '../src/engine/game';
import { conceptEstimate, subtopicEstimate } from '../src/engine/mastery';
import { toCents } from '../src/engine/money';
import { multiplierMilli } from '../src/engine/multiplier';
import { canEnter, isBankrupt, tables } from '../src/engine/tables';
import type { Answer, Db, Question } from '../src/engine/types';
import { clock, iso } from './helpers';

const demo = loadContent('demo');
const normal = loadContent('normal');

const rightAnswer = (q: Question): Answer =>
  q.answerType === 'number' ? { kind: 'number', value: q.numeric!.value } : { kind: 'entities', entityIds: q.acceptedAnswerSets![0] };

/** Joga uma rodada inteira no ante; `correct(i, q)` decide se acerta a carta. */
function play(db: Db, day: number, correct: (i: number, q: Question) => boolean, tableId = 'bronze'): Db {
  db = G.startRound(db, demo, tableId, clock(day));
  db = G.revealQuestions(db, iso(day));
  db = G.lockBets(db, iso(day));
  db.state.activeRound!.cards.forEach((c, i) => {
    db = G.setAnswer(db, i, correct(i, c.question) ? rightAnswer(c.question) : { kind: 'unknown' });
  });
  db = G.submitRound(db, iso(day));
  return G.closeRound(db, iso(day));
}
const withBalance = (db: Db, chips: number): Db => ({
  ...db,
  state: { ...db.state, profile: { ...db.state.profile, balanceCents: toCents(chips) } },
  ledger: [...db.ledger, { id: `adj${chips}`, at: iso(0), type: 'compensation', cycleId: 'x', deltaCents: toCents(chips) - db.state.profile.balanceCents, balanceAfterCents: toCents(chips) }],
});

describe('perfil e mesas', () => {
  it('novo jogador: exatamente 100 fichas, sem histórico (critério 1)', () => {
    const db = G.newDb(clock());
    expect(db.state.profile.balanceCents).toBe(10000);
    expect(db.attempts).toHaveLength(0);
    expect(db.rounds).toHaveLength(0);
    expect(db.state.mastery).toEqual({});
    expect(G.ledgerBalance(db)).toBe(10000);
  });
  it('com 580 fichas: Bronze e Prata abertas, demais bloqueadas (critério 20)', () => {
    expect(tables().map((t) => canEnter(t, toCents(580)))).toEqual([true, true, false, false, false]);
  });
  it('Bronze joga com 25; 24,99 é falência operacional (critério 23)', () => {
    expect(canEnter(tables()[0], 2500)).toBe(true);
    expect(isBankrupt(2500)).toBe(false);
    expect(isBankrupt(2499)).toBe(true);
  });
  it('ante de cada mesa entra na aposta, sem taxa de entrada (critérios 2 e 21)', () => {
    let db = withBalance(G.newDb(clock()), 600);
    db = G.startRound(db, demo, 'prata', clock());
    const r = db.state.activeRound!;
    expect(r.cards.map((c) => c.betCents)).toEqual([1000, 1000, 1000, 1000, 1000]);
    expect(r.openingBalanceCents).toBe(60000);
    expect(db.state.profile.balanceCents).toBe(60000);
    expect(db.state.profile.highestTableId).toBe('prata');
  });
  it('mesa bloqueada não inicia rodada; maior mesa histórica permanece (critério 22)', () => {
    let db = withBalance(G.newDb(clock()), 600);
    db = play(db, 0, () => false, 'prata'); // perde 50
    db = withBalance(db, 400);
    expect(() => G.startRound(db, demo, 'prata', clock())).toThrow(/insuficiente/);
    expect(db.state.profile.highestTableId).toBe('prata');
    expect(() => G.startRound(db, demo, 'ouro', clock())).toThrow();
  });
});

describe('rodada completa, ledger e idempotência', () => {
  it('liquida uma vez só e mantém saldo = soma do ledger (critério 19)', () => {
    let db = G.startRound(G.newDb(clock()), demo, 'bronze', clock());
    db = G.lockBets(G.revealQuestions(db, iso(0)), iso(0));
    db.state.activeRound!.cards.forEach((c, i) => (db = G.setAnswer(db, i, rightAnswer(c.question))));
    const once = G.submitRound(db, iso(0));
    const twice = G.submitRound(once, iso(0));
    expect(twice).toBe(once);
    expect(once.ledger.filter((t) => t.type === 'round_settlement')).toHaveLength(1);
    expect(once.attempts).toHaveLength(5);
    const expected = 7500 + once.state.activeRound!.cards.reduce((s, c) => s + Math.floor((500 * c.mOriginalMilli + 500) / 1000), 0);
    expect(once.state.profile.balanceCents).toBe(expected);
    expect(G.ledgerBalance(once)).toBe(expected);
    const closed = G.closeRound(once, iso(0));
    expect(closed.state.activeRound).toBeNull();
    expect(closed.rounds).toHaveLength(1);
    expect(G.closeRound(G.submitRound({ ...closed, state: { ...closed.state, activeRound: once.state.activeRound } }, iso(0)), iso(0)).rounds).toHaveLength(1);
  });
  it('não distribui nova mão com rodada ativa; a rodada guardada é a mesma após "reload" (critério 26)', () => {
    const db = G.startRound(G.newDb(clock()), demo, 'bronze', clock());
    expect(() => G.startRound(db, demo, 'bronze', clock())).toThrow();
    const reloaded: Db = JSON.parse(JSON.stringify(db));
    expect(reloaded.state.activeRound).toEqual(db.state.activeRound);
  });
  it('desistência preserva só a reserva e não registra tentativas (critério 26)', () => {
    let db = G.startRound(G.newDb(clock()), demo, 'bronze', clock());
    db = G.setBet(db, 0, 3000);
    db = G.forfeitRound(G.revealQuestions(db, iso(0)), iso(0));
    expect(db.state.profile.balanceCents).toBe(5000);
    expect(db.attempts).toHaveLength(0);
    expect(db.state.mastery).toEqual({});
    expect(db.state.activeRound).toBeNull();
    expect(G.ledgerBalance(db)).toBe(5000);
  });
});

describe('falência', () => {
  it('reinício só na falência, substitui o saldo e preserva histórico (critérios 24 e 25)', () => {
    let db = G.newDb(clock());
    expect(() => G.restartAfterBankruptcy(db, clock())).toThrow(/reinício/);
    for (let day = 0; !G.bankrupt(db); day++) db = play(db, day, () => false);
    expect(db.state.profile.balanceCents).toBe(0);
    db = withBalance(db, 12.5);
    const attempts = db.attempts.length;
    const mastery = db.state.mastery;
    db = G.restartAfterBankruptcy(db, clock(10));
    expect(db.state.profile.balanceCents).toBe(10000);
    expect(db.state.profile.bankruptcies).toBe(1);
    expect(db.state.cycles).toHaveLength(2);
    expect(db.attempts).toHaveLength(attempts);
    expect(db.state.mastery).toBe(mastery);
    expect(db.ledger.at(-1)).toMatchObject({ type: 'bankruptcy_reset', deltaCents: 8750, balanceAfterCents: 10000 });
    expect(() => G.restartAfterBankruptcy(db, clock(10))).toThrow();
  });
});

describe('seleção de cartas', () => {
  it('modo normal só usa questões aprovadas; fixtures ficam de fora (critério 30)', () => {
    expect(normal.questions.every((q) => q.status === 'approved' && !q.fixture)).toBe(true);
    expect(demo.questions.every((q) => q.fixture && q.status === 'draft')).toBe(true);
    if (normal.questions.length < 5) expect(() => G.startRound(G.newDb(clock()), normal, 'bronze', clock())).toThrow(/insuficiente/);
  });
  it('cinco cartas distintas, de conceitos distintos, com M congelado (critério 32)', () => {
    for (let i = 0; i < 40; i++) {
      const r = G.startRound(G.newDb(clock()), demo, 'bronze', clock()).state.activeRound!;
      expect(new Set(r.cards.map((c) => c.question.id)).size).toBe(5);
      expect(new Set(r.cards.map((c) => c.question.conceptIds[0])).size).toBe(5);
      expect(r.cards.every((c) => c.question.difficulty !== 'expert')).toBe(true); // Bronze: 0% especialista
      for (const c of r.cards) expect(c.mOriginalMilli).toBe(Math.round(ECONOMY.baseMultiplier[c.question.difficulty] * 1000));
    }
  });
  it('mesma seed, mesma mão', () => {
    const c = clock();
    const a = G.startRound(G.newDb(c), demo, 'bronze', c).state.activeRound!;
    const b = G.startRound(G.newDb(c), demo, 'bronze', c).state.activeRound!;
    expect(a.cards.map((x) => [x.question.id, x.optionOrder])).toEqual(b.cards.map((x) => [x.question.id, x.optionOrder]));
  });
  it('evita repetir questão vista há poucos dias quando há alternativa (critério 35)', () => {
    let db = play(G.newDb(clock()), 0, () => true);
    const first = db.rounds[0].cards.map((c) => c.question.id);
    db = G.startRound(db, demo, 'bronze', clock(1));
    expect(db.state.activeRound!.cards.some((c) => first.includes(c.question.id))).toBe(false);
  });
});

describe('domínio e multiplicador', () => {
  it('com domínio neutro M = M base; domínio alto reduz, baixo aumenta', () => {
    expect(multiplierMilli({ difficulty: 'hard', d: 0.5 })).toBe(2200);
    expect(multiplierMilli({ difficulty: 'hard', d: 0.9 })).toBe(1720);
    expect(multiplierMilli({ difficulty: 'hard', d: 0.1 })).toBe(2680);
    expect(multiplierMilli({ difficulty: 'easy', d: 1 })).toBe(1150);
    expect(multiplierMilli({ difficulty: 'expert', d: 0, reviewBonus: 0.25 })).toBe(4000);
  });
  it('limita a variação a 10% do último M comparável', () => {
    expect(multiplierMilli({ difficulty: 'hard', d: 0.1, lastMilli: 2000 })).toBe(2200);
    expect(multiplierMilli({ difficulty: 'hard', d: 1, lastMilli: 2000 })).toBe(1800);
  });
  it('acertos repetidos reduzem a recompensa do conceito; erro em um subtema não derruba outro (critérios 33 e 34)', () => {
    let db = G.newDb(clock());
    for (let i = 0; i < 12; i++) db = play(db, i * 10, (_i, q) => q.topicId !== 'orificiais');
    const now = iso(120);
    const seen = [...new Set(db.attempts.map((a) => a.conceptIds[0]))];
    const strong = seen.find((c) => db.attempts.some((a) => a.conceptIds[0] === c && a.topicId === 'oncologia'))!;
    expect(conceptEstimate(db.state, demo, strong, now).d).toBeGreaterThan(0.55);
    expect(subtopicEstimate(db.state, demo, 'ori_hemorroidas', now).d).toBeLessThanOrEqual(0.5);
    expect(subtopicEstimate(db.state, demo, 'ana_vascular', now).d).toBeGreaterThanOrEqual(0.5);
    // um subtema nunca observado continua no prior
    const untouched = demo.subtopics.find((s) => !db.attempts.some((a) => a.subtopicId === s.id));
    if (untouched) expect(subtopicEstimate(db.state, demo, untouched.id, now).d).toBe(0.5);
  });
  it('toda resposta é por alternativa e o acerto conta como acerto pleno; carta realocada fica registrada', () => {
    let db = G.startRound(G.newDb(clock()), demo, 'bronze', clock());
    db = G.revealQuestions(db, iso(0));
    db = G.setBet(db, 0, db.state.activeRound!.cards[0].betCents + 500);
    db = G.lockBets(db, iso(0));
    db.state.activeRound!.cards.forEach((c, i) => {
      db = G.setAnswer(db, i, { kind: 'options', optionIds: c.question.correctOptionIds });
    });
    db = G.submitRound(db, iso(0));
    expect(db.attempts.map((a) => a.outcome)).toEqual(Array(5).fill('correct_spontaneous'));
    expect(db.attempts.map((a) => a.bought)).toEqual([true, false, false, false, false]);
    const cards = db.state.activeRound!.cards;
    expect(db.state.mastery[cards[0].question.conceptIds[0]][0].value).toBe(1);
  });
  it('erro agenda revisão para o dia seguinte', () => {
    const db = play(G.newDb(clock()), 0, () => false);
    const concept = db.attempts[0].conceptIds[0];
    expect(db.state.reviews[concept].step).toBe(0);
    expect(Date.parse(db.state.reviews[concept].dueAt) - Date.parse(iso(0))).toBe(86_400_000);
  });
});

describe('sinalização e anulação', () => {
  it('sinalizar não muda o resultado; defeito confirmado compensa pelo ledger e suspende a questão', () => {
    let db = play(G.newDb(clock()), 0, () => false);
    const a = db.attempts[0];
    const before = db.state.profile.balanceCents;
    db = G.flagQuestion(db, { id: 'f1', at: iso(0), questionId: a.questionId, questionVersion: 1, roundId: a.roundId, note: 'ambígua' });
    expect(db.state.profile.balanceCents).toBe(before);
    db = G.confirmDefect(db, 'f1', iso(1));
    expect(db.state.profile.balanceCents).toBe(before + a.finalBetCents);
    expect(db.state.suspendedQuestionIds).toContain(a.questionId);
    expect(db.state.mastery[a.conceptIds[0]]).toEqual([]);
    expect(db.attempts[0]).toBe(a); // histórico não é reescrito
    expect(G.ledgerBalance(db)).toBe(db.state.profile.balanceCents);
    expect(G.confirmDefect(db, 'f1', iso(1))).toBe(db);
    for (let i = 0; i < 20; i++) {
      const r = G.startRound(db, demo, 'bronze', clock(30 + i)).state.activeRound!;
      expect(r.cards.some((c) => c.question.id === a.questionId)).toBe(false);
    }
  });
});
