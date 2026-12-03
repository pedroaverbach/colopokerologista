import { ECONOMY, type TableConfig } from '../config/economy';
import { toCents } from './money';

export const tables = (): TableConfig[] => ECONOMY.tables;

export function tableById(id: string): TableConfig {
  const t = ECONOMY.tables.find((x) => x.id === id);
  if (!t) throw new Error(`Mesa desconhecida: ${id}`);
  return t;
}

export const anteCents = (t: TableConfig): number => toCents(t.ante);
/** Compromisso mínimo de uma rodada: um ante por carta. */
export const minCommitCents = (t: TableConfig): number => anteCents(t) * ECONOMY.cardsPerRound;

/**
 * Patrimônio exigido para sentar. A primeira mesa só exige o compromisso mínimo:
 * o valor de entrada dela é o saldo de início, não um piso.
 */
export function requiredCents(t: TableConfig): number {
  return t.id === ECONOMY.tables[0].id ? minCommitCents(t) : Math.max(toCents(t.entry), minCommitCents(t));
}

export const canEnter = (t: TableConfig, balanceCents: number): boolean => balanceCents >= requiredCents(t);

/** Nenhuma mesa jogável: saldo abaixo do compromisso mínimo da primeira mesa. */
export const isBankrupt = (balanceCents: number): boolean => !canEnter(ECONOMY.tables[0], balanceCents);

export const tableRank = (id: string | null): number => (id ? ECONOMY.tables.findIndex((t) => t.id === id) : -1);
