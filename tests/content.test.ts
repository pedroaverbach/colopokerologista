import { describe, expect, it } from 'vitest';
import { loadContent, rawBundle } from '../src/content';
import { validateBundle } from '../src/content/schema';
import { gradeAnswer } from '../src/engine/grading';
import { resolveExact, searchEntities, usesFreeText } from '../src/engine/search';

const demo = loadContent('demo');
const domain = (id: string) => demo.domains.find((d) => d.id === id)!;
const search = (d: string, q: string) => searchEntities(demo.entities, domain(d), q).map((s) => s.entity.id);

describe('banco de conhecimento', () => {
  it('fixtures e conteúdo aprovado passam na validação cruzada', () => {
    expect(validateBundle(rawBundle('demo'))).toEqual([]);
    expect(validateBundle(rawBundle('normal'))).toEqual([]);
  });
  it('toda questão tem alternativas, explicação e gabarito coerente com a resposta aberta (critérios 8 e 29)', () => {
    for (const q of demo.questions) {
      expect(q.options.length).toBeGreaterThanOrEqual(4);
      expect(gradeAnswer(q, { kind: 'options', optionIds: q.correctOptionIds })).toBe(true);
      if (q.answerType === 'number') expect(gradeAnswer(q, { kind: 'number', value: q.numeric!.value })).toBe(true);
      else for (const set of q.acceptedAnswerSets!) expect(gradeAnswer(q, { kind: 'entities', entityIds: set })).toBe(true);
    }
  });
  it('aprovada sem fonte é rejeitada; fixture nunca é aprovada', () => {
    const raw = rawBundle('demo');
    const bad = { ...raw, questions: [{ ...raw.questions[0], status: 'approved' as const, fixture: false }] };
    expect(validateBundle(bad).join()).toMatch(/sem fonte/);
    expect(validateBundle({ ...raw, questions: [{ ...raw.questions[0], status: 'approved' as const }] }).join()).toMatch(/fixture/);
  });
});

describe('combobox e correção (critérios 27 e 28)', () => {
  it('não sugere nada antes da digitação mínima', () => {
    expect(search('genes', '')).toEqual([]);
    expect(search('genes', 'm')).toEqual([]);
    expect(search('genes', 'ms').length).toBeGreaterThan(1);
  });
  it('alias resolve para a entidade canônica', () => {
    expect(search('diagnosticos', 'LAMN')[0]).toBe('dx_lamn');
    expect(search('sindromes', 'hnpcc')[0]).toBe('sd_lynch');
    expect(search('condutas', 'altemeier')[0]).toBe('cd_altemeier');
    expect(resolveExact(demo.entities, 'goligher', 'grau 3')?.id).toBe('gol_3');
    expect(resolveExact(demo.entities, 'goligher', 'III')?.id).toBe('gol_3');
    expect(resolveExact(demo.entities, 'goligher', 'Goliger III')?.id).toBe('gol_3');
    expect(resolveExact(demo.entities, 'goligher', 'grau')).toBeNull();
  });
  it('tolera acento e erro de digitação em nomes', () => {
    expect(search('sindromes', 'peutz jegers')).toContain('sd_peutz');
    expect(search('condutas', 'esfincterotmia')).toContain('cd_eli');
    expect(search('anatomia', 'fascia de denonvilliers')[0]).toBe('an_denonvilliers');
  });
  it('não confunde estágios nem códigos distintos', () => {
    expect(search('tnm_t', 'T1')).toEqual(['t_1']);
    expect(search('tnm_t', 'T4')).toEqual([]);
    expect(search('tnm_t', 'T4a')).toEqual(['t_4a']);
    expect(search('tnm_n', 'N1a')).toEqual(['n_1a']);
    expect(search('genes', 'MSH2')).toEqual(['gene_msh2']);
    expect(search('genes', 'MSH6')).not.toContain('gene_msh2');
  });
  it('busca o catálogo do domínio inteiro, na mesma ordem para qualquer questão', () => {
    const all = search('genes', 'p');
    expect(all).toEqual([]); // 1 caractere
    const hits = search('sindromes', 'polipose');
    expect(hits.length).toBeGreaterThan(4);
    expect(usesFreeText(demo.entities, 'goligher')).toBe(true);
    expect(usesFreeText(demo.entities, 'genes')).toBe(false);
  });
  it('resposta aberta aceita equivalentes curados e recusa o resto', () => {
    const q = demo.questions.find((x) => x.id === 'fx_rcu_resgate')!;
    expect(gradeAnswer(q, { kind: 'entities', entityIds: ['md_ciclosporina'] })).toBe(true);
    expect(gradeAnswer(q, { kind: 'entities', entityIds: ['md_infliximabe'] })).toBe(true);
    expect(gradeAnswer(q, { kind: 'entities', entityIds: ['md_infliximabe', 'md_ciclosporina'] })).toBe(false);
    expect(gradeAnswer(q, { kind: 'entities', entityIds: ['md_azatioprina'] })).toBe(false);
    const n = demo.questions.find((x) => x.id === 'fx_linfonodos_12')!;
    expect(gradeAnswer(n, { kind: 'number', value: 12 })).toBe(true);
    expect(gradeAnswer(n, { kind: 'number', value: 13 })).toBe(false);
  });
});
