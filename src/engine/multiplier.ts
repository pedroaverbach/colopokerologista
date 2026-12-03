/**
 * Multiplicador personalizado:
 *   M = clamp(1 + (M_base − 1) × (1,5 − d) + bônus_revisão, piso, teto)
 * arredondado a duas casas e limitado a uma variação relativa máxima em relação
 * ao último M do mesmo conceito e dificuldade. Apostas e reserva nunca entram na conta.
 */
import { ECONOMY } from '../config/economy';
import type { Difficulty } from './types';

export interface MultiplierInput {
  difficulty: Difficulty;
  /** Domínio efetivo, 0 a 1. */
  d: number;
  reviewBonus?: number;
  /** Último M (milésimos) do mesmo conceito e dificuldade, se houver. */
  lastMilli?: number;
}

export function multiplierMilli({ difficulty, d, reviewBonus = 0, lastMilli }: MultiplierInput): number {
  const { baseMultiplier, multiplierFloor, multiplierCeiling, mastery } = ECONOMY;
  let m = 1 + (baseMultiplier[difficulty] - 1) * (1.5 - d) + reviewBonus;
  if (lastMilli !== undefined) {
    const last = lastMilli / 1000;
    m = Math.min(last * (1 + mastery.maxRelativeStep), Math.max(last * (1 - mastery.maxRelativeStep), m));
  }
  m = Math.min(multiplierCeiling, Math.max(multiplierFloor, m));
  return Math.round(m * 100 + 1e-9) * 10; // congela com duas casas
}

export const multiplierKey = (conceptId: string, difficulty: Difficulty): string => `${conceptId}:${difficulty}`;
