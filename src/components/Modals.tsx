import React from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  Volume2,
  VolumeX,
  RotateCcw,
  Play,
  Home,
  Trophy,
  Shield,
  Wind,
  Sparkles,
  LogIn,
  LogOut,
  X,
} from 'lucide-react';
import { FateChoicePrompt, MatchHistoryRecord, PlayerState } from '../types/game';
import { TokenIcon } from './TokenIcon';

interface PauseModalProps {
  isMuted: boolean;
  isOnline: boolean;
  onToggleMute: () => void;
  onResume: () => void;
  onRestart: () => void;
  onQuitToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  isMuted,
  isOnline,
  onToggleMute,
  onResume,
  onRestart,
  onQuitToTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-modal-title"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#161B22] p-6 ring-1 ring-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.8)] flex flex-col gap-5">
        <div>
          <h2
            id="pause-modal-title"
            className="text-2xl font-extrabold text-white"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {isOnline ? 'Match Menu' : 'Game Paused'}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Press Esc anytime to return to the board.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0B0E14] font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Resume</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#21262D] hover:bg-[#2B3139] text-white font-semibold text-sm flex items-center justify-center gap-2 ring-1 ring-white/10 transition-colors cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{isMuted ? 'Sound: Muted' : 'Sound: On'}</span>
          </button>

          {!isOnline && (
            <button
              type="button"
              onClick={onRestart}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#21262D] hover:bg-[#2B3139] text-white font-semibold text-sm flex items-center justify-center gap-2 ring-1 ring-white/10 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Restart Match</span>
            </button>
          )}

          <button
            type="button"
            onClick={onQuitToTitle}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-transparent hover:bg-white/5 text-slate-300 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>{isOnline ? 'Leave Room' : 'Back to Menu'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface FateChoiceModalProps {
  prompt: FateChoicePrompt;
  onChoose: (choice: 'boost' | 'shield' | 'bonus') => void;
}

export const FateChoiceModal: React.FC<FateChoiceModalProps> = ({ prompt, onChoose }) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fate-modal-title"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#161B22] p-6 ring-1 ring-violet-400/40 shadow-[0_24px_60px_rgba(0,0,0,0.85)] flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-violet-950/90 ring-1 ring-violet-400/50 flex items-center justify-center text-violet-200 shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2
              id="fate-modal-title"
              className="text-xl font-extrabold text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Fate Tile · Square {prompt.tile}
            </h2>
            <p className="text-xs text-slate-400">
              {prompt.playerName}, pick your bonus:
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => onChoose('boost')}
            className="w-full min-h-[50px] px-4 py-3 rounded-xl bg-teal-950/80 hover:bg-teal-900/90 ring-1 ring-teal-400/40 text-left flex items-center gap-3 transition-colors cursor-pointer"
          >
            <Wind className="w-5 h-5 text-teal-300 shrink-0" />
            <div>
              <span className="block text-sm font-bold text-white">Wind Leap (+3 Squares)</span>
              <span className="block text-xs text-teal-200/80">Jump 3 spaces forward right now.</span>
            </div>
          </button>

          {prompt.alreadyShielded ? (
            <button
              type="button"
              onClick={() => onChoose('bonus')}
              className="w-full min-h-[50px] px-4 py-3 rounded-xl bg-amber-950/75 hover:bg-amber-900/85 ring-1 ring-amber-400/40 text-left flex items-center gap-3 transition-colors cursor-pointer"
            >
              <Sparkles className="w-5 h-5 text-amber-300 shrink-0" />
              <div>
                <span className="block text-sm font-bold text-white">Lucky Bonus Roll</span>
                <span className="block text-xs text-amber-200/80">Roll again immediately.</span>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onChoose('shield')}
              className="w-full min-h-[50px] px-4 py-3 rounded-xl bg-amber-950/75 hover:bg-amber-900/85 ring-1 ring-amber-400/40 text-left flex items-center gap-3 transition-colors cursor-pointer"
            >
              <Shield className="w-5 h-5 text-amber-300 shrink-0" />
              <div>
                <span className="block text-sm font-bold text-white">Serpent Shield</span>
                <span className="block text-xs text-amber-200/80">Blocks your next serpent bite.</span>
              </div>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface VictoryModalProps {
  winner: PlayerState;
  players: PlayerState[];
  totalTurns: number;
  isOnline: boolean;
  authUser: FirebaseUser | null;
  historySaved: boolean;
  onGoogleSignInAndSave: () => void;
  onPlayAgain: () => void;
  onChangeSetup: () => void;
}

const CONFETTI_COLORS = ['#F59E0B', '#10B981', '#EF4444', '#3B82F6', '#FDE68A'];

export const VictoryModal: React.FC<VictoryModalProps> = ({
  winner,
  players,
  totalTurns,
  isOnline,
  authUser,
  historySaved,
  onGoogleSignInAndSave,
  onPlayAgain,
  onChangeSetup,
}) => {
  const sortedPlayers = [...players].sort((a, b) => b.position - a.position);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-modal-title"
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {Array.from({ length: 24 }).map((_, i) => (
          <span
            key={i}
            style={{
              left: `${(i * 4.2 + 2) % 96}%`,
              top: '-10px',
              backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
              animation: `confetti-fall ${2.2 + (i % 5) * 0.45}s linear ${(i % 7) * 0.15}s infinite`,
            }}
            className="absolute w-2.5 h-3.5 rounded-xs opacity-90"
          />
        ))}
      </div>

      <div className="relative w-full max-w-md rounded-2xl bg-[#161B22] p-6 ring-1 ring-amber-400/35 shadow-[0_28px_70px_rgba(0,0,0,0.85)] flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <div className="relative shrink-0 w-14 h-14 rounded-2xl bg-[#0D1117] ring-1 ring-amber-400/45 flex items-center justify-center">
            <TokenIcon
              shape={winner.config.palette.shape}
              fill={winner.config.palette.fill}
              rim={winner.config.palette.rim}
              size={40}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Trophy className="w-3.5 h-3.5" />
              <span>Square 100 Victory</span>
            </div>
            <h2
              id="victory-modal-title"
              className="text-2xl font-extrabold text-white truncate"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {winner.config.name} Wins!
            </h2>
            <p className="text-xs text-slate-400 font-mono tabular-nums">
              {totalTurns} turns · {winner.stats.rolls} winner rolls
            </p>
          </div>
        </div>

        <div className="flex flex-col divide-y divide-white/8 rounded-xl bg-[#0D1117] ring-1 ring-white/10 overflow-hidden">
          {sortedPlayers.map((p, rank) => (
            <div key={p.config.id} className="flex items-center justify-between px-3.5 py-2.5 gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-mono text-xs text-slate-500 tabular-nums w-4">
                  #{rank + 1}
                </span>
                <TokenIcon
                  shape={p.config.palette.shape}
                  fill={p.config.palette.fill}
                  rim={p.config.palette.rim}
                  size={22}
                  className="shrink-0"
                />
                <span className="text-sm font-semibold text-white truncate">
                  {p.config.name}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-300 shrink-0">
                <span>Sq {p.position}</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>+{p.stats.laddersClimbed}L</span>
                <span>-{p.stats.snakesBitten}S</span>
              </div>
            </div>
          ))}
        </div>

        {/* Optional Google Login specifically for saving win/loss history */}
        {authUser ? (
          <p className="text-center text-xs text-emerald-300 font-medium">
            {historySaved ? 'Match result saved to your win/loss history.' : 'Saving match result...'}
          </p>
        ) : (
          <button
            type="button"
            onClick={onGoogleSignInAndSave}
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0D1117] hover:bg-[#1C232D] ring-1 ring-white/12 text-xs font-semibold text-slate-200 flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5 text-amber-300" />
            <span>Sign in with Google to save this win/loss</span>
          </button>
        )}

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onChangeSetup}
            className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#21262D] hover:bg-[#2B3139] text-slate-200 font-bold text-sm whitespace-nowrap transition-colors cursor-pointer"
          >
            {isOnline ? 'Leave Room' : 'Menu'}
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0B0E14] font-extrabold text-sm whitespace-nowrap shadow-[0_8px_22px_-6px_rgba(245,158,11,0.5)] transition-colors cursor-pointer"
          >
            {isOnline ? 'New Room' : 'Play Again'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface MatchHistoryModalProps {
  authUser: FirebaseUser | null;
  records: MatchHistoryRecord[];
  loading: boolean;
  error: string | null;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
  onClose: () => void;
}

export const MatchHistoryModal: React.FC<MatchHistoryModalProps> = ({
  authUser,
  records,
  loading,
  error,
  onGoogleSignIn,
  onSignOut,
  onClose,
}) => {
  const wins = records.filter((r) => r.outcome === 'win').length;
  const losses = records.filter((r) => r.outcome === 'loss').length;
  const winRate = records.length > 0 ? Math.round((wins / records.length) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#161B22] p-6 ring-1 ring-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.85)] flex flex-col gap-5 max-h-[88dvh]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="history-modal-title"
              className="text-2xl font-extrabold text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Match History
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Sign in with Google only to save and view your win/loss record.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Match History"
            className="w-9 h-9 rounded-lg bg-[#21262D] hover:bg-[#2B3139] text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!authUser ? (
          <div className="flex flex-col gap-4 py-2">
            <p className="text-sm text-slate-300 leading-relaxed">
              Playing solo or online multiplayer never requires an account. Sign in only if you want Reclan Dice to save your wins and losses across sessions.
            </p>
            {error && (
              <p className="text-xs text-rose-300 bg-rose-950/60 px-3 py-2 rounded-lg ring-1 ring-rose-400/30">
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={onGoogleSignIn}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0B0E14] font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign in with Google</span>
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 text-xs text-slate-300">
              <span className="truncate">
                Signed in as <strong className="text-white">{authUser.displayName || authUser.email}</strong>
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="shrink-0 flex items-center gap-1 text-slate-400 hover:text-amber-300 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>

            {/* Clean Summary Row */}
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#0D1117] p-3.5 ring-1 ring-white/10 text-center">
              <div>
                <span className="block font-mono text-xl font-bold text-emerald-400 tabular-nums">
                  {wins}
                </span>
                <span className="text-[11px] text-slate-400">Wins</span>
              </div>
              <div>
                <span className="block font-mono text-xl font-bold text-rose-400 tabular-nums">
                  {losses}
                </span>
                <span className="text-[11px] text-slate-400">Losses</span>
              </div>
              <div>
                <span className="block font-mono text-xl font-bold text-amber-300 tabular-nums">
                  {winRate}%
                </span>
                <span className="text-[11px] text-slate-400">Win Rate</span>
              </div>
            </div>

            {/* Recent Matches */}
            <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
              {loading ? (
                <p className="text-xs text-slate-400 text-center py-6">Loading matches...</p>
              ) : error ? (
                <p className="text-xs text-rose-300 text-center py-4">{error}</p>
              ) : records.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  No saved matches yet. Finish a game while signed in to record your first win or loss.
                </p>
              ) : (
                records.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#0D1117] px-3.5 py-2.5 ring-1 ring-white/8"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-extrabold uppercase ${
                            rec.outcome === 'win' ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {rec.outcome}
                        </span>
                        <span className="text-xs text-slate-400">
                          · {rec.mode === 'online' ? `Online ${rec.roomCode}` : 'Local'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 truncate mt-0.5">
                        Winner: {rec.winnerName}
                      </p>
                    </div>
                    <div className="text-right shrink-0 font-mono text-xs tabular-nums text-slate-300">
                      <span>Sq {rec.finalPosition}</span>
                      <span className="block text-[10px] text-slate-500">
                        {rec.rolls} rolls
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
