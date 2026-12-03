/** Agregações do painel de desempenho. Conhecimento e rentabilidade ficam separados. */
import { ECONOMY } from '../config/economy';
import { conceptEstimate, isDue, subtopicEstimate } from './mastery';
import { DIFFICULTIES, type ContentBundle, type Db, type Difficulty } from './types';

const ok = (o: string): boolean => o === 'correct_spontaneous' || o === 'correct_assisted';

export interface SubtopicRow {
  id: string;
  label: string;
  topicLabel: string;
  d: number;
  count: number;
  evidence: number;
  due: number;
  /** Parcela média do saldo apostada às cegas neste subtema (0 a 1). */
  betShare: number | null;
  accuracy: number | null;
}

export function performance(db: Db, content: ContentBundle, now: string) {
  const valid = db.attempts.filter((a) => a.outcome !== 'void' && !db.state.annulledAttemptIds.includes(a.id));
  const byDifficulty = Object.fromEntries(
    DIFFICULTIES.map((d) => {
      const list = valid.filter((a) => a.difficulty === d);
      return [d, { total: list.length, correct: list.filter((a) => ok(a.outcome)).length }];
    }),
  ) as Record<Difficulty, { total: number; correct: number }>;

  const subtopics: SubtopicRow[] = content.subtopics
    .map((s) => {
      const est = subtopicEstimate(db.state, content, s.id, now);
      const concepts = content.concepts.filter((c) => c.subtopicId === s.id);
      const list = valid.filter((a) => a.subtopicId === s.id);
      const shares = list.map((a) => a.initialBetCents / a.openingBalanceCents);
      return {
        id: s.id,
        label: s.label,
        topicLabel: content.topics.find((t) => t.id === s.topicId)?.label ?? '',
        d: est.d,
        count: est.count,
        evidence: est.evidence,
        due: concepts.filter((c) => isDue(db.state.reviews[c.id], now)).length,
        betShare: shares.length ? shares.reduce((x, y) => x + y, 0) / shares.length : null,
        accuracy: list.length ? list.filter((a) => ok(a.outcome)).length / list.length : null,
      };
    })
    .filter((r) => r.count > 0 || r.due > 0);

  const dueConcepts = content.concepts
    .filter((c) => isDue(db.state.reviews[c.id], now))
    .map((c) => ({ ...c, d: conceptEstimate(db.state, content, c.id, now).d, dueAt: db.state.reviews[c.id].dueAt }))
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));

  const settlements = db.ledger.filter((t) => t.type === 'round_settlement');
  return {
    total: valid.length,
    correct: valid.filter((a) => ok(a.outcome)).length,
    spontaneous: valid.filter((a) => a.outcome === 'correct_spontaneous').length,
    assisted: valid.filter((a) => a.outcome === 'correct_assisted').length,
    wrong: valid.filter((a) => a.outcome === 'wrong').length,
    unknown: valid.filter((a) => a.outcome === 'unknown').length,
    bought: valid.filter((a) => a.bought).length,
    byDifficulty,
    subtopics,
    dueConcepts,
    curve: db.ledger.map((t) => t.balanceAfterCents),
    roundsSettled: settlements.length,
    roundsWon: settlements.filter((t) => t.deltaCents > 0).length,
    netCents: settlements.reduce((s, t) => s + t.deltaCents, 0),
    /** Evidência mínima para tratar a estimativa como algo além de "pouco observado". */
    evidenceThreshold: ECONOMY.mastery.priorWeight / 2,
  };
}
