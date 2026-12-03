/**
 * Seleção das cinco cartas. Determinística para uma dada seed.
 * Nunca inventa nem duplica questões; se o banco não cobre a distribuição da mesa,
 * relaxa a dificuldade e marca a rodada como `relaxed`.
 */
import { ECONOMY, type TableConfig } from '../config/economy';
import { conceptEstimate, daysBetween, isDue, reviewBonus } from './mastery';
import { scaleProfit } from './money';
import { multiplierKey, multiplierMilli } from './multiplier';
import { makeRng, pick, shuffle, weightedPick } from './rng';
import { DIFFICULTIES, GameError, type ContentBundle, type Difficulty, type PlayerState, type Question, type RoundCard } from './types';

type Category = 'review' | 'fresh' | 'maintenance';

export interface Deal { cards: RoundCard[]; relaxed: boolean }

export function eligibleQuestions(content: ContentBundle, state: PlayerState): Question[] {
  const wanted = content.mode === 'normal' ? (q: Question) => q.status === 'approved' && !q.fixture : (q: Question) => q.status !== 'retired';
  return content.questions.filter((q) => wanted(q) && !state.suspendedQuestionIds.includes(q.id));
}

export function dealCards(state: PlayerState, content: ContentBundle, table: TableConfig, seed: number, now: string): Deal {
  const n = ECONOMY.cardsPerRound;
  const pool = eligibleQuestions(content, state);
  if (pool.length < n) {
    throw new GameError('content', `Banco de questões insuficiente: ${pool.length} disponível(is), ${n} necessárias.`);
  }
  const rng = makeRng(seed);
  const m = ECONOMY.mastery;

  const seenRecently = (q: Question): boolean => {
    const at = state.questionSeen[q.id];
    return !!at && daysBetween(at, now) < m.recentRepeatDays;
  };
  const category = (q: Question): Category => {
    const concept = q.conceptIds[0];
    const est = conceptEstimate(state, content, concept, now);
    if (est.count === 0) return 'fresh';
    if (isDue(state.reviews[concept], now) || est.d < ECONOMY.dealer.gapThreshold) return 'review';
    return 'maintenance';
  };

  const chosen: Question[] = [];
  let relaxed = false;

  for (let slot = 0; slot < n; slot++) {
    const wantDifficulty = weightedPick(table.difficulty, rng);
    const wantCategory = weightedPick(ECONOMY.dealer.weights, rng);
    const free = pool.filter((q) => !chosen.includes(q));
    const usedSubtopics = new Set(chosen.map((q) => q.subtopicId));
    const usedConcepts = new Set(chosen.flatMap((q) => q.conceptIds));

    // Preferências em ordem de importância; cada uma só é aplicada se sobrar candidato.
    const prefs: ((q: Question) => boolean)[] = [
      (q) => !q.conceptIds.some((c) => usedConcepts.has(c)),
      (q) => !seenRecently(q),
      (q) => q.difficulty === wantDifficulty,
      (q) => !usedSubtopics.has(q.subtopicId),
      (q) => category(q) === wantCategory,
    ];
    let candidates = free;
    prefs.forEach((pref, i) => {
      const narrowed = candidates.filter(pref);
      if (narrowed.length > 0) candidates = narrowed;
      else if (i === 2) {
        // sem a dificuldade pedida: usa a mais próxima disponível
        relaxed = true;
        const want = DIFFICULTIES.indexOf(wantDifficulty);
        const dist = (d: Difficulty) => Math.abs(DIFFICULTIES.indexOf(d) - want);
        const best = Math.min(...candidates.map((q) => dist(q.difficulty)));
        candidates = candidates.filter((q) => dist(q.difficulty) === best);
      }
    });
    chosen.push(pick(candidates, rng));
  }

  const cards = shuffle(chosen, rng).map((q): RoundCard => {
    const concept = q.conceptIds[0];
    let mMilli = multiplierMilli({
      difficulty: q.difficulty,
      d: conceptEstimate(state, content, concept, now).d,
      reviewBonus: reviewBonus(state.reviews[concept], now),
      lastMilli: state.lastMultipliers[multiplierKey(concept, q.difficulty)],
    });
    const recentRepeat = seenRecently(q);
    if (recentRepeat) {
      mMilli = Math.max(Math.round(ECONOMY.multiplierFloor * 1000), scaleProfit(mMilli, m.recentRepeatProfitFactor));
      mMilli = Math.round(mMilli / 10) * 10;
    }
    return {
      question: structuredClone(q),
      mOriginalMilli: mMilli,
      recentRepeat,
      bought: false,
      initialBetCents: null,
      betCents: 0,
      optionOrder: shuffle(q.options.map((o) => o.id), rng),
      answer: null,
    };
  });
  return { cards, relaxed };
}
