# coloPOKERologista

Jogo de estratégia inspirado no pôquer para manutenção de competência em coloproctologia. PWA local, uso individual, pt-BR.
Regras: [docs/PRD_coloPOKERologista.md](docs/PRD_coloPOKERologista.md) (fonte de verdade). Arquitetura: [ARCHITECTURE.md](ARCHITECTURE.md).

## Comandos

- `npm run dev` — servidor local
- `npm test` — testes do motor e validação do conteúdo
- `npm run typecheck` — TypeScript
- `npm run build` — build de produção com service worker
- `npm run content:check -- NN [--review]` — confere o lote ou o parecer do capítulo NN
- `npm run content:build -- --date AAAA-MM-DD` — regenera catálogo e banco aprovado a partir de `content/`

## Regras que não podem ser quebradas

- Não transformar em quiz convencional: cinco cartas, aposta antes do enunciado, realocação penalizada depois de ler o enunciado (alternativas fechadas), alternativas abertas só para responder, ante por carta, falência real.
- Dinheiro só em centavos inteiros (`src/engine/money.ts`); multiplicadores em milésimos. Nunca somar fichas em ponto flutuante.
- `reserva + Σ apostas = saldo de abertura`; aposta nunca abaixo do ante.
- Todo parâmetro econômico ou de aprendizado mora em `src/config/economy.ts`. Não espalhar números pelo código.
- `src/engine/` é puro: sem DOM, sem IndexedDB, sem `Date.now()` nem `Math.random()` (hora, IDs e seed entram por parâmetro).
- Sem LLM, sem API externa em runtime.
- Gabarito, acerto e explicação só aparecem depois de `SETTLED`. A ordem das alternativas é fixa por questão (hash), nunca pela resposta certa.
- Só questões `approved` entram no jogo. Os rascunhos de `src/content/fixtures/` ficam só para testes; o modo demonstração saiu da interface.
- Não inventar fonte, página, DOI ou edição. Questão sem fonte conferida fica `draft`.
- Histórico é somente acréscimo; correções entram como lançamento compensatório.

## Convenções

- Texto da interface em português do Brasil, vírgula decimal (`formatChips`, `formatMult`).
- Regra nova ou alterada → teste em `tests/` antes da tela.
- Divergências do PRD são registradas na seção 9 do `ARCHITECTURE.md`.
- Confirmação só em ações irreversíveis: revelar, bloquear, enviar, desistir, reiniciar, importar backup.

## Publicação

- GitHub Pages (https://pedroaverbach.github.io/colopokerologista/) via `.github/workflows/deploy.yml` a cada push na `main`. `.book/` (PDF do livro) nunca vai para o repositório.
- Layout do dobrável (Galaxy Z Fold): `.seg-top`/`.seg-head`/`.seg-read`/`.seg-act` em `Play.tsx`; duas colunas a partir de 760 px e media queries `*-viewport-segments` para meio dobrado.

## Pendências

- Banco: livro ASCRS 4ª ed. (cópia local em `.book/`, fora do git). Lotes em `content/batches`, pareceres em `content/reviews`; `src/content/catalog/*` e `src/content/approved/questions.json` são gerados, não editar à mão (ver [docs/CONTENT_PIPELINE.md](docs/CONTENT_PIPELINE.md) e [docs/GUIA_DE_AUTORIA.md](docs/GUIA_DE_AUTORIA.md)).
- Proprietário decide as questões de [docs/PENDENTES_REVISAO.md](docs/PENDENTES_REVISAO.md); diretrizes da ASCRS ficaram em grande parte inacessíveis (paywall).
- Calibrar economia e sensibilidade dos multiplicadores em partidas reais.
- Playwright e modo estudo.
