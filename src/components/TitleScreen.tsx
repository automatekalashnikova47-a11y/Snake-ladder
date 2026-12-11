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
  LogOut,
  LogIn,
} from 'lucide-react';
import { BOARD_PRESETS, PLAYER_PALETTES } from '../data/boards';
import {
  BoardPreset,
  FinishRule,
  GameSettings,
  LocalRecords,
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
  records: LocalRecords;
  isMuted: boolean;
  onToggleMute: () => void;
  onUpdateSettings: (updater: (prev: GameSettings) => GameSettings) => void;
  onStartLocalGame: () => void;
  // Online Multiplayer Props
  authReady: boolean;
  authUser: FirebaseUser | null;
  onlineName: string;
  onChangeOnlineName: (name: string) => void;
  joinCodeInput: string;
  onChangeJoinCodeInput: (code: string) => void;
  onlineRoom: OnlineRoomDoc | null;
  onlinePlayers: OnlineRoomPlayerDoc[];
  onlineBusy: boolean;
  onlineError: string | null;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
  onCreateOnlineRoom: () => void;
  onJoinOnlineRoom: () => void;
  onStartOnlineMatch: () => void;
  onLeaveOnlineRoom: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  playMode,
  onChangePlayMode,
  settings,
  records,
  isMuted,
  onToggleMute,
  onUpdateSettings,
  onStartLocalGame,
  authReady,
  authUser,
  onlineName,
  onChangeOnlineName,
  joinCodeInput,
  onChangeJoinCodeInput,
  onlineRoom,
  onlinePlayers,
  onlineBusy,
  onlineError,
  onGoogleSignIn,
  onSignOut,
  onCreateOnlineRoom,
  onJoinOnlineRoom,
  onStartOnlineMatch,
  onLeaveOnlineRoom,
}) => {
  const [copiedInvite, setCopiedInvite] = useState(false);

  const activePreset = BOARD_PRESETS[onlineRoom ? onlineRoom.boardPreset : settings.boardPreset];
  const activePlayers = settings.players.slice(0, settings.playerCount);

  const previewPlayers: PlayerState[] =
    playMode === 'online' && onlinePlayers.length > 0
      ? onlinePlayers.map((op) => {
          const pal =
            PLAYER_PALETTES.find((p) => p.id === op.paletteId) || PLAYER_PALETTES[0];
          return {
            config: { id: op.uid, name: op.displayName, isBot: false, palette: pal },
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
      // Fallback: copy code text if clipboard API restricted
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    }
  };

  const isHost = Boolean(authUser && onlineRoom && onlineRoom.hostUid === authUser.uid);

  return (
    <div className="relative w-full min-h-dvh flex items-center justify-center p-4 sm:p-6 lg:p-10">
      <div className="w-full max-w-[1260px] grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Left Title & Setup Column */}
        <div className="lg:col-span-5 flex flex-col gap-5">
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
                <line x1="22" y1="50" x2="22" y2="14" stroke="#D97706" strokeWidth="3.5" strokeLinecap="round" />
                <line x1="36" y1="50" x2="36" y2="14" stroke="#D97706" strokeWidth="3.5" strokeLinecap="round" />
                <line x1="22" y1="42" x2="36" y2="42" stroke="#FBBF24" strokeWidth="2.8" strokeLinecap="round" />
                <line x1="22" y1="32" x2="36" y2="32" stroke="#FBBF24" strokeWidth="2.8" strokeLinecap="round" />
                <line x1="22" y1="22" x2="36" y2="22" stroke="#FBBF24" strokeWidth="2.8" strokeLinecap="round" />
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
                  Snakes &amp; Ladders · Local, Bots &amp; Online Rooms
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                onToggleMute();
              }}
              aria-label={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
              className="shrink-0 w-10 h-10 rounded-lg bg-[#2A1D15]/90 ring-1 ring-amber-200/15 flex items-center justify-center text-[#DFCBB5] hover:text-amber-300 hover:ring-amber-300/40 transition-colors cursor-pointer"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>

          {/* Setup Card */}
          <div className="flex flex-col gap-4 rounded-2xl bg-[#221712]/92 p-5 sm:p-6 ring-1 ring-amber-200/14 shadow-[0_20px_50px_-15px_rgba(0,0,0,0.6)]">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#170F0B] ring-1 ring-amber-200/10">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onChangePlayMode('local');
                }}
                className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  playMode === 'local'
                    ? 'bg-amber-500 text-[#1A110B]'
                    : 'text-[#BFA992] hover:text-[#FAF3EA]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Local &amp; Bots</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onChangePlayMode('online');
                }}
                className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  playMode === 'online'
                    ? 'bg-amber-500 text-[#1A110B]'
                    : 'text-[#BFA992] hover:text-[#FAF3EA]'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Online Multiplayer</span>
              </button>
            </div>

            {playMode === 'online' ? (
              /* ONLINE MULTIPLAYER LOBBY & AUTH */
              !authReady ? (
                <p className="text-xs text-[#CBB8A3] py-6 text-center">
                  Connecting to online lobby...
                </p>
              ) : !authUser ? (
                <div className="flex flex-col gap-4 py-3">
                  <p className="text-sm text-[#D6C5B3] leading-relaxed">
                    Sign in with Google to host a live multiplayer room or join a friend using a 6-character room code.
                  </p>
                  {onlineError && (
                    <p className="text-xs text-rose-300 bg-rose-950/60 px-3 py-2 rounded-lg ring-1 ring-rose-400/30">
                      {onlineError}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.unlock();
                      onGoogleSignIn();
                    }}
                    disabled={onlineBusy}
                    className="w-full min-h-[48px] py-3 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#1A110B] font-bold text-sm flex items-center justify-center gap-2 shadow-[0_10px_28px_-6px_rgba(245,158,11,0.5)] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{onlineBusy ? 'Signing in...' : 'Sign in with Google'}</span>
                  </button>
                </div>
              ) : onlineRoom ? (
                /* WAITING ROOM LOBBY */
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-[#19110D] p-3.5 ring-1 ring-amber-300/25">
                    <div>
                      <span className="block text-[11px] text-[#A89684]">Room Code</span>
                      <span className="font-mono text-2xl font-bold tracking-widest text-amber-300 tabular-nums">
                        {onlineRoom.code}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={copyInviteLink}
                      className="min-h-[40px] px-3 py-2 rounded-lg bg-[#2D2018] hover:bg-[#3A291F] text-xs font-semibold text-[#FAF3EA] flex items-center gap-1.5 ring-1 ring-amber-200/15 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copiedInvite ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Copied Link</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Invite</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Connected Players */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs text-[#BDA995]">
                      <span className="font-semibold">Connected Players</span>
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
                            key={op.uid}
                            className="flex items-center justify-between rounded-lg bg-[#19110D] px-3 py-2 ring-1 ring-amber-100/10"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <TokenIcon
                                shape={pal.shape}
                                fill={pal.fill}
                                rim={pal.rim}
                                size={24}
                                className="shrink-0"
                              />
                              <span className="text-xs font-semibold text-[#FAF3EA] truncate">
                                {op.displayName}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono text-[#A89684] shrink-0">
                              {op.uid === onlineRoom.hostUid ? 'Host' : `Seat ${op.seatIndex + 1}`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <p className="text-xs text-[#A89684]">
                    {BOARD_PRESETS[onlineRoom.boardPreset].name} ·{' '}
                    {onlineRoom.finishRule === 'exact'
                      ? 'Exact 100'
                      : onlineRoom.finishRule === 'bounce'
                        ? 'Bounce Back'
                        : 'Any ≥ 100'}
                    {onlineRoom.specialTiles ? ' · Adventure Tiles' : ''}
                  </p>

                  {onlineError && (
                    <p className="text-xs text-rose-300 bg-rose-950/60 px-3 py-2 rounded-lg ring-1 ring-rose-400/30">
                      {onlineError}
                    </p>
                  )}

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onLeaveOnlineRoom}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2E2018] hover:bg-[#3A291F] text-[#E5D7C6] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Leave Room
                    </button>
                    {isHost ? (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.unlock();
                          onStartOnlineMatch();
                        }}
                        disabled={onlineBusy || onlinePlayers.length < 2}
                        className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-[#382920] disabled:text-[#9A8775] text-[#1A110B] font-bold text-sm transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        {onlinePlayers.length < 2
                          ? 'Waiting for Player 2...'
                          : onlineBusy
                            ? 'Starting...'
                            : 'Start Online Match'}
                      </button>
                    ) : (
                      <div className="flex-1 text-center text-xs text-amber-200 font-medium py-2.5">
                        Waiting for host to start...
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* CREATE OR JOIN ONLINE ROOM */
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#CBB8A3]">
                    <span className="truncate">
                      Signed in as{' '}
                      <strong className="text-[#FAF3EA]">
                        {authUser.displayName || authUser.email}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="shrink-0 flex items-center gap-1 text-[#A89684] hover:text-amber-300 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>

                  {/* Display Name */}
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="online-name-input" className="text-xs font-semibold text-[#D6C5B3]">
                      Your Table Name
                    </label>
                    <input
                      id="online-name-input"
                      type="text"
                      maxLength={24}
                      value={onlineName}
                      onChange={(e) => onChangeOnlineName(e.target.value)}
                      placeholder="Enter your name"
                      className="w-full min-h-[42px] rounded-lg bg-[#170F0B] px-3 py-2 text-sm text-[#FAF3EA] ring-1 ring-amber-200/15 focus:outline-none focus:ring-amber-400"
                    />
                  </div>

                  {/* Join by Code */}
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="join-code-input" className="text-xs font-semibold text-[#D6C5B3]">
                      Join Friend&apos;s Room
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="join-code-input"
                        type="text"
                        maxLength={6}
                        value={joinCodeInput}
                        onChange={(e) =>
                          onChangeJoinCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                        }
                        placeholder="6-CHAR CODE"
                        className="flex-1 min-h-[42px] rounded-lg bg-[#170F0B] px-3 py-2 font-mono text-sm tracking-widest uppercase text-[#FAF3EA] ring-1 ring-amber-200/15 focus:outline-none focus:ring-amber-400"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.unlock();
                          onJoinOnlineRoom();
                        }}
                        disabled={onlineBusy || joinCodeInput.trim().length !== 6}
                        className="min-h-[42px] px-4 py-2 rounded-lg bg-[#36261D] hover:bg-[#473327] disabled:opacity-50 text-amber-200 font-semibold text-xs ring-1 ring-amber-400/30 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Join Room
                      </button>
                    </div>
                  </div>

                  <div className="border-t border-amber-100/10 pt-3 flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#D6C5B3]">Host Settings</span>
                      <div className="flex items-center gap-1 p-1 rounded-lg bg-[#170F0B] ring-1 ring-amber-200/10">
                        {[2, 3, 4].map((count) => (
                          <button
                            key={count}
                            type="button"
                            onClick={() => setPlayerCount(count)}
                            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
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

                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#170F0B] ring-1 ring-amber-200/10">
                      {(['classic', 'wild'] as BoardPreset[]).map((presetKey) => (
                        <button
                          key={presetKey}
                          type="button"
                          onClick={() =>
                            onUpdateSettings((prev) => ({ ...prev, boardPreset: presetKey }))
                          }
                          className={`py-1.5 px-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                            settings.boardPreset === presetKey
                              ? 'bg-[#36261D] text-amber-200 ring-1 ring-amber-400/35'
                              : 'text-[#A6927E] hover:text-[#FAF3EA]'
                          }`}
                        >
                          {BOARD_PRESETS[presetKey].name}
                        </button>
                      ))}
                    </div>

                    <label className="flex items-center justify-between cursor-pointer select-none">
                      <span className="text-xs text-[#CBB8A3]">
                        Adventure tiles (Wind, Shield &amp; Fate)
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={settings.specialTiles}
                        onClick={() =>
                          onUpdateSettings((prev) => ({ ...prev, specialTiles: !prev.specialTiles }))
                        }
                        className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer ${
                          settings.specialTiles ? 'bg-amber-500' : 'bg-[#3A2B22]'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-[#FAF3EA] transition-transform duration-150 ${
                            settings.specialTiles ? 'translate-x-5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </label>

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
                      className="w-full min-h-[46px] py-2.5 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#1A110B] font-bold text-sm shadow-[0_10px_28px_-6px_rgba(245,158,11,0.5)] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {onlineBusy ? 'Creating Room...' : 'Create Online Room'}
                    </button>
                  </div>
                </div>
              )
            ) : (
              /* LOCAL & BOTS SETUP */
              <>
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
                    <span className="text-xs text-[#CBB8A3]">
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
                        settings.specialTiles ? 'bg-amber-500' : 'bg-[#3A2B22]'
                      }`}
                    >
                      <span
                        className={`block w-4 h-4 rounded-full bg-[#FAF3EA] transition-transform duration-150 ${
                          settings.specialTiles ? 'translate-x-5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </label>

                  <label className="flex items-center justify-between cursor-pointer select-none">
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

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.unlock();
                    onStartLocalGame();
                  }}
                  className="w-full min-h-[48px] py-3 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-[#1A110B] font-bold text-base tracking-tight shadow-[0_10px_28px_-6px_rgba(245,158,11,0.55)] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  Start Game
                </button>
              </>
            )}
          </div>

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
