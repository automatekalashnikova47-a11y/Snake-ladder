import React from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  Eye,
  Flame,
  LogIn,
  RotateCcw,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import { ArcadeStreakSummary } from '../utils/streaks';

interface MatchOutcomeOverlayProps {
  outcome: 'win' | 'loss' | 'draw';
  title: string;
  subtitle: string;
  scoreSummary?: string;
  streakInfo?: ArcadeStreakSummary | null;
  primaryActionLabel: string;
  primaryActionBusy?: boolean;
  secondaryActionLabel?: string;
  authUser: FirebaseUser | null;
  historySaved: boolean;
  canSaveHistory?: boolean;
  onPrimaryAction: () => void;
  onSecondaryAction?: () => void;
  onInspectBoard: () => void;
  onGoogleSignInAndSave?: () => void;
}

const CONFETTI_COLORS = ['#0066FF', '#10B981', '#F43F5E', '#F59E0B', '#8B5CF6'];

export const MatchOutcomeOverlay: React.FC<MatchOutcomeOverlayProps> = ({
  outcome,
  title,
  subtitle,
  scoreSummary,
  streakInfo,
  primaryActionLabel,
  primaryActionBusy = false,
  secondaryActionLabel,
  authUser,
  historySaved,
  canSaveHistory = true,
  onPrimaryAction,
  onSecondaryAction,
  onInspectBoard,
  onGoogleSignInAndSave,
}) => {
  const isWin = outcome === 'win';
  const isLoss = outcome === 'loss';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-outcome-title"
    >
      {isWin && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {Array.from({ length: 24 }).map((_, i) => (
            <span
              key={i}
              style={{
                left: `${(i * 4.2 + 2) % 96}%`,
                top: '-14px',
                backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                animation: `confetti-fall ${2.1 + (i % 5) * 0.4}s linear ${(i % 7) * 0.14}s infinite`,
              }}
              className="absolute w-2.5 h-3.5 rounded-xs opacity-90"
            />
          ))}
        </div>
      )}

      <div
        className={`relative w-full max-w-md rounded-3xl bg-white p-6 border shadow-[0_14px_0_#D7E3F4] flex flex-col gap-5 animate-result-pop ${
          isWin
            ? 'border-amber-300'
            : isLoss
              ? 'border-rose-200 animate-board-shake'
              : 'border-[#D7E3F4]'
        }`}
      >
        <button
          type="button"
          onClick={onInspectBoard}
          aria-label="Inspect board"
          className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-[#F1F6FC] hover:bg-[#E4EEF9] text-slate-600 flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex flex-col items-center text-center gap-3 pt-1">
          <div
            className={`w-16 h-16 rounded-2xl flex items-center justify-center border-2 ${
              isWin
                ? 'bg-amber-50 border-amber-300 text-amber-500 animate-trophy-float'
                : isLoss
                  ? 'bg-rose-50 border-rose-200 text-rose-500'
                  : 'bg-[#F1F6FC] border-[#D7E3F4] text-[#0066FF]'
            }`}
          >
            {isWin ? (
              <Trophy className="w-8 h-8" />
            ) : (
              <Swords className="w-8 h-8" />
            )}
          </div>

          <div className="max-w-sm">
            <h2
              id="match-outcome-title"
              className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {title}
            </h2>
            <p className="text-sm text-slate-600 mt-1">{subtitle}</p>
          </div>
        </div>

        {(scoreSummary || (streakInfo && streakInfo.totalMatches > 0)) && (
          <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 px-4 py-3 flex flex-col gap-1.5 text-center">
            {scoreSummary && (
              <p className="font-mono text-base font-extrabold text-slate-900 tabular-nums">
                {scoreSummary}
              </p>
            )}
            {streakInfo && streakInfo.totalMatches > 0 && (
              <div className="flex items-center justify-center gap-2 text-xs text-slate-600 font-semibold">
                {streakInfo.currentStreak >= 1 && (
                  <>
                    <span className="inline-flex items-center gap-1 text-amber-600 font-extrabold">
                      <Flame className="w-3.5 h-3.5 fill-amber-500 text-amber-600" />
                      <span>{streakInfo.currentStreak} Win Streak</span>
                    </span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span className="tabular-nums">Best Streak: {streakInfo.bestStreak}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Total Wins: {streakInfo.totalWins}</span>
              </div>
            )}
          </div>
        )}

        {canSaveHistory && (
          <div>
            {authUser ? (
              <p className="text-center text-xs font-semibold text-emerald-600">
                {historySaved ? 'Saved to your Match History.' : 'Saving match result...'}
              </p>
            ) : onGoogleSignInAndSave ? (
              <button
                type="button"
                onClick={onGoogleSignInAndSave}
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-[#0066FF]" />
                <span>Sign in with Google to save this win/loss</span>
              </button>
            ) : null}
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            disabled={primaryActionBusy}
            onClick={onPrimaryAction}
            className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#0066FF] hover:bg-[#0052CC] disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-[0_4px_0_#0044AA] active:translate-y-0.5 transition-all whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{primaryActionBusy ? 'Starting...' : primaryActionLabel}</span>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onInspectBoard}
              className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#F1F6FC] hover:bg-[#E4EEF9] text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>View Board</span>
            </button>
            {secondaryActionLabel && onSecondaryAction && (
              <button
                type="button"
                onClick={onSecondaryAction}
                className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#F1F6FC] hover:bg-[#E4EEF9] text-slate-700 font-bold text-xs flex items-center justify-center whitespace-nowrap cursor-pointer"
              >
                {secondaryActionLabel}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
