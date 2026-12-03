import { describe, expect, it } from 'vitest';
import { assistedMilli, formatChips, formatMult, parseChips, payout, toCents, toMilli } from '../src/engine/money';
import * as R from '../src/engine/round';
import { fakeRound, RIGHT, WRONG } from './helpers';

const NOW = '2026-01-01T12:00:00.000Z';
const bets = (r: ReturnType<typeof fakeRound>) => r.cards.map((c) => c.betCents / 100);
function setAll(r: ReturnType<typeof fakeRound>, values: number[]) {
  // primeiro baixa, depois sobe, para nunca estourar a reserva no caminho
  const order = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - r.cards[a.i].betCents / 100 - (b.v - r.cards[b.i].betCents / 100));
  for (const { v, i } of order) r = R.setBet(r, i, toCents(v));
  return r;
}

describe('dinheiro', () => {
  it('compra reduz o lucro potencial à metade (critério 9)', () => {
    expect(assistedMilli(toMilli(1.6))).toBe(1300);
    expect(assistedMilli(toMilli(2))).toBe(1500);
    expect(assistedMilli(toMilli(2.5))).toBe(1750);
    expect(assistedMilli(toMilli(1.25))).toBe(1125);
    expect(formatMult(1125)).toBe('1,125×');
    expect(formatMult(1500)).toBe('1,50×');
  });
  it('arredonda o retorno half-up em centavos', () => {
    expect(payout(1500, 1100)).toBe(1650);
    expect(payout(333, 1125)).toBe(375); // 374,625 → 375
    expect(payout(1, 1500)).toBe(2); // 1,5 → 2
  });
  it('formata e lê valores em pt-BR', () => {
    expect(formatChips(10550)).toBe('105,5');
    expect(formatChips(200000)).toBe('2.000');
    expect(parseChips('12,5')).toBe(1250);
    expect(parseChips('1.250,75')).toBe(125075);
    expect(parseChips('12.5')).toBe(1250);
    expect(parseChips('abc')).toBeNull();
    expect(parseChips('1,234')).toBeNull();
  });
});

describe('primeira fase', () => {
  it('ante já alocado em cada carta e reserva derivada (critérios 2 e 4)', () => {
    const r = fakeRound([1.2, 1.5, 2, 1.2, 1.5]);
    expect(bets(r)).toEqual([5, 5, 5, 5, 5]);
    expect(R.reserveCents(r)).toBe(7500);
    expect(R.reserveCents(fakeRound([1, 1, 1, 1, 1], 500, 10))).toBe(45000);
  });
  it('não aceita aposta abaixo do ante nem acima do saldo (critério 3)', () => {
    const r = fakeRound([1.2, 1.5, 2, 1.2, 1.5]);
    expect(() => R.setBet(r, 0, 499)).toThrow();
    expect(() => R.setBet(r, 0, 8001)).toThrow();
    expect(() => R.setBet(r, 0, 12.5)).toThrow();
  });
  it('permite concentrar tudo em uma carta ou deixar reserva (critério 6)', () => {
    const all = R.setBet(fakeRound([1.2, 1.5, 2, 1.2, 1.5]), 2, 8000);
    expect(bets(all)).toEqual([5, 5, 80, 5, 5]);
    expect(R.reserveCents(all)).toBe(0);
    expect(R.allocatedCents(all) + R.reserveCents(all)).toBe(all.openingBalanceCents);
  });
  it('aceita saldos fracionários', () => {
    const r = R.setBet(fakeRound([1.2, 1.5, 2, 1.2, 1.5], 105.5), 0, 2575);
    expect(R.reserveCents(r)).toBe(10550 - 2575 - 2000);
  });
});

describe('segunda fase: compra e realocação', () => {
  const start = () => R.revealQuestions(setAll(fakeRound([1.2, 2.4, 1.5, 2.8, 1.4]), [30, 20, 20, 20, 10]), NOW);

  it('revelar congela o vetor inicial e não tem volta (critério 7)', () => {
    const r = start();
    expect(r.phase).toBe('REVEAL_AND_REALLOCATE');
    expect(r.cards.map((c) => c.initialBetCents)).toEqual([3000, 2000, 2000, 2000, 1000]);
    expect(() => R.revealQuestions(r, NOW)).toThrow();
  });
  it('carta não comprada fica travada (critérios 11 e 12)', () => {
    const r = start();
    expect(() => R.setBet(r, 3, 500)).toThrow(/comprar/);
    expect(R.betLockReason(r, 3)).toMatch(/compre/);
    expect(R.betLockReason(R.buyOptions(r, 3), 3)).toBeNull();
  });
  it('compra não desconta fichas, é irreversível e não se acumula (critério 10)', () => {
    let r = R.buyOptions(start(), 1);
    expect(R.allocatedCents(r)).toBe(10000);
    expect(R.currentMilli(r.cards[1])).toBe(1700);
    r = R.buyOptions(r, 1);
    expect(R.currentMilli(r.cards[1])).toBe(1700);
    expect(r.cards[1].bought).toBe(true);
  });
  it('exemplo do PRD: 30/20/20/20/10 → 30/35/20/5/10 (critério 13)', () => {
    let r = R.buyOptions(R.buyOptions(start(), 1), 3);
    r = R.setBet(r, 3, 500);
    expect(R.reserveCents(r)).toBe(1500);
    r = R.setBet(r, 1, 3500);
    expect(bets(r)).toEqual([30, 35, 20, 5, 10]);
    expect(R.reserveCents(r)).toBe(0);
    expect(r.cards.map(R.currentMilli)).toEqual([1200, 1700, 1500, 1900, 1400]);
    expect(() => R.setBet(r, 3, 499)).toThrow(); // ante continua valendo
    expect(() => R.setBet(r, 1, 3501)).toThrow(); // não cria fichas
  });
  it('bloqueio impede compra e realocação (critério 14)', () => {
    const r = R.lockBets(R.buyOptions(start(), 1), NOW);
    expect(() => R.setBet(r, 1, 2500)).toThrow();
    expect(() => R.buyOptions(r, 0)).toThrow();
    expect(R.betLockReason(r, 1)).toMatch(/bloqueadas/);
  });
});

describe('respostas e liquidação', () => {
  it('fixture da rodada simulada: 100 → 105,50 com 3/5 (critério 18)', () => {
    let r = setAll(fakeRound([1.3, 2.2, 1.2, 2.5, 1.1]), [50, 10, 20, 5, 15]);
    expect(R.reserveCents(r)).toBe(0);
    r = R.lockBets(R.revealQuestions(r, NOW), NOW);
    [RIGHT, WRONG, RIGHT, WRONG, RIGHT].forEach((a, i) => (r = R.setAnswer(r, i, a)));
    r = R.submitAndSettle(r, NOW);
    expect(r.cards.map((c) => c.returnCents)).toEqual([6500, 0, 2400, 0, 1650]);
    expect(r.finalBalanceCents).toBe(10550);
    expect(r.cards.filter((c) => R.isCorrect(c.outcome)).length).toBe(3);
    expect(r.phase).toBe('SETTLED');
  });
  it('exige as cinco respostas; "não sei" conta como erro (critério 16)', () => {
    let r = R.lockBets(R.revealQuestions(fakeRound([2, 2, 2, 2, 2]), NOW), NOW);
    expect(() => R.setAnswer(R.revealQuestions(fakeRound([2, 2, 2, 2, 2]), NOW), 0, RIGHT)).toThrow();
    for (let i = 0; i < 4; i++) r = R.setAnswer(r, i, { kind: 'unknown' });
    expect(() => R.submitAndSettle(r, NOW)).toThrow(/Responda/);
    r = R.submitAndSettle(R.setAnswer(r, 4, RIGHT), NOW);
    expect(r.cards.map((c) => c.outcome)).toEqual(['unknown', 'unknown', 'unknown', 'unknown', 'correct_spontaneous']);
    expect(r.finalBalanceCents).toBe(7500 + 1000);
  });
  it('mudar a resposta não muda a aposta; resposta por alternativa só em carta comprada (critério 15)', () => {
    let r = R.revealQuestions(fakeRound([2, 2, 2, 2, 2]), NOW);
    r = R.lockBets(R.buyOptions(r, 0), NOW);
    expect(() => R.setAnswer(r, 1, { kind: 'options', optionIds: ['a'] })).toThrow();
    r = R.setAnswer(R.setAnswer(r, 0, { kind: 'options', optionIds: ['b'] }), 0, { kind: 'options', optionIds: ['a'] });
    expect(r.cards[0].betCents).toBe(500);
    expect(r.cards[0].outcome).toBeUndefined(); // nada de correção antes do envio
  });
  it('acerto assistido paga o multiplicador reduzido; anulada devolve a aposta (critério 17)', () => {
    let r = R.revealQuestions(setAll(fakeRound([2, 2, 2, 2, 2]), [20, 20, 20, 20, 20]), NOW);
    r = R.lockBets(R.buyOptions(r, 0), NOW);
    r = R.setAnswer(r, 0, { kind: 'options', optionIds: ['a'] });
    r = R.setAnswer(r, 1, RIGHT);
    r = R.setAnswer(r, 2, WRONG);
    r = R.setAnswer(r, 3, WRONG);
    r = R.setAnswer(r, 4, { kind: 'unknown' });
    r = R.submitAndSettle(r, NOW, ['t_q3']);
    expect(r.cards.map((c) => c.outcome)).toEqual(['correct_assisted', 'correct_spontaneous', 'wrong', 'void', 'unknown']);
    expect(r.cards.map((c) => c.returnCents)).toEqual([3000, 4000, 0, 2000, 0]);
    expect(r.finalBalanceCents).toBe(9000);
    expect(() => R.submitAndSettle(r, NOW)).toThrow(); // não liquida duas vezes
  });
  it('desistência perde as apostas e preserva a reserva', () => {
    const r = R.forfeit(R.revealQuestions(setAll(fakeRound([2, 2, 2, 2, 2]), [30, 5, 5, 5, 5]), NOW), NOW);
    expect(r.finalBalanceCents).toBe(5000);
    expect(r.phase).toBe('FORFEITED');
  });
});
