/**
 * Parâmetros calibráveis do jogo. Tudo que é número de economia ou de aprendizado mora aqui.
 * Valores em fichas (não centavos) e multiplicadores em decimal: o motor converte.
 * Todos são defaults de protótipo do PRD, a calibrar por testes de jogo.
 */
import type { Difficulty } from '../engine/types';

export interface TableConfig {
  id: string;
  name: string;
  /** Patrimônio mínimo para entrar. Na primeira mesa vale o compromisso mínimo (5 × ante). */
  entry: number;
  /** Aposta mínima obrigatória por carta. */
  ante: number;
  /** Distribuição-alvo de dificuldades ao longo de várias mãos (soma 1). */
  difficulty: Record<Difficulty, number>;
}

export const ECONOMY = {
  /** Saldo de início e de reinício após falência. */
  startingBalance: 100,
  cardsPerRound: 5,

  tables: [
    { id: 'bronze', name: 'Bronze', entry: 100, ante: 5, difficulty: { easy: 0.4, medium: 0.4, hard: 0.2, expert: 0 } },
    { id: 'prata', name: 'Prata', entry: 500, ante: 10, difficulty: { easy: 0.2, medium: 0.4, hard: 0.3, expert: 0.1 } },
    { id: 'ouro', name: 'Ouro', entry: 2000, ante: 20, difficulty: { easy: 0.1, medium: 0.3, hard: 0.4, expert: 0.2 } },
    { id: 'platina', name: 'Platina', entry: 10000, ante: 50, difficulty: { easy: 0, medium: 0.2, hard: 0.4, expert: 0.4 } },
    { id: 'diamante', name: 'Diamante', entry: 50000, ante: 100, difficulty: { easy: 0, medium: 0.1, hard: 0.3, expert: 0.6 } },
  ] as TableConfig[],

  /** Multiplicador bruto base por dificuldade (domínio neutro, sem bônus). */
  // 2026-12-04: subidos a pedido do proprietário (eram 1,2 / 1,5 / 2,0 / 3,0 e piso 1,05): 4 acertos em 5 com apostas iguais davam prejuízo.
  baseMultiplier: { easy: 1.3, medium: 1.6, hard: 2.2, expert: 3.2 } as Record<Difficulty, number>,
  multiplierFloor: 1.1,
  multiplierCeiling: 4.0,
  /** Fração do lucro potencial que sobra numa carta cuja aposta foi mudada depois de ler o enunciado. */
  reallocProfitFactor: 0.5,

  /** Incrementos rápidos de aposta oferecidos na interface. */
  betSteps: [5, 10, 25, 50],

  mastery: {
    priorMean: 0.5,
    priorWeight: 5,
    spontaneousValue: 1,
    assistedValue: 0.6,
    wrongValue: 0,
    /** Meia-vida do peso de uma observação, em dias. */
    halfLifeDays: 90,
    /** Janela em que repetir a mesma questão é "repetição recente". */
    recentRepeatDays: 7,
    /** Peso de domínio de uma repetição recente. */
    recentRepeatWeight: 0,
    /** Fração do lucro normal paga por uma questão repetida na janela. */
    recentRepeatProfitFactor: 0.25,
    /** Variação relativa máxima do M do mesmo conceito e dificuldade entre rodadas. */
    maxRelativeStep: 0.1,
    /** Máximo de observações guardadas por conceito. */
    maxObservations: 60,
  },

  review: {
    /** Intervalos de revisão, em dias. */
    intervalsDays: [1, 3, 7, 15, 30],
    /** Avanço na escada por acerto espontâneo e assistido; erro volta ao início. */
    spontaneousAdvance: 1,
    assistedAdvance: 0.5,
    /** Bônus máximo de revisão somado ao multiplicador. */
    maxBonus: 0.25,
    /** Dias de atraso para o bônus chegar ao máximo. */
    bonusFullAfterDays: 30,
  },

  dealer: {
    /** Pesos de cada vaga da mão. */
    weights: { review: 0.4, fresh: 0.35, maintenance: 0.25 },
    /** Domínio abaixo disso, com evidência, conta como lacuna. */
    gapThreshold: 0.4,
  },

  combobox: {
    minChars: 2,
    maxSuggestions: 8,
    /** Domínio com menos entidades que isso usa texto livre normalizado, sem sugestões. */
    smallCatalog: 6,
  },
};

export type Economy = typeof ECONOMY;
