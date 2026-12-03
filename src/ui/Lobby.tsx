import { ECONOMY } from '../config/economy';
import { approvedCount } from '../content';
import { eligibleQuestions } from '../engine/dealer';
import { bankrupt } from '../engine/game';
import { formatChips, toCents } from '../engine/money';
import { canEnter, minCommitCents, requiredCents, tableById, tables } from '../engine/tables';
import { DIFFICULTIES, DIFFICULTY_LABEL } from '../engine/types';
import { actions, type Snapshot } from '../store/gameStore';
import { Brand, Chips, confirmAction, Plaque, run } from './common';

export function Lobby({ game, onPlay }: { game: Snapshot; onPlay: () => void }) {
  const { db, content } = game;
  const { profile, activeRound } = db.state;
  const balance = profile.balanceCents;
  const pool = eligibleQuestions(content, db.state).length;
  const enoughContent = pool >= ECONOMY.cardsPerRound;
  const broke = bankrupt(db);

  const enter = async (tableId: string) => {
    if (await run(() => actions.startRound(tableId))) onPlay();
  };
  const restart = async () => {
    const ok = await confirmAction({
      title: 'Reiniciar com 100 fichas?',
      body: (
        <p>
          O saldo residual de <b>{formatChips(balance)}</b> será substituído por {ECONOMY.startingBalance} fichas, não somado. O histórico de rodadas, o domínio e as revisões continuam guardados, e a falência fica registrada.
        </p>
      ),
      confirmLabel: 'Reiniciar ciclo',
    });
    if (ok) await run(actions.restart);
  };

  return (
    <main className="screen lobby">
      <Brand />

      <section className="bankroll" aria-label="Patrimônio">
        <span>Patrimônio</span>
        <Chips cents={balance} strong />
        <span className="bankroll-unit">fichas</span>
      </section>

      {activeRound && (
        <button className="btn btn-primary btn-wide" onClick={onPlay}>
          Retomar mão em andamento · Mesa {tableById(activeRound.tableId).name}
        </button>
      )}

      {!enoughContent && (
        <section className="panel">
          <h2>Questões insuficientes</h2>
          <p>Há {approvedCount()} questões aprovadas, mas não sobram cinco disponíveis para montar uma mão agora.</p>
        </section>
      )}

      {broke ? (
        <section className="panel panel-sober">
          <h2>Falência operacional</h2>
          <p>
            Seu saldo de <b>{formatChips(balance)}</b> ficha(s) não cobre o compromisso mínimo de {formatChips(minCommitCents(tables()[0]))} da mesa {tables()[0].name}. Nenhuma mesa é jogável.
          </p>
          <p>O histórico, o domínio por tema e as revisões estão preservados.</p>
          <button className="btn btn-primary" onClick={restart}>
            Reiniciar com {ECONOMY.startingBalance} fichas
          </button>
        </section>
      ) : (
        <>
          <h2 className="section-title">Escolha sua mesa</h2>
          <div className="tables">
            {tables().map((t) => {
              const open = canEnter(t, balance);
              const need = requiredCents(t);
              return (
                <article key={t.id} className={`table table-${t.id} ${open ? '' : 'table-locked'}`}>
                  <header>
                    <h3>Mesa {t.name}</h3>
                    {profile.highestTableId === t.id && <span className="tag">maior já alcançada</span>}
                  </header>
                  <dl>
                    <div>
                      <dt>Patrimônio mínimo</dt>
                      <dd className="num">{formatChips(need)}</dd>
                    </div>
                    <div>
                      <dt>Ante por carta</dt>
                      <dd className="num">{formatChips(toCents(t.ante))}</dd>
                    </div>
                    <div>
                      <dt>Mínimo por rodada</dt>
                      <dd className="num">{formatChips(minCommitCents(t))}</dd>
                    </div>
                  </dl>
                  <p className="table-mix">
                    {DIFFICULTIES.filter((d) => t.difficulty[d] > 0)
                      .map((d) => `${DIFFICULTY_LABEL[d].toLowerCase()} ${Math.round(t.difficulty[d] * 100)}%`)
                      .join(' · ')}
                  </p>
                  {open ? (
                    <button className="btn btn-primary" disabled={!!activeRound || !enoughContent} onClick={() => enter(t.id)}>
                      Entrar
                    </button>
                  ) : (
                    <p className="table-lock">🔒 Bloqueada: faltam {formatChips(need - balance)} fichas</p>
                  )}
                </article>
              );
            })}
          </div>
          <p className="footnote">⚠ Falência é possível. O reinício mantém seu histórico, mas não o saldo.</p>
        </>
      )}

      <Plaque
        items={[
          { label: 'Máximo histórico', value: formatChips(profile.maxBalanceCents) },
          { label: 'Falências', value: profile.bankruptcies },
          { label: 'Rodadas', value: profile.roundsPlayed },
          { label: 'Maior mesa', value: profile.highestTableId ? tableById(profile.highestTableId).name : '—' },
        ]}
      />
    </main>
  );
}
