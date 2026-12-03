# coloPOKERologista

Jogo de estratégia inspirado no pôquer para manutenção de competência em coloproctologia. PWA em português, uso pessoal, sem servidor e sem dinheiro real.

- Jogar: https://pedroaverbach.github.io/colopokerologista/ (no celular, "Adicionar à tela inicial" para instalar e jogar sem internet)
- Regras: [docs/PRD_coloPOKERologista.md](docs/PRD_coloPOKERologista.md)
- Arquitetura: [ARCHITECTURE.md](ARCHITECTURE.md)
- Banco de questões: [docs/CONTENT_PIPELINE.md](docs/CONTENT_PIPELINE.md)

As questões são texto próprio, escritas e conferidas por agentes de IA a partir do *The ASCRS Textbook of Colon and Rectal Surgery* (4ª ed., Springer, 2022) e de diretrizes citadas em cada questão. Não substituem a fonte nem são orientação clínica. O livro não faz parte deste repositório.

O progresso fica guardado só no navegador de cada aparelho; use Ajustes → Exportar/Importar backup para levar de um aparelho a outro.

```bash
npm install
npm run dev
```
