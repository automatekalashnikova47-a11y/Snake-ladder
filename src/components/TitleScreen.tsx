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
  ArrowLeft,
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
  authUser: FirebaseUser | null;
  onOpenHistory: () => void;
  onBackToPortal: () => void;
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
  onBackToPortal,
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
    const url = `${window.location.origin}${window.location.pathname}?game=snakes&room=${onlineRoom.code}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // ignore clipboard errors
    }
    setCopiedInvite(true);
    soundEngine.playUiClick();
    window.setTimeout(() => setCopiedInvite(false), 2000);
  };

  const isHost = Boolean(onlineRoom && onlineRoom.hostId === localPlayerId);

  return (
    <div className="w-full max-w-[1160px] mx-auto flex flex-col gap-5">
      {/* Poki-Style Game Stage Card */}
      <div className="rounded-3xl bg-white border border-[#D7E3F4] shadow-[0_10px_0_#D7E3F4] p-4 sm:p-6 lg:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Setup & Play Panel */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            <div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onBackToPortal();
                }}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 mb-3 rounded-xl bg-[#F1F6FC] hover:bg-[#E4EEF9] border border-[#D7E3F4] text-xs font-bold text-slate-700 hover:text-[#0066FF] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Games</span>
              </button>
              <h1
                className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 leading-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Snakes &amp; Ladders
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                Roll bold. Climb golden ladders. Race to Square 100.
              </p>
            </div>

            {/* Clean 2-Mode Segmented Control */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F1F6FC] border border-[#DCE6F5]">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onChangePlayMode('local');
                }}
                className={`min-h-[42px] px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  playMode === 'local'
                    ? 'bg-[#0066FF] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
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
                    ? 'bg-[#0066FF] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Globe className="w-4 h-4" />
                <span>Play Online</span>
              </button>
            </div>

            {playMode === 'online' ? (
              onlineRoom ? (
                <div className="flex flex-col gap-4 rounded-2xl bg-[#F4F8FF] border border-[#D7E3F4] p-4">
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-white p-3.5 border border-[#D7E3F4]">
                    <div>
                      <span className="block text-xs text-slate-500 font-medium">Room Code</span>
                      <span className="font-mono text-2xl font-extrabold tracking-widest text-[#0066FF] tabular-nums">
                        {onlineRoom.code}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={copyInviteLink}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F1F6FC] hover:bg-[#E4EEF9] text-xs font-bold text-slate-700 flex items-center gap-1.5 border border-[#D7E3F4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copiedInvite ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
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
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-bold text-slate-700">Players in Room</span>
                      <span className="font-mono tabular-nums font-bold">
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
                            className="flex items-center justify-between rounded-xl bg-white px-3 py-2.5 border border-[#DCE6F5]"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <TokenIcon
                                shape={pal.shape}
                                fill={pal.fill}
                                rim={pal.rim}
                                size={24}
                                className="shrink-0"
                              />
                              <span className="text-sm font-bold text-slate-900 truncate">
                                {op.displayName}
                              </span>
                            </div>
                            <span className="text-xs font-mono text-slate-500 shrink-0">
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
                    <p className="text-xs text-rose-700 bg-rose-50 px-3 py-2 rounded-lg border border-rose-200 font-medium">
                      {onlineError}
                    </p>
                  )}

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onLeaveOnlineRoom}
                      className="min-h-[46px] px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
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
                        className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:bg-slate-200 disabled:text-slate-400 text-white font-extrabold text-sm shadow-[0_4px_0_#047857] disabled:shadow-none active:translate-y-0.5 transition-all cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        {onlinePlayers.length < 2
                          ? 'Waiting for Friend...'
                          : onlineBusy
                            ? 'Starting...'
                            : 'Start Match'}
                      </button>
                    ) : (
                      <div className="flex-1 text-center text-xs text-[#0066FF] font-bold py-2.5">
                        Waiting for host to start...
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-4 rounded-2xl bg-[#F4F8FF] border border-[#D7E3F4] p-4">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="online-name-input"
                      className="text-xs font-bold text-slate-700"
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
                      className="w-full min-h-[44px] rounded-xl bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 border border-[#C7DAEE] focus:outline-none focus:border-[#0066FF]"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="join-code-input"
                      className="text-xs font-bold text-slate-700"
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
                        className="flex-1 min-h-[44px] rounded-xl bg-white px-3.5 py-2 font-mono text-sm font-bold tracking-widest uppercase text-slate-900 border border-[#C7DAEE] focus:outline-none focus:border-[#0066FF]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.unlock();
                          onJoinOnlineRoom();
                        }}
                        disabled={onlineBusy || joinCodeInput.trim().length !== 6}
                        className="min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-bold text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Join
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                    <span>No login needed to play online</span>
                    <button
                      type="button"
                      onClick={() => setShowRules((v) => !v)}
                      className="flex items-center gap-1 text-[#0066FF] hover:text-[#0052CC] font-bold cursor-pointer"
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
                    <div className="flex flex-col gap-3 rounded-xl bg-white p-3.5 border border-[#DCE6F5]">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700">Max Players</span>
                        <div className="flex items-center gap-1">
                          {[2, 3, 4].map((count) => (
                            <button
                              key={count}
                              type="button"
                              onClick={() => setPlayerCount(count)}
                              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                                settings.playerCount === count
                                  ? 'bg-[#0066FF] text-white'
                                  : 'bg-[#F1F6FC] text-slate-600 hover:text-slate-900'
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
                            className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                              settings.boardPreset === presetKey
                                ? 'bg-blue-50 text-[#0066FF] border border-blue-300'
                                : 'bg-[#F1F6FC] text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {BOARD_PRESETS[presetKey].name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {onlineError && (
                    <p className="text-xs text-rose-700 bg-rose-50 px-3 py-2 rounded-lg border border-rose-200 font-medium">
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
                    className="w-full min-h-[50px] py-3 px-6 rounded-2xl bg-[#0066FF] hover:bg-[#0052CC] text-white font-extrabold text-base tracking-tight shadow-[0_4px_0_#0044AA] active:translate-y-0.5 active:shadow-[0_2px_0_#0044AA] transition-all duration-150 cursor-pointer disabled:opacity-60"
                  >
                    {onlineBusy ? 'Creating Room...' : 'Create Online Room'}
                  </button>
                </div>
              )
            ) : (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">Players</span>
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F1F6FC] border border-[#DCE6F5]">
                    {[2, 3, 4].map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setPlayerCount(count)}
                        className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          settings.playerCount === count
                            ? 'bg-[#0066FF] text-white'
                            : 'text-slate-600 hover:text-slate-900'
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
                      className="flex items-center gap-2 rounded-xl bg-[#F8FAFC] px-3 py-2.5 border border-[#DCE6F5]"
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
                        className="min-w-0 flex-1 bg-transparent text-xs font-bold text-slate-900 focus:outline-none focus:text-[#0066FF]"
                      />
                      <button
                        type="button"
                        onClick={() => togglePlayerBot(idx)}
                        className={`shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          player.isBot
                            ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                            : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        }`}
                      >
                        {player.isBot ? <Bot className="w-3 h-3" /> : <User className="w-3 h-3" />}
                        <span>{player.isBot ? 'Bot' : 'Human'}</span>
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500">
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
                    className="flex items-center gap-1 text-[#0066FF] hover:text-[#0052CC] font-bold cursor-pointer"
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
                  <div className="flex flex-col gap-3 rounded-2xl bg-[#F4F8FF] p-3.5 border border-[#D7E3F4]">
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['classic', 'wild'] as BoardPreset[]).map((presetKey) => (
                        <button
                          key={presetKey}
                          type="button"
                          onClick={() =>
                            onUpdateSettings((prev) => ({ ...prev, boardPreset: presetKey }))
                          }
                          className={`py-2 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                            settings.boardPreset === presetKey
                              ? 'bg-white text-[#0066FF] border border-blue-300 shadow-xs'
                              : 'bg-white/60 text-slate-600 hover:text-slate-900'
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
                          className={`py-1.5 px-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                            settings.finishRule === rule.id
                              ? 'bg-white text-[#0066FF] border border-blue-300 shadow-xs'
                              : 'bg-white/60 text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {rule.label}
                        </button>
                      ))}
                    </div>

                    <label className="flex items-center justify-between cursor-pointer select-none">
                      <span className="text-xs font-medium text-slate-700">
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
                          settings.specialTiles ? 'bg-[#0066FF]' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white shadow transition-transform duration-150 ${
                            settings.specialTiles ? 'translate-x-5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </label>

                    <label className="flex items-center justify-between cursor-pointer select-none">
                      <span className="text-xs font-medium text-slate-700">Bonus roll on 6</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={settings.bonusOnSix}
                        onClick={() =>
                          onUpdateSettings((prev) => ({ ...prev, bonusOnSix: !prev.bonusOnSix }))
                        }
                        className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer ${
                          settings.bonusOnSix ? 'bg-[#0066FF]' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white shadow transition-transform duration-150 ${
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
                  className="w-full min-h-[52px] py-3 px-6 rounded-2xl bg-[#0066FF] hover:bg-[#0052CC] text-white font-extrabold text-base tracking-tight shadow-[0_4px_0_#0044AA] active:translate-y-0.5 active:shadow-[0_2px_0_#0044AA] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]"
                >
                  Play Now
                </button>
              </div>
            )}
          </div>

          {/* Right Live Board Showcase */}
          <div className="lg:col-span-7 flex items-center justify-center">
            <div className="w-full max-w-[520px] lg:max-w-[560px]">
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

      {/* Poki-Style Bottom Game Utility Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white border border-[#D7E3F4] px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="font-bold text-slate-900">Snakes &amp; Ladders</span>
          <span aria-hidden="true">·</span>
          <span>{activePreset.name}</span>
          <span aria-hidden="true">·</span>
          <span>Space Roll · M Sound</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              onToggleMute();
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F1F6FC] hover:bg-[#E4EEF9] text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{isMuted ? 'Muted' : 'Sound'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onOpenHistory();
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F1F6FC] hover:bg-[#E4EEF9] text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <History className="w-4 h-4" />
            <span>{authUser ? 'History' : 'Save Wins'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onBackToPortal();
            }}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-bold cursor-pointer"
          >
            All Games
          </button>
        </div>
      </div>
    </div>
  );
};
