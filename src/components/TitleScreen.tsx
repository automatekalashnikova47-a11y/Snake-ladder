import React, { useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  Volume2,
  VolumeX,
  Bot,
  User,
  Globe,
  Users,
  Copy,
  Check,
  History,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { BOARD_PRESETS, PLAYER_PALETTES } from '../data/boards';
import {
  BoardPreset,
  FinishRule,
  GameSettings,
  OnlineRoomDoc,
  OnlineRoomPlayerDoc,
  PlayerState,
  PlayMode,
} from '../types/game';
import { soundEngine } from '../utils/sound';
import { GameBoard } from './GameBoard';
import { TokenIcon } from './TokenIcon';

interface TitleScreenProps {
  playMode: PlayMode;
  onChangePlayMode: (mode: PlayMode) => void;
  settings: GameSettings;
  isMuted: boolean;
  onToggleMute: () => void;
  onUpdateSettings: (updater: (prev: GameSettings) => GameSettings) => void;
  onStartLocalGame: () => void;
  // Guest-capable Online Multiplayer Props
  localPlayerId: string;
  onlineName: string;
  onChangeOnlineName: (name: string) => void;
  joinCodeInput: string;
  onChangeJoinCodeInput: (code: string) => void;
  onlineRoom: OnlineRoomDoc | null;
  onlinePlayers: OnlineRoomPlayerDoc[];
  onlineBusy: boolean;
  onlineError: string | null;
  onCreateOnlineRoom: () => void;
  onJoinOnlineRoom: () => void;
  onStartOnlineMatch: () => void;
  onLeaveOnlineRoom: () => void;
  // Optional Google Auth strictly for Match History
  authUser: FirebaseUser | null;
  onOpenHistory: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  playMode,
  onChangePlayMode,
  settings,
  isMuted,
  onToggleMute,
  onUpdateSettings,
  onStartLocalGame,
  localPlayerId,
  onlineName,
  onChangeOnlineName,
  joinCodeInput,
  onChangeJoinCodeInput,
  onlineRoom,
  onlinePlayers,
  onlineBusy,
  onlineError,
  onCreateOnlineRoom,
  onJoinOnlineRoom,
  onStartOnlineMatch,
  onLeaveOnlineRoom,
  authUser,
  onOpenHistory,
}) => {
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [showRules, setShowRules] = useState(false);

  const activePreset = BOARD_PRESETS[onlineRoom ? onlineRoom.boardPreset : settings.boardPreset];
  const activePlayers = settings.players.slice(0, settings.playerCount);

  const previewPlayers: PlayerState[] =
    playMode === 'online' && onlinePlayers.length > 0
      ? onlinePlayers.map((op) => {
          const pal =
            PLAYER_PALETTES.find((p) => p.id === op.paletteId) || PLAYER_PALETTES[0];
          return {
            config: { id: op.playerId, name: op.displayName, isBot: false, palette: pal },
            position: op.position,
            hasShield: op.hasShield,
            stats: {
              rolls: op.rolls,
              laddersClimbed: op.laddersClimbed,
              snakesBitten: op.snakesBitten,
              sixesRolled: op.sixesRolled,
            },
          };
        })
      : activePlayers.map((config) => ({
          config,
          position: 1,
          hasShield: false,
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

  const copyInviteLink = async () => {
    if (!onlineRoom) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${onlineRoom.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      soundEngine.playUiClick();
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    }
  };

  const isHost = Boolean(onlineRoom && onlineRoom.hostId === localPlayerId);

  return (
    <div className="relative w-full min-h-dvh flex items-center justify-center p-4 sm:p-6 lg:p-10">
      <div className="w-full max-w-[1260px] grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left Bold Brand & Action Column */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* Header Lockup */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <svg
                width="56"
                height="56"
                viewBox="0 0 64 64"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="shrink-0 drop-shadow-[0_10px_20px_rgba(245,158,11,0.22)]"
                aria-hidden="true"
              >
                <rect width="64" height="64" rx="16" fill="#161B22" stroke="#F59E0B" strokeWidth="2" />
                <rect x="14" y="14" width="36" height="36" rx="9" fill="#F59E0B" />
                <circle cx="24" cy="24" r="3.4" fill="#0B0E14" />
                <circle cx="40" cy="24" r="3.4" fill="#0B0E14" />
                <circle cx="32" cy="32" r="3.4" fill="#0B0E14" />
                <circle cx="24" cy="40" r="3.4" fill="#0B0E14" />
                <circle cx="40" cy="40" r="3.4" fill="#0B0E14" />
              </svg>
              <div>
                <h1
                  className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white leading-none text-balance"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Reclan Dice
                </h1>
                <p className="text-sm text-slate-400 mt-1.5">
                  Roll bold. Climb fast. Dodge the serpents.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onOpenHistory();
                }}
                title="Match History"
                aria-label="Open Match History"
                className="h-10 px-3 rounded-xl bg-[#161B22] ring-1 ring-white/12 flex items-center gap-1.5 text-xs font-semibold text-slate-200 hover:text-amber-300 hover:ring-amber-400/40 transition-colors cursor-pointer"
              >
                <History className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {authUser ? 'History' : 'Save Wins'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  onToggleMute();
                }}
                aria-label={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
                className="w-10 h-10 rounded-xl bg-[#161B22] ring-1 ring-white/12 flex items-center justify-center text-slate-200 hover:text-amber-300 hover:ring-amber-400/40 transition-colors cursor-pointer"
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Primary Play Card */}
          <div className="flex flex-col gap-5 rounded-2xl bg-[#161B22]/95 p-5 sm:p-6 ring-1 ring-white/12 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.75)]">
            {/* Clean 2-Mode Segmented Control */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0D1117] ring-1 ring-white/8">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onChangePlayMode('local');
                }}
                className={`min-h-[42px] px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  playMode === 'local'
                    ? 'bg-amber-400 text-[#0B0E14]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Local &amp; Bots</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onChangePlayMode('online');
                }}
                className={`min-h-[42px] px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  playMode === 'online'
                    ? 'bg-amber-400 text-[#0B0E14]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Globe className="w-4 h-4" />
                <span>Play Online</span>
              </button>
            </div>

            {playMode === 'online' ? (
              onlineRoom ? (
                /* WAITING ROOM LOBBY (NO LOGIN NEEDED) */
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-[#0D1117] p-4 ring-1 ring-amber-400/35">
                    <div>
                      <span className="block text-xs text-slate-400">Room Code</span>
                      <span className="font-mono text-2xl font-bold tracking-widest text-amber-300 tabular-nums">
                        {onlineRoom.code}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={copyInviteLink}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#21262D] hover:bg-[#2B3139] text-xs font-bold text-white flex items-center gap-1.5 ring-1 ring-white/15 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copiedInvite ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Invite</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span className="font-semibold text-slate-200">Players in Room</span>
                      <span className="font-mono tabular-nums">
                        {onlinePlayers.length}/{onlineRoom.maxPlayers}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {onlinePlayers.map((op) => {
                        const pal =
                          PLAYER_PALETTES.find((p) => p.id === op.paletteId) ||
                          PLAYER_PALETTES[0];
                        return (
                          <div
                            key={op.playerId}
                            className="flex items-center justify-between rounded-xl bg-[#0D1117] px-3 py-2.5 ring-1 ring-white/8"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <TokenIcon
                                shape={pal.shape}
                                fill={pal.fill}
                                rim={pal.rim}
                                size={24}
                                className="shrink-0"
                              />
                              <span className="text-sm font-semibold text-white truncate">
                                {op.displayName}
                              </span>
                            </div>
                            <span className="text-xs font-mono text-slate-400 shrink-0">
                              {op.playerId === onlineRoom.hostId
                                ? 'Host'
                                : `Seat ${op.seatIndex + 1}`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {onlineError && (
                    <p className="text-xs text-rose-300 bg-rose-950/60 px-3 py-2 rounded-lg ring-1 ring-rose-400/30">
                      {onlineError}
                    </p>
                  )}

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onLeaveOnlineRoom}
                      className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#21262D] hover:bg-[#2B3139] text-slate-200 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Leave
                    </button>
                    {isHost ? (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.unlock();
                          onStartOnlineMatch();
                        }}
                        disabled={onlineBusy || onlinePlayers.length < 2}
                        className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:bg-[#21262D] disabled:text-slate-500 text-[#0B0E14] font-bold text-sm transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        {onlinePlayers.length < 2
                          ? 'Waiting for Friend...'
                          : onlineBusy
                            ? 'Starting...'
                            : 'Start Match'}
                      </button>
                    ) : (
                      <div className="flex-1 text-center text-xs text-amber-300 font-semibold py-2.5">
                        Waiting for host to start...
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* INSTANT GUEST MULTIPLAYER CREATE OR JOIN */
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="online-name-input"
                      className="text-xs font-semibold text-slate-300"
                    >
                      Your Nickname
                    </label>
                    <input
                      id="online-name-input"
                      type="text"
                      maxLength={24}
                      value={onlineName}
                      onChange={(e) => onChangeOnlineName(e.target.value)}
                      placeholder="Guest Player"
                      className="w-full min-h-[44px] rounded-xl bg-[#0D1117] px-3.5 py-2 text-sm font-medium text-white ring-1 ring-white/12 focus:outline-none focus:ring-amber-400"
                    />
                  </div>

                  {/* Join by 6-char code */}
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="join-code-input"
                      className="text-xs font-semibold text-slate-300"
                    >
                      Join with Room Code
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="join-code-input"
                        type="text"
                        maxLength={6}
                        value={joinCodeInput}
                        onChange={(e) =>
                          onChangeJoinCodeInput(
                            e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                          )
                        }
                        placeholder="ABC123"
                        className="flex-1 min-h-[44px] rounded-xl bg-[#0D1117] px-3.5 py-2 font-mono text-sm font-bold tracking-widest uppercase text-white ring-1 ring-white/12 focus:outline-none focus:ring-amber-400"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.unlock();
                          onJoinOnlineRoom();
                        }}
                        disabled={onlineBusy || joinCodeInput.trim().length !== 6}
                        className="min-h-[44px] px-5 py-2 rounded-xl bg-[#21262D] hover:bg-[#2B3139] disabled:opacity-45 text-white font-bold text-xs ring-1 ring-white/15 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Join
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                    <span>No login needed to play online</span>
                    <button
                      type="button"
                      onClick={() => setShowRules((v) => !v)}
                      className="flex items-center gap-1 text-amber-300 hover:text-amber-200 font-semibold cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Rules</span>
                      {showRules ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {showRules && (
                    <div className="flex flex-col gap-3 rounded-xl bg-[#0D1117] p-3.5 ring-1 ring-white/8">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-300">Max Players</span>
                        <div className="flex items-center gap-1">
                          {[2, 3, 4].map((count) => (
                            <button
                              key={count}
                              type="button"
                              onClick={() => setPlayerCount(count)}
                              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                                settings.playerCount === count
                                  ? 'bg-amber-400 text-[#0B0E14]'
                                  : 'bg-[#161B22] text-slate-400 hover:text-white'
                              }`}
                            >
                              {count}P
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['classic', 'wild'] as BoardPreset[]).map((presetKey) => (
                          <button
                            key={presetKey}
                            type="button"
                            onClick={() =>
                              onUpdateSettings((prev) => ({ ...prev, boardPreset: presetKey }))
                            }
                            className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              settings.boardPreset === presetKey
                                ? 'bg-[#21262D] text-amber-300 ring-1 ring-amber-400/40'
                                : 'bg-[#161B22] text-slate-400 hover:text-white'
                            }`}
                          >
                            {BOARD_PRESETS[presetKey].name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {onlineError && (
                    <p className="text-xs text-rose-300 bg-rose-950/60 px-3 py-2 rounded-lg ring-1 ring-rose-400/30">
                      {onlineError}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.unlock();
                      onCreateOnlineRoom();
                    }}
                    disabled={onlineBusy}
                    className="w-full min-h-[50px] py-3 px-6 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-[#0B0E14] font-extrabold text-base tracking-tight shadow-[0_12px_30px_-6px_rgba(245,158,11,0.45)] transition-all duration-150 cursor-pointer disabled:opacity-60"
                  >
                    {onlineBusy ? 'Creating Room...' : 'Create Online Room'}
                  </button>
                </div>
              )
            ) : (
              /* LOCAL & BOTS MODE — SIMPLE & BOLD */
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300">Players</span>
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0D1117] ring-1 ring-white/8">
                    {[2, 3, 4].map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setPlayerCount(count)}
                        className={`px-3 py-1 text-xs font-bold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          settings.playerCount === count
                            ? 'bg-amber-400 text-[#0B0E14]'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {count}P
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {activePlayers.map((player, idx) => (
                    <div
                      key={player.id}
                      className="flex items-center gap-2 rounded-xl bg-[#0D1117] px-3 py-2.5 ring-1 ring-white/10"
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
                        className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-white focus:outline-none focus:text-amber-300"
                      />
                      <button
                        type="button"
                        onClick={() => togglePlayerBot(idx)}
                        className={`shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          player.isBot
                            ? 'bg-[#21262D] text-amber-300 hover:bg-[#2B3139]'
                            : 'bg-emerald-950/70 text-emerald-300 hover:bg-emerald-900/70'
                        }`}
                      >
                        {player.isBot ? <Bot className="w-3 h-3" /> : <User className="w-3 h-3" />}
                        <span>{player.isBot ? 'Bot' : 'Human'}</span>
                      </button>
                    </div>
                  ))}
                </div>

                {/* Compact Collapsible Rules Row */}
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>
                    {activePreset.name} ·{' '}
                    {settings.finishRule === 'exact'
                      ? 'Exact 100'
                      : settings.finishRule === 'bounce'
                        ? 'Bounce'
                        : 'Any ≥ 100'}
                    {settings.specialTiles ? ' · Adventure' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowRules((v) => !v)}
                    className="flex items-center gap-1 text-amber-300 hover:text-amber-200 font-semibold cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Customize</span>
                    {showRules ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {showRules && (
                  <div className="flex flex-col gap-3 rounded-xl bg-[#0D1117] p-3.5 ring-1 ring-white/8">
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['classic', 'wild'] as BoardPreset[]).map((presetKey) => (
                        <button
                          key={presetKey}
                          type="button"
                          onClick={() =>
                            onUpdateSettings((prev) => ({ ...prev, boardPreset: presetKey }))
                          }
                          className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            settings.boardPreset === presetKey
                              ? 'bg-[#21262D] text-amber-300 ring-1 ring-amber-400/40'
                              : 'bg-[#161B22] text-slate-400 hover:text-white'
                          }`}
                        >
                          {BOARD_PRESETS[presetKey].name}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'exact', label: 'Exact 100' },
                          { id: 'bounce', label: 'Bounce' },
                          { id: 'any', label: 'Any ≥ 100' },
                        ] as Array<{ id: FinishRule; label: string }>
                      ).map((rule) => (
                        <button
                          key={rule.id}
                          type="button"
                          onClick={() =>
                            onUpdateSettings((prev) => ({ ...prev, finishRule: rule.id }))
                          }
                          className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            settings.finishRule === rule.id
                              ? 'bg-[#21262D] text-amber-300 ring-1 ring-amber-400/40'
                              : 'bg-[#161B22] text-slate-400 hover:text-white'
                          }`}
                        >
                          {rule.label}
                        </button>
                      ))}
                    </div>

                    <label className="flex items-center justify-between cursor-pointer select-none">
                      <span className="text-xs text-slate-300">
                        Adventure tiles (Wind, Shield &amp; Fate)
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={settings.specialTiles}
                        onClick={() =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            specialTiles: !prev.specialTiles,
                          }))
                        }
                        className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer ${
                          settings.specialTiles ? 'bg-amber-400' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white transition-transform duration-150 ${
                            settings.specialTiles ? 'translate-x-5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </label>

                    <label className="flex items-center justify-between cursor-pointer select-none">
                      <span className="text-xs text-slate-300">Bonus roll on 6</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={settings.bonusOnSix}
                        onClick={() =>
                          onUpdateSettings((prev) => ({ ...prev, bonusOnSix: !prev.bonusOnSix }))
                        }
                        className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer ${
                          settings.bonusOnSix ? 'bg-amber-400' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white transition-transform duration-150 ${
                            settings.bonusOnSix ? 'translate-x-5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </label>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.unlock();
                    onStartLocalGame();
                  }}
                  className="w-full min-h-[52px] py-3 px-6 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-[#0B0E14] font-extrabold text-base tracking-tight shadow-[0_12px_30px_-6px_rgba(245,158,11,0.45)] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  Play Now
                </button>
              </div>
            )}
          </div>

          <p className="text-xs text-slate-500 px-1">
            Space Roll · Esc Pause · M Sound · Sign in optional (only to save win/loss history)
          </p>
        </div>

        {/* Right Live Board Showcase */}
        <div className="lg:col-span-7 flex items-center justify-center">
          <div className="w-full max-w-[560px] lg:max-w-[620px]">
            <GameBoard
              links={activePreset.links}
              players={previewPlayers}
              specialTilesEnabled={onlineRoom ? onlineRoom.specialTiles : settings.specialTiles}
              interactive
            />
          </div>
        </div>
      </div>
    </div>
  );
};
