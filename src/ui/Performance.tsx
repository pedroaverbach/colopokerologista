import { useMemo, useState } from 'react';
import { formatChips, formatSigned } from '../engine/money';
import { performance } from '../engine/stats';
import { tableById } from '../engine/tables';
import { DIFFICULTIES, DIFFICULTY_LABEL } from '../engine/types';
import type { Snapshot } from '../store/gameStore';
import { Brand, Plaque } from './common';

const pct = (x: number) => `${Math.round(x * 100)}%`;
const rate = (a: number, b: number) => (b === 0 ? '—' : pct(a / b));

function Curve({ points }: { points: number[] }) {
  if (points.length < 2) return <p className="hint">A curva aparece depois da primeira rodada.</p>;
  const w = 600;
  const h = 140;
  const max = Math.max(...points);
  const min = Math.min(...points, 0);
  const x = (i: number) => (i / (points.length - 1)) * w;
  const y = (v: number) => h - 6 - ((v - min) / (max - min || 1)) * (h - 12);
  return (
    <svg className="curve" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Curva de patrimônio: de ${formatChips(points[0])} a ${formatChips(points[points.length - 1])}, máximo ${formatChips(max)}`} preserveAspectRatio="none">
      <polyline points={points.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function PerformanceScreen({ game }: { game: Snapshot }) {
  const { db, content } = game;
  const [query, setQuery] = useState('');
  const stats = useMemo(() => performance(db, content, new Date().toISOString()), [db, content]);
  const p = db.state.profile;
  const q = query.trim().toLowerCase();
  const rows = stats.subtopics.filter((r) => !q || `${r.label} ${r.topicLabel}`.toLowerCase().includes(q)).sort((a, b) => a.d - b.d);
  const calibration = stats.subtopics
    .filter((r) => r.betShare !== null && r.accuracy !== null && r.count >= 3)
    .map((r) => ({ ...r, gap: r.betShare! * 5 - r.accuracy! }))
    .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))
    .slice(0, 5);

  return (
    <main className="screen perf">
      <Brand small />
      <h2 className="ribbon">Desempenho</h2>

      <section className="panel">
        <h2>Patrimônio</h2>
        <Plaque
          items={[
            { label: 'Atual', value: formatChips(p.balanceCents) },
            { label: 'Máximo', value: formatChips(p.maxBalanceCents) },
            { label: 'Resultado das rodadas', value: formatSigned(stats.netCents) },
            { label: 'Falências', value: p.bankruptcies },
          ]}
        />
        <Curve points={stats.curve} />
        <p className="hint">
          {stats.roundsSettled} rodada(s) liquidada(s), {stats.roundsWon} com lucro · ciclo {db.state.cycles.length} · maior mesa: {p.highestTableId ? tableById(p.highestTableId).name : '—'}
        </p>
      </section>

      <section className="panel">
        <h2>Conhecimento</h2>
        <p className="hint">Separado do dinheiro: dá para lucrar errando e perder acertando. Estas estimativas servem ao jogo e não são certificação clínica.</p>
        <Plaque
          items={[
            { label: 'Acerto total', value: rate(stats.correct, stats.total) },
            { label: 'Espontâneos', value: stats.spontaneous },
            { label: 'Assistidos', value: stats.assisted },
            { label: 'Erros / não sei', value: `${stats.wrong} / ${stats.unknown}` },
          ]}
        />
        <table className="grid">
          <thead>
            <tr>
              <th>Dificuldade</th>
              <th>Respondidas</th>
              <th>Acerto</th>
            </tr>
          </thead>
          <tbody>
            {DIFFICULTIES.map((d) => (
              <tr key={d}>
                <td>{DIFFICULTY_LABEL[d]}</td>
                <td className="num">{stats.byDifficulty[d].total}</td>
                <td className="num">{rate(stats.byDifficulty[d].correct, stats.byDifficulty[d].total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel">
        <h2>Domínio por subtema</h2>
        <input className="input" type="search" placeholder="Buscar tema ou subtema" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar tema ou subtema" />
        {rows.length === 0 && <p className="hint">Nenhum subtema observado ainda.</p>}
        <ul className="mastery">
          {rows.map((r) => (
            <li key={r.id}>
              <div className="mastery-head">
                <span>
                  {r.label} <small>{r.topicLabel}</small>
                </span>
                <span className="num">{pct(r.d)}</span>
              </div>
              <div className="bar" role="img" aria-label={`Domínio estimado ${pct(r.d)}`}>
                <i style={{ width: pct(r.d) }} />
              </div>
              <small>
                {r.count} observação(ões)
                {r.evidence < stats.evidenceThreshold && ' · pouca evidência: a estimativa ainda reflete mais o ponto de partida que o seu desempenho'}
                {r.due > 0 && ` · ${r.due} revisão(ões) vencida(s)`}
              </small>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2>Revisões vencidas</h2>
        {stats.dueConcepts.length === 0 ? (
          <p className="hint">Nada vencido. Erros entram na fila em 1, 3, 7, 15 e 30 dias.</p>
        ) : (
          <ul className="plain">
            {stats.dueConcepts.map((c) => (
              <li key={c.id}>
                {c.label} <small>desde {new Date(c.dueAt).toLocaleDateString('pt-BR')}</small>
              </li>
            ))}
          </ul>
        )}
      </section>

      {calibration.length > 0 && (
        <section className="panel">
          <h2>Aposta às cegas × desempenho</h2>
          <p className="hint">Subtemas em que o tamanho da sua aposta inicial mais destoa do acerto. Aposta pequena também pode ser só estratégia de risco.</p>
          <ul className="plain">
            {calibration.map((r) => (
              <li key={r.id}>
                {r.label}: aposta média de {pct(r.betShare!)} do saldo, acerto de {pct(r.accuracy!)}
                <small> {r.gap > 0 ? '(apostou mais do que acertou)' : '(acertou mais do que apostou)'}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
