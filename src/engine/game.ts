/**
 * Operações sobre o banco do jogador (Db). Puras: devolvem um novo Db.
 * O saldo do perfil só muda junto com um lançamento no ledger.
 */
import { ECONOMY } from '../config/economy';
import { dealCards } from './dealer';
import { addObservation, nextReview, observationValue } from './mastery';
import { toCents } from './money';
import { multiplierKey } from './multiplier';
import * as R from './round';
import { anteCents, canEnter, isBankrupt, tableById, tableRank } from './tables';
import { GameError, type ContentBundle, type Db, type Flag, type LedgerTx, type PlayerState, type Round } from './types';

export interface Clock { now: string; id: string; seed: number }

export function newDb(clock: Clock): Db {
  const start = toCents(ECONOMY.startingBalance);
  const cycleId = `c_${clock.id}`;
  const state: PlayerState = {
    schemaVersion: 1,
    rev: 0,
    profile: {
      createdAt: clock.now,
      balanceCents: start,
      maxBalanceCents: start,
      bankruptcies: 0,
      cycleId,
      highestTableId: null,
      roundsPlayed: 0,
    },
    cycles: [{ id: cycleId, startedAt: clock.now, startBalanceCents: start, maxBalanceCents: start, rounds: 0 }],
    activeRound: null,
    mastery: {},
    reviews: {},
    lastMultipliers: {},
    questionSeen: {},
    suspendedQuestionIds: [],
    annulledAttemptIds: [],
  };
  const tx: LedgerTx = {
    id: `start:${cycleId}`, at: clock.now, type: 'cycle_start', cycleId, deltaCents: start, balanceAfterCents: start,
  };
  return { state, rounds: [], ledger: [tx], attempts: [], flags: [] };
}

/** Aplica um lançamento e mantém saldo, máximo histórico e ciclo coerentes. */
function post(db: Db, tx: Omit<LedgerTx, 'balanceAfterCents' | 'cycleId'>, state: PlayerState = db.state): Db {
  if (db.ledger.some((t) => t.id === tx.id)) return { ...db, state }; // idempotente
  const balance = state.profile.balanceCents + tx.deltaCents;
  const cycleId = state.profile.cycleId;
  return {
    ...db,
    ledger: [...db.ledger, { ...tx, cycleId, balanceAfterCents: balance }],
    state: {
      ...state,
      profile: { ...state.profile, balanceCents: balance, maxBalanceCents: Math.max(state.profile.maxBalanceCents, balance) },
      cycles: state.cycles.map((c) => (c.id === cycleId ? { ...c, maxBalanceCents: Math.max(c.maxBalanceCents, balance) } : c)),
    },
  };
}

export function startRound(db: Db, content: ContentBundle, tableId: string, clock: Clock): Db {
  const { state } = db;
  if (state.activeRound) throw new GameError('active', 'Já existe uma rodada em andamento.');
  const table = tableById(tableId);
  const balance = state.profile.balanceCents;
  if (!canEnter(table, balance)) throw new GameError('access', 'Patrimônio insuficiente para esta mesa.');
  const { cards, relaxed } = dealCards(state, content, table, clock.seed, clock.now);
  const ante = anteCents(table);
  const round: Round = {
    id: `r_${clock.id}`,
    cycleId: state.profile.cycleId,
    number: state.profile.roundsPlayed + 1,
    tableId,
    anteCents: ante,
    openingBalanceCents: balance,
    seed: clock.seed,
    phase: 'INITIAL_BET',
    cards: cards.map((c) => ({ ...c, betCents: ante })),
    contentVersion: content.version,
    relaxed,
    timestamps: { INITIAL_BET: clock.now },
  };
  const lastMultipliers = { ...state.lastMultipliers };
  for (const c of round.cards) {
    // o M reduzido de uma repetição recente não serve de referência para o limite de variação
    if (!c.recentRepeat) lastMultipliers[multiplierKey(c.question.conceptIds[0], c.question.difficulty)] = c.mOriginalMilli;
  }
  const highest = tableRank(tableId) > tableRank(state.profile.highestTableId) ? tableId : state.profile.highestTableId;
  return {
    ...db,
    state: {
      ...state,
      activeRound: round,
      lastMultipliers,
      profile: { ...state.profile, highestTableId: highest, roundsPlayed: state.profile.roundsPlayed + 1 },
      cycles: state.cycles.map((c) => (c.id === state.profile.cycleId ? { ...c, rounds: c.rounds + 1 } : c)),
    },
  };
}

function active(db: Db): Round {
  if (!db.state.activeRound) throw new GameError('no_round', 'Não há rodada em andamento.');
  return db.state.activeRound;
}
const withRound = (db: Db, round: Round | null): Db => ({ ...db, state: { ...db.state, activeRound: round } });

export const setBet = (db: Db, index: number, cents: number): Db => withRound(db, R.setBet(active(db), index, cents));
export const revealQuestions = (db: Db, now: string): Db => withRound(db, R.revealQuestions(active(db), now));
export const buyOptions = (db: Db, index: number): Db => withRound(db, R.buyOptions(active(db), index));
export const lockBets = (db: Db, now: string): Db => withRound(db, R.lockBets(active(db), now));
export const setAnswer = (db: Db, index: number, answer: Parameters<typeof R.setAnswer>[2]): Db =>
  withRound(db, R.setAnswer(active(db), index, answer));

/** Envio final: liquida, lança no ledger, registra tentativas e atualiza domínio e revisão. Idempotente. */
export function submitRound(db: Db, now: string): Db {
  const before = active(db);
  if (before.phase === 'SETTLED') return db; // duplo clique ou reenvio
  const round = R.submitAndSettle(before, now, db.state.suspendedQuestionIds);
  let state: PlayerState = { ...db.state, activeRound: round };
  const mastery = { ...state.mastery };
  const reviews = { ...state.reviews };
  const questionSeen = { ...state.questionSeen };
  const attempts = [...db.attempts];
  const m = ECONOMY.mastery;

  round.cards.forEach((c, i) => {
    const q = c.question;
    const id = `${round.id}:${i}`;
    attempts.push({
      id, at: now, roundId: round.id, cycleId: round.cycleId, tableId: round.tableId,
      questionId: q.id, questionVersion: q.version, topicId: q.topicId, subtopicId: q.subtopicId,
      conceptIds: q.conceptIds, difficulty: q.difficulty,
      mOriginalMilli: c.mOriginalMilli, mFinalMilli: c.mFinalMilli!, anteCents: round.anteCents,
      initialBetCents: c.initialBetCents ?? c.betCents, finalBetCents: c.betCents,
      openingBalanceCents: round.openingBalanceCents, bought: c.bought,
      answer: c.answer!, outcome: c.outcome!, returnCents: c.returnCents!,
      sourceIds: q.sources.map((s) => s.sourceId),
    });
    const value = observationValue(c.outcome!);
    if (value !== null) {
      const weight = c.recentRepeat ? m.recentRepeatWeight : 1;
      for (const conceptId of q.conceptIds) {
        if (weight > 0) mastery[conceptId] = addObservation(mastery[conceptId], { at: now, value, weight, attemptId: id });
        const next = nextReview(reviews[conceptId], c.outcome!, now);
        if (next) reviews[conceptId] = next;
      }
    }
    questionSeen[q.id] = now;
  });

  state = { ...state, mastery, reviews, questionSeen };
  return post(
    { ...db, attempts },
    { id: `settle:${round.id}`, at: now, type: 'round_settlement', roundId: round.id, deltaCents: round.finalBalanceCents! - round.openingBalanceCents },
    state,
  );
}

/** Desistência explícita: perde as apostas comprometidas, preserva a reserva, não registra tentativas. */
export function forfeitRound(db: Db, now: string): Db {
  const before = active(db);
  const round = R.forfeit(before, now);
  // enunciados já vistos contam como questão vista, mesmo sem resposta
  const questionSeen = { ...db.state.questionSeen };
  if (before.phase !== 'INITIAL_BET') for (const c of round.cards) questionSeen[c.question.id] = now;
  const next = post(
    { ...db, rounds: [...db.rounds, round], state: { ...db.state, questionSeen } },
    { id: `forfeit:${round.id}`, at: now, type: 'round_forfeit', roundId: round.id, deltaCents: round.finalBalanceCents! - round.openingBalanceCents },
  );
  return withRound(next, null);
}

/** Sai da tela de resultados: a rodada vai para o histórico. */
export function closeRound(db: Db, now: string): Db {
  const round = R.closeResults(active(db), now);
  if (db.rounds.some((r) => r.id === round.id)) return withRound(db, null);
  return withRound({ ...db, rounds: [...db.rounds, round] }, null);
}

export const bankrupt = (db: Db): boolean => !db.state.activeRound && isBankrupt(db.state.profile.balanceCents);

/** Reinício por falência: o saldo residual é substituído por 100, nunca somado. Histórico preservado. */
export function restartAfterBankruptcy(db: Db, clock: Clock): Db {
  if (db.state.activeRound) throw new GameError('active', 'Encerre a rodada em andamento antes.');
  if (!isBankrupt(db.state.profile.balanceCents)) {
    throw new GameError('not_bankrupt', 'O reinício só existe quando nenhuma mesa é jogável.');
  }
  const start = toCents(ECONOMY.startingBalance);
  const { state } = db;
  const cycleId = `c_${clock.id}`;
  const next: PlayerState = {
    ...state,
    profile: { ...state.profile, bankruptcies: state.profile.bankruptcies + 1, cycleId },
    cycles: [
      ...state.cycles.map((c) => (c.id === state.profile.cycleId ? { ...c, endedAt: clock.now } : c)),
      { id: cycleId, startedAt: clock.now, startBalanceCents: start, maxBalanceCents: start, rounds: 0 },
    ],
  };
  return post(
    db,
    { id: `reset:${cycleId}`, at: clock.now, type: 'bankruptcy_reset', deltaCents: start - state.profile.balanceCents, note: `Saldo residual substituído: ${state.profile.balanceCents / 100}` },
    next,
  );
}

export function flagQuestion(db: Db, flag: Omit<Flag, 'status'>): Db {
  return { ...db, flags: [...db.flags, { ...flag, status: 'open' }] };
}

export function dismissFlag(db: Db, flagId: string): Db {
  return { ...db, flags: db.flags.map((f) => (f.id === flagId && f.status === 'open' ? { ...f, status: 'dismissed' } : f)) };
}

/**
 * Defeito confirmado em uma questão sinalizada: suspende a questão e, para cada tentativa já
 * liquidada dela, lança a compensação (devolve a aposta, sem lucro) e retira a observação de domínio.
 * O histórico não é reescrito.
 */
export function confirmDefect(db: Db, flagId: string, now: string): Db {
  const flag = db.flags.find((f) => f.id === flagId);
  if (!flag || flag.status !== 'open') return db;
  let next: Db = {
    ...db,
    flags: db.flags.map((f) => (f.questionId === flag.questionId && f.status === 'open' ? { ...f, status: 'confirmed' } : f)),
  };
  const affected = db.attempts.filter(
    (a) => a.questionId === flag.questionId && a.outcome !== 'void' && !db.state.annulledAttemptIds.includes(a.id),
  );
  const mastery = { ...next.state.mastery };
  for (const a of affected) {
    for (const c of a.conceptIds) if (mastery[c]) mastery[c] = mastery[c].filter((o) => o.attemptId !== a.id);
  }
  next = {
    ...next,
    state: {
      ...next.state,
      mastery,
      suspendedQuestionIds: [...new Set([...next.state.suspendedQuestionIds, flag.questionId])],
      annulledAttemptIds: [...next.state.annulledAttemptIds, ...affected.map((a) => a.id)],
    },
  };
  for (const a of affected) {
    // nunca deixa o saldo negativo por uma correção posterior
    const delta = Math.max(a.finalBetCents - a.returnCents, -next.state.profile.balanceCents);
    next = post(next, {
      id: `comp:${a.id}`, at: now, type: 'compensation', roundId: a.roundId, deltaCents: delta,
      note: `Questão ${a.questionId} anulada por defeito confirmado`,
    });
  }
  return next;
}

/** Verificação de integridade: o saldo é a soma do ledger. */
export const ledgerBalance = (db: Db): number => db.ledger.reduce((s, t) => s + t.deltaCents, 0);
