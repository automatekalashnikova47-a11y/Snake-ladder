import React from 'react';
import { Volume2, VolumeX, Bot, User } from 'lucide-react';
import { BOARD_PRESETS } from '../data/boards';
import {
  BoardPreset,
  FinishRule,
  GameSettings,
  LocalRecords,
  PlayerState,
} from '../types/game';
import { GameBoard } from './GameBoard';
import { TokenIcon } from './TokenIcon';

interface TitleScreenProps {
  settings: GameSettings;
  records: LocalRecords;
  isMuted: boolean;
  onToggleMute: () => void;
  onUpdateSettings: (updater: (prev: GameSettings) => GameSettings) => void;
  onStartGame: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  settings,
  records,
  isMuted,
  onToggleMute,
  onUpdateSettings,
  onStartGame,
}) => {
  const activePreset = BOARD_PRESETS[settings.boardPreset];
  const activePlayers = settings.players.slice(0, settings.playerCount);

  const previewPlayers: PlayerState[] = activePlayers.map((config) => ({
    config,
    position: 1,
    stats: { rolls: 0, laddersClimbed: 0, snakesBitten: 0, sixesRolled: 0 },
  }));

  const setPlayerCount = (count: number) => {
    onUpdateSettings((prev) => ({
      ...prev,
      playerCount: count,
    }));
  };

  const togglePlayerBot = (idx: number) => {
    onUpdateSettings((prev) => {
      const nextPlayers = prev.players.map((p, i) => {
        if (i !== idx) return p;
        const nextBot = !p.isBot;
        const defaultName = nextBot ? `Bot ${i + 1}` : `Player ${i + 1}`;
        const looksDefault = p.name.startsWith('Player ') || p.name.startsWith('Bot ');
        return {
          ...p,
          isBot: nextBot,
          name: looksDefault ? defaultName : p.name,
        };
      });
      return { ...prev, players: nextPlayers };
    });
  };

  const updatePlayerName = (idx: number, name: string) => {
    onUpdateSettings((prev) => ({
      ...prev,
      players: prev.players.map((p, i) => (i === idx ? { ...p, name } : p)),
    }));
  };

  return (
    <div className="relative w-full min-h-dvh flex items-center justify-center p-4 sm:p-6 lg:p-10">
      <div className="w-full max-w-[1260px] grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Left Title & Setup Column */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* Bespoke SVG Title Lockup */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <svg
                width="56"
                height="56"
                viewBox="0 0 64 64"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="shrink-0 drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]"
                aria-hidden="true"
              >
                <rect width="64" height="64" rx="16" fill="#2A1D15" stroke="#B48A52" strokeWidth="1.5" />
                {/* Golden Ladder */}
                <line x1="22" y1="50" x2="22" y2="14" stroke="#D97706" strokeWidth="3.5" strokeLinecap="round" />
                <line x1="36" y1="50" x2="36" y2="14" stroke="#D97706" strokeWidth="3.5" strokeLinecap="round" />
                <line x1="22" y1="42" x2="36" y2="42" stroke="#FBBF24" strokeWidth="2.8" strokeLinecap="round" />
                <line x1="22" y1="32" x2="36" y2="32" stroke="#FBBF24" strokeWidth="2.8" strokeLinecap="round" />
                <line x1="22" y1="22" x2="36" y2="22" stroke="#FBBF24" strokeWidth="2.8" strokeLinecap="round" />
                {/* Jade Serpent weaving across */}
                <path
                  d="M46 16C46 25 18 23 18 33C18 42 46 40 46 49"
                  stroke="#10B981"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <circle cx="46" cy="16" r="4.2" fill="#059669" stroke="#A7F3D0" strokeWidth="1.2" />
              </svg>
              <div>
                <h1
                  className="text-3xl sm:text-4xl font-bold tracking-tight text-[#FAF3EA] leading-tight text-balance"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Serpent &amp; Rung
                </h1>
                <p className="text-sm text-[#CBB8A3] mt-0.5">
                  Classic Snakes &amp; Ladders · Solo or Pass &amp; Play
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
              className="shrink-0 w-10 h-10 rounded-lg bg-[#2A1D15]/90 ring-1 ring-amber-200/15 flex items-center justify-center text-[#DFCBB5] hover:text-amber-300 hover:ring-amber-300/40 transition-colors cursor-pointer"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>

          {/* Setup Card */}
          <div className="flex flex-col gap-5 rounded-2xl bg-[#221712]/92 p-5 sm:p-6 ring-1 ring-amber-200/14 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.6)]">
            {/* Players Count */}
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#D6C5B3]">Players</span>
                <div className="flex items-center gap-1 p-1 rounded-lg bg-[#170F0B] ring-1 ring-amber-200/10">
                  {[2, 3, 4].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setPlayerCount(count)}
                      className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        settings.playerCount === count
                          ? 'bg-amber-500 text-[#1A110B]'
                          : 'text-[#BFA992] hover:text-[#FAF3EA]'
                      }`}
                    >
                      {count}P
                    </button>
                  ))}
                </div>
              </div>

              {/* Player Slots */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activePlayers.map((player, idx) => (
                  <div
                    key={player.id}
                    className="flex items-center gap-2 rounded-lg bg-[#19110D] px-2.5 py-2 ring-1 ring-amber-100/10"
                  >
                    <TokenIcon
                      shape={player.palette.shape}
                      fill={player.palette.fill}
                      rim={player.palette.rim}
                      size={24}
                      className="shrink-0"
                    />
                    <input
                      type="text"
                      value={player.name}
                      maxLength={14}
                      aria-label={`Player ${idx + 1} name`}
                      onChange={(e) => updatePlayerName(idx, e.target.value)}
                      className="min-w-0 flex-1 bg-transparent text-xs font-medium text-[#F5ECE0] focus:outline-none focus:text-amber-200"
                    />
                    <button
                      type="button"
                      onClick={() => togglePlayerBot(idx)}
                      title={player.isBot ? 'Switch to Human player' : 'Switch to Bot'}
                      className={`shrink-0 flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                        player.isBot
                          ? 'bg-[#2E2119] text-amber-200 hover:bg-[#3B2B21]'
                          : 'bg-[#2C241E] text-emerald-200 hover:bg-[#382E26]'
                      }`}
                    >
                      {player.isBot ? <Bot className="w-3 h-3" /> : <User className="w-3 h-3" />}
                      <span>{player.isBot ? 'Bot' : 'Human'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Board Edition */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#D6C5B3]">Board Edition</span>
                <span className="text-[#9E8B77]">{activePreset.subtitle}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#170F0B] ring-1 ring-amber-200/10">
                {(['classic', 'wild'] as BoardPreset[]).map((presetKey) => (
                  <button
                    key={presetKey}
                    type="button"
                    onClick={() =>
                      onUpdateSettings((prev) => ({ ...prev, boardPreset: presetKey }))
                    }
                    className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      settings.boardPreset === presetKey
                        ? 'bg-[#36261D] text-amber-200 ring-1 ring-amber-400/35'
                        : 'text-[#A6927E] hover:text-[#FAF3EA]'
                    }`}
                  >
                    {BOARD_PRESETS[presetKey].name}
                  </button>
                ))}
              </div>
            </div>

            {/* Finish Rule & Bonus on 6 */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-[#D6C5B3]">Square 100 Rule</span>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#170F0B] ring-1 ring-amber-200/10">
                {(
                  [
                    { id: 'exact', label: 'Exact Roll' },
                    { id: 'bounce', label: 'Bounce Back' },
                    { id: 'any', label: 'Any ≥ 100' },
                  ] as Array<{ id: FinishRule; label: string }>
                ).map((rule) => (
                  <button
                    key={rule.id}
                    type="button"
                    onClick={() =>
                      onUpdateSettings((prev) => ({ ...prev, finishRule: rule.id }))
                    }
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      settings.finishRule === rule.id
                        ? 'bg-[#36261D] text-amber-200 ring-1 ring-amber-400/35'
                        : 'text-[#A6927E] hover:text-[#FAF3EA]'
                    }`}
                  >
                    {rule.label}
                  </button>
                ))}
              </div>

              <label className="flex items-center justify-between pt-1 cursor-pointer select-none">
                <span className="text-xs text-[#CBB8A3]">Grant bonus turn when rolling a 6</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.bonusOnSix}
                  onClick={() =>
                    onUpdateSettings((prev) => ({ ...prev, bonusOnSix: !prev.bonusOnSix }))
                  }
                  className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer ${
                    settings.bonusOnSix ? 'bg-amber-500' : 'bg-[#3A2B22]'
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-[#FAF3EA] transition-transform duration-150 ${
                      settings.bonusOnSix ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </label>
            </div>

            {/* Start CTA */}
            <button
              type="button"
              onClick={onStartGame}
              className="w-full min-h-[48px] py-3 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-[#1A110B] font-bold text-base tracking-tight shadow-[0_10px_28px_-6px_rgba(245,158,11,0.55)] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              Start Game
            </button>
          </div>

          {/* Quiet Control Hint & Local Stats */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A89684] px-1">
            <span>Enter Start · Space Roll · Esc Pause · M Mute</span>
            {records.gamesPlayed > 0 && (
              <span className="font-mono tabular-nums text-[#C9B7A3]">
                {records.gamesPlayed} {records.gamesPlayed === 1 ? 'match' : 'matches'}
                {records.bestTurns !== null ? ` · Best ${records.bestTurns} rolls` : ''}
              </span>
            )}
          </div>
        </div>

        {/* Right Live Board Preview */}
        <div className="lg:col-span-7 flex items-center justify-center">
          <div className="w-full max-w-[560px] lg:max-w-[620px]">
            <GameBoard links={activePreset.links} players={previewPlayers} interactive />
          </div>
        </div>
      </div>
    </div>
  );
};
