import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ECONOMY } from '../config/economy';
import { formatChips, formatMult, parseChips, toCents } from '../engine/money';
import { currentMilli, isAnswered } from '../engine/round';
import { DIFFICULTY_LABEL, GameError, type Difficulty, type Round } from '../engine/types';

// ---------- Marca e fichas ----------

export function Logo({ size = 56 }: { size?: number }) {
  return (
    <span className="logo" style={{ width: size, height: size }} aria-hidden="true">
      <img src="./icons/logo-96.png" alt="" />
    </span>
  );
}

export function Brand({ small }: { small?: boolean }) {
  return (
    <div className={`brand ${small ? 'brand-small' : ''}`}>
      <Logo size={small ? 40 : 72} />
      <div>
        <h1 className="wordmark" aria-label="coloPOKERologista">
          colo<b>POKER</b>ologista
        </h1>
        {!small && <p className="tagline">Jogo de estratégia em coloproctologia</p>}
      </div>
    </div>
  );
}

/** Pilha de fichas proporcional ao valor (só decorativa; o número vem sempre ao lado). */
export function ChipStack({ cents }: { cents: number }) {
  const chips = cents / 100;
  const n = chips <= 0 ? 0 : chips < 10 ? 1 : chips < 50 ? 2 : chips < 250 ? 3 : 4;
  return (
    <span className="chipstack" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={{ bottom: i * 4 }} />
      ))}
    </span>
  );
}

export function Chips({ cents, strong }: { cents: number; strong?: boolean }) {
  return (
    <span className={`chips ${strong ? 'chips-strong' : ''}`}>
      <ChipStack cents={cents} />
      <span className="num">{formatChips(cents)}</span>
    </span>
  );
}

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  const pips = { easy: 1, medium: 2, hard: 3, expert: 4 }[difficulty];
  return (
    <span className={`difficulty difficulty-${difficulty}`}>
      <span aria-hidden="true">{'♠'.repeat(pips)}</span> {DIFFICULTY_LABEL[difficulty]}
    </span>
  );
}

// ---------- Confirmação e avisos ----------

interface ConfirmRequest {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
}
let pending: ConfirmRequest | null = null;
let toast: { text: string; id: number } | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((s) => s());
const subscribe = (l: () => void) => {
  subs.add(l);
  return () => subs.delete(l);
};

/** Só para ações irreversíveis. */
export function confirmAction(req: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => {
    pending = { ...req, resolve };
    emit();
  });
}

export function notify(text: string): void {
  const id = Date.now();
  toast = { text, id };
  emit();
  setTimeout(() => {
    if (toast?.id === id) {
      toast = null;
      emit();
    }
  }, 4500);
}

/** Executa uma ação do jogo; erros de regra viram aviso na tela. */
export async function run(action: () => Promise<unknown>): Promise<boolean> {
  try {
    await action();
    return true;
  } catch (e) {
    notify(e instanceof GameError || e instanceof Error ? e.message : 'Não foi possível concluir a ação.');
    return false;
  }
}

export function Overlays() {
  const req = useSyncExternalStore(subscribe, () => pending);
  const note = useSyncExternalStore(subscribe, () => toast);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (req && d && !d.open) d.showModal();
    if (!req && d?.open) d.close();
  }, [req]);
  const answer = (ok: boolean) => {
    pending?.resolve(ok);
    pending = null;
    emit();
  };
  return (
    <>
      <dialog ref={ref} className="dialog" onCancel={(e) => (e.preventDefault(), answer(false))}>
        {req && (
          <>
            <h2>{req.title}</h2>
            <div className="dialog-body">{req.body}</div>
            <div className="dialog-actions">
              <button className="btn btn-ghost" onClick={() => answer(false)}>
                Voltar
              </button>
              <button className={`btn ${req.danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => answer(true)} autoFocus>
                {req.confirmLabel}
              </button>
            </div>
          </>
        )}
      </dialog>
      <div className="toast-host" role="status" aria-live="polite">
        {note && <div className="toast">{note.text}</div>}
      </div>
    </>
  );
}

// ---------- Controle de aposta ----------

interface BetControlProps {
  cents: number;
  min: number;
  max: number;
  /** Motivo do bloqueio; quando presente, o controle fica desabilitado. */
  lockReason?: string | null;
  label: string;
  onChange: (cents: number) => void;
}

export function BetControl({ cents, min, max, lockReason, label, onChange }: BetControlProps) {
  const [text, setText] = useState(formatChips(cents));
  useEffect(() => {
    setText(formatChips(cents));
  }, [cents]);
  const step = toCents(ECONOMY.betSteps[0]);
  const locked = !!lockReason;
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const commit = () => {
    const parsed = parseChips(text);
    if (parsed === null) return setText(formatChips(cents));
    const next = clamp(parsed);
    if (next !== cents) onChange(next);
    else setText(formatChips(cents));
  };
  return (
    <div className={`bet ${locked ? 'bet-locked' : ''}`} title={lockReason ?? undefined}>
      <button className="bet-btn" aria-label={`Diminuir aposta de ${label}`} disabled={locked || cents <= min} onClick={() => onChange(clamp(cents - step))}>
        −
      </button>
      <label className="bet-value">
        <ChipStack cents={cents} />
        <input
          className="num"
          inputMode="decimal"
          aria-label={`Aposta em ${label}`}
          value={text}
          disabled={locked}
          onChange={(e) => setText(e.target.value)}
          onFocus={(e) => e.target.select()}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
      </label>
      <button className="bet-btn" aria-label={`Aumentar aposta de ${label}`} disabled={locked || cents >= max} onClick={() => onChange(clamp(cents + step))}>
        +
      </button>
    </div>
  );
}

/** Incrementos rápidos para a carta selecionada. */
export function QuickSteps({ cents, min, max, disabled, onChange }: { cents: number; min: number; max: number; disabled?: boolean; onChange: (c: number) => void }) {
  const room = max - cents;
  return (
    <div className="quick" role="group" aria-label="Incrementos rápidos">
      <button className="quick-btn" disabled={disabled || cents <= min} onClick={() => onChange(min)}>
        Mín.
      </button>
      {ECONOMY.betSteps.map((s) => (
        <button key={s} className="quick-chip" disabled={disabled || room < toCents(s)} onClick={() => onChange(cents + toCents(s))}>
          +{s}
        </button>
      ))}
      <button className="quick-btn" disabled={disabled || room <= 0} onClick={() => onChange(max)}>
        Tudo
      </button>
    </div>
  );
}

// ---------- Resumo das cinco cartas ----------

export function CardStrip({ round, current, onSelect }: { round: Round; current: number; onSelect: (i: number) => void }) {
  const answering = round.phase === 'ANSWER_LOCKED';
  return (
    <nav className="strip" aria-label="Suas cinco cartas">
      {round.cards.map((c, i) => {
        const status = answering ? (isAnswered(c) ? 'Respondida' : 'Pendente') : c.bought ? 'Aposta mudada: lucro pela metade' : 'Aposta às cegas mantida';
        return (
          <button key={i} className={`mini ${i === current ? 'mini-current' : ''} ${c.bought ? 'mini-bought' : ''}`} aria-current={i === current} onClick={() => onSelect(i)}>
            <span className="mini-head">
              Carta {i + 1}
              <span className="mini-icon" title={status} aria-label={status}>
                {answering ? (isAnswered(c) ? '✓' : '•') : c.bought ? '½' : ''}
              </span>
            </span>
            <span className="mini-label">{c.question.cardLabel}</span>
            <span className="mini-mult num">{formatMult(currentMilli(c))}</span>
            <span className="mini-bet num">{formatChips(c.betCents)}</span>
          </button>
        );
      })}
    </nav>
  );
}

export function TopBar({ title, right, onBack }: { title: ReactNode; right?: ReactNode; onBack?: () => void }) {
  return (
    <header className="topbar">
      {onBack ? (
        <button className="icon-btn" onClick={onBack} aria-label="Voltar às mesas">
          ‹
        </button>
      ) : (
        <Logo size={36} />
      )}
      <div className="topbar-title">{title}</div>
      <div className="topbar-right">{right}</div>
    </header>
  );
}

export function Plaque({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="plaque">
      {items.map((it) => (
        <div key={it.label}>
          <dt>{it.label}</dt>
          <dd className="num">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}
