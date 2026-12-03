import { toCents, toMilli } from '../src/engine/money';
import type { Clock } from '../src/engine/game';
import type { Answer, Question, Round, RoundCard } from '../src/engine/types';

/** Questão sintética só para testes de contabilidade: resposta certa é sempre a entidade "ok". */
export function fakeQuestion(i: number): Question {
  return {
    id: `t_q${i}`, version: 1, status: 'draft', fixture: true,
    topicId: 't', subtopicId: `s${i}`, conceptIds: [`c${i}`], difficulty: 'medium',
    cardLabel: `Tema ${i}`, stem: `Enunciado de teste ${i}?`,
    answerType: 'entity', answerDomain: 'd', acceptedAnswerSets: [['ok']],
    options: [{ id: 'a', answerEntityIds: ['ok'] }, { id: 'b', answerEntityIds: ['no'] }],
    correctOptionIds: ['a'], explanation: 'Explicação de teste.', sources: [], reviewedAt: null, reviewDueAt: null,
  };
}

export function fakeRound(mults: number[], opening = 100, ante = 5): Round {
  const cards: RoundCard[] = mults.map((m, i) => ({
    question: fakeQuestion(i), mOriginalMilli: toMilli(m), recentRepeat: false, bought: false,
    initialBetCents: null, betCents: toCents(ante), optionOrder: ['a', 'b'], answer: null,
  }));
  return {
    id: 'r_test', cycleId: 'c_test', number: 1, tableId: 'bronze', anteCents: toCents(ante),
    openingBalanceCents: toCents(opening), seed: 1, phase: 'INITIAL_BET', cards,
    contentVersion: 'test', relaxed: false, timestamps: {},
  };
}

export const RIGHT: Answer = { kind: 'entities', entityIds: ['ok'] };
export const WRONG: Answer = { kind: 'entities', entityIds: ['no'] };

let counter = 0;
export function clock(day = 0): Clock {
  counter++;
  return { now: new Date(Date.UTC(2026, 0, 1 + day, 12, 0, counter % 60)).toISOString(), id: `t${counter}`, seed: counter * 7919 };
}
export const iso = (day: number): string => new Date(Date.UTC(2026, 0, 1 + day, 12)).toISOString();
