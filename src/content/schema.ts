/** Schemas dos arquivos de conteúdo e validação cruzada do banco. */
import { z } from 'zod';
import type { AnswerDomain, AnswerEntity, Concept, Question, Source, Subtopic, Topic } from '../engine/types';
import { gradeAnswer } from '../engine/grading';
import { normalize } from '../engine/search';

const id = z.string().regex(/^[a-z0-9_]+$/, 'ID deve usar minúsculas, dígitos e _');

export const taxonomySchema = z.object({
  topics: z.array(z.object({ id, label: z.string().min(1) })),
  subtopics: z.array(z.object({ id, topicId: id, label: z.string().min(1) })),
  concepts: z.array(z.object({ id, subtopicId: id, label: z.string().min(1) })),
});

export const entitiesSchema = z.object({
  domains: z.array(z.object({ id, label: z.string(), match: z.enum(['fuzzy', 'exact']), minChars: z.number().int().min(1).optional() })),
  entities: z.array(z.object({ id, domain: id, label: z.string().min(1), aliases: z.array(z.string()).default([]) })),
});

export const sourcesSchema = z.array(
  z.object({
    id,
    title: z.string().min(1),
    organization: z.string().optional(),
    edition: z.string().optional(),
    year: z.number().int().optional(),
    url: z.string().url().optional(),
    doi: z.string().optional(),
  }),
);

export const questionSchema = z.object({
  id,
  version: z.number().int().min(1).default(1),
  status: z.enum(['draft', 'needs_review', 'approved', 'retired']).default('draft'),
  fixture: z.boolean().optional(),
  topicId: id,
  subtopicId: id,
  conceptIds: z.array(id).min(1),
  difficulty: z.enum(['easy', 'medium', 'hard', 'expert']),
  cardLabel: z.string().min(1),
  stem: z.string().min(10),
  answerType: z.enum(['entity', 'set', 'number']),
  answerDomain: id.optional(),
  acceptedAnswerSets: z.array(z.array(id).min(1)).optional(),
  numeric: z.object({ value: z.number(), tolerance: z.number().min(0), unit: z.string() }).optional(),
  options: z
    .array(z.object({ id: z.string().min(1), label: z.string().optional(), answerEntityIds: z.array(id).optional(), value: z.number().optional() }))
    .min(2),
  correctOptionIds: z.array(z.string()).min(1),
  explanation: z.string().min(10),
  sources: z.array(z.object({ sourceId: id, chapter: z.string().nullable(), page: z.string().nullable(), locator: z.string().nullable() })).default([]),
  reviewedAt: z.string().nullable().default(null),
  reviewDueAt: z.string().nullable().default(null),
});
export const questionsSchema = z.array(questionSchema);

export interface RawBundle {
  topics: Topic[];
  subtopics: Subtopic[];
  concepts: Concept[];
  domains: AnswerDomain[];
  entities: AnswerEntity[];
  sources: Source[];
  questions: Question[];
}

/** Checagens que o schema sozinho não vê. Devolve a lista de problemas (vazia = ok). */
export function validateBundle(b: RawBundle): string[] {
  const issues: string[] = [];
  const dup = (ids: string[], what: string) => {
    const seen = new Set<string>();
    for (const x of ids) {
      if (seen.has(x)) issues.push(`${what} duplicado: ${x}`);
      seen.add(x);
    }
    return seen;
  };
  const topics = dup(b.topics.map((t) => t.id), 'tema');
  const subtopics = new Map(b.subtopics.map((s) => [s.id, s]));
  dup(b.subtopics.map((s) => s.id), 'subtema');
  const concepts = new Map(b.concepts.map((c) => [c.id, c]));
  dup(b.concepts.map((c) => c.id), 'conceito');
  const domains = dup(b.domains.map((d) => d.id), 'domínio');
  const entities = new Map(b.entities.map((e) => [e.id, e]));
  dup(b.entities.map((e) => e.id), 'entidade');
  const sources = dup(b.sources.map((s) => s.id), 'fonte');
  dup(b.questions.map((q) => q.id), 'questão');

  for (const s of b.subtopics) if (!topics.has(s.topicId)) issues.push(`subtema ${s.id}: tema inexistente ${s.topicId}`);
  for (const c of b.concepts) if (!subtopics.has(c.subtopicId)) issues.push(`conceito ${c.id}: subtema inexistente`);
  for (const e of b.entities) if (!domains.has(e.domain)) issues.push(`entidade ${e.id}: domínio inexistente ${e.domain}`);

  // dois nomes iguais no mesmo domínio tornariam a resolução ambígua
  for (const d of b.domains) {
    const names = new Map<string, string>();
    for (const e of b.entities.filter((x) => x.domain === d.id)) {
      for (const n of [e.label, ...e.aliases]) {
        const k = normalize(n);
        const other = names.get(k);
        if (other && other !== e.id) issues.push(`nome ambíguo "${n}" em ${d.id}: ${other} e ${e.id}`);
        names.set(k, e.id);
      }
    }
  }

  for (const q of b.questions) {
    const at = `questão ${q.id}`;
    const sub = subtopics.get(q.subtopicId);
    if (!sub) issues.push(`${at}: subtema inexistente`);
    else if (sub.topicId !== q.topicId) issues.push(`${at}: subtema não pertence ao tema`);
    for (const c of q.conceptIds) {
      const concept = concepts.get(c);
      if (!concept) issues.push(`${at}: conceito inexistente ${c}`);
      else if (concept.subtopicId !== q.subtopicId) issues.push(`${at}: conceito ${c} é de outro subtema`);
    }
    dup(q.options.map((o) => o.id), `${at}: alternativa`);
    const optionIds = new Set(q.options.map((o) => o.id));
    for (const c of q.correctOptionIds) if (!optionIds.has(c)) issues.push(`${at}: gabarito aponta alternativa inexistente ${c}`);

    if (q.answerType === 'number') {
      if (!q.numeric) issues.push(`${at}: falta "numeric"`);
      for (const o of q.options) if (o.value === undefined) issues.push(`${at}: alternativa ${o.id} sem valor numérico`);
    } else {
      if (!q.answerDomain || !domains.has(q.answerDomain)) issues.push(`${at}: answerDomain inexistente`);
      if (!q.acceptedAnswerSets?.length) issues.push(`${at}: sem respostas aceitas`);
      for (const eId of (q.acceptedAnswerSets ?? []).flat()) {
        const e = entities.get(eId);
        if (!e) issues.push(`${at}: resposta aceita inexistente ${eId}`);
        else if (e.domain !== q.answerDomain) issues.push(`${at}: resposta ${eId} fora do domínio ${q.answerDomain}`);
      }
      for (const o of q.options) {
        if (!o.answerEntityIds?.length) issues.push(`${at}: alternativa ${o.id} sem entidade`);
        for (const eId of o.answerEntityIds ?? []) if (!entities.has(eId)) issues.push(`${at}: alternativa ${o.id} com entidade inexistente ${eId}`);
        if (!o.label && (o.answerEntityIds?.length ?? 0) !== 1) issues.push(`${at}: alternativa ${o.id} precisa de label`);
      }
    }
    // mesma semântica: o gabarito das alternativas tem de ser aceito, e nenhuma outra alternativa isolada pode ser
    if (!gradeAnswer(q, { kind: 'options', optionIds: q.correctOptionIds })) issues.push(`${at}: gabarito das alternativas não confere com as respostas aceitas`);
    if (q.correctOptionIds.length === 1) {
      for (const o of q.options) {
        if (!q.correctOptionIds.includes(o.id) && gradeAnswer(q, { kind: 'options', optionIds: [o.id] })) {
          issues.push(`${at}: alternativa ${o.id} também seria aceita`);
        }
      }
    }
    for (const s of q.sources) if (!sources.has(s.sourceId)) issues.push(`${at}: fonte inexistente ${s.sourceId}`);
    if (q.status === 'approved') {
      if (q.fixture) issues.push(`${at}: fixture não pode ser approved`);
      if (q.sources.length === 0) issues.push(`${at}: aprovada sem fonte rastreável`);
      if (!q.reviewedAt) issues.push(`${at}: aprovada sem data de revisão`);
    }
  }
  return issues;
}
