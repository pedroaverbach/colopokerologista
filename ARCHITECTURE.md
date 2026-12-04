# coloPOKERologista — Arquitetura

Fonte de verdade das regras: [docs/PRD_coloPOKERologista.md](docs/PRD_coloPOKERologista.md).
Referências visuais: `design/references/` (cinco mockups, em `.webp`; nomes do PRD preservados, só a extensão muda).

## 1. Stack

| Camada | Escolha | Motivo |
|---|---|---|
| UI | React 19 + TypeScript, Vite | proposta do PRD; sem roteador (a tela deriva do estado) |
| Estilo | CSS próprio com variáveis (`src/ui/styles.css`) | identidade de mesa de pôquer; sem Tailwind nem kit de UI |
| Persistência | IndexedDB nativo (`src/store/idb.ts`) | local, sem login, sem dependência |
| Validação de conteúdo | Zod | schemas de questões, entidades, backup |
| Testes | Vitest (motor e conteúdo) | funções puras, sem navegador |
| PWA | manifest + service worker gerado por plugin próprio em `vite.config.ts` | precache dos arquivos do build; offline após o 1º carregamento |

Sem API externa, sem LLM e sem chave de serviço em runtime. Fontes tipográficas do sistema (nada baixado da rede).

## 2. Organização

```
src/
  config/economy.ts     TODOS os parâmetros calibráveis (mesas, antes, M base, domínio, revisão, pesos da mão)
  engine/               funções puras, sem DOM nem IndexedDB
    types.ts            tipos do domínio
    money.ts            fichas em centavos inteiros, multiplicadores em milésimos, formatação pt-BR
    round.ts            máquina de estados da rodada e invariantes financeiras
    game.ts             operações sobre o banco do jogador (iniciar, liquidar, desistir, falência, anulação)
    tables.ts           acesso às mesas e falência operacional
    mastery.ts          domínio por conceito, revisão espaçada
    multiplier.ts       multiplicador personalizado
    dealer.ts           seleção das cinco cartas
    grading.ts          correção (mesma semântica para resposta aberta e alternativas)
    search.ts           normalização e busca do combobox
    stats.ts            agregações do painel de desempenho
    rng.ts              gerador pseudoaleatório com seed
  content/
    schema.ts           schemas Zod + validação cruzada do banco
    index.ts            carrega o banco conforme o modo (normal ou demonstração)
    catalog/            taxonomia, entidades de resposta, fontes
    approved/           questões aprovadas (gerado por scripts/build-content.mjs)
    fixtures/           questões de demonstração, status draft, nunca usadas no modo normal
  store/
    idb.ts              leitura/gravação transacional
    gameStore.ts        estado em memória, trava entre abas, hook React
    backup.ts           exportação/importação versionada
  ui/                   telas e componentes
tests/                  testes de aceitação do motor
docs/                   PRD e pipeline editorial
```

## 3. Estados da rodada

```
LOBBY → INITIAL_BET → REVEAL_AND_REALLOCATE → ANSWER_LOCKED → SUBMITTED → SETTLED → RESULTS → LOBBY / INITIAL_BET
                 └────────────── desistência → FORFEITED
```

- `LOBBY` é a ausência de rodada ativa.
- `SUBMITTED → SETTLED` acontece na mesma gravação: o resultado financeiro é calculado de forma atômica antes de qualquer animação.
- `RESULTS` é marcado quando o jogador sai da tela de resultados; a rodada vai para o histórico.
- Toda transição grava a rodada inteira (perguntas congeladas, vetores inicial e final, compras, respostas). Recarregar a página lê o mesmo registro e não sorteia nada de novo.

## 4. Invariantes financeiras

1. Fichas são inteiros em centavos; multiplicadores são inteiros em milésimos. Nenhuma soma monetária em ponto flutuante.
2. `reserva + Σ apostas = saldo de abertura` em qualquer momento da rodada (a reserva é sempre derivada, nunca armazenada).
3. `aposta ≥ ante` para as cinco cartas, sempre.
4. Na 1ª fase qualquer aposta pode mudar; na 2ª fase só as de cartas com alternativas compradas; depois do bloqueio, nenhuma.
5. Compra: `M_assistido = 1 + (M − 1)/2`, aplicada uma única vez, irreversível, sem desconto imediato.
6. Retorno: acerto = `arredondar_half_up(aposta × M_final, 2 casas)`; erro e "não sei" = 0; anulada = aposta.
7. `saldo_final = reserva + Σ retornos`. O saldo do perfil é sempre igual à soma dos lançamentos do ledger.
8. Liquidação idempotente: o lançamento tem ID `settle:<id da rodada>`; repetir o envio não faz nada.
9. Falência operacional: saldo abaixo de `5 × ante` da primeira mesa. O reinício substitui o saldo por 100 e só existe nesse estado.

## 5. Modelo de dados

Lógico (PRD §9) → físico (IndexedDB, banco `colopoker` ou `colopoker-demo`):

| Store | Conteúdo |
|---|---|
| `state` (registro único) | `player_profile`, `bankroll_cycles`, rodada ativa (`rounds` + `round_cards`), `mastery_state`, `review_queue`, últimos multiplicadores, questões vistas, questões suspensas, `rev` |
| `rounds` | rodadas encerradas, com o retrato imutável de cada questão usada |
| `ledger` | `ledger_transactions` (somente acréscimo) |
| `attempts` | uma tentativa por carta respondida |
| `flags` | `flagged_questions` |

`topics`, `concepts`, `answer_entities`, `sources`, `question_versions`, `table_configs` e `content_versions` são arquivos do build (`src/content`, `src/config`), separados dos dados do jogador: atualizar o banco de questões não toca no progresso. `settings` (modo de conteúdo) fica em `localStorage`.

Cada gravação é uma única transação IndexedDB. Entre abas: `navigator.locks` serializa as gravações, o contador `rev` detecta estado desatualizado e `BroadcastChannel` avisa as outras abas.

## 6. Conteúdo: normal × demonstração

- **Modo normal** usa só questões `approved` de `src/content/approved/`. Hoje tem 910 questões do livro-texto da ASCRS (4ª ed.), geradas a partir de `content/` (ver docs/CONTENT_PIPELINE.md); "aprovada" significa conferida por agente revisor contra o livro, não por especialista humano.
- **Modo demonstração** usa `src/content/fixtures/` (rascunhos sem fonte conferida, marcados na interface) e grava em um banco separado (`colopoker-demo`). Nada da demonstração se mistura ao progresso real, e só a demonstração pode ser zerada livremente. **Desde 2026-12-03 a demonstração saiu da interface** (o app sempre abre no jogo real); o código do modo continua no motor e nos testes.
- Regras de aprovação e o passo a passo editorial: [docs/CONTENT_PIPELINE.md](docs/CONTENT_PIPELINE.md).

## 7. Aprendizado adaptativo

- Observações por conceito: acerto espontâneo 1, assistido 0,6, erro/não sei 0; anuladas e abandono não contam; repetição da mesma questão em até 7 dias tem peso 0.
- `d` = média ponderada por recência (meia-vida 90 dias) combinada com um prior de peso 5. O prior do conceito é a estimativa do seu subtema (calculada sem o próprio conceito), que por sua vez parte de 0,5.
- `M = clamp(1 + (M_base − 1)(1,5 − d) + bônus_revisão, 1,05, 4,00)`, arredondado a 2 casas e limitado a ±10% em relação ao último M do mesmo conceito e dificuldade.
- Questão repetida em menos de 7 dias (só quando o banco não oferece outra) paga 25% do lucro normal.
- Mão: dificuldades sorteadas pela distribuição da mesa; cada vaga escolhe entre revisão/lacuna (40%), conceito novo (35%) e manutenção (25%), preferindo subtemas distintos e questões não vistas recentemente.

## 8. Plano incremental e situação

| Fase | Situação |
|---|---|
| 0 Arquitetura e fixtures | feita |
| 1 Motor jogável | feita (testes em `tests/`) |
| 2 Identidade visual | feita (primeira versão) |
| 3 Conhecimento | pipeline, schemas, combobox e sinalização prontos; banco aprovado com 910 questões de 69 capítulos; 28 pendentes do proprietário; diretrizes ASCRS em grande parte inacessíveis |
| 4 Personalização | multiplicador adaptativo, seleção de mãos, revisão e painel implementados; calibração pendente de partidas reais |
| 5 Refinamento | pendente |

## 9. Divergências e decisões em relação ao PRD

- **Playwright não instalado.** Os fluxos completos são cobertos por testes do motor (Vitest) e verificação manual no navegador. Adicionar quando a interface estabilizar.
- **Modo estudo** (opcional no PRD) não implementado.
- **Sem compra de alternativas e sem resposta aberta (2026-12-04, decisão do proprietário).** O PRD (3.3) previa responder digitando e comprar as alternativas para destravar a realocação. Agora as alternativas abrem para todas as cartas depois do bloqueio. Na fase de enunciados, com as alternativas fechadas, qualquer aposta pode mudar; a carta cuja aposta final difere da aposta às cegas recebe lucro × `reallocProfitFactor` (0,5). Voltar ao valor às cegas desfaz a redução. Todo acerto vale como acerto pleno no domínio (`correct_assisted` fica só no histórico antigo). O campo `bought` da carta guarda essa marca de realocação, para não quebrar rodadas e backups gravados.
- **Multiplicadores-base subidos (2026-12-04, decisão do proprietário):** 1,3 / 1,6 / 2,2 / 3,2 e piso 1,10 (eram 1,2 / 1,5 / 2,0 / 3,0 e 1,05), porque 4 acertos em 5 com apostas iguais podiam dar prejuízo.
- **Demonstração em banco separado** (removida da interface em 2026-12-03, quando o banco do livro entrou), para cumprir "fixtures não aparecem em partidas normais" sem deixar o jogo injogável antes do livro.
- **Cartas compradas são respondidas pelas alternativas** (acerto assistido); cartas não compradas, pelo campo aberto.
- **`RESULTS`** é só o fechamento da tela de resultados; o saldo muda em `SETTLED`.
- **Anulação posterior** gera lançamento compensatório (`aposta − retorno recebido`), retira as observações de domínio daquela tentativa e suspende a questão. O histórico não é reescrito.
- **Mastery por conceito principal:** o multiplicador usa o primeiro `conceptId` da questão; as observações são gravadas em todos os conceitos dela.
