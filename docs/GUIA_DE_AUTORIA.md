# Guia de autoria e revisão das questões

Para quem escreve ou confere um lote de questões de um capítulo do livro-texto. O jogo é para um coloproctologista experiente manter competência: as questões testam o que um especialista precisa saber de cor para decidir, não curiosidades.

## Como o jogo usa a questão

O jogador vê só o tema do capítulo, aposta, e depois lê o enunciado. Responde **sem alternativas**: digita em uma caixa de busca que sugere itens de um catálogo (por exemplo, todas as condutas do banco) ou digita um número. Pode pagar para ver quatro alternativas. Portanto:

- O enunciado tem de ter **uma única resposta certa, curta e nomeável** (um nome, uma classificação, um número), sem depender das alternativas. Proibido "qual das seguintes", "exceto", "todas as anteriores".
- A resposta é um item de catálogo: de 1 a 6 palavras, forma canônica em português do Brasil. Sinônimos, siglas, epônimos e o termo em inglês vão em `aliases`.
- Se um especialista puder responder corretamente com outro termo que não seja sinônimo, o enunciado está ambíguo: restrinja-o (ex.: "segundo a classificação de Parks", "de primeira linha", "o nervo", "o mais comum").
- Os três distratores são do mesmo tipo da resposta, plausíveis para quem sabe pouco e claramente errados para o caso descrito.

## Fontes

- Arquivo do capítulo: `.book/chapters/chNN.txt`, com marcadores `[página impressa X | página do PDF Y]`. Leia o capítulo inteiro (exceto a lista de referências) antes de escrever.
- Tabelas e figuras podem vir truncadas no texto. Quando o dado estiver em tabela ou figura, abra a página no PDF do capítulo, `.book/pdf/chNN.pdf` (ferramenta Read com `pages`; a página 1 desse arquivo é a primeira página impressa do capítulo), e confira. O PDF do livro inteiro é grande demais para a ferramenta.
- Toda questão cita a **página impressa** onde a resposta está (`pages`) e um `locator` (título da seção, "Tabela 11.2", "Fig. 13.4").
- Só escreva o que o capítulo sustenta. Nada de memória. Se o capítulo for ambíguo ou trouxer dados conflitantes, não faça a questão.
- Não copie frases do livro: enunciado e explicação são texto próprio, em português.
- O jogador não sabe de que capítulo veio a carta: não escreva "segundo o capítulo". Se precisar amarrar a resposta à fonte, escreva "segundo o livro-texto da ASCRS".
- O livro tem erros de revisão. Se um dado parecer errado ou contradito no próprio capítulo, não faça a questão e relate.

### Diretrizes

O livro é de 2022. Para os temas de conduta do capítulo, procure a diretriz vigente, de preferência da ASCRS (Clinical Practice Guidelines, publicadas na *Diseases of the Colon & Rectum*); na falta, ECCO, SAGES, SSAT, ACS, ou NCCN/ESMO em oncologia. Use busca na web, o conector PubMed ou a página da sociedade.

- Só cite diretriz que você **abriu e leu** nesta sessão. Registre título, organização, ano e a URL aberta (DOI se constar). Nunca cite de memória; nunca invente DOI, ano ou número de recomendação.
- Se a diretriz vigente **contradiz** o livro: escreva a questão conforme a diretriz, cite as duas fontes e explique em `divergence` o que mudou.
- Se a diretriz **confirma** o livro, pode citá-la em `guideline` como reforço.
- Acesso: `journals.lww.com` e `guidelinecentral.com` costumam bloquear. Tente o texto integral pelo conector PubMed (PMC), a página de diretrizes em `fascrs.org` e as páginas abertas das outras sociedades. Limite-se a umas seis tentativas; resumo de terceiros não conta como diretriz aberta.
- Se não conseguiu abrir nenhuma diretriz, siga só com o livro e diga isso no relatório final. Em conduta que você suspeita estar desatualizada, não faça a questão.

## O que priorizar

Classificações e estadiamentos; critérios diagnósticos e pontos de corte; conduta de primeira linha e o próximo passo; indicações e contraindicações; anatomia aplicada à cirurgia; complicações e seu manejo; números que mudam conduta (margens, distâncias, intervalos de vigilância, doses clássicas). Evite: nomes de autores de estudos, percentuais de séries isoladas, história da medicina, detalhes do sistema de saúde dos EUA.

Varie a dificuldade: `easy` (qualquer residente sabe), `medium`, `hard`, `expert` (detalhe que diferencia o especialista atualizado). Cubra o capítulo inteiro, sem concentrar em uma seção. Não faça duas questões com a mesma resposta.

## Formato do lote: `content/batches/chNN.json`

```json
{
  "chapter": 11,
  "guidelines": [
    { "key": "ascrs_hemorroidas_2024", "title": "título exato", "organization": "ASCRS", "year": 2024, "url": "https://...", "doi": "10...." }
  ],
  "questions": [
    {
      "key": "ligadura_segundo_grau",
      "concept": "Tratamento ambulatorial das hemorroidas internas",
      "difficulty": "easy",
      "type": "entity",
      "stem": "Enunciado em português, autossuficiente, com resposta única.",
      "domain": "condutas",
      "answer": "Ligadura elástica",
      "aliases": ["ligadura com banda elástica", "rubber band ligation", "RBL"],
      "distractors": ["Escleroterapia", "Hemorroidectomia excisional", "Fotocoagulação infravermelha"],
      "explanation": "Duas a quatro frases próprias: por que a resposta é essa e por que os distratores mais tentadores não servem.",
      "pages": "214-215",
      "locator": "seção Rubber Band Ligation",
      "guideline": { "key": "ascrs_hemorroidas_2024", "locator": "recomendação 3" },
      "divergence": null
    },
    {
      "key": "distancia_ligadura_linha",
      "concept": "Técnica da ligadura elástica",
      "difficulty": "medium",
      "type": "number",
      "stem": "Pergunta cuja resposta é um número; diga a unidade no enunciado.",
      "value": 2, "tolerance": 0, "unit": "cm",
      "distractorValues": [0.5, 1, 4],
      "explanation": "…",
      "pages": "214",
      "locator": "seção Rubber Band Ligation",
      "guideline": null,
      "divergence": null
    }
  ]
}
```

- `key`: minúsculas, dígitos e `_`, única no lote.
- `concept`: o conceito testado, em poucas palavras, sem entregar a resposta. Questões sobre o mesmo conceito repetem o mesmo texto.
- `domain` (catálogo onde o jogador busca a resposta): `condutas` (conduta, técnica, procedimento), `diagnosticos`, `anatomia`, `exames`, `medicamentos`, `genes`, `sindromes`, `agentes` (microrganismos), `achados` (sinal, sintoma, achado de exame), `classificacoes` (classe, estágio ou escore: sempre com o nome do sistema, ex. "Parks tipo 2: transesfincteriana", "Kikuchi sm1"), `termos` (o que não couber nos demais), `tipos_fistula`.
- Domínios fechados, em que resposta e distratores têm de ser exatamente estes rótulos: `goligher` (Grau I a IV), `hinchey` (Hinchey I a IV), `haggitt` (Nível 0 a 4), `tnm_t`, `tnm_n` (veja os rótulos em `content/base/entities.json`).
- `number`: `tolerance` 0 quando o valor é exato; use tolerância só quando o livro dá um valor aproximado. Os três `distractorValues` ficam fora da tolerância.
- `guideline` e `divergence` podem ser `null`. `guidelines` pode ser lista vazia.

Depois de gravar, rode `node scripts/check-batch.mjs NN` e corrija até sair "OK".

## Revisão: `content/reviews/chNN.json`

O revisor não é o autor. Para **cada** questão, releia as páginas citadas no arquivo do capítulo (e no PDF, se for tabela ou figura) e confira:

1. a resposta está sustentada, sem distorção, na página citada;
2. o enunciado tem resposta única para quem responde sem alternativas;
3. nenhum distrator é defensável;
4. português claro, sem trecho copiado, sem entregar a resposta no enunciado;
5. se há `guideline`: abra a URL e confirme o que a questão afirma; se não conseguir abrir, o veredito é `owner_review`.

```json
{
  "chapter": 11,
  "method": "Conferência de cada questão contra as páginas citadas em .book/chapters/ch11.txt; tabelas conferidas no PDF; diretriz X aberta em <url>.",
  "items": [
    { "key": "ligadura_segundo_grau", "verdict": "approve", "note": "Confere com p. 214, primeiro parágrafo da seção." },
    { "key": "outra", "verdict": "fix", "note": "Enunciado admitia duas respostas; restringi.", "patch": { "stem": "novo enunciado" } },
    { "key": "terceira", "verdict": "owner_review", "note": "Conduta controversa: o capítulo apresenta duas opções sem preferência clara." },
    { "key": "quarta", "verdict": "reject", "note": "A página citada não sustenta a resposta." }
  ]
}
```

- `approve`: correta como está. `fix`: correta depois do `patch` (qualquer campo da questão, menos `key` e `type`). `reject`: errada, não sustentada ou irrecuperável. `owner_review`: tema controverso, de alto risco se errado, dependente de diretriz não conferida, ou em que o livro pode estar desatualizado.
- Na dúvida entre aprovar e não aprovar, não aprove.

Depois de gravar, rode `node scripts/check-batch.mjs NN --review` e corrija até sair "OK".
