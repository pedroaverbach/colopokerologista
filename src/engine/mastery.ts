/**
 * Domínio por conceito e revisão espaçada. Separado da rentabilidade:
 * aqui só entra o que o jogador demonstrou saber, nunca o tamanho da aposta.
 */
import { ECONOMY } from '../config/economy';
import type { ContentBundle, Observation, Outcome, PlayerState, ReviewState } from './types';

const DAY = 86_400_000;
export const daysBetween = (fromIso: string, toIso: string): number => (Date.parse(toIso) - Date.parse(fromIso)) / DAY;
export const addDays = (iso: string, days: number): string => new Date(Date.parse(iso) + days * DAY).toISOString();

export interface Estimate {
  /** Domínio estimado, 0 a 1. */
  d: number;
  /** Peso efetivo das observações (já com decaimento). Pouco peso = pouca evidência. */
  evidence: number;
  /** Número bruto de observações. */
  count: number;
}

/** Média ponderada por recência, combinada com um prior. */
export function estimate(obs: Observation[], now: string, priorMean: number): Estimate {
  const { priorWeight, halfLifeDays } = ECONOMY.mastery;
  let sum = 0;
  let weight = 0;
  for (const o of obs) {
    const w = o.weight * Math.pow(0.5, Math.max(0, daysBetween(o.at, now)) / halfLifeDays);
    sum += w * o.value;
    weight += w;
  }
  return { d: (priorMean * priorWeight + sum) / (priorWeight + weight), evidence: weight, count: obs.length };
}

/** Domínio do subtema. `excludeConceptId` evita contar duas vezes o conceito que usa o subtema como prior. */
export function subtopicEstimate(
  state: PlayerState,
  content: ContentBundle,
  subtopicId: string,
  now: string,
  excludeConceptId?: string,
): Estimate {
  const obs = content.concepts
    .filter((c) => c.subtopicId === subtopicId && c.id !== excludeConceptId)
    .flatMap((c) => state.mastery[c.id] ?? []);
  return estimate(obs, now, ECONOMY.mastery.priorMean);
}

/** Domínio do conceito, com o subtema servindo de prior quando faltam observações próprias. */
export function conceptEstimate(state: PlayerState, content: ContentBundle, conceptId: string, now: string): Estimate {
  const concept = content.concepts.find((c) => c.id === conceptId);
  const prior = concept
    ? subtopicEstimate(state, content, concept.subtopicId, now, conceptId).d
    : ECONOMY.mastery.priorMean;
  return estimate(state.mastery[conceptId] ?? [], now, prior);
}

export function observationValue(outcome: Outcome): number | null {
  const m = ECONOMY.mastery;
  if (outcome === 'correct_spontaneous') return m.spontaneousValue;
  if (outcome === 'correct_assisted') return m.assistedValue;
  if (outcome === 'wrong' || outcome === 'unknown') return m.wrongValue;
  return null; // anulada: não é observação
}

export function addObservation(list: Observation[] | undefined, obs: Observation): Observation[] {
  return [...(list ?? []), obs].slice(-ECONOMY.mastery.maxObservations);
}

export function intervalDays(step: number): number {
  const steps = ECONOMY.review.intervalsDays;
  const i = Math.floor(step);
  if (i < steps.length) return steps[Math.max(0, i)];
  return steps[steps.length - 1] * Math.pow(2, i - steps.length + 1);
}

/** Erro volta ao primeiro intervalo; acerto espontâneo avança um degrau; assistido, meio. */
export function nextReview(prev: ReviewState | undefined, outcome: Outcome, now: string): ReviewState | undefined {
  if (outcome === 'void') return prev;
  const r = ECONOMY.review;
  let step: number;
  if (outcome === 'wrong' || outcome === 'unknown') step = 0;
  else if (!prev) return undefined; // acerto sem erro anterior: nada a revisar ainda
  else step = prev.step + (outcome === 'correct_spontaneous' ? r.spontaneousAdvance : r.assistedAdvance);
  return { step, lastAt: now, dueAt: addDays(now, intervalDays(step)) };
}

export const isDue = (review: ReviewState | undefined, now: string): boolean => !!review && review.dueAt <= now;

/** Bônus gradual para conceitos já revisados e vencidos. */
export function reviewBonus(review: ReviewState | undefined, now: string): number {
  if (!review || !isDue(review, now)) return 0;
  const { maxBonus, bonusFullAfterDays } = ECONOMY.review;
  return Math.min(maxBonus, (maxBonus * daysBetween(review.dueAt, now)) / bonusFullAfterDays);
}
