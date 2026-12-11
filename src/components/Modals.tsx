import React from 'react';
import { Volume2, VolumeX, RotateCcw, Play, Home, Trophy } from 'lucide-react';
import { LocalRecords, PlayerState } from '../types/game';
import { TokenIcon } from './TokenIcon';

interface PauseModalProps {
  isMuted: boolean;
  onToggleMute: () => void;
  onResume: () => void;
  onRestart: () => void;
  onQuitToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  isMuted,
  onToggleMute,
  onResume,
  onRestart,
  onQuitToTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-modal-title"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#221712] p-6 ring-1 ring-amber-200/20 shadow-[0_24px_60px_rgba(0,0,0,0.75)] flex flex-col gap-5">
        <div>
          <h2
            id="pause-modal-title"
            className="text-2xl font-bold text-[#FAF3EA]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Match Paused
          </h2>
          <p className="text-xs text-[#BDA995] mt-1">
            Press Esc anytime to resume the game.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#1A110B] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Resume Match</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2E2018] hover:bg-[#3A291F] text-[#F2E7D8] font-medium text-sm flex items-center justify-center gap-2 ring-1 ring-amber-100/10 transition-colors cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{isMuted ? 'Sound: Muted' : 'Sound: Enabled'}</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2E2018] hover:bg-[#3A291F] text-[#F2E7D8] font-medium text-sm flex items-center justify-center gap-2 ring-1 ring-amber-100/10 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart Match</span>
          </button>

          <button
            type="button"
            onClick={onQuitToTitle}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-transparent hover:bg-[#2A1D16] text-[#CBB8A3] font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Return to Title</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface VictoryModalProps {
  winner: PlayerState;
  players: PlayerState[];
  totalTurns: number;
  records: LocalRecords;
  onPlayAgain: () => void;
  onChangeSetup: () => void;
}

const CONFETTI_COLORS = ['#F59E0B', '#10B981', '#DC2626', '#3B82F6', '#FDE68A'];

export const VictoryModal: React.FC<VictoryModalProps> = ({
  winner,
  players,
  totalTurns,
  records,
  onPlayAgain,
  onChangeSetup,
}) => {
  const sortedPlayers = [...players].sort((a, b) => b.position - a.position);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-modal-title"
    >
      {/* Subtle Celebratory Confetti */}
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

      <div className="relative w-full max-w-md rounded-2xl bg-[#221712] p-6 ring-1 ring-amber-300/30 shadow-[0_28px_70px_rgba(0,0,0,0.8)] flex flex-col gap-5">
        {/* Winner Header */}
        <div className="flex items-center gap-4">
          <div className="relative shrink-0 w-14 h-14 rounded-2xl bg-[#18100C] ring-1 ring-amber-400/40 flex items-center justify-center">
            <TokenIcon
              shape={winner.config.palette.shape}
              fill={winner.config.palette.fill}
              rim={winner.config.palette.rim}
              size={40}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
              <Trophy className="w-3.5 h-3.5" />
              <span>Square 100 Reached</span>
            </div>
            <h2
              id="victory-modal-title"
              className="text-2xl font-bold text-[#FAF3EA] truncate"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {winner.config.name} Wins
            </h2>
            <p className="text-xs text-[#BFA992] font-mono tabular-nums">
              {totalTurns} total turns · {winner.stats.rolls} winner rolls
            </p>
          </div>
        </div>

        {/* Standings & Match Stats */}
        <div className="flex flex-col divide-y divide-amber-100/10 rounded-xl bg-[#19110D] ring-1 ring-amber-100/10 overflow-hidden">
          {sortedPlayers.map((p, rank) => (
            <div key={p.config.id} className="flex items-center justify-between px-3.5 py-2.5 gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-mono text-xs text-[#8E7A66] tabular-nums w-4">
                  #{rank + 1}
                </span>
                <TokenIcon
                  shape={p.config.palette.shape}
                  fill={p.config.palette.fill}
                  rim={p.config.palette.rim}
                  size={22}
                  className="shrink-0"
                />
                <span className="text-sm font-medium text-[#F5ECE0] truncate">
                  {p.config.name}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-[#CBB8A3] shrink-0">
                <span>Sq {p.position}</span>
                <span aria-hidden="true" className="text-[#5C4A3B]">·</span>
                <span>+{p.stats.laddersClimbed}L</span>
                <span>-{p.stats.snakesBitten}S</span>
              </div>
            </div>
          ))}
        </div>

        {records.gamesPlayed > 0 && (
          <p className="text-center text-xs text-[#A89684] font-mono tabular-nums">
            Session Record: {records.gamesPlayed} {records.gamesPlayed === 1 ? 'match' : 'matches'}
            {records.bestTurns !== null ? ` · Fastest win ${records.bestTurns} rolls` : ''}
          </p>
        )}

        {/* Actions */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onChangeSetup}
            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2E2018] hover:bg-[#3A291F] text-[#E6D7C5] font-medium text-sm whitespace-nowrap transition-colors cursor-pointer"
          >
            Change Setup
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#1A110B] font-bold text-sm whitespace-nowrap shadow-[0_8px_22px_-6px_rgba(245,158,11,0.55)] transition-colors cursor-pointer"
          >
            Play Again
          </button>
        </div>
      </div>
    </div>
  );
};
