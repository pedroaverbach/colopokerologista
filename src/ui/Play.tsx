/** As três fases jogáveis da rodada: apostas iniciais, revelação/realocação e respostas. */
import { useState } from "react";
import { optionLabel } from "../content";
import {
  assistedMilli,
  formatChips,
  formatMult,
  payout,
} from "../engine/money";
import * as R from "../engine/round";
import { tableById } from "../engine/tables";
import type { Answer, ContentBundle, Round, RoundCard } from "../engine/types";
import { actions, type Snapshot } from "../store/gameStore";
import { AnswerInput } from "./AnswerInput";
import {
  BetControl,
  CardStrip,
  Chips,
  confirmAction,
  DifficultyBadge,
  notify,
  QuickSteps,
  run,
  TopBar,
} from "./common";

interface PhaseProps {
  round: Round;
  content: ContentBundle;
  onLeave: () => void;
}

const LETTERS = "ABCDEFGH";

async function forfeit(round: Round, onLeave: () => void) {
  const ok = await confirmAction({
    title: "Desistir desta rodada?",
    body: (
      <p>
        Você perde as <b>{formatChips(R.allocatedCents(round))}</b> fichas que
        estão nas cartas e fica só com a reserva de{" "}
        <b>{formatChips(R.reserveCents(round))}</b>. Para apenas interromper,
        volte às mesas: a mão fica guardada.
      </p>
    ),
    confirmLabel: "Desistir e perder as apostas",
    danger: true,
  });
  if (ok && (await run(actions.forfeit))) onLeave();
}

function RoundBar({ round, onLeave }: { round: Round; onLeave: () => void }) {
  return (
    <TopBar
      onBack={onLeave}
      title={
        <>
          Mesa {tableById(round.tableId).name} <span className="sep">·</span>{" "}
          Rodada {round.number}
        </>
      }
      right={
        <button className="link" onClick={() => forfeit(round, onLeave)}>
          Desistir
        </button>
      }
    />
  );
}

function Totals({ round }: { round: Round }) {
  return (
    <div className="totals">
      <div>
        <span>Em reserva</span>
        <Chips cents={R.reserveCents(round)} strong />
      </div>
      <div>
        <span>Nas cartas</span>
        <Chips cents={R.allocatedCents(round)} />
      </div>
      <div>
        <span>Saldo de abertura</span>
        <span className="num">{formatChips(round.openingBalanceCents)}</span>
      </div>
    </div>
  );
}

// ---------- 1ª fase ----------

export function BetScreen({ round, onLeave }: PhaseProps) {
  const [selected, setSelected] = useState(0);
  const set = (i: number, cents: number) => run(() => actions.setBet(i, cents));
  const reveal = async () => {
    const ok = await confirmAction({
      title: "Revelar as perguntas?",
      body: (
        <p>
          As apostas atuais ficam registradas como seu palpite às cegas e não
          será possível voltar a esta fase. Depois de ver os enunciados, só dá
          para mexer na aposta de uma carta comprando as alternativas dela.
        </p>
      ),
      confirmLabel: "Revelar perguntas",
    });
    if (ok) await run(actions.reveal);
  };
  const sel = round.cards[selected];
  return (
    <main className="screen play">
      <div className="seg-top">
        <RoundBar round={round} onLeave={onLeave} />
        <h2 className="ribbon">Rodada de apostas</h2>
        <p className="lead">
          Distribua suas fichas pelo que você acha que domina. Ante obrigatório:{" "}
          <b>{formatChips(round.anteCents)}</b> por carta.
        </p>
        {round.relaxed && (
          <p className="banner">
            O banco ainda não cobre a distribuição de dificuldades desta mesa; a
            mão usou as questões disponíveis mais próximas.
          </p>
        )}
        <div className="hand">
          {round.cards.map((c, i) => (
            <article
              key={i}
              className={`card ${i === selected ? "card-selected" : ""}`}
              onClick={() => setSelected(i)}
            >
              <header className="card-head">
                <span className="card-index">{i + 1}</span>
                <DifficultyBadge difficulty={c.question.difficulty} />
              </header>
              <h3>{c.question.cardLabel}</h3>
              <p
                className="card-mult num"
                aria-label={`Multiplicador ${formatMult(c.mOriginalMilli)}`}
              >
                {formatMult(c.mOriginalMilli)}
              </p>
              {c.recentRepeat && (
                <p className="card-note">
                  Questão vista há poucos dias: lucro reduzido
                </p>
              )}
              <BetControl
                cents={c.betCents}
                min={round.anteCents}
                max={R.maxBetCents(round, i)}
                label={c.question.cardLabel}
                onChange={(v) => set(i, v)}
              />
              <p className="card-return">
                Se acertar:{" "}
                <b className="num">{formatChips(R.potentialReturnCents(c))}</b>
              </p>
            </article>
          ))}
        </div>
      </div>
      <div className="seg-act">
        <footer className="dock">
          <Totals round={round} />
          <div className="dock-row">
            <span className="dock-label">
              Carta {selected + 1}: {sel.question.cardLabel}
            </span>
            <QuickSteps
              cents={sel.betCents}
              min={round.anteCents}
              max={R.maxBetCents(round, selected)}
              onChange={(v) => set(selected, v)}
            />
          </div>
          <button className="btn btn-primary btn-wide" onClick={reveal}>
            Revelar perguntas ›
          </button>
        </footer>
      </div>
    </main>
  );
}

// ---------- Carta com enunciado ----------

/** Cabeçalho e enunciado (parte de leitura). As ações da carta ficam em <QuestionTools>, logo abaixo. */
function QuestionCard({ round, index }: { round: Round; index: number }) {
  const c = round.cards[index];
  return (
    <article className="question question-top">
      <header className="question-head">
        <span className="question-pos">
          Carta {index + 1}/{round.cards.length}
        </span>
        <span className="question-label">{c.question.cardLabel}</span>
        <DifficultyBadge difficulty={c.question.difficulty} />
        <span className="question-mult num">
          {c.bought && <s>{formatMult(c.mOriginalMilli)}</s>}{" "}
          {formatMult(R.currentMilli(c))}
        </span>
      </header>
      <p className="stem">{c.question.stem}</p>
    </article>
  );
}

function QuestionTools({ children }: { children: React.ReactNode }) {
  return <section className="question question-tools">{children}</section>;
}

function Pager({
  index,
  count,
  onSelect,
}: {
  index: number;
  count: number;
  onSelect: (i: number) => void;
}) {
  return (
    <div className="pager">
      <button
        className="btn btn-ghost"
        disabled={index === 0}
        onClick={() => onSelect(index - 1)}
      >
        ‹ Anterior
      </button>
      <button
        className="btn btn-ghost"
        disabled={index === count - 1}
        onClick={() => onSelect(index + 1)}
      >
        Próxima ›
      </button>
    </div>
  );
}

// ---------- 2ª fase ----------

export function RevealScreen({ round, content, onLeave }: PhaseProps) {
  const [index, setIndex] = useState(0);
  const c = round.cards[index];
  const lockReason = R.betLockReason(round, index);
  const boughtCount = round.cards.filter((x) => x.bought).length;

  const buy = async () => {
    const reduced = assistedMilli(c.mOriginalMilli);
    const ok = await confirmAction({
      title: "Comprar as alternativas desta carta?",
      body: (
        <>
          <p>
            Multiplicador: <b>{formatMult(c.mOriginalMilli)}</b> →{" "}
            <b>{formatMult(reduced)}</b> (lucro potencial pela metade).
          </p>
          <p>
            Com a aposta atual de {formatChips(c.betCents)}, o retorno no acerto
            cai de {formatChips(payout(c.betCents, c.mOriginalMilli))} para{" "}
            <b>{formatChips(payout(c.betCents, reduced))}</b>.
          </p>
          <p>
            Nada é descontado agora. A compra é irreversível e libera a
            realocação desta carta com a reserva e com outras cartas compradas.
          </p>
        </>
      ),
      confirmLabel: "Comprar alternativas",
    });
    if (ok) await run(() => actions.buy(index));
  };
  const lock = async () => {
    const ok = await confirmAction({
      title: "Bloquear as apostas?",
      body: (
        <p>
          Depois do bloqueio não há mais compra de alternativas nem realocação.
          Você passa a responder as cinco cartas.
        </p>
      ),
      confirmLabel: "Bloquear e responder",
    });
    if (ok) await run(actions.lock);
  };

  return (
    <main className="screen play split">
      <div className="seg-top">
        <div className="seg-head">
          <RoundBar round={round} onLeave={onLeave} />
          <h2 className="ribbon">Questões e realocação</h2>
          <p className="lead">
            Leia os cinco enunciados. Comprar as alternativas de uma carta corta
            o lucro dela pela metade e destrava sua aposta. Nenhuma resposta é
            corrigida agora.
          </p>
        </div>
        <div className="seg-read">
          <CardStrip round={round} current={index} onSelect={setIndex} />
          <QuestionCard round={round} index={index} />
        </div>
      </div>
      <div className="seg-act">
        <QuestionTools>
          {c.bought ? (
            <>
              <ol className="options options-static">
                {c.optionOrder.map((id, i) => (
                  <li key={id}>
                    <span className="option-letter">{LETTERS[i]}</span>
                    {optionLabel(
                      c.question,
                      c.question.options.find((o) => o.id === id)!,
                      content.entities,
                    )}
                  </li>
                ))}
              </ol>
              <p className="hint">
                Alternativas compradas (irreversível). Você escolhe a resposta
                depois de bloquear as apostas.
              </p>
            </>
          ) : (
            <div className="buy">
              <button className="btn btn-gold" onClick={buy}>
                👁 Comprar alternativas
              </button>
              <span className="buy-preview num">
                {formatMult(c.mOriginalMilli)} →{" "}
                {formatMult(assistedMilli(c.mOriginalMilli))}
              </span>
            </div>
          )}
        </QuestionTools>

        <section className="realloc">
          <div className="realloc-row">
            <span>Aposta desta carta</span>
            <BetControl
              cents={c.betCents}
              min={round.anteCents}
              max={R.maxBetCents(round, index)}
              lockReason={lockReason}
              label={c.question.cardLabel}
              onChange={(v) => run(() => actions.setBet(index, v))}
            />
          </div>
          {lockReason ? (
            <p className="hint">🔒 {lockReason}</p>
          ) : (
            <>
              <QuickSteps
                cents={c.betCents}
                min={round.anteCents}
                max={R.maxBetCents(round, index)}
                onChange={(v) => run(() => actions.setBet(index, v))}
              />
              <p className="hint">
                Para tirar fichas de outra carta, compre as alternativas dela
                também. Retorno desta carta no acerto:{" "}
                <b className="num">{formatChips(R.potentialReturnCents(c))}</b>.
              </p>
            </>
          )}
        </section>
        <Pager index={index} count={round.cards.length} onSelect={setIndex} />

        <footer className="dock">
          <Totals round={round} />
          <p className="dock-label">Cartas compradas: {boughtCount}/5</p>
          <button className="btn btn-primary btn-wide" onClick={lock}>
            Bloquear e responder ›
          </button>
        </footer>
      </div>
    </main>
  );
}

// ---------- 3ª fase ----------

function OptionAnswer({
  card,
  content,
  onChange,
}: {
  card: RoundCard;
  content: ContentBundle;
  onChange: (a: Answer | null) => void;
}) {
  const q = card.question;
  const multi = q.correctOptionIds.length > 1;
  const chosen = card.answer?.kind === "options" ? card.answer.optionIds : [];
  const toggle = (id: string) => {
    const next = multi
      ? chosen.includes(id)
        ? chosen.filter((x) => x !== id)
        : [...chosen, id]
      : [id];
    onChange(next.length ? { kind: "options", optionIds: next } : null);
  };
  return (
    <fieldset className="options">
      <legend>
        {multi
          ? `Selecione ${q.correctOptionIds.length} alternativas`
          : "Escolha uma alternativa"}
      </legend>
      {card.optionOrder.map((id, i) => (
        <label
          key={id}
          className={`option ${chosen.includes(id) ? "option-chosen" : ""}`}
        >
          <input
            type={multi ? "checkbox" : "radio"}
            name={`opt-${q.id}`}
            checked={chosen.includes(id)}
            onChange={() => toggle(id)}
          />
          <span className="option-letter">{LETTERS[i]}</span>
          {optionLabel(
            q,
            q.options.find((o) => o.id === id)!,
            content.entities,
          )}
        </label>
      ))}
    </fieldset>
  );
}

export function FlagButton({
  questionId,
  version,
  roundId,
}: {
  questionId: string;
  version: number;
  roundId: string;
}) {
  const flag = async () => {
    let note = "";
    const ok = await confirmAction({
      title: "Sinalizar questão",
      body: (
        <>
          <p>
            A questão entra na fila de revisão. O resultado da rodada não muda
            automaticamente; se o defeito for confirmado depois, a aposta é
            devolvida por um lançamento de correção.
          </p>
          <textarea
            className="input"
            rows={3}
            placeholder="O que há de errado? (opcional)"
            onChange={(e) => (note = e.target.value)}
          />
        </>
      ),
      confirmLabel: "Sinalizar",
    });
    if (
      ok &&
      (await run(() => actions.flag(questionId, version, roundId, note.trim())))
    )
      notify("Questão sinalizada para revisão.");
  };
  return (
    <button className="link" onClick={flag}>
      ⚑ Sinalizar questão
    </button>
  );
}

export function AnswerScreen({ round, content, onLeave }: PhaseProps) {
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      round.cards.findIndex((c) => !R.isAnswered(c)),
    ),
  );
  const c = round.cards[index];
  const set = (a: Answer | null) => run(() => actions.answer(index, a));
  const pendingCount = round.cards.filter((x) => !R.isAnswered(x)).length;
  const unknown = c.answer?.kind === "unknown";

  const submit = async () => {
    const unknowns = round.cards.filter(
      (x) => x.answer?.kind === "unknown",
    ).length;
    const ok = await confirmAction({
      title: "Encerrar a rodada?",
      body: (
        <p>
          As cinco respostas ficam definitivas e a rodada é liquidada.
          {unknowns > 0 &&
            ` ${unknowns} carta(s) marcada(s) como “Não sei” contam como erro.`}
        </p>
      ),
      confirmLabel: "Encerrar rodada",
    });
    if (ok) await run(actions.submit);
  };

  return (
    <main className="screen play split">
      <div className="seg-top">
        <div className="seg-head">
          <RoundBar round={round} onLeave={onLeave} />
          <h2 className="ribbon">Respostas</h2>
          <p className="lead">
            Apostas bloqueadas. Responda as cinco cartas em qualquer ordem; dá
            para mudar as respostas até encerrar a rodada.
          </p>
        </div>
        <div className="seg-read">
          <CardStrip round={round} current={index} onSelect={setIndex} />
          <QuestionCard key={index} round={round} index={index} />
        </div>
      </div>
      <div className="seg-act">
        <QuestionTools key={index}>
          <p className="stake">
            Em jogo nesta carta:{" "}
            <b className="num">{formatChips(c.betCents)}</b> · no acerto volta{" "}
            <b className="num">{formatChips(R.potentialReturnCents(c))}</b>
          </p>
          {unknown ? (
            <p className="unknown">
              Marcada como “Não sei”. Conta como erro: a aposta desta carta é
              perdida.
            </p>
          ) : c.bought ? (
            <OptionAnswer card={c} content={content} onChange={set} />
          ) : (
            <AnswerInput
              question={c.question}
              content={content}
              answer={c.answer}
              onChange={set}
            />
          )}
          <div className="question-actions">
            <button
              className="btn btn-ghost"
              aria-pressed={unknown}
              onClick={() => set(unknown ? null : { kind: "unknown" })}
            >
              {unknown ? "Quero responder" : "Não sei"}
            </button>
            <FlagButton
              questionId={c.question.id}
              version={c.question.version}
              roundId={round.id}
            />
          </div>
        </QuestionTools>
        <Pager index={index} count={round.cards.length} onSelect={setIndex} />
        <footer className="dock">
          <p className="dock-label">
            {pendingCount === 0
              ? "Todas as cartas respondidas."
              : `${pendingCount} carta(s) pendente(s).`}
          </p>
          <button
            className="btn btn-primary btn-wide"
            disabled={pendingCount > 0}
            onClick={submit}
          >
            Encerrar rodada
          </button>
        </footer>
      </div>
    </main>
  );
}

export function PlayScreen({
  game,
  onLeave,
}: {
  game: Snapshot;
  onLeave: () => void;
}) {
  const round = game.db.state.activeRound!;
  const props = { round, content: game.content, onLeave };
  if (round.phase === "INITIAL_BET") return <BetScreen {...props} />;
  if (round.phase === "REVEAL_AND_REALLOCATE")
    return <RevealScreen {...props} />;
  return <AnswerScreen {...props} />;
}
