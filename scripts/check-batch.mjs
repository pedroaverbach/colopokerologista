// Uso: node scripts/check-batch.mjs <capítulo> [--review]
// Confere o lote de autoria (content/batches/chNN.json) ou o parecer (content/reviews/chNN.json).
import { checkBatch, checkReview, exists, pad, readJson } from './content-lib.mjs';

const n = Number(process.argv[2]);
const review = process.argv.includes('--review');
if (!Number.isInteger(n)) {
  console.error('Informe o número do capítulo.');
  process.exit(2);
}
const batchPath = `content/batches/ch${pad(n)}.json`;
const reviewPath = `content/reviews/ch${pad(n)}.json`;
let res;
try {
  if (!exists(batchPath)) throw new Error(`não existe ${batchPath}`);
  const batch = readJson(batchPath);
  if (review) {
    if (!exists(reviewPath)) throw new Error(`não existe ${reviewPath}`);
    res = checkReview(readJson(reviewPath), batch, n);
  } else res = checkBatch(batch, n);
} catch (e) {
  console.error(`ERRO: ${e.message}`);
  process.exit(1);
}
for (const w of res.warnings) console.log(`aviso: ${w}`);
for (const e of res.errors) console.log(`ERRO: ${e}`);
console.log(res.errors.length ? `\n${res.errors.length} erro(s). Corrija e rode de novo.` : '\nOK: formato válido.');
process.exit(res.errors.length ? 1 : 0);
