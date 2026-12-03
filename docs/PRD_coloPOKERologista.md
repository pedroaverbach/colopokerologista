# coloPOKERologista — Product Requirements Document (PRD)

**Versão:** 1.0 · 01/12/2026  
**Idioma do produto:** português do Brasil  
**Destino:** Claude Code, como especificação de referência para implementação  
**Plataforma inicial:** aplicativo web responsivo, instalável como PWA, de uso individual  
**Status:** mecânica central validada conceitualmente e por uma rodada simulada; parâmetros econômicos iniciais a calibrar por testes de jogo.

---

## 0. Orientação ao agente de desenvolvimento

Leia este documento integralmente antes de escrever código. Analise também as cinco imagens conceituais fornecidas pelo proprietário do projeto. O objetivo não é criar um banco de questões com pontos, mas um jogo de estratégia inspirado no pôquer, no qual conhecimento de coloproctologia, gestão de risco e reconhecimento das próprias limitações determinam o progresso.

Considere o PRD fonte de verdade para regras e matemática. As imagens são referências de identidade visual e hierarquia de informação, não especificações matemáticas nem layouts rígidos. Preserve a mecânica de cinco cartas, apostas antes de conhecer os enunciados, compra opcional das alternativas, realocação penalizada, aposta mínima por carta e risco genuíno de falência.

Antes da implementação, produza `ARCHITECTURE.md` e `CLAUDE.md` no repositório. Registre decisões técnicas, plano incremental, dependências e testes. Quando alguma regra estiver indefinida, adote os defaults explicitamente propostos neste PRD, mantendo-os configuráveis; não introduza novas mecânicas sem justificativa. Priorize um ciclo completo de jogo funcional em vez de telas decorativas sem comportamento.

## 1. Visão e público-alvo

O coloPOKERologista é um jogo de manutenção de competência em coloproctologia, inicialmente destinado ao uso pessoal de um cirurgião especialista. O foco não é estudar para provas de residência ou aprender medicina básica, mas preservar conhecimentos especializados que sofrem perda de retenção quando pouco utilizados na prática clínica.

Exemplos de áreas relevantes: neoplasias apendiculares, tumores retrorretais, síndromes hereditárias, tumores anais incomuns, doenças funcionais e técnicas cirúrgicas menos frequentes, sem excluir temas comuns da especialidade.

O jogador deve sentir que está jogando uma partida, não cumprindo uma obrigação de estudo. A principal tensão decorre de decidir quanto arriscar em cada tema antes de conhecer a pergunta e de pagar, com menor retorno potencial, pela possibilidade de obter informação adicional e alterar a estratégia.

### 1.1 Objetivos

- Criar uma experiência individual envolvente, com rodadas curtas, ilimitadas e retomáveis.
- Reforçar conhecimento por recuperação ativa, explicações referenciadas e revisão espaçada.
- Recompensar o domínio real dos assuntos, inclusive a percepção adequada das próprias lacunas.
- Incentivar a exploração de tópicos pouco dominados por meio da própria economia do jogo.
- Tornar a progressão entre mesas significativa, com risco real de perder o patrimônio virtual acumulado.
- Funcionar sem dependência de LLM, API paga ou correção remota durante partidas.

### 1.2 Fora do escopo inicial

Multiplayer, rankings públicos, monetização, pagamentos, apostas com dinheiro real, compra de fichas, prêmios conversíveis, partidas com terceiros, loja de poderes, cartas especiais, simuladores anatômicos, plantões clínicos reais e integração com prontuários. Nenhuma restrição diária ou semanal de uso. O aplicativo não é ferramenta de decisão clínica à beira do leito.

A arquitetura deve permitir futura expansão para competição entre colegas, mas não deve sacrificar a simplicidade do modo individual por isso.

## 2. Conceitos fundamentais

- **Patrimônio (bankroll):** fichas virtuais pertencentes ao jogador; saldo antes da próxima rodada.
- **Carta:** uma pergunta de um tema/subtema, com dificuldade intrínseca, multiplicador e aposta associada.
- **Rodada (mão):** cinco cartas; todas devem ser respondidas ou explicitamente marcadas como desconhecidas.
- **Ante/pingo:** aposta mínima obrigatória individual de cada carta, incluída na aposta total, recuperável no acerto conforme o multiplicador. Não é uma taxa separada nem um pote coletivo.
- **Reserva:** fichas não alocadas a nenhuma carta; não estão em risco naquela rodada.
- **Multiplicador bruto (M):** retorno total de uma aposta correta, incluindo restituição da própria aposta. M = 1,6 significa apostar 10 e receber 16, com lucro de 6.
- **Compra de alternativas:** revelar as opções de uma carta, reduzindo seu lucro potencial e abrindo a possibilidade de realocar sua aposta.
- **Mesa:** nível econômico e de dificuldade com patrimônio mínimo de entrada, ante por carta e distribuição de dificuldades.
- **Patrimônio intelectual:** histórico de conhecimentos demonstrados, erros, uso de auxílio, revisões e estimativa de retenção. Independente do patrimônio em fichas.

## 3. Loop principal de jogo — regras obrigatórias

### 3.1 Entrada na mesa e distribuição

O jogador começa com 100 fichas. Seleciona uma mesa elegível e inicia uma rodada. O sistema seleciona e congela cinco perguntas distintas (preferencialmente subtemas diferentes), suas versões, dificuldade e multiplicadores. Não exibir previamente os enunciados, as alternativas, as respostas corretas ou explicações.

Cada carta revela apenas:

- Tema e, quando adequado, subtema suficientemente amplo para não entregar a resposta.
- Dificuldade: fácil, média, difícil ou especialista.
- Multiplicador individual calculado no início da rodada.
- Aposta atual, inicialmente igual ao ante da mesa.

Ao começar uma mão, o ante de cada uma das cinco cartas já é alocado. Se a mesa inicial exige 5 fichas, uma mão compromete no mínimo 25 fichas. O jogador não pode reduzir nenhuma aposta abaixo de 5 nessa mesa, mesmo em cartas que reconhece não dominar.

### 3.2 Primeira fase: apostas às cegas quanto à pergunta

O jogador distribui o restante das fichas entre as cinco cartas considerando seu domínio percebido de cada assunto, o multiplicador e a necessidade de proteger o patrimônio. Pode deixar fichas em reserva. Pode concentrar quase todo o patrimônio em uma carta, desde que mantenha o ante das demais. Não impor teto artificial inicial além do saldo disponível e das apostas mínimas.

Antes de revelar os enunciados, pode ajustar livremente todas as apostas. Mostrar reserva, total alocado e retorno bruto possível por carta. A soma das cinco apostas e da reserva deve ser exatamente o patrimônio de abertura.

O botão **Revelar perguntas** confirma e congela as apostas iniciais. Registrar esse vetor como dado de calibração de confiança por tema. Não permitir retornar à fase inicial depois de ver qualquer enunciado.

### 3.3 Segunda fase: enunciados, compra de alternativas e realocação

Revelar os cinco enunciados (navegação carta a carta ou visão geral, ambos sem correção imediata). O jogador passa a conhecer as perguntas específicas, mas nenhuma alternativa é exibida automaticamente. Isso vale também para questões de melhor conduta clínica.

Para cada carta existe a escolha de responder sem ajuda ou **comprar alternativas**. A compra não desconta fichas imediatamente: ela reduz 50% do lucro potencial daquela carta, mesmo que sua aposta não seja alterada. O novo multiplicador é:

```
M_assistido = 1 + (M_original - 1) / 2
```

Exibir claramente, antes da confirmação, o multiplicador original, o reduzido e o retorno potencial. Após confirmar, revelar as alternativas e tornar a compra irreversível naquela rodada. Nunca devolver o multiplicador original por esconder novamente as opções.

A compra abre uma janela de realocação. Regra padrão (interpretada a partir da discussão, a validar no playtest):

- Apenas cartas cujas alternativas foram compradas podem ter suas apostas alteradas após a revelação dos enunciados.
- É possível transferir fichas entre essas cartas ou entre elas e a reserva. Para movimentar fichas de/para outra carta inicialmente bloqueada, é preciso comprar as alternativas dessa outra carta também.
- Todas as cartas envolvidas em realocação já estão sujeitas ao multiplicador reduzido. A penalidade não se acumula a cada movimento.
- A aposta mínima de cada carta continua obrigatória em todos os momentos.
- A realocação não cria fichas, não utiliza ganhos futuros e não pode comprometer valores acima do saldo inicial.
- É possível comprar alternativas em uma só carta (e usar a reserva), em várias ou em todas; também é possível não comprar nenhuma.
- Não exibir correção, gabarito, sinal de acerto ou explicação antes do bloqueio final e do envio de todas as respostas.

Exemplo com saldo de 100 e ante 5:

| Carta | Aposta inicial | Multiplicador original | Compra? | Aposta final | Multiplicador final |
|---|---:|---:|---|---:|---:|
| Câncer colorretal | 30 | 1,2 | Não | 30 | 1,2 |
| Tumores apendiculares | 20 | 2,4 | Sim | 35 | 1,7 |
| Crohn | 20 | 1,5 | Não | 20 | 1,5 |
| Tumores retrorretais | 20 | 2,8 | Sim | 5 | 1,9 |
| Fístulas anais | 10 | 1,4 | Não | 10 | 1,4 |

Total inicial e final: 100. Reserva: 0. O jogador transfere 15 fichas da quarta para a segunda carta, respeitando o ante, e ambas têm rentabilidade reduzida. As outras não podem ser alteradas sem comprar suas alternativas.

### 3.4 Terceira fase: bloqueio definitivo e respostas

O jogador confirma o vetor final de apostas. A partir daqui, nenhuma compra ou realocação adicional é permitida. Pode responder às cartas na ordem desejada, usando combobox de resposta aberta ou selecionando as alternativas das cartas compradas. Pode editar respostas até o envio final, mas não apostas.

Todas as cinco cartas são obrigatórias. Disponibilizar **Não sei** para evitar que seja necessário inventar uma resposta. Conta como erro para a economia, com perda da aposta daquela carta. Não há bônus por adivinhação além da regra normal de retorno.

Após completar as cinco respostas, apresentar um resumo discreto e o botão **Encerrar rodada**. O envio final torna as respostas imutáveis.

### 3.5 Quarta fase: resolução e aprendizado

Liquidar todas as cartas de uma vez. Animações podem revelar os resultados carta a carta e mover as fichas, mas o resultado financeiro deve ser computado atomicamente antes da apresentação.

- Acerto: recebe aposta × multiplicador final (inclui o principal).
- Erro ou não sei: recebe zero; perde a aposta inteira, inclusive ante.
- Questão anulada por defeito confirmado: devolve integralmente a aposta, sem lucro, sem classificar desempenho. Não há autoanulação simplesmente porque o jogador discorda; usar fluxo de sinalização e revisão descrito na seção 7.

Exibir saldo inicial, final, lucro/prejuízo absoluto e percentual, acertos espontâneos, acertos assistidos, erros e resultado individual por carta. Cada explicação deve indicar por que a resposta correta é adequada, distinções importantes, fonte e data/edição quando relevantes. Não forçar leitura longa antes de jogar novamente.

Botões principais: **Próxima rodada**, **Revisar respostas** e **Voltar às mesas**.

### 3.6 Estado e retomada

Máquina de estados explícita:

```
LOBBY → INITIAL_BET → REVEAL_AND_REALLOCATE → ANSWER_LOCKED
      → SUBMITTED → SETTLED → RESULTS → LOBBY / INITIAL_BET
```

Persistir rodada ativa, perguntas congeladas, vetor inicial e final, compras, reserva, respostas e estado a cada transição relevante. Ao fechar o aplicativo, retomar exatamente de onde parou. Não gerar novas cartas ao recarregar a página. Para desistência explícita de uma rodada já iniciada, default proposto: perder todas as apostas atualmente comprometidas, preservar a reserva, registrar abandono sem inferir erros de conhecimento nas perguntas não respondidas. Exigir confirmação e impedir repetição de liquidação. Pausa não é desistência.

## 4. Economia, mesas e falência

### 4.1 Mesas iniciais

| Mesa | Patrimônio de entrada | Ante por carta | Compromisso mínimo por rodada | Fácil | Média | Difícil | Especialista |
|---|---:|---:|---:|---:|---:|---:|---:|
| Bronze (inicial) | 100* | 5 | 25 | 40% | 40% | 20% | 0% |
| Prata | 500 | 10 | 50 | 20% | 40% | 30% | 10% |
| Ouro | 2.000 | 20 | 100 | 10% | 30% | 40% | 20% |
| Platina | 10.000 | 50 | 250 | 0% | 20% | 40% | 40% |
| Diamante | 50.000 | 100 | 500 | 0% | 10% | 30% | 60% |

Todos os números são defaults de protótipo e ficam centralizados em configuração. As probabilidades são distribuição-alvo ao longo de várias mãos, não porcentagens exatas em cada conjunto de cinco cartas. Não mostrar questões triviais para estudantes na Bronze: dificuldade fácil é relativa a um especialista.

*100 é o saldo de início/reinício, não um piso impeditivo para jogar Bronze. Enquanto houver pelo menos 25 fichas, o jogador pode jogar Bronze. Assim, perder uma rodada inicial não provoca falência prematura. Nas demais mesas, reavaliar patrimônio mínimo antes de cada nova rodada. Se cair abaixo do limite de acesso, voltar a uma mesa elegível. O maior nível historicamente alcançado permanece no perfil, mas não dá direito permanente de entrada.

O patrimônio mínimo é requisito de acesso, não taxa. O ante obrigatório não é uma cobrança extra. Na tela de mesas, indicar mesas acessíveis e bloqueadas e os requisitos de cada uma.

### 4.2 Falência operacional

Existe risco genuíno de perder todo o patrimônio utilizável, inclusive depois de meses de jogo. Não existem seguros gratuitos, salvamentos automáticos, recargas diárias ou saldo protegido. Uma aposta concentrada é legítima, mas as demais quatro sempre mantêm seu ante.

Se o saldo final ficar abaixo de 25 fichas (mínimo para cinco cartas da Bronze), não existe mesa jogável. Apresentar estado de falência operacional, inclusive quando houver saldo residual. Permitir reiniciar explicitamente com 100 fichas, substituindo o saldo residual, incrementando o contador de falências e iniciando novo ciclo. O jogador não poderá somar recargas ao patrimônio existente nem reiniciar sem falência por padrão. Manter registro de saldo máximo histórico, número de rodadas, mesas já alcançadas, histórico de transações, domínio, revisões e desempenho de todos os ciclos.

### 4.3 Contabilidade

Apostas e retornos devem usar ponto fixo/inteiros escalados ou aritmética decimal, nunca somas monetárias de ponto flutuante sem controle. Default: duas casas decimais para patrimônio e apostas, multiplicadores exibidos com duas casas no máximo, arredondamento half-up do retorno por carta para duas casas. A UI pode oferecer incrementos rápidos de 5, 10, 25, 50 etc. e entrada manual, sem impossibilitar o uso de saldos fracionários.

```
B_final = reserva + soma(retornos_por_carta)
retorno_correto = arredondar(aposta_final * M_final, 2)
retorno_errado = 0
retorno_anulado = aposta_final
lucro = B_final - B_inicial
```

Arredondar M antes de apresentá-lo e congelá-lo; usar exatamente esse número no cálculo. Para compra, se M tiver duas casas, M_assistido pode ter três casas (ex.: 1,25 → 1,125); mostrar três quando necessárias e calcular com o valor exibido, arredondando apenas o retorno monetário. Não reduzir o multiplicador bruto à metade. Exemplo: 2,0 → 1,5, não 1,0.

Teste de referência da primeira rodada simulada:

| Aposta | M | Resultado | Retorno |
|---:|---:|---|---:|
| 50 | 1,3 | Acerto | 65 |
| 10 | 2,2 | Erro | 0 |
| 20 | 1,2 | Acerto | 24 |
| 5 | 2,5 | Erro | 0 |
| 15 | 1,1 | Acerto | 16,5 |

Saldo de abertura 100, reserva 0, saldo final 105,5, lucro 5,5 e 3/5 acertos. Este é fixture contábil, não seed médico validado.

### 4.4 Equilíbrio econômico

A progressão deve ser difícil, mas não arbitrária. Multiplicadores não devem ser alterados depois de apresentada uma carta, salvo pela compra. Usar simulação offline para testar diferentes perfis de acerto, uso de alternativas e distribuição de fichas. A probabilidade de acerto de equilíbrio de uma aposta não assistida é 1/M, antes de arredondamento. Para M = 1,2, exige cerca de 83,3% de acerto para valor esperado zero; para M = 2,0, 50%. Com alternativas, o multiplicador reduzido aumenta a taxa necessária para equilíbrio.

O ante força exposição mesmo a assuntos fracos. As mesas superiores apresentam conhecimento mais complexo e ante nominal maior; os valores iniciais podem representar proporções menores do patrimônio de entrada. Aumentar os antes superiores somente se os testes mostrarem que o risco se tornou irrelevante. Não prometer uma taxa específica de falências antes de calibrar. Não criar chances artificiais de erro, alterar gabaritos ou esconder regras para reduzir ganhos. As fichas são totalmente fictícias, sem valor econômico ou conversão.

## 5. Multiplicadores personalizados e seleção de cartas

### 5.1 Dificuldade intrínseca

Default para começar:

| Dificuldade | M base |
|---|---:|
| Fácil | 1,20 |
| Média | 1,50 |
| Difícil | 2,00 |
| Especialista | 3,00 |

Dificuldade é definida editorialmente por complexidade, especificidade e profundidade exigida, não somente raridade da doença. Não confundir com proficiência individual. Exibir ambas separadamente no painel de conhecimento.

### 5.2 Adaptação ao domínio individual

O multiplicador deve subir gradualmente para temas pouco dominados ou negligenciados e diminuir para temas consistentemente dominados. Isso evita que o jogador acumule fichas indefinidamente apostando apenas em sua zona de conforto. O ajuste ocorre por subtema e conceito, sem generalizar toda oncologia ou toda DII a partir de poucas respostas.

Implementação inicial proposta, configurável e intencionalmente simples:

- Cada conceito/subtema possui estimativa `d` de domínio entre 0 e 1, com prior neutro 0,5 e peso equivalente a cinco observações.
- Uma observação espontânea correta vale 1; assistida correta vale 0,6; erro ou não sei vale 0. Respostas anuladas e abandono sem resposta não são observações. Usar evidência ponderada por recência (ex.: meia-vida inicial de 90 dias), combinar com prior e agregar hierarquicamente quando faltarem observações no subtema.
- Uma primeira tentativa de questão nova tem peso integral; repetição recente da mesma questão (até 7 dias) tem peso reduzido ou zero para remuneração/domínio. Revisões com novas formulações permanecem válidas. Preferir não repetir literalmente a questão em rodadas econômicas próximas.
- `d_eff` pode regredir em direção ao prior com o tempo, e um bônus de revisão separado valoriza conceitos vencidos. Evitar contar duas vezes a mesma recência de forma excessiva.

Fórmula inicial sugerida (não considerada calibrada):

```
M = clamp(1 + (M_base - 1) * (1.5 - d_eff) + bonus_revisao, 1.05, 4.00)
bonus_revisao = 0 a 0.25, gradual e limitado, apenas para conceitos anteriormente revisados e vencidos
```

Com bônus zero e prior 0,5, M coincide com M base. Com domínio alto, recompensa diminui; com domínio baixo, aumenta. Ajustes são moderados, exigem histórico e não devem ocorrer bruscamente após uma resposta isolada. Parâmetros ficam em arquivo de configuração e devem ser acompanhados de testes de sensibilidade. Não permitir que aumentar a própria aposta, usar pouca reserva ou declarar confiança altere diretamente M; esses sinais servem para análise educacional, não para manipular preços.

Para evitar estratégia de errar propositalmente, aplicar suavização, limitação da velocidade de mudança (default: máximo de 10% relativo no próximo M comparável para o mesmo conceito por rodada, respeitado o piso/teto) e proibir repetição imediata com prêmio integral. Não afirmar que qualquer fórmula elimina completamente esse incentivo; observar em playtests.

### 5.3 Geração de mãos

Escolher cinco questões aprovadas, sem duplicatas, com equilíbrio de temas, adequação à mesa e prioridade de revisão. Misturar assuntos fracos, assuntos ainda não explorados e conhecimentos consolidados. Sugestão de pesos iniciais: 40% de oportunidades de revisão vencida/lacunas, 35% de conceitos novos e 25% de manutenção/variedade, ajustando conforme disponibilidade. Não permitir seleção manual exclusiva de temas lucrativos no modo econômico. Se banco insuficiente, relaxar distribuição de dificuldades com aviso, nunca inventar perguntas ou reutilizar cinco versões da mesma questão na mesma mão. Não repetir perguntas recém-vistas quando houver alternativas.

Modo estudo, opcional após o núcleo funcional: escolher livremente tema, revisar erros, explorar capítulos e responder questões sem movimentar patrimônio. O estudo pode atualizar retenção com peso apropriado, mas não gerar fichas. Não confundir modo estudo com modo de recuperação financeira.

## 6. Aprendizado e estatísticas

Separar avaliação de conhecimento de rentabilidade. Um jogador pode lucrar errando duas perguntas difíceis ou perder fichas com quatro acertos; ambos os resultados devem ser interpretáveis.

Registrar, por tentativa: ID/versão da pergunta e conceitos, tema/subtema, mesa, dificuldade, M original/final, ante, aposta inicial/final, tamanho relativo da aposta (e parcela discricionária acima do ante), compra de alternativas, resposta normalizada, resultado, timestamps e fonte vigente. Registrar primeira aposta antes de mostrar enunciado. Não interpretar aposta mínima como ausência de conhecimento por si só: pode refletir reserva, multiplicador e estratégia de risco.

Painel de desempenho: patrimônio atual e máximo, curva por rodada/ciclo, lucro/prejuízo, falências, mesa atual e máxima histórica, acerto total e por dificuldade, espontâneo versus assistido, domínio por área/subtema, volume de observações, conceitos vencidos e temas com maior discrepância entre aposta inicial e desempenho. Diferenciar pouca evidência de baixa proficiência. Não apresentar estimativas como certificação clínica.

Revisão espaçada inicial: programar revisão de erro em aproximadamente 1, 3, 7, 15 e 30 dias conforme resultados; acerto espontâneo aumenta intervalo, acerto assistido progride mais lentamente. Intervalos são sugestão, não restrição de jogo. Revisar preferencialmente o mesmo conceito em pergunta diferente e mais tarde, não repetir resposta recém-mostrada para obter ganho fácil. Registrar quando revisões ficam vencidas. Permitir evolução futura para um algoritmo mais sofisticado, se útil. Sem notificações obrigatórias, streaks punitivos ou limites diários.

## 7. Banco de conhecimento médico

### 7.1 Fontes e abrangência

O proprietário fornecerá um livro de coloproctologia em PDF. Seu título, edição, ano, capítulos e direitos de utilização serão identificados quando o arquivo for recebido; não presumir esses dados nem alegar que o livro já foi analisado. O livro será a espinha dorsal da taxonomia e do conteúdo, não a única autoridade para práticas que se modificam com o tempo.

Complementar com diretrizes, consensos e estudos primários relevantes, conforme disponibilidade e validade. Exemplos de fontes a investigar: ASCRS, ESCP, NCCN, ESMO, AGA, ACG, ECCO, AJCC/UICC e sociedades brasileiras pertinentes. Essas referências são sugestões de curadoria, não uma lista de diretrizes já consultadas. Registrar edição/versão e data de revisão; não misturar recomendações de documentos diferentes sem especificar a fonte. Usar conhecimento contemporâneo para condutas clínicas; quando o livro estiver desatualizado, documentar a divergência e não ensinar como atual uma conduta histórica.

Priorizar ampla cobertura, com particular ênfase em conhecimentos de baixa exposição clínica. Taxonomia inicial (ajustar após analisar sumário):

- Oncologia: cólon, reto, canal anal, apêndice, neuroendócrinos, tumores retrorretais, pseudomixoma e neoplasias incomuns, carcinomatose, genética e síndromes hereditárias, estadiamento, tratamento sistêmico e radioterapia, vigilância.
- Doenças orificiais: hemorroidas, fissura, fístula, abscesso, hidradenite, doença pilonidal, proctologia infecciosa e dermatológica, complicações pós-operatórias.
- DII: Crohn, retocolite, manifestações extraintestinais, tratamento médico/cirúrgico, doença perianal, bolsite, complicações e vigilância.
- Doença diverticular, colites infecciosas/isquêmicas e outras doenças inflamatórias não DII.
- Distúrbios funcionais: constipação, incontinência, dissinergia, prolapso, defecação obstruída, motilidade e fisiologia anorretal.
- Endoscopia: técnica, qualidade, rastreamento, vigilância, classificação de lesões, ressecção e complicações.
- Anatomia e cirurgia: planos de dissecção, vascularização, inervação, técnicas abertas/laparoscópicas/robóticas, estomas, reconstrução, complicações, medicina perioperatória.
- Temas especiais: pediatria de interesse colorretal, trauma, doenças raras, situações de urgência, manifestações sistêmicas e evidência científica relevante.

### 7.2 Formato pedagógico

Cada pergunta deve ter simultaneamente uma modalidade de resposta espontânea verificável e alternativas ocultas compráveis. Preferir perguntas de recuperação ativa com uma unidade de conhecimento bem definida, sem banalizar a complexidade. Casos clínicos podem ter enunciados extensos, porém a tarefa precisa ser explícita: diagnóstico, classificação, próximo exame, indicação ou conduta em contexto bem delimitado.

- Resposta curta/entidade: classificação, diagnóstico, técnica, estrutura anatômica, síndrome, exame, medicamento ou conceito.
- Numérica: valor, intervalo ou prazo com unidade e tolerância explicitamente curada.
- Conjunto: selecionar múltiplas entidades quando a pergunta realmente exigir mais de uma; padrão de correção exato ou equivalente previamente definido, sem prêmio parcial no MVP.
- Julgamento clínico: construir cenários com dados suficientes, explicitar referencial quando necessário, aceitar respostas abertas clinicamente equivalentes previamente validadas. Se duas condutas forem defensáveis nas circunstâncias fornecidas, não declarar uma errada sem fundamento. Reformular ou retirar questões que não admitam correção justa.

Todas as cartas devem oferecer alternativas plausíveis (default: quatro). Em seleção múltipla, especificar quantas escolhas se espera quando apropriado e usar opções equivalentes às condições da resposta aberta. Distratores precisam corresponder a erros clínicos reais, e não a respostas absurdas. Evitar alternativas que se sobrepõem ou uma opção longa que denuncie o gabarito. Embaralhar ordem das alternativas usando seed persistida para a rodada.

### 7.3 Correção sem LLM em tempo de jogo

Usar vocabulário de entidades canônicas com identificadores estáveis e aliases (português, inglês médico, siglas, grafias usuais, epônimos). Normalizar maiúsculas/minúsculas, acentos, espaços e pontuação quando isso não alterar o significado. Não aproximar números, estágios ou doses semanticamente distintos (T1 e T2, N1a e N1c, 5 mg e 50 mg). Casos como LAMN, Goligher/Goliger, pTis e variantes podem integrar o vocabulário após validação.

O combobox da resposta espontânea deve pesquisar um catálogo amplo e pertinente ao tipo de resposta, nunca somente as quatro alternativas da questão. Não pré-preencher sugestões, não ranquear pela proximidade à resposta correta e não sugerir a resposta a partir de termos do enunciado. Exibir sugestões somente após digitação (default: dois caracteres, com exceção configurada para classificações de um caractere); usar busca tolerante para ajudar a localizar entidades, mas exigir seleção explícita do ID canônico. Para classificações e códigos curtos, priorizar correspondência exata. Se o catálogo de um tipo for tão pequeno que inevitavelmente revele todas as possibilidades, permitir entrada textual normalizada ou numérica sem autocomplete.

Respostas compostas podem usar múltiplos campos ou tokens. Questões de conduta devem usar vocabulário amplo de estratégias clínicas e combinações previamente curadas; evitar texto livre irrestrito com correção por substring. Aceitar sinônimos e condutas equivalentes por regras explícitas. Não usar uma aproximação textual arbitrária para declarar que uma resposta clínica está correta.

Se uma resposta válida não estiver no catálogo ou o jogador identificar ambiguidade, disponibilizar **Sinalizar questão** com nota opcional. Questão sinalizada entra em fila de revisão; não muda o resultado automaticamente, para evitar exploração. Permitir suspender perguntas defeituosas e corrigir posteriormente o ledger com transação compensatória quando houver erro objetivo confirmado. Não reescrever silenciosamente o histórico. Questões retiradas não reaparecem; excluir tentativas invalidadas do cálculo de domínio. Sem avaliação por LLM durante a partida.

### 7.4 Modelo mínimo de questão

Exemplo esquemático (conteúdo clínico ilustrativo, não publicar sem curadoria):

```json
{
  "id": "q_exemplo_001",
  "version": 1,
  "status": "draft",
  "topicId": "oncologia",
  "subtopicId": "apendice_neoplasias_mucinosas",
  "conceptIds": ["conceito_estadiamento_lamn"],
  "difficulty": "hard",
  "cardLabel": "Neoplasias mucinosas do apêndice",
  "stem": "Enunciado clínico completo a validar.",
  "answerType": "entity",
  "answerDomain": "classificacoes_tnm",
  "acceptedAnswerSets": [["entidade_exemplo"]],
  "options": [
    {"id": "a", "label": "Alternativa A", "answerEntityIds": ["entidade_exemplo"]},
    {"id": "b", "label": "Alternativa B", "answerEntityIds": ["distrator_b"]},
    {"id": "c", "label": "Alternativa C", "answerEntityIds": ["distrator_c"]},
    {"id": "d", "label": "Alternativa D", "answerEntityIds": ["distrator_d"]}
  ],
  "correctOptionIds": ["a"],
  "explanation": "Explicação médica e distinções pertinentes a validar.",
  "sources": [{"sourceId": "fonte_a_confirmar", "chapter": null, "page": null, "locator": null}],
  "reviewedAt": null,
  "reviewDueAt": null
}
```

Separar definições de temas/conceitos, entidades de resposta, fontes, questões e tentativas. Guardar versões imutáveis das perguntas usadas em mãos concluídas. Para PDF, registrar página física do arquivo e paginação impressa, se diferentes. Para diretrizes, registrar título, organização, ano/versão, seção e URL/DOI quando disponíveis. Não fabricar citações, páginas ou DOI.

### 7.5 Pipeline editorial

1. Receber PDF, inventariar edição/sumário e extrair capítulos com preservação de páginas. Inspecionar tabelas/figuras quando essenciais à compreensão; não depender de texto extraído incompleto.
2. Construir taxonomia e conceitos; listar lacunas de cobertura e temas prioritários.
3. Gerar questões originais em lotes por capítulo, com respostas, distratores, justificativas e referências. LLM pode auxiliar nesta etapa de autoria, não na execução do jogo.
4. Validar conteúdo contra fontes, atualidade, precisão dos enunciados, equivalência de respostas abertas e alternativas. Sinalizar incertezas em vez de inventar. Verificação automática de esquema, IDs, duplicatas e consistência é necessária, mas não substitui revisão médica.
5. Atribuir status `draft`, `needs_review`, `approved`, `retired`. Somente `approved` participa da seleção em jogo normal. Aprovação requer conferência documental; temas controversos ou de alto risco devem passar por revisão do proprietário antes da publicação. Manter log de quem/como validou e data.
6. Expandir progressivamente o banco. Para validar a mecânica, usar um lote pequeno real e revisado ou fixtures claramente rotuladas e segregadas em ambiente de teste. Meta de primeira versão útil: 300–600 questões, priorizando diversidade; meta de longo prazo: milhares, conforme capacidade de curadoria. Não sacrificar qualidade para alcançar volume.

Usar o livro para estudo privado e gerar questões originais e explicações próprias. Não reproduzir capítulos integrais ou bancos protegidos no produto. Não publicar material licenciado ou imagens clínicas sem autorização. Não incluir dados identificáveis de pacientes.

## 8. Identidade visual e UX

### 8.1 Referências visuais

O proprietário aprovou os mockups conceituais em conversa. Copiar os arquivos para uma pasta de referência do projeto (por exemplo, `design/references/`), mantendo os nomes originais ou documentando os novos. Arquivos fornecidos:

| Arquivo de referência | Finalidade |
|---|---|
| `ícone_de_chip_colon_dourado.png` | Ícone do app e marca central |
| `app_luxuoso_de_quiz_em_coloproctologia.png` | Lobby e seleção de mesas |
| `rodada_de_apostas_colopokerologista.png` | Cinco cartas e distribuição inicial de fichas |
| `quiz_de_realocação_no_poker_clínico.png` | Questão, compra de alternativas e realocação |
| `resultados_da_rodada_no_colopokerologista.png` | Encerramento da rodada e progressão |

A identidade é inspirada em mesa clássica de pôquer: verde profundo, bordô, dourado metálico, creme/marfim das cartas e contraste alto. A marca escreve-se **coloPOKERologista**, destacando POKER, com símbolo de ficha de pôquer ou moeda de borda metálica e cólon estilizado talhado em relevo no centro. O ícone não precisa conter texto. Utilizar o desenho aprovado como referência; adaptar para favicon e ícones PWA, preservando legibilidade em tamanho pequeno e área segura maskable.

As imagens são conceituais e contêm inconsistências típicas de mockups. Não copiar seus valores, números de mesa, gabaritos, botões habilitados ou textos literalmente. Em particular: a compra transforma 2x em 1,5x; mesa bloqueada não possui botão ativo; patrimônio 580 habilita Bronze/Prata, não Ouro/Platina; os resultados devem corresponder às cartas efetivamente jogadas. A tela de compra deve mostrar somente as alternativas realmente adquiridas. Não usar os casos clínicos ilustrados como questões validadas sem revisão.

### 8.2 Diretrizes estéticas

Aproveitar a atmosfera elegante dos mockups sem excesso de molduras e ornamentos que reduzam legibilidade. Texturas discretas de feltro, papel e metal, sombras sutis, cartas com verso e frente, fichas empilhadas e animações rápidas. Sem confetes excessivos, sons compulsórios, alarmes estridentes, publicidade ou interface infantil. Não imitar marcas de cassinos existentes. Estética de jogo de cartas, não painel de SaaS ou aplicativo hospitalar convencional.

Paleta inicial aproximada e ajustável: fundo verde `#10372A`, feltro `#174638`, bordô `#741D28`, dourado `#CDA55D`, creme `#F4EBD7`, texto escuro `#192820`. Títulos podem usar serifada clássica; corpo e números uma tipografia legível, com numerais tabulares. Evitar fontes decorativas em enunciados médicos. Usar ícones consistentes e contraste suficiente; não depender apenas da cor para comunicar acerto, erro, bloqueio ou compra.

### 8.3 Telas

**Lobby / seleção de mesas:** marca, patrimônio, cinco mesas e seus requisitos, ante, estado acessível/bloqueado, nível atual/máximo. Mostrar ação de retomar mão ativa. Acesso a desempenho e estudo/revisão, sem excesso de abas.

**Apostas iniciais:** cinco cartas com tema/subtema, dificuldade, multiplicador, ante e aposta editável. Em desktop, disposição de mesa horizontal; em celular, grade ou lista compacta que mantenha as cinco cartas comparáveis. Fichas visuais além de números, controles +/−, incrementos rápidos e edição direta. Reserva e total alocado sempre visíveis. Ação de revelar perguntas somente quando válido.

**Revelação e realocação:** exibir enunciado completo, posição da carta (1/5), multiplicador original, compra com preview da redução, alternativas ocultas até confirmação, miniaturas/resumo das cinco cartas, status de bloqueio, ante, valor final e reserva. Preferir controles de clique/toque que funcionem sem arrastar; drag-and-drop pode ser acrescentado sem ser requisito. Explicar que alterar outra carta requer comprá-la, e mostrar motivo do bloqueio. Indicar compras irreversíveis. Permitir consultar os cinco enunciados e navegar entre eles antes de confirmar realocação.

**Respostas:** após bloqueio, campo de resposta/combobox ou alternativas compradas. Indicador respondida/pendente, possibilidade de marcar não sei, revisão antes de enviar. Nenhum gabarito antecipado.

**Resultados:** saldo inicial/final, ganho/perda, acertos totais e espontâneos/assistidos, cinco cartas com aposta, multiplicador, retorno e resultado. Expandir cada carta para explicação e fontes; mostrar temas prioritários de revisão. Botão evidente para próxima rodada, sem exigir percorrer todas as explicações.

**Falência:** visual sóbrio, patrimônio residual se houver, histórico preservado, opção de reiniciar com 100 após confirmação. Sem estímulos de recuperação de perdas, compra de fichas ou urgência artificial.

**Desempenho/estudo:** curva de patrimônio, estatísticas educacionais, revisão de erros, busca por tema, conceito e fonte; estatística de conhecimento não desaparece após falência. Estudo sem apostas quando implementado.

### 8.4 Usabilidade

Mobile-first, desktop responsivo, sem rolagem horizontal obrigatória. Layouts testados em larguras de 360, 390, 768 e 1440 px. Alvos de toque adequados, navegação por teclado, foco visível, suporte a redução de movimento, textos selecionáveis. Sem depender de animações para realizar ações. Localização pt-BR, vírgula decimal na exibição. Evitar confirmação repetitiva durante ajustes; exigir confirmação somente em ações irreversíveis (revelar, comprar, bloquear, enviar, desistir, reiniciar). Não mostrar o gabarito na interface ou sugeri-lo pelo mecanismo de autocomplete.

## 9. Arquitetura e persistência — orientação, não imposição

Proposta inicial: React + TypeScript, Vite (ou stack equivalente já dominada pelo agente), CSS/Tailwind com componentes acessíveis, PWA com manifest e service worker, IndexedDB para dados locais, Zod ou equivalente para validar arquivos de conteúdo, Vitest para testes unitários e Playwright para fluxos completos. Não instalar dependências desnecessárias. Nenhuma API de LLM ou chave de serviço em runtime. Implementar funções puras de cálculo financeiro, máquina de estados e seleção de questões separadas da UI.

Modelo de dados mínimo: `topics`, `concepts`, `answer_entities`, `sources`, `question_versions`, `table_configs`, `player_profile`, `bankroll_cycles`, `rounds`, `round_cards`, `attempts`, `ledger_transactions`, `mastery_state`, `review_queue`, `flagged_questions`, `settings` e `content_versions`. IDs estáveis, timestamps e schema versionado. Transações de liquidação idempotentes por ID de rodada. Um único saldo corrente consistente com o ledger; evitar duplicação entre abas e concorrência durante envio. Separar arquivos de conteúdo de dados do jogador para atualizações do banco não apagarem progresso.

O jogo deve funcionar sem login, localmente no navegador, inclusive offline após primeiro carregamento do conteúdo necessário. Disponibilizar exportação/importação de backup versionado de progresso e configurações; informar que limpar dados do navegador ou trocar aparelho pode causar perda sem backup. Sincronização entre dispositivos e backend ficam como expansão opcional. Não prometer backup automático em nuvem no MVP.

Em modo local, dados de resposta podem existir no dispositivo, mas não devem vazar pela UI ou logs de jogo. Não prometer segurança contra quem inspeciona código ou IndexedDB. Se multiplayer for implementado no futuro, mover seleção, gabarito, relógio de estado, ledger e validação para servidor autoritativo, com IDs de jogadores, partidas e regras compartilhadas; utilizar multiplicadores padronizados e separar ranking competitivo de domínio individual. Não implementar agora.

## 10. Plano de implementação incremental

**Fase 0 — arquitetura e fixtures:** analisar PRD e imagens, definir stack, schemas, testes e economia em configuração. Criar fixtures claramente identificadas para cálculos e estados, não como conteúdo médico final.

**Fase 1 — motor jogável:** lobby, cinco cartas, ante, apostas iniciais, enunciados, compra, realocação, bloqueio, resposta, liquidação, falência e retomada. Implementar testes antes de expandir telas. Demonstrar uma rodada integral com saldo correto e persistência.

**Fase 2 — identidade visual:** incorporar símbolo, tipografia, paleta e cartas/fichas, telas responsivas, feedback e animações. A partir dos mockups aprovados, corrigir inconsistências indicadas neste PRD. Testar com teclado e toque.

**Fase 3 — conhecimento:** importar PDF fornecido e metadados, estruturar catálogo e pipeline de validação, gerar e aprovar lote inicial. Implementar combobox amplo, alternativas e mecanismos de sinalização. Se PDF não estiver disponível, entregar pipeline e motor com fixtures isoladas, sem afirmar que o banco clínico está pronto.

**Fase 4 — personalização:** multiplicadores adaptativos, seleção de mãos, revisões, painel de domínio e histórico. Calibrar economia offline e em partidas reais do proprietário. Testar atualizações de conteúdo e backups.

**Fase 5 — refinamento:** ampliar questões aprovadas, corrigir problemas observados, calibrar limites e distribuição das mesas, melhorar UX. Futuras cartas especiais e multiplayer somente depois de validar a mecânica central.

## 11. Critérios de aceitação verificáveis

1. Novo jogador começa exatamente com 100 fichas e nenhum histórico inventado.
2. Bronze aloca automaticamente 5 fichas em cada uma das cinco cartas; Prata, 10; demais, configuração respectiva.
3. Nenhuma ação, incluindo realocação, consegue reduzir aposta abaixo do ante ou criar saldo negativo.
4. A soma da reserva e das cinco apostas é sempre igual ao saldo de abertura; valores são conservados até liquidação.
5. Durante primeira fase, apenas tema/subtema, dificuldade e multiplicador são revelados; nenhum enunciado ou alternativa.
6. O jogador pode deixar reserva e concentrar fichas excedentes em uma carta.
7. Revelar enunciados congela vetor inicial e não permite retornar à primeira fase.
8. As cinco perguntas têm alternativas disponíveis para compra, inclusive as de conduta.
9. Comprar alternativas reduz lucro potencial à metade: 1,6→1,3; 2→1,5; 2,5→1,75; 1,25→1,125.
10. Compra é irreversível, não desconta taxa imediata e não aplica redução duas vezes.
11. Antes da compra, carta não pode ser alterada na segunda fase. Após a compra, pode trocar fichas com outra carta comprada e/ou reserva, respeitando ante e saldo.
12. Transferir para ou de carta não comprada exige compra daquela carta; seu retorno é reduzido.
13. Exemplo de realocação 30/20/20/20/10→30/35/20/5/10 funciona e mantém total de 100.
14. Bloqueio definitivo impede qualquer mudança financeira ou compra posterior.
15. Gabaritos não aparecem antes do envio final das cinco respostas; alterar resposta antes do envio não altera aposta.
16. Todas as cartas devem ser respondidas ou marcadas não sei; não é possível ignorar carta com ante sem perda no erro.
17. Acerto devolve principal mais lucro; erro perde tudo; anulação confirmada devolve principal.
18. Fixture da rodada simulada liquida exatamente 105,50 fichas a partir de 100 e registra 3/5 acertos.
19. Arredondamento e números mostrados são coerentes com o ledger; reload/double click não duplica prêmios.
20. Com 580 fichas, Bronze e Prata acessíveis; Ouro, Platina e Diamante bloqueadas.
21. Patrimônio de entrada não é deduzido como taxa; ante já integra aposta.
22. Se saldo cair abaixo de mesa superior, reavaliar acesso na próxima mão; histórico de maior mesa permanece.
23. Bronze permite nova mão com 25 fichas; saldo de 24,99 determina falência operacional.
24. Reinício por falência repõe saldo a 100, não adiciona 100 ao saldo residual; histórico intelectual e financeiro preservado.
25. Reinício gratuito não é disponível enquanto uma mesa é jogável.
26. Recarregar página em qualquer fase retoma mesmas cartas, ordem, compras e apostas; desistência explícita preserva apenas reserva.
27. Alias selecionado resolve para entidade canônica correta; fuzzy matching não confunde estágios/números distintos.
28. Combobox busca catálogo pertinente amplo, não a lista de respostas da questão; não sugere gabarito antes de digitação.
29. Respostas abertas e alternativas usam mesma semântica de correção; caso clínico ambíguo pode ser sinalizado.
30. Apenas questões aprovadas são selecionadas; fixtures não aparecem em partidas normais; nenhuma referência fabricada.
31. Cada questão usada tem fonte rastreável, explicação e versão; atualizar banco não modifica tentativas anteriores.
32. Cinco cartas distintas, sem duplicação da pergunta, com diversidade e dificuldade adequada à mesa.
33. Acertos repetidos reduzem gradualmente recompensa comparável por subtema; erros e revisões vencidas podem aumentar; valores não mudam durante a mão.
34. Acerto assistido e espontâneo registrados separadamente; um erro não derruba indiscriminadamente domínio de toda uma especialidade.
35. Repetição recente não permite ganho fácil sistemático; revisão de conceito em nova formulação é priorizada.
36. Resultado mostra ganho/perda, acertos, apostas e retorno por carta, com explicações acessíveis.
37. Exportar/importar backup preserva ledger, domínio, revisão e rodada ativa sem duplicações; versão inválida é rejeitada de forma segura.
38. Núcleo de jogo funciona sem API externa e sem LLM; modo offline testado após instalação/carregamento.
39. Interface reproduz linguagem visual aprovada, sem copiar erros dos mockups, e é jogável nas larguras definidas.
40. Não existe dinheiro real, compra de fichas, monetização, multiplayer obrigatório ou limitação de frequência.

## 12. Decisões consolidadas e parâmetros a calibrar

**Consolidadas pelo proprietário:** cinco cartas; aposta antes de conhecer perguntas; tema/dificuldade/multiplicador visíveis; alternativas sempre compráveis; comprar reduz lucro e permite realocar; multiplicador dinâmico por domínio; pingo obrigatório em cada carta, crescente entre mesas (5 na inicial, 10 na próxima); risco genuíno de falência; mesas como progressão; uso pessoal inicial; partidas ilimitadas; identidade visual aprovada com ficha gravada com cólon; livro PDF como base de conteúdo; possibilidade futura de disputa entre colegas.

**Defaults propostos neste documento, não tratados como confirmação explícita:** Bronze jogável com saldo ≥25, falência operacional abaixo disso, reinício com 100 preservando histórico, antes superiores de 20/50/100, cinco mesas com limiares e perfis de dificuldade propostos, duas casas decimais nas fichas, realocação somente entre cartas compradas e reserva, desistência com perda das apostas, algoritmo adaptativo e intervalos de revisão iniciais, PWA local e metas de volume editorial. Todos devem ser transparentes, testáveis e, quando pertinente, configuráveis.

**Pendências reais:** receber e identificar o livro PDF; validar as questões e fontes; calibrar economia, frequência de mesas e sensibilidade dos multiplicadores em partidas reais; confirmar se a UX mobile de realocação é rápida o suficiente. Não é necessário resolver multiplayer ou todas as cartas especiais antes de implementar o motor.

---

## 13. Instrução inicial sugerida para Claude Code

> Leia integralmente `PRD_coloPOKERologista.md` e analise os cinco arquivos de referência visual em `design/references/`. Crie `ARCHITECTURE.md` e `CLAUDE.md`, defina os schemas, estados, invariantes financeiras e testes de aceitação. Em seguida, implemente incrementalmente o núcleo jogável e a identidade visual. Não substitua a mecânica por um quiz convencional, não simplifique o ante, não permita realocar fichas sem penalidade, não invente fontes médicas e não use LLM durante as partidas. Se o PDF ainda não tiver sido fornecido, deixe a ingestão e o banco médico preparados, distinguindo fixtures de conteúdo aprovado. Priorize entregar uma rodada completa, testável e persistente antes de expandir o aplicativo. Registre quaisquer divergências do PRD e preserve parâmetros configuráveis para playtests.
