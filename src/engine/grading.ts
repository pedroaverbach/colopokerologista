/**
 * Correção sem LLM. Resposta aberta e alternativas usam a mesma semântica:
 * as alternativas escolhidas são convertidas nas entidades (ou no número) que representam
 * e comparadas com os conjuntos aceitos da questão.
 */
import type { Answer, Question } from './types';

const sameSet = (a: string[], b: string[]): boolean => {
  const sa = new Set(a);
  const sb = new Set(b);
  return sa.size === sb.size && [...sa].every((x) => sb.has(x));
};

function numberOk(q: Question, value: number): boolean {
  if (!q.numeric || !Number.isFinite(value)) return false;
  return Math.abs(value - q.numeric.value) <= q.numeric.tolerance + 1e-9;
}

export function gradeAnswer(q: Question, answer: Answer): boolean {
  switch (answer.kind) {
    case 'unknown':
      return false;
    case 'number':
      return q.answerType === 'number' && numberOk(q, answer.value);
    case 'entities':
      return q.answerType !== 'number' && (q.acceptedAnswerSets ?? []).some((set) => sameSet(set, answer.entityIds));
    case 'options': {
      const chosen = q.options.filter((o) => answer.optionIds.includes(o.id));
      if (chosen.length === 0 || chosen.length !== new Set(answer.optionIds).size) return false;
      if (q.answerType === 'number') return chosen.length === 1 && chosen[0].value !== undefined && numberOk(q, chosen[0].value);
      const entityIds = chosen.flatMap((o) => o.answerEntityIds ?? []);
      return (q.acceptedAnswerSets ?? []).some((set) => sameSet(set, entityIds));
    }
  }
}
