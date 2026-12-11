export type StreakGameKey = 'snakes' | 'xox' | 'sos' | 'rps';

export interface ArcadeStreakSummary {
  currentStreak: number;
  bestStreak: number;
  totalWins: number;
  totalMatches: number;
  perGameWins: Record<StreakGameKey, number>;
}

const STORAGE_KEY = 'reclan_arcade_streaks_v1';

const DEFAULT_SUMMARY: ArcadeStreakSummary = {
  currentStreak: 0,
  bestStreak: 0,
  totalWins: 0,
  totalMatches: 0,
  perGameWins: {
    snakes: 0,
    xox: 0,
    sos: 0,
    rps: 0,
  },
};

export function getArcadeStreaks(): ArcadeStreakSummary {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SUMMARY;
    const parsed = JSON.parse(raw) as Partial<ArcadeStreakSummary>;
    return {
      currentStreak: Number(parsed.currentStreak) || 0,
      bestStreak: Number(parsed.bestStreak) || 0,
      totalWins: Number(parsed.totalWins) || 0,
      totalMatches: Number(parsed.totalMatches) || 0,
      perGameWins: {
        snakes: Number(parsed.perGameWins?.snakes) || 0,
        xox: Number(parsed.perGameWins?.xox) || 0,
        sos: Number(parsed.perGameWins?.sos) || 0,
        rps: Number(parsed.perGameWins?.rps) || 0,
      },
    };
  } catch {
    return DEFAULT_SUMMARY;
  }
}

export function recordArcadeOutcome(
  game: StreakGameKey,
  outcome: 'win' | 'loss' | 'draw'
): ArcadeStreakSummary {
  const prev = getArcadeStreaks();
  const next: ArcadeStreakSummary = {
    currentStreak:
      outcome === 'win'
        ? prev.currentStreak + 1
        : outcome === 'loss'
          ? 0
          : prev.currentStreak,
    bestStreak:
      outcome === 'win'
        ? Math.max(prev.bestStreak, prev.currentStreak + 1)
        : prev.bestStreak,
    totalWins: prev.totalWins + (outcome === 'win' ? 1 : 0),
    totalMatches: prev.totalMatches + 1,
    perGameWins: {
      ...prev.perGameWins,
      [game]: prev.perGameWins[game] + (outcome === 'win' ? 1 : 0),
    },
  };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}
