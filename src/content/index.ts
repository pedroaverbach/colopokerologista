/**
 * Carrega o banco de conhecimento.
 * - modo normal: só questões aprovadas de `approved/`
 * - modo demonstração: só os rascunhos de `fixtures/`, sempre marcados como fixture
 * Os dois nunca se misturam.
 */
import taxonomyJson from './catalog/taxonomy.json';
import entitiesJson from './catalog/entities.json';
import sourcesJson from './catalog/sources.json';
import approvedJson from './approved/questions.json';
import fixturesJson from './fixtures/questions.json';
import { entitiesSchema, questionsSchema, sourcesSchema, taxonomySchema, validateBundle, type RawBundle } from './schema';
import type { AnswerEntity, ContentBundle, ContentMode, Question, QuestionOption } from '../engine/types';

/** Mude ao publicar um novo lote de conteúdo. */
export const CONTENT_VERSION = '2026.12.1-ascrs4';

export function rawBundle(mode: ContentMode): RawBundle {
  const taxonomy = taxonomySchema.parse(taxonomyJson);
  const { domains, entities } = entitiesSchema.parse(entitiesJson);
  const sources = sourcesSchema.parse(sourcesJson);
  const approved = questionsSchema.parse(approvedJson) as Question[];
  const fixtures = (questionsSchema.parse(fixturesJson) as Question[]).map((q) => ({ ...q, fixture: true, status: 'draft' as const }));
  return { ...taxonomy, domains, entities, sources, questions: mode === 'normal' ? approved : fixtures };
}

export function loadContent(mode: ContentMode): ContentBundle {
  const raw = rawBundle(mode);
  const issues = validateBundle(raw);
  if (issues.length) console.error('Problemas no banco de conhecimento:', issues);
  const questions = raw.questions.filter((q) => (mode === 'normal' ? q.status === 'approved' && !q.fixture : q.status !== 'retired'));
  return { ...raw, questions, version: CONTENT_VERSION, mode };
}

export function approvedCount(): number {
  return rawBundle('normal').questions.filter((q) => q.status === 'approved').length;
}

export function optionLabel(q: Question, o: QuestionOption, entities: AnswerEntity[]): string {
  if (o.label) return o.label;
  if (q.answerType === 'number') return `${String(o.value).replace('.', ',')} ${q.numeric?.unit ?? ''}`.trim();
  return (o.answerEntityIds ?? []).map((id) => entities.find((e) => e.id === id)?.label ?? id).join(' + ');
}
