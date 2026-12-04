/**
 * Fichas em centavos inteiros; multiplicadores em milésimos inteiros.
 * Nenhuma conta monetária usa ponto flutuante depois da conversão de entrada.
 */
import { ECONOMY } from '../config/economy';

export const toCents = (chips: number): number => Math.round(chips * 100);
export const toMilli = (mult: number): number => Math.round(mult * 1000);

/** aposta × M, arredondado half-up para centavos. */
export function payout(betCents: number, mMilli: number): number {
  return Math.floor((betCents * mMilli + 500) / 1000);
}

/** Reduz o lucro potencial pela fração dada: M' = 1 + (M − 1) × fator, em milésimos (half-up). */
export function scaleProfit(mMilli: number, factor: number): number {
  const factorMilli = Math.round(factor * 1000);
  return 1000 + Math.floor(((mMilli - 1000) * factorMilli + 500) / 1000);
}

/** Multiplicador de carta cuja aposta foi mudada depois de ler o enunciado: 2,0 → 1,5; 1,25 → 1,125. */
export const reallocMilli = (mMilli: number): number => scaleProfit(mMilli, ECONOMY.reallocProfitFactor);

const chipsFmt = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const formatChips = (cents: number): string => chipsFmt.format(cents / 100);

/** Duas casas; três só quando necessárias (1,125). */
export function formatMult(mMilli: number): string {
  const digits = mMilli % 10 === 0 ? 2 : 3;
  return (mMilli / 1000).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits }) + '×';
}

export function formatSigned(cents: number): string {
  return (cents > 0 ? '+' : cents < 0 ? '−' : '') + formatChips(Math.abs(cents));
}

/** Lê "12,5", "12.5" ou "1.250,75". Devolve centavos ou null. */
export function parseChips(text: string): number | null {
  let t = text.trim().replace(/\s/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [int, frac = ''] = t.split('.');
  return Number(int) * 100 + Number(frac.padEnd(2, '0'));
}
