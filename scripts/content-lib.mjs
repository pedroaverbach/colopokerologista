// Funções comuns ao validador de lotes e ao integrador do banco de conhecimento.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const readJson = (rel) => JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
export const exists = (rel) => existsSync(join(ROOT, rel));

/** Mesma normalização de src/engine/search.ts. */
export const normalize = (text) =>
  String(text)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export const slug = (text, max = 44) => normalize(text).replace(/ /g, '_').slice(0, max).replace(/_+$/, '') || 'x';

export const BOOK_SOURCE = {
  id: 'ascrs_textbook_4ed',
  title: 'The ASCRS Textbook of Colon and Rectal Surgery',
  organization: 'Steele SR, Hull TL, Hyman N, Maykel JA, Read TE, Whitlow CB (eds.). Springer',
  edition: '4ª edição',
  year: 2022,
  url: 'https://doi.org/10.1007/978-3-030-66049-9',
  doi: '10.1007/978-3-030-66049-9',
};

/** Domínios acrescentados ao catálogo-base para o banco do livro. */
export const EXTRA_DOMAINS = [
  { id: 'agentes', label: 'Agente etiológico', match: 'fuzzy' },
  { id: 'achados', label: 'Achado, sinal ou sintoma', match: 'fuzzy' },
  { id: 'classificacoes', label: 'Classificação, estágio ou escore', match: 'fuzzy' },
  { id: 'termos', label: 'Termo ou conceito', match: 'fuzzy' },
];

export function loadCatalog() {
  const base = readJson('content/base/entities.json');
  const domains = [...base.domains, ...EXTRA_DOMAINS.filter((d) => !base.domains.some((x) => x.id === d.id))];
  return { domains, entities: base.entities.map((e) => ({ ...e, aliases: e.aliases ?? [] })) };
}

export function chapterInfo(n) {
  const c = readJson('content/chapters.json').chapters.find((x) => x.n === n);
  if (!c) throw new Error(`Capítulo ${n} não está em content/chapters.json`);
  return c;
}

export const pad = (n) => String(n).padStart(2, '0');
const DIFFICULTIES = ['easy', 'medium', 'hard', 'expert'];
const isStr = (v, min = 1) => typeof v === 'string' && v.trim().length >= min;

function parsePages(p) {
  const m = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(String(p ?? '').trim());
  if (!m) return null;
  const a = Number(m[1]);
  const b = m[2] ? Number(m[2]) : a;
  return b >= a ? [a, b] : null;
}

/** Confere um lote de autoria. Devolve { errors, warnings }. */
export function checkBatch(batch, n) {
  const errors = [];
  const warnings = [];
  const ch = chapterInfo(n);
  const { domains, entities } = loadCatalog();
  const domainById = new Map(domains.map((d) => [d.id, d]));
  if (batch.chapter !== n) errors.push(`"chapter" deve ser ${n}`);
  const guidelines = Array.isArray(batch.guidelines) ? batch.guidelines : [];
  const gKeys = new Set();
  for (const g of guidelines) {
    const at = `diretriz ${g.key ?? '?'}`;
    if (!/^[a-z0-9_]+$/.test(g.key ?? '')) errors.push(`${at}: "key" deve usar minúsculas, dígitos e _`);
    if (gKeys.has(g.key)) errors.push(`${at}: key repetida`);
    gKeys.add(g.key);
    if (!isStr(g.title, 5) || !isStr(g.organization, 2) || !Number.isInteger(g.year)) errors.push(`${at}: title, organization e year são obrigatórios`);
    if (!isStr(g.url, 8) || !/^https?:\/\//.test(g.url)) errors.push(`${at}: "url" efetivamente aberta é obrigatória`);
  }
  if (!Array.isArray(batch.questions) || batch.questions.length === 0) return { errors: [...errors, 'sem "questions"'], warnings };
  const keys = new Set();
  batch.questions.forEach((q, i) => {
    const at = `questão ${q.key ?? `#${i + 1}`}`;
    if (!/^[a-z0-9_]{3,40}$/.test(q.key ?? '')) errors.push(`${at}: "key" deve ter 3–40 caracteres em minúsculas, dígitos e _`);
    if (keys.has(q.key)) errors.push(`${at}: key repetida`);
    keys.add(q.key);
    if (!isStr(q.concept, 3)) errors.push(`${at}: falta "concept"`);
    if (!DIFFICULTIES.includes(q.difficulty)) errors.push(`${at}: difficulty deve ser ${DIFFICULTIES.join(' | ')}`);
    if (!isStr(q.stem, 30)) errors.push(`${at}: enunciado curto demais`);
    if (!isStr(q.explanation, 30)) errors.push(`${at}: explicação curta demais`);
    const pages = parsePages(q.pages);
    if (!pages) errors.push(`${at}: "pages" deve ser "211" ou "211-212" (página impressa)`);
    else if (pages[0] < ch.pageStart || pages[1] > ch.pageEnd) errors.push(`${at}: páginas ${q.pages} fora do capítulo (${ch.pageStart}–${ch.pageEnd})`);
    if (!isStr(q.locator, 3)) errors.push(`${at}: falta "locator" (seção, tabela ou figura)`);
    if (q.guideline != null) {
      if (!gKeys.has(q.guideline.key)) errors.push(`${at}: guideline.key não está em "guidelines"`);
      if (!isStr(q.guideline.locator, 3)) errors.push(`${at}: falta guideline.locator`);
    }
    if (q.type === 'number') {
      if (typeof q.value !== 'number' || typeof q.tolerance !== 'number' || q.tolerance < 0 || typeof q.unit !== 'string') errors.push(`${at}: number exige value, tolerance ≥ 0 e unit`);
      const dv = q.distractorValues;
      if (!Array.isArray(dv) || dv.length !== 3 || dv.some((v) => typeof v !== 'number')) errors.push(`${at}: "distractorValues" deve ter 3 números`);
      else {
        if (new Set([q.value, ...dv]).size !== 4) errors.push(`${at}: valores repetidos entre as alternativas`);
        if (dv.some((v) => Math.abs(v - q.value) <= q.tolerance)) errors.push(`${at}: distrator dentro da tolerância`);
      }
    } else if (q.type === 'entity') {
      const d = domainById.get(q.domain);
      if (!d) return errors.push(`${at}: domínio inexistente "${q.domain}" (use: ${domains.map((x) => x.id).join(', ')})`);
      if (!isStr(q.answer, 1)) return errors.push(`${at}: falta "answer"`);
      if (!Array.isArray(q.distractors) || q.distractors.length !== 3 || q.distractors.some((x) => !isStr(x, 1))) return errors.push(`${at}: "distractors" deve ter 3 textos`);
      if (q.aliases != null && (!Array.isArray(q.aliases) || q.aliases.some((x) => !isStr(x, 1)))) errors.push(`${at}: "aliases" deve ser lista de textos`);
      const all = [q.answer, ...q.distractors].map(normalize);
      if (new Set(all).size !== 4) errors.push(`${at}: resposta e distratores precisam ser quatro textos diferentes`);
      for (const a of q.aliases ?? []) if (q.distractors.some((x) => normalize(x) === normalize(a))) errors.push(`${at}: alias "${a}" coincide com um distrator`);
      if (d.match === 'exact') {
        const names = new Map();
        for (const e of entities.filter((x) => x.domain === d.id)) for (const nm of [e.label, ...e.aliases]) names.set(normalize(nm), e.id);
        const ids = [q.answer, ...q.distractors].map((x) => names.get(normalize(x)));
        ids.forEach((idv, k) => {
          if (!idv) errors.push(`${at}: "${[q.answer, ...q.distractors][k]}" não existe no domínio fechado ${d.id}`);
        });
        if (new Set(ids).size !== ids.length) errors.push(`${at}: duas alternativas são a mesma entidade em ${d.id}`);
      }
      const ans = normalize(q.answer);
      if (ans.length >= 5 && normalize(q.stem).includes(ans)) warnings.push(`${at}: o enunciado contém a resposta`);
      if (q.answer.length > 70 || q.distractors.some((x) => x.length > 70)) warnings.push(`${at}: resposta/distrator com mais de 70 caracteres; prefira um nome curto`);
    } else errors.push(`${at}: type deve ser "entity" ou "number"`);
  });
  const diff = new Set(batch.questions.map((q) => q.difficulty));
  if (batch.questions.length >= 8 && diff.size < 3) warnings.push('pouca variedade de dificuldade');
  return { errors, warnings };
}

const VERDICTS = ['approve', 'fix', 'owner_review', 'reject'];
const PATCHABLE = ['concept', 'difficulty', 'stem', 'explanation', 'pages', 'locator', 'guideline', 'answer', 'aliases', 'distractors', 'domain', 'value', 'tolerance', 'unit', 'distractorValues', 'divergence'];

/** Confere um parecer de revisão contra o lote. */
export function checkReview(review, batch, n) {
  const errors = [];
  if (review.chapter !== n) errors.push(`"chapter" deve ser ${n}`);
  if (!isStr(review.method, 10)) errors.push('falta "method" (como a conferência foi feita)');
  const items = Array.isArray(review.items) ? review.items : [];
  const byKey = new Map(items.map((it) => [it.key, it]));
  for (const q of batch.questions) if (!byKey.has(q.key)) errors.push(`questão ${q.key}: sem parecer`);
  const keys = new Set(batch.questions.map((q) => q.key));
  for (const it of items) {
    const at = `parecer ${it.key}`;
    if (!keys.has(it.key)) errors.push(`${at}: questão inexistente no lote`);
    if (!VERDICTS.includes(it.verdict)) errors.push(`${at}: verdict deve ser ${VERDICTS.join(' | ')}`);
    if (!isStr(it.note, 5)) errors.push(`${at}: falta "note"`);
    if (it.verdict === 'fix' && (!it.patch || Object.keys(it.patch).length === 0)) errors.push(`${at}: "fix" exige "patch"`);
    for (const k of Object.keys(it.patch ?? {})) if (!PATCHABLE.includes(k)) errors.push(`${at}: campo "${k}" não pode ser alterado`);
  }
  if (!errors.length) {
    const patched = applyReview(batch, review);
    const res = checkBatch({ ...batch, questions: patched.map((x) => x.q) }, n);
    errors.push(...res.errors.map((e) => `após correções: ${e}`));
  }
  return { errors, warnings: [] };
}

/** Aplica as correções do revisor; devolve [{ q, verdict, note }] sem as rejeitadas. */
export function applyReview(batch, review) {
  const byKey = new Map((review.items ?? []).map((it) => [it.key, it]));
  const out = [];
  for (const q of batch.questions) {
    const it = byKey.get(q.key);
    if (!it || it.verdict === 'reject') continue;
    out.push({ q: { ...q, ...(it.patch ?? {}) }, verdict: it.verdict, note: it.note });
  }
  return out;
}
