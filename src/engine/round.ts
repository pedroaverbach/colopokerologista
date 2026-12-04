/**
 * Máquina de estados da rodada. Funções puras: recebem a rodada e devolvem uma nova.
 * Qualquer ação fora da fase ou que quebre uma invariante lança GameError.
 */
import { payout, reallocMilli } from './money';
import { gradeAnswer } from './grading';
import { GameError, type Answer, type Outcome, type Round, type RoundCard, type RoundPhase } from './types';

export const allocatedCents = (r: Round): number => r.cards.reduce((s, c) => s + c.betCents, 0);
/** A reserva é sempre derivada: saldo de abertura menos o que está nas cartas. */
export const reserveCents = (r: Round): number => r.openingBalanceCents - allocatedCents(r);
/** Multiplicador vigente da carta (reduzido se a aposta foi realocada depois de ler o enunciado). */
export const currentMilli = (c: RoundCard): number => (c.bought ? reallocMilli(c.mOriginalMilli) : c.mOriginalMilli);
export const potentialReturnCents = (c: RoundCard): number => payout(c.betCents, currentMilli(c));

function requirePhase(r: Round, ...phases: RoundPhase[]): void {
  if (!phases.includes(r.phase)) throw new GameError('phase', 'Ação não permitida nesta fase da rodada.');
}

function withCard(r: Round, index: number, patch: Partial<RoundCard>): Round {
  if (!r.cards[index]) throw new GameError('card', 'Carta inexistente.');
  return { ...r, cards: r.cards.map((c, i) => (i === index ? { ...c, ...patch } : c)) };
}

function stamp(r: Round, phase: RoundPhase, now: string): Round {
  return { ...r, phase, timestamps: { ...r.timestamps, [phase]: now } };
}

/** Maior aposta possível para a carta, mantendo as demais como estão. */
export function maxBetCents(r: Round, index: number): number {
  return r.cards[index].betCents + reserveCents(r);
}

/** Motivo pelo qual a aposta da carta não pode ser alterada agora, ou null se pode. */
export function betLockReason(r: Round, _index?: number): string | null {
  if (r.phase === 'INITIAL_BET' || r.phase === 'REVEAL_AND_REALLOCATE') return null;
  return 'Apostas bloqueadas definitivamente.';
}

/**
 * Na fase de apostas às cegas, livre. Depois de revelar os enunciados (alternativas ainda fechadas),
 * qualquer carta pode mudar, mas a carta cuja aposta final difere da aposta às cegas recebe lucro reduzido.
 * Voltar ao valor às cegas desfaz a redução: ler o enunciado não dá vantagem por si só.
 */
export function setBet(r: Round, index: number, betCents: number): Round {
  requirePhase(r, 'INITIAL_BET', 'REVEAL_AND_REALLOCATE');
  const card = r.cards[index];
  if (!card) throw new GameError('card', 'Carta inexistente.');
  if (!Number.isInteger(betCents)) throw new GameError('amount', 'Valor inválido.');
  if (betCents < r.anteCents) throw new GameError('ante', 'A aposta não pode ficar abaixo do ante.');
  if (betCents > maxBetCents(r, index)) throw new GameError('funds', 'Fichas insuficientes na reserva.');
  const bought = r.phase === 'REVEAL_AND_REALLOCATE' && betCents !== card.initialBetCents;
  return withCard(r, index, { betCents, bought });
}

/** Confirma e congela o vetor inicial. Não há volta para a primeira fase. */
export function revealQuestions(r: Round, now: string): Round {
  requirePhase(r, 'INITIAL_BET');
  const next = { ...r, cards: r.cards.map((c) => ({ ...c, initialBetCents: c.betCents })) };
  return stamp(next, 'REVEAL_AND_REALLOCATE', now);
}

/** Congela as apostas e abre as alternativas de todas as cartas. */
export function lockBets(r: Round, now: string): Round {
  requirePhase(r, 'REVEAL_AND_REALLOCATE');
  return stamp(r, 'ANSWER_LOCKED', now);
}

export function setAnswer(r: Round, index: number, answer: Answer | null): Round {
  requirePhase(r, 'ANSWER_LOCKED');
  const card = r.cards[index];
  if (!card) throw new GameError('card', 'Carta inexistente.');
  return withCard(r, index, { answer });
}

export const isAnswered = (c: RoundCard): boolean => {
  const a = c.answer;
  if (!a) return false;
  if (a.kind === 'entities') return a.entityIds.length > 0;
  if (a.kind === 'options') return a.optionIds.length > 0;
  return true;
};
export const allAnswered = (r: Round): boolean => r.cards.every(isAnswered);

/**
 * Envio final + liquidação, de uma vez. Calcula o resultado de todas as cartas
 * e o saldo final antes de qualquer apresentação.
 */
export function submitAndSettle(r: Round, now: string, voidQuestionIds: string[] = []): Round {
  requirePhase(r, 'ANSWER_LOCKED');
  if (!allAnswered(r)) throw new GameError('incomplete', 'Responda todas as cartas ou marque "Não sei".');
  const cards = r.cards.map((c): RoundCard => {
    const mFinalMilli = currentMilli(c);
    let outcome: Outcome;
    if (voidQuestionIds.includes(c.question.id)) outcome = 'void';
    else if (c.answer!.kind === 'unknown') outcome = 'unknown';
    // Toda resposta agora é por alternativas; o acerto conta como um só tipo. "correct_assisted" fica só no histórico antigo.
    else if (gradeAnswer(c.question, c.answer!)) outcome = 'correct_spontaneous';
    else outcome = 'wrong';
    const returnCents =
      outcome === 'void' ? c.betCents : outcome.startsWith('correct') ? payout(c.betCents, mFinalMilli) : 0;
    return { ...c, outcome, mFinalMilli, returnCents };
  });
  const finalBalanceCents = reserveCents(r) + cards.reduce((s, c) => s + (c.returnCents ?? 0), 0);
  const submitted = stamp({ ...r, cards, finalBalanceCents }, 'SUBMITTED', now);
  return stamp(submitted, 'SETTLED', now);
}

/** Desistência: perde tudo o que está nas cartas, preserva a reserva. */
export function forfeit(r: Round, now: string): Round {
  requirePhase(r, 'INITIAL_BET', 'REVEAL_AND_REALLOCATE', 'ANSWER_LOCKED');
  return stamp({ ...r, finalBalanceCents: reserveCents(r) }, 'FORFEITED', now);
}

export function closeResults(r: Round, now: string): Round {
  requirePhase(r, 'SETTLED');
  return stamp(r, 'RESULTS', now);
}

export const isCorrect = (o?: Outcome): boolean => o === 'correct_spontaneous' || o === 'correct_assisted';
