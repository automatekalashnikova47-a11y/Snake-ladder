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
  Flame,
  Swords,
} from 'lucide-react';
import { FateChoicePrompt, MatchHistoryRecord, PlayerState } from '../types/game';
import { ArcadeStreakSummary } from '../utils/streaks';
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-modal-title"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 border border-[#D7E3F4] shadow-[0_12px_0_#D7E3F4] flex flex-col gap-5">
        <div>
          <h2
            id="pause-modal-title"
            className="text-2xl font-extrabold text-slate-900"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {isOnline ? 'Match Menu' : 'Game Paused'}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {isOnline
              ? 'Online match stays live (30s turn timer). Leaving forfeits to your opponent.'
              : 'Press Esc anytime to return to the board.'}
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#0066FF] hover:bg-[#0052CC] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-[0_4px_0_#0044AA] transition-all cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#F1F6FC] hover:bg-[#E4EEF9] text-slate-800 font-bold text-sm flex items-center justify-center gap-2 border border-[#DCE6F5] transition-colors cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{isMuted ? 'Sound: Muted' : 'Sound: On'}</span>
          </button>

          {!isOnline && (
            <button
              type="button"
              onClick={onRestart}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#F1F6FC] hover:bg-[#E4EEF9] text-slate-800 font-bold text-sm flex items-center justify-center gap-2 border border-[#DCE6F5] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Restart Match</span>
            </button>
          )}

          <button
            type="button"
            onClick={onQuitToTitle}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-transparent hover:bg-rose-50 text-slate-600 hover:text-rose-600 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>{isOnline ? 'Leave & Forfeit' : 'Back to Setup'}</span>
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fate-modal-title"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 border border-violet-200 shadow-[0_12px_0_#DDD6FE] flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-violet-100 border border-violet-200 flex items-center justify-center text-violet-600 shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2
              id="fate-modal-title"
              className="text-xl font-extrabold text-slate-900"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Fate Tile · Square {prompt.tile}
            </h2>
            <p className="text-xs text-slate-500">
              {prompt.playerName}, pick your bonus:
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => onChoose('boost')}
            className="w-full min-h-[52px] px-4 py-3 rounded-2xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-left flex items-center gap-3 transition-colors cursor-pointer"
          >
            <Wind className="w-5 h-5 text-teal-600 shrink-0" />
            <div>
              <span className="block text-sm font-bold text-slate-900">Wind Leap (+3 Squares)</span>
              <span className="block text-xs text-teal-700">Jump 3 spaces forward right now.</span>
            </div>
          </button>

          {prompt.alreadyShielded ? (
            <button
              type="button"
              onClick={() => onChoose('bonus')}
              className="w-full min-h-[52px] px-4 py-3 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-left flex items-center gap-3 transition-colors cursor-pointer"
            >
              <Sparkles className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <span className="block text-sm font-bold text-slate-900">Lucky Bonus Roll</span>
                <span className="block text-xs text-amber-700">Roll again immediately.</span>
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onChoose('shield')}
              className="w-full min-h-[52px] px-4 py-3 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-left flex items-center gap-3 transition-colors cursor-pointer"
            >
              <Shield className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <span className="block text-sm font-bold text-slate-900">Serpent Shield</span>
                <span className="block text-xs text-amber-700">Blocks your next serpent bite.</span>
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
  canRematchOnline?: boolean;
  didLocalPlayerWin?: boolean;
  streakInfo?: ArcadeStreakSummary | null;
  authUser: FirebaseUser | null;
  historySaved: boolean;
  onGoogleSignInAndSave: () => void;
  onPlayAgain: () => void;
  onChangeSetup: () => void;
}

const CONFETTI_COLORS = ['#0066FF', '#10B981', '#F43F5E', '#F59E0B', '#8B5CF6'];

export const VictoryModal: React.FC<VictoryModalProps> = ({
  winner,
  players,
  totalTurns,
  isOnline,
  canRematchOnline = false,
  didLocalPlayerWin = true,
  streakInfo,
  authUser,
  historySaved,
  onGoogleSignInAndSave,
  onPlayAgain,
  onChangeSetup,
}) => {
  const sortedPlayers = [...players].sort((a, b) => b.position - a.position);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-modal-title"
    >
      {didLocalPlayerWin && (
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
      )}

      <div
        className={`relative w-full max-w-md rounded-3xl bg-white p-6 border shadow-[0_14px_0_#D7E3F4] flex flex-col gap-5 animate-result-pop ${
          didLocalPlayerWin
            ? 'border-amber-300'
            : 'border-rose-200 animate-board-shake'
        }`}
      >
        <div className="flex items-center gap-4">
          <div
            className={`relative shrink-0 w-14 h-14 rounded-2xl border flex items-center justify-center ${
              didLocalPlayerWin
                ? 'bg-amber-50 border-amber-300 animate-trophy-float'
                : 'bg-rose-50 border-rose-200'
            }`}
          >
            <TokenIcon
              shape={winner.config.palette.shape}
              fill={winner.config.palette.fill}
              rim={winner.config.palette.rim}
              size={40}
            />
          </div>
          <div className="min-w-0">
            <div
              className={`flex items-center gap-1.5 text-xs font-extrabold ${
                didLocalPlayerWin ? 'text-amber-600' : 'text-rose-600'
              }`}
            >
              {didLocalPlayerWin ? (
                <>
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Square 100 Victory</span>
                </>
              ) : (
                <>
                  <Swords className="w-3.5 h-3.5" />
                  <span>Close Race! Rematch?</span>
                </>
              )}
            </div>
            <h2
              id="victory-modal-title"
              className="text-2xl font-extrabold text-slate-900 truncate"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {didLocalPlayerWin
                ? `${winner.config.name} Wins!`
                : `${winner.config.name} Took Square 100`}
            </h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {totalTurns} turns · {winner.stats.rolls} winner rolls
            </p>
          </div>
        </div>

        {streakInfo && streakInfo.totalMatches > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-600 font-semibold">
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

        <div className="flex flex-col divide-y divide-slate-100 rounded-2xl bg-[#F8FAFC] border border-slate-200 overflow-hidden">
          {sortedPlayers.map((p, rank) => (
            <div key={p.config.id} className="flex items-center justify-between px-3.5 py-2.5 gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-mono text-xs text-slate-400 tabular-nums w-4">
                  #{rank + 1}
                </span>
                <TokenIcon
                  shape={p.config.palette.shape}
                  fill={p.config.palette.fill}
                  rim={p.config.palette.rim}
                  size={22}
                  className="shrink-0"
                />
                <span className="text-sm font-bold text-slate-900 truncate">
                  {p.config.name}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-600 shrink-0">
                <span>Sq {p.position}</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>+{p.stats.laddersClimbed}L</span>
                <span>-{p.stats.snakesBitten}S</span>
              </div>
            </div>
          ))}
        </div>

        {authUser ? (
          <p className="text-center text-xs text-emerald-600 font-semibold">
            {historySaved ? 'Match result saved to your win/loss history.' : 'Saving match result...'}
          </p>
        ) : (
          <button
            type="button"
            onClick={onGoogleSignInAndSave}
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5 text-[#0066FF]" />
            <span>Sign in with Google to save this win/loss</span>
          </button>
        )}

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onChangeSetup}
            className="flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#F1F6FC] hover:bg-[#E4EEF9] text-slate-700 font-bold text-sm whitespace-nowrap transition-colors cursor-pointer"
          >
            {isOnline ? 'Leave Room' : 'Setup'}
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#0066FF] hover:bg-[#0052CC] text-white font-extrabold text-sm whitespace-nowrap shadow-[0_4px_0_#0044AA] transition-all cursor-pointer"
          >
            {isOnline && !canRematchOnline ? 'New Room' : 'Play Again'}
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

function formatGameLabel(preset: MatchHistoryRecord['boardPreset']): string {
  if (preset === 'xox_bolt') return 'XOX · Bolt';
  if (preset === 'xox_classic') return 'XOX · Classic';
  if (preset === 'sos') return 'SOS Strategy';
  if (preset === 'rps') return 'Rock Paper Scissors';
  if (preset === 'wild') return 'Snakes · Wild';
  return 'Snakes · Classic';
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-modal-title"
    >
      <div className="w-full max-w-md rounded-3xl bg-white p-6 border border-[#D7E3F4] shadow-[0_14px_0_#D7E3F4] flex flex-col gap-5 max-h-[88dvh]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="history-modal-title"
              className="text-2xl font-extrabold text-slate-900"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Match History
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Sign in with Google only to save and view your win/loss record.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Match History"
            className="w-9 h-9 rounded-xl bg-[#F1F6FC] hover:bg-[#E4EEF9] text-slate-600 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!authUser ? (
          <div className="flex flex-col gap-4 py-2">
            <p className="text-sm text-slate-600 leading-relaxed">
              Playing solo or online multiplayer never requires an account. Sign in only if you want your arcade wins and losses saved across sessions.
            </p>
            {error && (
              <p className="text-xs text-rose-700 bg-rose-50 px-3 py-2 rounded-lg border border-rose-200">
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={onGoogleSignIn}
              className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#0066FF] hover:bg-[#0052CC] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-[0_4px_0_#0044AA] cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign in with Google</span>
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 text-xs text-slate-600">
              <span className="truncate">
                Signed in as <strong className="text-slate-900">{authUser.displayName || authUser.email}</strong>
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="shrink-0 flex items-center gap-1 text-slate-500 hover:text-[#0066FF] font-semibold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#F1F6FC] p-3.5 border border-[#DCE6F5] text-center">
              <div>
                <span className="block font-mono text-xl font-extrabold text-emerald-600 tabular-nums">
                  {wins}
                </span>
                <span className="text-[11px] font-medium text-slate-500">Wins</span>
              </div>
              <div>
                <span className="block font-mono text-xl font-extrabold text-rose-500 tabular-nums">
                  {losses}
                </span>
                <span className="text-[11px] font-medium text-slate-500">Losses</span>
              </div>
              <div>
                <span className="block font-mono text-xl font-extrabold text-[#0066FF] tabular-nums">
                  {winRate}%
                </span>
                <span className="text-[11px] font-medium text-slate-500">Win Rate</span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
              {loading ? (
                <p className="text-xs text-slate-500 text-center py-6">Loading matches...</p>
              ) : error ? (
                <p className="text-xs text-rose-600 text-center py-4">{error}</p>
              ) : records.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  No saved matches yet. Finish a game while signed in to record your first win or loss.
                </p>
              ) : (
                records.map((rec) => {
                  const isXox = rec.boardPreset === 'xox_classic' || rec.boardPreset === 'xox_bolt';
                  const isSosOrRps = rec.boardPreset === 'sos' || rec.boardPreset === 'rps';
                  return (
                    <div
                      key={rec.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-[#F8FAFC] px-3.5 py-2.5 border border-slate-200"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs font-extrabold uppercase ${
                              rec.outcome === 'win' ? 'text-emerald-600' : 'text-rose-500'
                            }`}
                          >
                            {rec.outcome}
                          </span>
                          <span className="text-xs text-slate-500">
                            · {formatGameLabel(rec.boardPreset)} ·{' '}
                            {rec.mode === 'online' ? `Online ${rec.roomCode}` : 'Local'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 truncate mt-0.5 font-medium">
                          Winner: {rec.winnerName}
                        </p>
                      </div>
                      <div className="text-right shrink-0 font-mono text-xs tabular-nums text-slate-600">
                        <span>
                          {isXox
                            ? `${rec.rolls} moves`
                            : isSosOrRps
                              ? `${rec.laddersClimbed}–${rec.snakesBitten}`
                              : `Sq ${rec.finalPosition}`}
                        </span>
                        {!isXox && !isSosOrRps && (
                          <span className="block text-[10px] text-slate-400">
                            {rec.rolls} rolls
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
