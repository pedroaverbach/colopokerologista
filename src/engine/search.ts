/**
 * Busca do combobox de resposta aberta.
 * Ordena só pela semelhança com o texto digitado, nunca pela resposta certa da questão.
 * Termos com dígitos e domínios de classificação exigem correspondência exata:
 * "T1" não encontra "T2", "5 mg" não encontra "50 mg".
 */
import { ECONOMY } from '../config/economy';
import type { AnswerDomain, AnswerEntity } from './types';

export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

const hasDigit = (s: string): boolean => /\d/.test(s);

/** Pontuação de um nome para a consulta (menor é melhor); null = não corresponde. */
function scoreName(name: string, query: string, exactOnly: boolean): number | null {
  if (name === query) return 0;
  if (exactOnly) return name.startsWith(query + ' ') ? 1 : null;
  const qTokens = query.split(' ');
  const nTokens = name.split(' ');
  let score = name.startsWith(query) ? 1 : name.includes(query) ? 2 : 3;
  for (let qi = 0; qi < qTokens.length; qi++) {
    const qt = qTokens[qi];
    const last = qi === qTokens.length - 1;
    let best: number | null = null;
    for (const nt of nTokens) {
      let s: number | null = null;
      if (nt === qt) s = 0;
      else if (hasDigit(qt)) s = null; // números e estágios: só exato
      else if (last && nt.startsWith(qt)) s = 0.5;
      else if (hasDigit(nt)) s = null;
      else if (qt.length >= 5) {
        // erro de digitação: uma edição de distância da palavra ou, no último termo, do seu começo
        const targets = last ? [nt, nt.slice(0, qt.length), nt.slice(0, qt.length + 1)] : [nt];
        if (targets.some((t) => editDistance(qt, t, 1) <= 1)) s = 2;
      }
      if (s !== null && (best === null || s < best)) best = s;
    }
    if (best === null) return null;
    score += best;
  }
  return score;
}

export interface Suggestion { entity: AnswerEntity; matched: string }

export function searchEntities(entities: AnswerEntity[], domain: AnswerDomain, rawQuery: string): Suggestion[] {
  const query = normalize(rawQuery);
  const minChars = domain.minChars ?? ECONOMY.combobox.minChars;
  if (query.length < minChars) return [];
  const exactOnly = domain.match === 'exact';
  const scored: { s: number; sug: Suggestion }[] = [];
  for (const entity of entities) {
    if (entity.domain !== domain.id) continue;
    let best: { s: number; name: string } | null = null;
    for (const name of [entity.label, ...entity.aliases]) {
      const s = scoreName(normalize(name), query, exactOnly);
      if (s !== null && (!best || s < best.s)) best = { s, name };
    }
    if (best) scored.push({ s: best.s, sug: { entity, matched: best.name } });
  }
  scored.sort((a, b) => a.s - b.s || a.sug.entity.label.localeCompare(b.sug.entity.label, 'pt-BR'));
  return scored.slice(0, ECONOMY.combobox.maxSuggestions).map((x) => x.sug);
}

/** Texto livre normalizado → entidade, só por igualdade exata com o nome ou um alias. */
export function resolveExact(entities: AnswerEntity[], domainId: string, rawText: string): AnswerEntity | null {
  const text = normalize(rawText);
  if (!text) return null;
  return (
    entities.find(
      (e) => e.domain === domainId && [e.label, ...e.aliases].some((n) => normalize(n) === text),
    ) ?? null
  );
}

/** Domínio pequeno demais para autocomplete sem entregar as possibilidades. */
export function usesFreeText(entities: AnswerEntity[], domainId: string): boolean {
  return entities.filter((e) => e.domain === domainId).length < ECONOMY.combobox.smallCatalog;
}
