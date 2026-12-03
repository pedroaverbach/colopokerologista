/**
 * Resposta aberta. Busca no catálogo inteiro do domínio (nunca só nas alternativas da questão),
 * só sugere depois da digitação mínima e exige escolha explícita da entidade.
 */
import { useId, useMemo, useState } from 'react';
import { ECONOMY } from '../config/economy';
import { resolveExact, searchEntities, usesFreeText } from '../engine/search';
import type { Answer, ContentBundle, Question } from '../engine/types';

interface Props {
  question: Question;
  content: ContentBundle;
  answer: Answer | null;
  onChange: (a: Answer | null) => void;
}

export function AnswerInput({ question: q, content, answer, onChange }: Props) {
  if (q.answerType === 'number') return <NumberInput q={q} answer={answer} onChange={onChange} />;
  if (usesFreeText(content.entities, q.answerDomain!)) return <FreeText q={q} content={content} answer={answer} onChange={onChange} />;
  return <Combobox q={q} content={content} answer={answer} onChange={onChange} />;
}

function NumberInput({ q, answer, onChange }: { q: Question; answer: Answer | null; onChange: Props['onChange'] }) {
  const [text, setText] = useState(answer?.kind === 'number' ? String(answer.value).replace('.', ',') : '');
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>Sua resposta ({q.numeric?.unit})</label>
      <input
        id={id}
        className="input num"
        inputMode="decimal"
        value={text}
        placeholder="Digite o número"
        onChange={(e) => {
          const t = e.target.value;
          setText(t);
          const v = Number(t.trim().replace(',', '.'));
          onChange(t.trim() !== '' && Number.isFinite(v) ? { kind: 'number', value: v } : null);
        }}
      />
    </div>
  );
}

function FreeText({ q, content, answer, onChange }: Omit<Props, 'question'> & { q: Question }) {
  const domain = content.domains.find((d) => d.id === q.answerDomain)!;
  const selected = answer?.kind === 'entities' ? content.entities.find((e) => e.id === answer.entityIds[0]) : undefined;
  const [text, setText] = useState(selected?.label ?? '');
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>Sua resposta ({domain.label.toLowerCase()})</label>
      <input
        id={id}
        className="input"
        value={text}
        autoComplete="off"
        placeholder="Digite por extenso ou em algarismos"
        onChange={(e) => {
          setText(e.target.value);
          const entity = resolveExact(content.entities, domain.id, e.target.value);
          onChange(entity ? { kind: 'entities', entityIds: [entity.id] } : null);
        }}
      />
      <p className="hint">{text.trim() === '' ? ' ' : selected ? `Resposta registrada: ${selected.label}` : 'Texto ainda não reconhecido como uma resposta deste tipo.'}</p>
    </div>
  );
}

function Combobox({ q, content, answer, onChange }: Omit<Props, 'question'> & { q: Question }) {
  const domain = content.domains.find((d) => d.id === q.answerDomain)!;
  const multi = q.answerType === 'set';
  const selectedIds = answer?.kind === 'entities' ? answer.entityIds : [];
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const id = useId();
  const minChars = domain.minChars ?? ECONOMY.combobox.minChars;
  const suggestions = useMemo(
    () => searchEntities(content.entities, domain, text).filter((s) => !selectedIds.includes(s.entity.id)),
    [content.entities, domain, text, selectedIds.join()],
  );
  const choose = (entityId: string) => {
    onChange({ kind: 'entities', entityIds: multi ? [...selectedIds, entityId] : [entityId] });
    setText('');
    setActive(0);
  };
  const remove = (entityId: string) => {
    const rest = selectedIds.filter((x) => x !== entityId);
    onChange(rest.length ? { kind: 'entities', entityIds: rest } : null);
  };
  const open = text.trim().length >= minChars;
  return (
    <div className="field combobox">
      <label htmlFor={id}>
        Sua resposta ({domain.label.toLowerCase()}){multi && ' — selecione todos os itens necessários'}
      </label>
      {selectedIds.length > 0 && (
        <ul className="tokens">
          {selectedIds.map((eid) => (
            <li key={eid} className="token">
              {content.entities.find((e) => e.id === eid)?.label ?? eid}
              <button aria-label="Remover resposta" onClick={() => remove(eid)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        className="input"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        autoComplete="off"
        value={text}
        placeholder={selectedIds.length && !multi ? 'Digite para trocar a resposta' : `Digite ao menos ${minChars} caractere${minChars > 1 ? 's' : ''}`}
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (!open || suggestions.length === 0) return;
          if (e.key === 'ArrowDown') (e.preventDefault(), setActive((a) => (a + 1) % suggestions.length));
          else if (e.key === 'ArrowUp') (e.preventDefault(), setActive((a) => (a - 1 + suggestions.length) % suggestions.length));
          else if (e.key === 'Enter') (e.preventDefault(), choose(suggestions[active].entity.id));
          else if (e.key === 'Escape') setText('');
        }}
      />
      {open && (
        <ul className="suggestions" id={`${id}-list`} role="listbox">
          {suggestions.length === 0 && <li className="suggestion-empty">Nenhum termo do catálogo corresponde. Confira a grafia ou marque “Não sei”.</li>}
          {suggestions.map((s, i) => (
            <li key={s.entity.id} role="option" aria-selected={i === active}>
              <button className={i === active ? 'active' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(s.entity.id)}>
                {s.entity.label}
                {s.matched !== s.entity.label && <small> ({s.matched})</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
