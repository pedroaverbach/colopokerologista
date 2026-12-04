import { useRef } from 'react';
import { ECONOMY } from '../config/economy';
import { approvedCount, CONTENT_VERSION } from '../content';
import { formatChips, toCents } from '../engine/money';
import { DIFFICULTIES, DIFFICULTY_LABEL } from '../engine/types';
import { actions, type Snapshot } from '../store/gameStore';
import { Brand, confirmAction, notify, run } from './common';

export function SettingsScreen({ game }: { game: Snapshot }) {
  const { db, mode } = game;
  const file = useRef<HTMLInputElement>(null);
  const openFlags = db.flags.filter((f) => f.status === 'open');

  const exportBackup = () => {
    const blob = new Blob([actions.exportBackup()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `colopokerologista-${mode}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importBackup = async (f: File) => {
    const text = await f.text();
    const ok = await confirmAction({
      title: 'Importar backup?',
      body: <p>O progresso guardado neste aparelho para o modo do backup será substituído pelo conteúdo do arquivo. Isso não pode ser desfeito.</p>,
      confirmLabel: 'Substituir pelo backup',
      danger: true,
    });
    if (ok && (await run(() => actions.importBackup(text)))) notify('Backup importado.');
    if (file.current) file.current.value = '';
  };
  const confirmDefect = async (flagId: string, questionId: string) => {
    const ok = await confirmAction({
      title: 'Confirmar defeito da questão?',
      body: (
        <p>
          A questão <code>{questionId}</code> é suspensa. Para cada vez que ela foi jogada, a aposta é devolvida sem lucro por um lançamento de correção e a tentativa sai do cálculo de domínio. Use só para erro objetivo conferido.
        </p>
      ),
      confirmLabel: 'Confirmar e anular',
      danger: true,
    });
    if (ok) await run(() => actions.confirmDefect(flagId));
  };

  return (
    <main className="screen settings">
      <Brand small />
      <h2 className="ribbon">Ajustes</h2>

      <section className="panel">
        <h2>Banco de questões</h2>
        <p>
          Versão do conteúdo: <code>{CONTENT_VERSION}</code>. Questões aprovadas: <b>{approvedCount()}</b>.
        </p>
        <p className="hint">Questões do livro-texto da ASCRS (4ª ed., 2022), conferidas por um revisor automático contra o livro. Use “Sinalizar questão” se encontrar erro.</p>
      </section>

      <section className="panel">
        <h2>Backup</h2>
        <p>Tudo fica guardado só neste navegador. Limpar os dados do navegador ou trocar de aparelho apaga o progresso se não houver backup.</p>
        <div className="dock-row">
          <button className="btn btn-gold" onClick={exportBackup}>
            Exportar backup
          </button>
          <button className="btn btn-ghost" onClick={() => file.current?.click()}>
            Importar backup
          </button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importBackup(e.target.files[0])} />
        </div>
      </section>

      <section className="panel">
        <h2>Questões sinalizadas</h2>
        {openFlags.length === 0 ? (
          <p className="hint">Nenhuma sinalização em aberto.</p>
        ) : (
          <ul className="plain">
            {openFlags.map((f) => (
              <li key={f.id}>
                <code>{f.questionId}</code> · {new Date(f.at).toLocaleDateString('pt-BR')}
                {f.note && <p>“{f.note}”</p>}
                <div className="dock-row">
                  <button className="btn btn-ghost" onClick={() => confirmDefect(f.id, f.questionId)}>
                    Defeito confirmado
                  </button>
                  <button className="btn btn-ghost" onClick={() => run(() => actions.dismissFlag(f.id))}>
                    Sem defeito
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>Regras em vigor</h2>
        <ul className="plain">
          <li>Cinco cartas por rodada; a aposta inicial é feita antes de ver os enunciados.</li>
          <li>Cada carta mantém pelo menos o ante da mesa. O que não for apostado fica em reserva, fora de risco.</li>
          <li>Depois de ler os enunciados dá para mudar qualquer aposta, mas a carta mudada perde {Math.round((1 - ECONOMY.reallocProfitFactor) * 100)}% do lucro potencial.</li>
          <li>As alternativas abrem para todas as cartas depois do bloqueio das apostas.</li>
          <li>Acerto devolve aposta × multiplicador; erro ou “não sei” perde a aposta.</li>
          <li>Abaixo de {formatChips(toCents(ECONOMY.tables[0].ante) * ECONOMY.cardsPerRound)} fichas não há mesa jogável; o reinício volta a {ECONOMY.startingBalance}.</li>
        </ul>
        <table className="grid">
          <thead>
            <tr>
              <th>Dificuldade</th>
              <th>Multiplicador base</th>
            </tr>
          </thead>
          <tbody>
            {DIFFICULTIES.map((d) => (
              <tr key={d}>
                <td>{DIFFICULTY_LABEL[d]}</td>
                <td className="num">{ECONOMY.baseMultiplier[d].toLocaleString('pt-BR', { minimumFractionDigits: 2 })}×</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint">O multiplicador sobe em temas pouco dominados ou com revisão vencida e desce nos consolidados, entre {ECONOMY.multiplierFloor.toLocaleString('pt-BR')}× e {ECONOMY.multiplierCeiling.toLocaleString('pt-BR')}×. Fichas são fictícias, sem valor nem conversão.</p>
      </section>
    </main>
  );
}
