export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard', 'expert'];
export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: 'Fácil',
  medium: 'Média',
  hard: 'Difícil',
  expert: 'Especialista',
};

// ---------- Conteúdo ----------

export interface Topic { id: string; label: string }
export interface Subtopic { id: string; topicId: string; label: string }
export interface Concept { id: string; subtopicId: string; label: string }

export interface AnswerDomain {
  id: string;
  label: string;
  /** 'exact' para classificações e códigos curtos: sem busca aproximada. */
  match: 'fuzzy' | 'exact';
  /** Mínimo de caracteres antes de sugerir. */
  minChars?: number;
}
export interface AnswerEntity { id: string; domain: string; label: string; aliases: string[] }

export interface Source {
  id: string;
  title: string;
  organization?: string;
  edition?: string;
  year?: number;
  url?: string;
  doi?: string;
}
export interface SourceRef { sourceId: string; chapter: string | null; page: string | null; locator: string | null }

export interface QuestionOption {
  id: string;
  label?: string;
  answerEntityIds?: string[];
  value?: number;
}

export interface Question {
  id: string;
  version: number;
  status: 'draft' | 'needs_review' | 'approved' | 'retired';
  fixture?: boolean;
  topicId: string;
  subtopicId: string;
  conceptIds: string[];
  difficulty: Difficulty;
  cardLabel: string;
  stem: string;
  answerType: 'entity' | 'set' | 'number';
  answerDomain?: string;
  acceptedAnswerSets?: string[][];
  numeric?: { value: number; tolerance: number; unit: string };
  options: QuestionOption[];
  correctOptionIds: string[];
  explanation: string;
  sources: SourceRef[];
  reviewedAt: string | null;
  reviewDueAt: string | null;
}

export interface ContentBundle {
  version: string;
  mode: ContentMode;
  topics: Topic[];
  subtopics: Subtopic[];
  concepts: Concept[];
  domains: AnswerDomain[];
  entities: AnswerEntity[];
  sources: Source[];
  /** Somente as questões que podem ser distribuídas neste modo. */
  questions: Question[];
}
export type ContentMode = 'normal' | 'demo';

// ---------- Rodada ----------

export type RoundPhase =
  | 'INITIAL_BET'
  | 'REVEAL_AND_REALLOCATE'
  | 'ANSWER_LOCKED'
  | 'SUBMITTED'
  | 'SETTLED'
  | 'RESULTS'
  | 'FORFEITED';

export type Answer =
  | { kind: 'entities'; entityIds: string[] }
  | { kind: 'options'; optionIds: string[] }
  | { kind: 'number'; value: number }
  | { kind: 'unknown' };

export type Outcome = 'correct_spontaneous' | 'correct_assisted' | 'wrong' | 'unknown' | 'void';

export interface RoundCard {
  /** Retrato imutável da versão da questão usada nesta rodada. */
  question: Question;
  mOriginalMilli: number;
  /** Paga lucro reduzido por ter sido vista há poucos dias. */
  recentRepeat: boolean;
  /**
   * Lucro reduzido: a aposta desta carta foi mudada depois de ler o enunciado (realocação).
   * Nome histórico: até 2026-12 marcava a compra de alternativas, que deixou de existir.
   */
  bought: boolean;
  /** Aposta registrada ao revelar os enunciados (dado de calibração). */
  initialBetCents: number | null;
  betCents: number;
  /** Ordem embaralhada das alternativas, fixa para a rodada. */
  optionOrder: string[];
  answer: Answer | null;
  outcome?: Outcome;
  mFinalMilli?: number;
  returnCents?: number;
}

export interface Round {
  id: string;
  cycleId: string;
  number: number;
  tableId: string;
  anteCents: number;
  openingBalanceCents: number;
  seed: number;
  phase: RoundPhase;
  cards: RoundCard[];
  contentVersion: string;
  /** A distribuição de dificuldades foi relaxada por falta de questões. */
  relaxed: boolean;
  timestamps: Partial<Record<RoundPhase, string>>;
  finalBalanceCents?: number;
}

// ---------- Jogador ----------

export interface Observation { at: string; value: number; weight: number; attemptId: string }
export interface ReviewState { step: number; dueAt: string; lastAt: string }

export interface Cycle {
  id: string;
  startedAt: string;
  endedAt?: string;
  startBalanceCents: number;
  maxBalanceCents: number;
  rounds: number;
}

export interface PlayerState {
  schemaVersion: 1;
  rev: number;
  profile: {
    createdAt: string;
    balanceCents: number;
    maxBalanceCents: number;
    bankruptcies: number;
    cycleId: string;
    highestTableId: string | null;
    roundsPlayed: number;
  };
  cycles: Cycle[];
  activeRound: Round | null;
  /** Observações por conceito. */
  mastery: Record<string, Observation[]>;
  reviews: Record<string, ReviewState>;
  /** Último M (milésimos) por `conceito:dificuldade`. */
  lastMultipliers: Record<string, number>;
  /** Última vez em que cada questão foi distribuída. */
  questionSeen: Record<string, string>;
  suspendedQuestionIds: string[];
  annulledAttemptIds: string[];
}

export type LedgerType = 'cycle_start' | 'round_settlement' | 'round_forfeit' | 'bankruptcy_reset' | 'compensation';
export interface LedgerTx {
  id: string;
  at: string;
  type: LedgerType;
  cycleId: string;
  roundId?: string;
  deltaCents: number;
  balanceAfterCents: number;
  note?: string;
}

export interface Attempt {
  id: string;
  at: string;
  roundId: string;
  cycleId: string;
  tableId: string;
  questionId: string;
  questionVersion: number;
  topicId: string;
  subtopicId: string;
  conceptIds: string[];
  difficulty: Difficulty;
  mOriginalMilli: number;
  mFinalMilli: number;
  anteCents: number;
  initialBetCents: number;
  finalBetCents: number;
  openingBalanceCents: number;
  bought: boolean;
  answer: Answer;
  outcome: Outcome;
  returnCents: number;
  sourceIds: string[];
}

export interface Flag {
  id: string;
  at: string;
  questionId: string;
  questionVersion: number;
  roundId: string;
  note: string;
  status: 'open' | 'confirmed' | 'dismissed';
}

export interface Db {
  state: PlayerState;
  rounds: Round[];
  ledger: LedgerTx[];
  attempts: Attempt[];
  flags: Flag[];
}

export class GameError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}
