import { useState } from 'react';
import { optionLabel } from '../content';
import { formatChips, formatMult, formatSigned } from '../engine/money';
import { isCorrect } from '../engine/round';
import { canEnter, tableById } from '../engine/tables';
import type { ContentBundle, Outcome, Round, RoundCard } from '../engine/types';
import { actions, type Snapshot } from '../store/gameStore';
import { Brand, Plaque, run } from './common';
import { FlagButton } from './Play';

const OUTCOME: Record<Outcome, { icon: string; text: string; cls: string }> = {
  correct_spontaneous: { icon: '✓', text: 'Acerto espontâneo', cls: 'ok' },
  correct_assisted: { icon: '✓', text: 'Acerto assistido', cls: 'ok' },
  wrong: { icon: '✕', text: 'Erro', cls: 'bad' },
  unknown: { icon: '?', text: 'Não sei', cls: 'bad' },
  void: { icon: '∅', text: 'Anulada', cls: 'void' },
};

const entityLabel = (content: ContentBundle, id: string) => content.entities.find((e) => e.id === id)?.label ?? id;

function yourAnswer(c: RoundCard, content: ContentBundle): string {
  const a = c.answer!;
  const q = c.question;
  if (a.kind === 'unknown') return 'Não sei';
  if (a.kind === 'number') return `${String(a.value).replace('.', ',')} ${q.numeric?.unit ?? ''}`;
  if (a.kind === 'entities') return a.entityIds.map((id) => entityLabel(content, id)).join(' + ');
  return a.optionIds.map((id) => optionLabel(q, q.options.find((o) => o.id === id)!, content.entities)).join(' + ');
}

function rightAnswer(c: RoundCard, content: ContentBundle): string {
  const q = c.question;
  if (q.answerType === 'number') return `${String(q.numeric!.value).replace('.', ',')} ${q.numeric!.unit}`;
  return (q.acceptedAnswerSets ?? []).map((set) => set.map((id) => entityLabel(content, id)).join(' + ')).join('  ou  ');
}

function Sources({ c, content }: { c: RoundCard; content: ContentBundle }) {
  if (c.question.sources.length === 0) return <p className="source">Fonte: rascunho de demonstração, sem fonte conferida. Não usar como referência clínica.</p>;
  return (
    <ul className="source">
      {c.question.sources.map((s, i) => {
        const src = content.sources.find((x) => x.id === s.sourceId);
        return (
          <li key={i}>
            {src ? [src.title, src.organization, src.edition, src.year].filter(Boolean).join(', ') : s.sourceId}
            {[s.chapter && `cap. ${s.chapter}`, s.page && `p. ${s.page}`, s.locator].filter(Boolean).map((x) => ` · ${x}`)}
          </li>
        );
      })}
    </ul>
  );
}

export function ResultsScreen({ game, onLobby }: { game: Snapshot; onLobby: () => void }) {
  const round = game.db.state.activeRound as Round;
  const { content } = game;
  const [open, setOpen] = useState<Set<number>>(new Set());
  const profit = round.finalBalanceCents! - round.openingBalanceCents;
  const pct = (profit / round.openingBalanceCents) * 100;
  const count = (o: Outcome) => round.cards.filter((c) => c.outcome === o).length;
  const hits = round.cards.filter((c) => isCorrect(c.outcome)).length;
  const missed = [...new Set(round.cards.filter((c) => c.outcome === 'wrong' || c.outcome === 'unknown').map((c) => c.question.cardLabel))];
  const table = tableById(round.tableId);
  const canReplay = canEnter(table, round.finalBalanceCents!);
  const toggle = (i: number) => setOpen((s) => new Set(s.has(i) ? [...s].filter((x) => x !== i) : [...s, i]));

  const next = async () => {
    if (!(await run(actions.closeResults))) return;
    if (canReplay) await run(() => actions.startRound(table.id));
    else onLobby();
  };
  const lobby = async () => {
    if (await run(actions.closeResults)) onLobby();
  };

  return (
    <main className="screen results">
      <Brand small />
      <h2 className="ribbon">Rodada encerrada</h2>
      <Plaque
        items={[
          { label: 'Saldo inicial', value: formatChips(round.openingBalanceCents) },
          { label: 'Saldo final', value: formatChips(round.finalBalanceCents!) },
          {
            label: profit >= 0 ? 'Lucro' : 'Prejuízo',
            value: (
              <span className={profit > 0 ? 'gain' : profit < 0 ? 'loss' : ''}>
                {formatSigned(profit)} ({pct.toLocaleString('pt-BR', { maximumFractionDigits: 1, signDisplay: 'exceptZero' }).replace('-', '−')}%)
              </span>
            ),
          },
          { label: 'Acertos', value: `${hits}/${round.cards.length}` },
        ]}
      />
      <p className="lead">
        {count('correct_spontaneous')} espontâneo(s) · {count('correct_assisted')} assistido(s) · {count('wrong') + count('unknown')} erro(s)
        {count('void') > 0 && ` · ${count('void')} anulada(s)`}
      </p>

      <ul className="result-list">
        {round.cards.map((c, i) => {
          const o = OUTCOME[c.outcome!];
          const isOpen = open.has(i);
          return (
            <li key={i} className={`result result-${o.cls}`}>
              <button className="result-row" aria-expanded={isOpen} onClick={() => toggle(i)}>
                <span className="result-index">{i + 1}</span>
                <span className="result-main">
                  <b>{c.question.cardLabel}</b>
                  <small className="num">
                    Aposta {formatChips(c.betCents)} × {formatMult(c.mFinalMilli!)} → retorno {formatChips(c.returnCents!)}
                  </small>
                </span>
                <span className={`pill pill-${o.cls}`}>
                  <span aria-hidden="true">{o.icon}</span> {o.text}
                </span>
                <span className="chev" aria-hidden="true">
                  {isOpen ? '▾' : '▸'}
                </span>
              </button>
              {isOpen && (
                <div className="result-detail">
                  <p className="stem">{c.question.stem}</p>
                  <p>
                    <b>Sua resposta:</b> {yourAnswer(c, content)}
                  </p>
                  <p>
                    <b>Resposta correta:</b> {rightAnswer(c, content)}
                  </p>
                  <p>{c.question.explanation}</p>
                  <Sources c={c} content={content} />
                  <FlagButton questionId={c.question.id} version={c.question.version} roundId={round.id} />
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {missed.length > 0 && (
        <section className="panel">
          <h2>Revisão prioritária</h2>
          <p>{missed.join(' · ')}</p>
        </section>
      )}

      <footer className="dock">
        <button className="btn btn-primary btn-wide" onClick={next}>
          {canReplay ? `▶ Próxima rodada · Mesa ${table.name}` : 'Voltar às mesas'}
        </button>
        <div className="dock-row">
          <button className="btn btn-ghost" onClick={() => setOpen(open.size === round.cards.length ? new Set() : new Set(round.cards.map((_, i) => i)))}>
            {open.size === round.cards.length ? 'Fechar explicações' : 'Revisar respostas'}
          </button>
          {canReplay && (
            <button className="btn btn-ghost" onClick={lobby}>
              Voltar às mesas
            </button>
          )}
        </div>
      </footer>
    </main>
  );
}
