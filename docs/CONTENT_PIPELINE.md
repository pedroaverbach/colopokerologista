# Pipeline editorial do banco de conhecimento

Fonte-base: *The ASCRS Textbook of Colon and Rectal Surgery*, 4ª edição (Steele, Hull, Hyman, Maykel, Read, Whitlow, eds.; Springer, 2022; DOI 10.1007/978-3-030-66049-9). Cópia local em `.book/` (fora do git): PDF inteiro, um PDF por capítulo em `.book/pdf/` e o texto por capítulo, com marcadores de página, em `.book/chapters/`.

## Fluxo

1. **Mapa** — `content/chapters.json` liga cada capítulo a um tema, a um subtema (o rótulo que aparece na carta) e à faixa de páginas impressas. Capítulos 68, 70 e 72 (economia, litígio e gestão de consultório nos EUA) ficaram de fora.
2. **Autoria** — um agente por capítulo lê o capítulo, procura a diretriz vigente e grava `content/batches/chNN.json`. Regras e formato em [GUIA_DE_AUTORIA.md](GUIA_DE_AUTORIA.md).
3. **Revisão** — outro agente, independente, confere cada questão contra as páginas citadas e grava `content/reviews/chNN.json` com um veredito por questão: `approve`, `fix` (com correção), `owner_review` ou `reject`.
4. **Consolidação de sinônimos** — `content/merges/<domínio>.json` lista rótulos que são a mesma resposta (`{ keep, merge: [...], why }`); o integrador funde as entidades, exceto quando a fusão juntaria duas alternativas da mesma questão.
5. **Integração** — `npm run content:build -- --date AAAA-MM-DD` regenera, a partir de `content/base/` e dos lotes revisados:
   - `src/content/catalog/{taxonomy,entities,sources}.json`
   - `src/content/approved/questions.json` (só `approve` e `fix`)
   - `content/review-log.json` (quem/como validou e data, por questão)
   - `content/pending-owner-review.json` e [PENDENTES_REVISAO.md](PENDENTES_REVISAO.md) (as `owner_review`, fora do jogo)
6. **Publicação** — atualizar `CONTENT_VERSION` em `src/content/index.ts`; `npm test` valida o banco inteiro.

Os arquivos gerados não são editados à mão. Para corrigir uma questão, edite o lote ou o parecer e rode a integração de novo. Lote sem parecer não entra no jogo.

## O que "aprovada" significa aqui

Conferência documental feita por um agente revisor (LLM) diferente do autor, contra o texto do livro. Não é revisão por especialista humano. As questões que o revisor considerou controversas, de alto risco ou dependentes de diretriz não conferida ficam pendentes para o proprietário. O botão "Sinalizar questão" do jogo suspende qualquer questão com defeito.

## Diretrizes

Os agentes só citam diretriz cujo texto abriram. O site da *Diseases of the Colon & Rectum* bloqueia o acesso automático, então a maior parte do banco cita apenas o livro (2022). Para atualizar um tema por diretriz: salve o PDF da diretriz em `.book/guidelines/`, peça a revisão do capítulo correspondente e reintegre.

## Regras fixas

- Não inventar citação, página, edição ou DOI.
- Não reproduzir trechos do livro: enunciados e explicações são texto próprio.
- Sem dados identificáveis de pacientes e sem imagens sem autorização.
- Questão alterada no sentido clínico ganha nova `version`.
- Questão com defeito confirmado é suspensa pelo fluxo de sinalização do app e depois retirada do lote (ou marcada `reject` no parecer).

## Rascunhos de teste

`src/content/fixtures/questions.json` (38 rascunhos escritos de memória, sem fonte) fica só para os testes automáticos. O modo demonstração saiu da interface.
