// Uso: node scripts/build-content.mjs --date AAAA-MM-DD
// Integra os lotes revisados (content/batches + content/reviews) ao banco do jogo:
// regenera src/content/catalog/*.json e src/content/approved/questions.json a partir de content/base.
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BOOK_SOURCE, ROOT, applyReview, checkBatch, checkReview, exists, loadCatalog, normalize, pad, readJson, slug } from './content-lib.mjs';

const dateArg = process.argv[process.argv.indexOf('--date') + 1];
if (!/^\d{4}-\d{2}-\d{2}$/.test(dateArg ?? '')) {
  console.error('Informe --date AAAA-MM-DD (data da revisão).');
  process.exit(2);
}
const write = (rel, data) => writeFileSync(join(ROOT, rel), typeof data === 'string' ? data : JSON.stringify(data, null, 1) + '\n');

const { chapters } = readJson('content/chapters.json');
const taxonomy = readJson('content/base/taxonomy.json');
const { domains, entities } = loadCatalog();
const merges = readdirSync(join(ROOT, 'content/merges')).filter((f) => f.endsWith('.json')).flatMap((f) => readJson(`content/merges/${f}`).map((m) => ({ ...m, domain: f.replace('.json', '') })));
const sources = [BOOK_SOURCE];
const problems = [];
const log = [];
const pending = [];
const questions = [];

if (!taxonomy.topics.some((t) => t.id === 'perioperatorio')) taxonomy.topics.push({ id: 'perioperatorio', label: 'Perioperatório e técnica' });

// ---- entidades: nome normalizado → entidade, por domínio ----
const names = new Map(domains.map((d) => [d.id, new Map()]));
const usedIds = new Set(entities.map((e) => e.id));
const baseIds = new Set(usedIds);
const blocked = new Set();
// sinônimos consolidados: todo rótulo de "merge" passa a apontar para "keep"
const canonical = new Map(domains.map((d) => [d.id, new Map()]));
for (const m of merges) for (const other of m.merge) canonical.get(m.domain)?.set(normalize(other), m.keep);

function entityFor(domain, rawLabel, useMerges = true) {
  const map = names.get(domain);
  const keep = useMerges ? canonical.get(domain).get(normalize(rawLabel)) : undefined;
  const label = keep ?? rawLabel;
  let e = map.get(normalize(label));
  if (!e) {
    let id = `e_${domain.slice(0, 4)}_${slug(label)}`;
    for (let k = 2; usedIds.has(id); k++) id = `e_${domain.slice(0, 4)}_${slug(label, 40)}_${k}`;
    usedIds.add(id);
    e = { id, domain, label: label.trim(), aliases: [] };
    entities.push(e);
    map.set(normalize(label), e);
  }
  if (keep) addAlias(e, rawLabel);
  return e;
}
function addAlias(e, alias) {
  const k = normalize(alias);
  const map = names.get(e.domain);
  const owner = map.get(k);
  if (blocked.has(`${e.domain}:${k}`)) return;
  if (owner && owner !== e) {
    // nome reivindicado por duas respostas diferentes: ambíguo. Se o dono é do catálogo-base ou o nome é o rótulo dele, fica com ele;
    // senão ninguém fica com o alias, para não resolver a digitação para a entidade errada.
    if (baseIds.has(owner.id) || normalize(owner.label) === k) return problems.push(`alias "${alias}" de ${e.label} já pertence a ${owner.label} (${e.domain}); ignorado`);
    owner.aliases = owner.aliases.filter((a) => normalize(a) !== k);
    map.delete(k);
    blocked.add(`${e.domain}:${k}`);
    return problems.push(`alias ambíguo "${alias}" (${owner.label} × ${e.label}, ${e.domain}); retirado dos dois`);
  }
  if (owner === e) return;
  if (reserved.get(e.domain).has(k) && normalize(e.label) !== k && canonical.get(e.domain).get(k) !== e.label) return problems.push(`alias "${alias}" de ${e.label} é rótulo de outra alternativa (${e.domain}); ignorado`);
  e.aliases.push(alias.trim());
  map.set(k, e);
}
const hash = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

const files = readdirSync(join(ROOT, 'content/batches')).filter((f) => /^ch\d+\.json$/.test(f)).sort();
// Rótulos usados como alternativa em qualquer lote: um alias de outra entidade nunca pode capturá-los
// (ex.: "Hidrocortisona" não pode virar alias de "Corticoide intravenoso").
const reserved = new Map(domains.map((d) => [d.id, new Set()]));
for (const f of files) {
  if (!exists(`content/reviews/${f}`)) continue;
  try {
    for (const { q } of applyReview(readJson(`content/batches/${f}`), readJson(`content/reviews/${f}`))) {
      if (q.type === 'entity') for (const label of [q.answer, ...q.distractors]) reserved.get(q.domain)?.add(normalize(label));
    }
  } catch {
    /* lote inválido: tratado no laço principal */
  }
}
// catálogo-base: um alias que é rótulo próprio de alternativa do livro cede lugar (vira entidade separada)
const baseLabels = new Map(domains.map((d) => [d.id, new Set(entities.filter((e) => e.domain === d.id).map((e) => normalize(e.label)))]));
for (const e of entities) {
  e.aliases = e.aliases.filter((a) => !(reserved.get(e.domain).has(normalize(a)) && !baseLabels.get(e.domain).has(normalize(a)) && names.get(e.domain) && normalize(a) !== normalize(e.label) && domains.find((d) => d.id === e.domain).match !== 'exact'));
  for (const nm of [e.label, ...e.aliases]) names.get(e.domain).set(normalize(nm), e);
}
for (const f of files) {
  const n = Number(f.slice(2, 4));
  const ch = chapters.find((c) => c.n === n);
  const batch = readJson(`content/batches/${f}`);
  const b = checkBatch(batch, n);
  if (b.errors.length) {
    problems.push(`cap. ${n}: lote inválido, ignorado (${b.errors[0]})`);
    continue;
  }
  if (!exists(`content/reviews/${f}`)) {
    problems.push(`cap. ${n}: lote sem parecer de revisão; fica como rascunho, fora do jogo`);
    continue;
  }
  const review = readJson(`content/reviews/${f}`);
  const r = checkReview(review, batch, n);
  if (r.errors.length) {
    problems.push(`cap. ${n}: parecer inválido, lote ignorado (${r.errors[0]})`);
    continue;
  }
  taxonomy.subtopics.push({ id: ch.subtopicId, topicId: ch.topicId, label: ch.label });
  for (const g of batch.guidelines ?? []) {
    const id = `g_${g.key}`;
    if (!sources.some((s) => s.id === id)) sources.push({ id, title: g.title, organization: g.organization, year: g.year, url: g.url, ...(g.doi ? { doi: g.doi } : {}) });
  }
  const rejected = review.items.filter((it) => it.verdict === 'reject');
  for (const it of rejected) log.push({ id: `q${pad(n)}_${it.key}`, chapter: n, verdict: 'reject', note: it.note });

  for (const { q, verdict, note } of applyReview(batch, review)) {
    const id = `q${pad(n)}_${q.key}`;
    const conceptId = `c${pad(n)}_${slug(q.concept, 40)}`;
    if (!taxonomy.concepts.some((c) => c.id === conceptId)) taxonomy.concepts.push({ id: conceptId, subtopicId: ch.subtopicId, label: q.concept.trim() });
    const src = [{ sourceId: BOOK_SOURCE.id, chapter: String(n), page: String(q.pages).replace(/\s/g, ''), locator: q.locator }];
    if (q.guideline) src.push({ sourceId: `g_${q.guideline.key}`, chapter: null, page: null, locator: q.guideline.locator });
    const status = verdict === 'owner_review' ? 'needs_review' : 'approved';
    const out = { id, version: 1, status, topicId: ch.topicId, subtopicId: ch.subtopicId, conceptIds: [conceptId], difficulty: q.difficulty, cardLabel: ch.label, stem: q.stem.trim() };
    const order = [0, 1, 2, 3].sort((a, c) => hash(`${id}:${a}`) - hash(`${id}:${c}`));
    const letters = ['a', 'b', 'c', 'd'];
    if (q.type === 'number') {
      const values = [q.value, ...q.distractorValues];
      out.answerType = 'number';
      out.numeric = { value: q.value, tolerance: q.tolerance, unit: q.unit };
      out.options = order.map((src0, pos) => ({ id: letters[pos], value: values[src0] }));
    } else {
      const labels = [q.answer, ...q.distractors];
      const distinct = (list) => new Set(list.map((e) => e.id)).size === 4;
      // primeiro só consulta: uma fusão de sinônimos não pode juntar resposta e distrator da mesma questão
      const probe = labels.map((label) => canonical.get(q.domain).get(normalize(label)) ?? label).map(normalize);
      const mergeClash = new Set(probe).size !== 4;
      if (mergeClash) problems.push(`${id}: fusão de sinônimos juntaria duas alternativas (${labels.join(' | ')}); fusão ignorada nesta questão`);
      const ents = labels.map((label) => entityFor(q.domain, label, !mergeClash));
      if (!distinct(ents)) {
        problems.push(`${id}: duas alternativas viraram a mesma entidade (${ents.map((e) => e.label).join(' | ')}); questão fora do banco`);
        continue;
      }
      for (const a of q.aliases ?? []) {
        if (ents.slice(1).some((e) => names.get(q.domain).get(normalize(a)) === e)) problems.push(`${id}: alias "${a}" coincide com distrator; ignorado`);
        else addAlias(ents[0], a);
      }
      out.answerType = 'entity';
      out.answerDomain = q.domain;
      out.acceptedAnswerSets = [[ents[0].id]];
      out.options = order.map((src0, pos) => ({ id: letters[pos], answerEntityIds: [ents[src0].id] }));
    }
    out.correctOptionIds = [letters[order.indexOf(0)]];
    out.explanation = q.explanation.trim() + (q.divergence ? ` Nota: ${q.divergence.trim()}` : '');
    out.sources = src;
    out.reviewedAt = status === 'approved' ? dateArg : null;
    out.reviewDueAt = null;
    log.push({ id, chapter: n, verdict, status, note, method: review.method, date: dateArg });
    if (status === 'approved') questions.push(out);
    else pending.push({ out, note, answer: q.type === 'number' ? `${q.value} ${q.unit}` : q.answer });
  }
}

write('src/content/catalog/taxonomy.json', taxonomy);
write('src/content/catalog/entities.json', { domains, entities });
write('src/content/catalog/sources.json', sources);
write('src/content/approved/questions.json', questions);
write('content/review-log.json', log);
write('content/pending-owner-review.json', pending.map((p) => p.out));
const md = ['# Questões aguardando a sua revisão', '', 'Marcadas pelo revisor como controversas, de alto risco ou dependentes de diretriz não conferida. Ficam fora do jogo até a sua decisão.', ''];
for (const p of pending) md.push(`## ${p.out.id} · ${p.out.cardLabel}`, '', p.out.stem, '', `**Resposta proposta:** ${p.answer}`, '', `**Explicação:** ${p.out.explanation}`, '', `**Motivo da pendência:** ${p.note}`, '', `**Fonte:** cap. ${p.out.sources[0].chapter}, p. ${p.out.sources[0].page}, ${p.out.sources[0].locator}`, '');
write('docs/PENDENTES_REVISAO.md', md.join('\n'));

const count = (k) => log.filter((x) => x.verdict === k).length;
console.log(`Capítulos integrados: ${new Set(log.map((x) => x.chapter)).size}`);
console.log(`Aprovadas: ${questions.length} (sem alteração ${count('approve')}, corrigidas ${count('fix')}) · pendentes do proprietário: ${pending.length} · rejeitadas: ${count('reject')}`);
console.log(`Entidades: ${entities.length} · conceitos: ${taxonomy.concepts.length} · fontes: ${sources.length}`);
if (problems.length) console.log(`\nProblemas (${problems.length}):\n- ${problems.join('\n- ')}`);
