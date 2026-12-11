import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  ArrowLeft,
  Clock,
  Pause,
  Volume2,
  VolumeX,
  ArrowUpRight,
  ArrowDownRight,
  Shield,
  History,
} from 'lucide-react';
import { DiceWidget } from './components/DiceWidget';
import { GameBoard } from './components/GameBoard';
import {
  FateChoiceModal,
  MatchHistoryModal,
  PauseModal,
  VictoryModal,
} from './components/Modals';
import { PortalHome } from './components/PortalHome';
import { RpsGame } from './components/RpsGame';
import { SosGame } from './components/SosGame';
import { TitleScreen } from './components/TitleScreen';
import { TokenIcon } from './components/TokenIcon';
import { XoxGame } from './components/XoxGame';
import {
  BOARD_PRESETS,
  buildSnakeCurve,
  DEFAULT_PLAYER_NAMES,
  EMOTE_LABELS,
  getTileCoords,
  PLAYER_PALETTES,
  SPECIAL_TILES,
} from './data/boards';
import { auth, signInWithGoogle, signOutUser } from './firebase';
import {
  commitOnlineTurn,
  createOnlineRoom,
  getOrCreateGuestPlayerId,
  joinOnlineRoom,
  leaveOnlineRoom,
  loadUserMatchHistory,
  rematchOnlineRoom,
  saveUserMatchHistory,
  sendOnlineEmote,
  skipInactiveOnlineTurn,
  startOnlineMatch,
  subscribeToRoom,
} from './services/multiplayer';
import {
  BoardCallout,
  BoardLink,
  EmoteType,
  FateChoicePrompt,
  GameSettings,
  GameState,
  MatchHistoryRecord,
  MoveEvent,
  OnlineRoomDoc,
  OnlineRoomPlayerDoc,
  PlayerConfig,
  PlayerState,
  PlayMode,
  PortalView,
} from './types/game';
import { soundEngine } from './utils/sound';
import { ArcadeStreakSummary, recordArcadeOutcome } from './utils/streaks';

function createDefaultPlayers(): PlayerConfig[] {
  return PLAYER_PALETTES.map((palette, idx) => ({
    id: `p-${idx + 1}`,
    name: DEFAULT_PLAYER_NAMES[idx],
    isBot: idx > 0,
    palette,
  }));
}

function buildInitialPlayers(settings: GameSettings): PlayerState[] {
  return settings.players.slice(0, settings.playerCount).map((config) => ({
    config,
    position: 1,
    hasShield: false,
    stats: {
      rolls: 0,
      laddersClimbed: 0,
      snakesBitten: 0,
      sixesRolled: 0,
    },
  }));
}

function mapOnlinePlayers(onlinePlayers: OnlineRoomPlayerDoc[]): PlayerState[] {
  return onlinePlayers.map((op) => {
    const palette =
      PLAYER_PALETTES.find((p) => p.id === op.paletteId) || PLAYER_PALETTES[0];
    return {
      config: {
        id: op.playerId,
        name: op.displayName,
        isBot: false,
        palette,
      },
      position: op.position,
      hasShield: op.hasShield,
      stats: {
        rolls: op.rolls,
        laddersClimbed: op.laddersClimbed,
        snakesBitten: op.snakesBitten,
        sixesRolled: op.sixesRolled,
      },
      lastEmote: (op.lastEmote as EmoteType | '') || '',
      lastEmoteAt: op.lastEmoteAt || 0,
    };
  });
}

export default function App() {
  const [portalView, setPortalView] = useState<PortalView>('home');
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [playMode, setPlayMode] = useState<PlayMode>('local');
  const [settings, setSettings] = useState<GameSettings>(() => ({
    boardPreset: 'classic',
    finishRule: 'exact',
    bonusOnSix: true,
    specialTiles: true,
    playerCount: 2,
    players: createDefaultPlayers(),
  }));

  const [players, setPlayers] = useState<PlayerState[]>(() => buildInitialPlayers(settings));
  const [activeIndex, setActiveIndex] = useState(0);
  const [turnCount, setTurnCount] = useState(1);
  const [diceValue, setDiceValue] = useState(6);
  const [isRolling, setIsRolling] = useState(false);
  const [isAnimatingMove, setIsAnimatingMove] = useState(false);
  const [hoppingPlayerId, setHoppingPlayerId] = useState<string | null>(null);
  const [activeLinkId, setActiveLinkId] = useState<string | null>(null);
  const [overrideCoords, setOverrideCoords] = useState<
    Record<string, { xPct: number; yPct: number }>
  >({});
  const [callout, setCallout] = useState<BoardCallout | null>(null);
  const [boardShake, setBoardShake] = useState(false);
  const [fatePrompt, setFatePrompt] = useState<FateChoicePrompt | null>(null);
  const [moveLog, setMoveLog] = useState<MoveEvent[]>([]);
  const [statusMessage, setStatusMessage] = useState('Roll the dice to begin.');
  const [winner, setWinner] = useState<PlayerState | null>(null);
  const [isMuted, setIsMuted] = useState(() => soundEngine.isMuted());

  // Guest-capable Online Multiplayer State (NO login required!)
  const [guestPlayerId] = useState(() => getOrCreateGuestPlayerId());
  const [onlineName, setOnlineName] = useState('Guest Player');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [xoxInitialCode, setXoxInitialCode] = useState('');
  const [sosInitialCode, setSosInitialCode] = useState('');
  const [rpsInitialCode, setRpsInitialCode] = useState('');
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomDoc | null>(null);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlineRoomPlayerDoc[]>([]);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineTurnSecondsLeft, setOnlineTurnSecondsLeft] = useState(30);

  // Optional Google Auth strictly for saving & viewing Match History
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyRecords, setHistoryRecords] = useState<MatchHistoryRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historySaved, setHistorySaved] = useState(false);
  const [snakesStreakInfo, setSnakesStreakInfo] = useState<ArcadeStreakSummary | null>(null);

  const localPlayerId = guestPlayerId;

  const matchEpochRef = useRef(0);
  const gameStateRef = useRef<GameState>(gameState);
  gameStateRef.current = gameState;
  const portalViewRef = useRef<PortalView>(portalView);
  portalViewRef.current = portalView;
  const fateResolveRef = useRef<((choice: 'boost' | 'shield' | 'bonus') => void) | null>(null);
  const lastRemoteActionRef = useRef<string>('');
  const localCommittedActionRef = useRef<string>('');
  const savedMatchKeyRef = useRef<string>('');
  const snakesStreakKeyRef = useRef<string>('');
  const turnInFlightRef = useRef(false);
  const onlineRoomRef = useRef<OnlineRoomDoc | null>(null);
  onlineRoomRef.current = onlineRoom;
  const onlinePlayersRef = useRef<OnlineRoomPlayerDoc[]>([]);
  onlinePlayersRef.current = onlinePlayers;
  const skippedTurnKeyRef = useRef<string>('');

  // Parse ?game=xox&room=CODE or ?room=CODE invite query param on mount
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const gameParam = params.get('game');
      const roomParam = params.get('room');
      const cleaned = roomParam
        ? roomParam.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
        : '';

      if (gameParam === 'xox') {
        setPortalView('xox');
        if (cleaned.length === 6) setXoxInitialCode(cleaned);
      } else if (gameParam === 'sos') {
        setPortalView('sos');
        if (cleaned.length === 6) setSosInitialCode(cleaned);
      } else if (gameParam === 'rps') {
        setPortalView('rps');
        if (cleaned.length === 6) setRpsInitialCode(cleaned);
      } else if (cleaned.length === 6) {
        setPortalView('snakes');
        setPlayMode('online');
        setJoinCodeInput(cleaned);
      } else if (gameParam === 'snakes') {
        setPortalView('snakes');
      }
    } catch {
      // ignore URL parsing errors
    }
  }, []);

  // Optional Google Auth listener (used only for Match History)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      if (user?.displayName) {
        setOnlineName((prev) =>
          prev === 'Guest Player' ? user.displayName || prev : prev
        );
      }
    });
    return unsub;
  }, []);

  const refreshMatchHistory = useCallback(async (user: User) => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const list = await loadUserMatchHistory(user);
      setHistoryRecords(list);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Unable to load history.');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (showHistoryModal && authUser) {
      refreshMatchHistory(authUser);
    }
  }, [showHistoryModal, authUser, refreshMatchHistory]);

  // Live Firestore Snakes & Ladders room subscription (works without login!)
  useEffect(() => {
    if (!activeRoomCode) {
      return;
    }

    const unsub = subscribeToRoom(
      activeRoomCode,
      (room) => {
        setOnlineRoom(room);
        if (!room) {
          setOnlineError('Room no longer exists.');
          setActiveRoomCode(null);
          return;
        }
        setTurnCount(room.turnCount);
        setDiceValue(room.lastRoll);
        setStatusMessage(room.lastMoveSummary);

        if (
          room.status === 'playing' &&
          (gameStateRef.current === 'TITLE_MENU' || gameStateRef.current === 'GAME_OVER')
        ) {
          lastRemoteActionRef.current = room.lastActionId;
          savedMatchKeyRef.current = '';
          snakesStreakKeyRef.current = '';
          skippedTurnKeyRef.current = '';
          turnInFlightRef.current = false;
          setIsRolling(false);
          setIsAnimatingMove(false);
          setMoveLog([]);
          setWinner(null);
          setSnakesStreakInfo(null);
          setHistorySaved(false);
          setPortalView('snakes');
          setGameState('PLAYING');
        }

        if (
          room.lastActionId &&
          room.lastActionId !== 'init' &&
          room.lastActionId !== lastRemoteActionRef.current
        ) {
          const wasLocal = room.lastActionId === localCommittedActionRef.current;
          lastRemoteActionRef.current = room.lastActionId;
          if (!wasLocal) {
            soundEngine.playDiceLand();
            if (room.lastMoveSummary.toLowerCase().includes('ladder')) {
              soundEngine.playLadderClimb();
            } else if (room.lastMoveSummary.toLowerCase().includes('serpent')) {
              soundEngine.playSnakeSlide();
            }
          }
        }
      },
      (roomPlayers) => {
        setOnlinePlayers(roomPlayers);
      },
      (err) => {
        setOnlineError(err.message);
      }
    );

    return unsub;
  }, [activeRoomCode]);

  // Notify Firestore if player closes tab/browser mid-match so opponents don't wait infinitely
  useEffect(() => {
    const onPageHide = () => {
      const room = onlineRoomRef.current;
      if (room && room.status !== 'finished') {
        void leaveOnlineRoom({
          room,
          players: onlinePlayersRef.current,
          playerId: localPlayerId,
        });
      }
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [localPlayerId]);

  const isOnlinePlaying = playMode === 'online' && Boolean(onlineRoom);

  // 30s online turn timer so AFK/disconnected players never stall the match
  useEffect(() => {
    if (
      !isOnlinePlaying ||
      !onlineRoom ||
      onlineRoom.status !== 'playing' ||
      gameState !== 'PLAYING'
    ) {
      setOnlineTurnSecondsLeft(30);
      return;
    }

    const elapsedSec = onlineRoom.updatedAtMs
      ? Math.max(0, Math.min(28, Math.floor((Date.now() - onlineRoom.updatedAtMs) / 1000)))
      : 0;
    const deadlineMs = Date.now() + (30 - elapsedSec) * 1000;
    setOnlineTurnSecondsLeft(Math.max(0, 30 - elapsedSec));

    const timer = window.setInterval(() => {
      setOnlineTurnSecondsLeft(Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000)));
    }, 500);

    return () => window.clearInterval(timer);
  }, [
    gameState,
    isOnlinePlaying,
    onlineRoom?.code,
    onlineRoom?.status,
    onlineRoom?.turnCount,
    onlineRoom?.activePlayerId,
  ]);

  useEffect(() => {
    if (
      !isOnlinePlaying ||
      !onlineRoom ||
      onlineRoom.status !== 'playing' ||
      onlineTurnSecondsLeft > 0 ||
      isRolling ||
      isAnimatingMove ||
      onlineRoom.playerIds.length < 2
    ) {
      return;
    }

    const turnKey = `${onlineRoom.code}-${onlineRoom.turnCount}-${onlineRoom.activePlayerId}`;
    if (skippedTurnKeyRef.current === turnKey) return;

    const activeIdxInRoom = Math.max(0, onlineRoom.playerIds.indexOf(onlineRoom.activePlayerId));
    const designatedSkipperId =
      onlineRoom.playerIds[(activeIdxInRoom + 1) % onlineRoom.playerIds.length];
    const shouldAutoSkip =
      onlineRoom.activePlayerId === localPlayerId || designatedSkipperId === localPlayerId;
    if (!shouldAutoSkip) return;

    const grace = window.setTimeout(() => {
      const latest = onlineRoomRef.current;
      if (
        latest &&
        latest.status === 'playing' &&
        latest.turnCount === onlineRoom.turnCount &&
        latest.activePlayerId === onlineRoom.activePlayerId
      ) {
        skippedTurnKeyRef.current = turnKey;
        void skipInactiveOnlineTurn({
          room: latest,
          players: onlinePlayersRef.current,
        }).catch(() => {
          skippedTurnKeyRef.current = '';
        });
      }
    }, 1500);

    return () => window.clearTimeout(grace);
  }, [isAnimatingMove, isOnlinePlaying, isRolling, localPlayerId, onlineRoom, onlineTurnSecondsLeft]);

  const effectivePresetKey =
    isOnlinePlaying && onlineRoom ? onlineRoom.boardPreset : settings.boardPreset;
  const effectiveFinishRule =
    isOnlinePlaying && onlineRoom ? onlineRoom.finishRule : settings.finishRule;
  const effectiveBonusOnSix =
    isOnlinePlaying && onlineRoom ? onlineRoom.bonusOnSix : settings.bonusOnSix;
  const effectiveSpecialTiles =
    isOnlinePlaying && onlineRoom ? onlineRoom.specialTiles : settings.specialTiles;

  const activePreset = BOARD_PRESETS[effectivePresetKey];
  const linksByStart = useMemo(() => {
    const map = new Map<number, BoardLink>();
    activePreset.links.forEach((l) => map.set(l.from, l));
    return map;
  }, [activePreset]);

  const displayPlayers: PlayerState[] = useMemo(() => {
    if (isOnlinePlaying && onlinePlayers.length > 0 && !isAnimatingMove) {
      return mapOnlinePlayers(onlinePlayers);
    }
    return players;
  }, [isOnlinePlaying, onlinePlayers, isAnimatingMove, players]);

  const effectiveActiveIndex = useMemo(() => {
    if (isOnlinePlaying && onlineRoom) {
      const idx = displayPlayers.findIndex(
        (p) => p.config.id === onlineRoom.activePlayerId
      );
      return idx >= 0 ? idx : 0;
    }
    return activeIndex;
  }, [isOnlinePlaying, onlineRoom, displayPlayers, activeIndex]);

  const activePlayer = displayPlayers[effectiveActiveIndex] || displayPlayers[0];

  const saveCurrentMatchForUser = useCallback(
    async (user: User, winPlayer: PlayerState, allPlayers: PlayerState[]) => {
      const key = `${winPlayer.config.id}-${turnCount}-${onlineRoom?.code || 'local'}`;
      if (savedMatchKeyRef.current === key) return;
      savedMatchKeyRef.current = key;

      const myOnlinePlayer = isOnlinePlaying
        ? allPlayers.find((p) => p.config.id === localPlayerId) || allPlayers[0]
        : allPlayers[0];

      const outcome: 'win' | 'loss' =
        winPlayer.config.id === myOnlinePlayer.config.id ? 'win' : 'loss';

      try {
        await saveUserMatchHistory(user, {
          mode: isOnlinePlaying ? 'online' : 'local',
          boardPreset: effectivePresetKey,
          outcome,
          winnerName: winPlayer.config.name,
          finalPosition: myOnlinePlayer.position,
          rolls: myOnlinePlayer.stats.rolls,
          laddersClimbed: myOnlinePlayer.stats.laddersClimbed,
          snakesBitten: myOnlinePlayer.stats.snakesBitten,
          playerCount: allPlayers.length,
          roomCode: isOnlinePlaying && onlineRoom ? onlineRoom.code : '',
        });
        setHistorySaved(true);
      } catch {
        // non-fatal
      }
    },
    [effectivePresetKey, isOnlinePlaying, localPlayerId, onlineRoom, turnCount]
  );

  const recordSnakesStreak = useCallback(
    (winPlayer: PlayerState, onlineMode: boolean, roomCode: string, turn: number) => {
      const key = `${winPlayer.config.id}-${turn}-${roomCode || 'local'}`;
      if (snakesStreakKeyRef.current === key) return;
      snakesStreakKeyRef.current = key;
      const didWin = onlineMode
        ? winPlayer.config.id === localPlayerId
        : !winPlayer.config.isBot;
      if (didWin) {
        soundEngine.playVictory();
      } else {
        soundEngine.playDefeat();
      }
      setSnakesStreakInfo(recordArcadeOutcome('snakes', didWin ? 'win' : 'loss'));
    },
    [localPlayerId]
  );

  useEffect(() => {
    if (playMode !== 'online' || !onlineRoom || onlineRoom.status !== 'finished') {
      return;
    }
    if (onlineRoom.winnerName === 'Room Closed') {
      setActiveRoomCode(null);
      setOnlineRoom(null);
      setOnlinePlayers([]);
      setOnlineError('Host closed the room.');
      setGameState('TITLE_MENU');
      return;
    }
    const mapped = mapOnlinePlayers(onlinePlayers);
    const winPlayer =
      mapped.find((p) => p.config.id === onlineRoom.winnerId) || mapped[0] || null;
    if (winPlayer && gameStateRef.current !== 'GAME_OVER') {
      recordSnakesStreak(winPlayer, true, onlineRoom.code, onlineRoom.turnCount);
      setWinner(winPlayer);
      setGameState('GAME_OVER');
      if (authUser) {
        saveCurrentMatchForUser(authUser, winPlayer, mapped);
      }
    }
  }, [authUser, onlinePlayers, onlineRoom, playMode, recordSnakesStreak, saveCurrentMatchForUser]);

  const showCallout = useCallback((tile: number, text: string, tone: BoardCallout['tone']) => {
    const id = `${Date.now()}-${Math.random()}`;
    setCallout({ id, tile, text, tone });
    window.setTimeout(() => {
      setCallout((prev) => (prev?.id === id ? null : prev));
    }, 1450);
  }, []);

  const triggerShake = useCallback(() => {
    setBoardShake(true);
    window.setTimeout(() => setBoardShake(false), 280);
  }, []);

  const toggleMute = useCallback(() => {
    soundEngine.unlock();
    setIsMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      if (!next) soundEngine.playUiClick();
      return next;
    });
  }, []);

  const waitMs = useCallback((ms: number, epoch: number): Promise<boolean> => {
    return new Promise((resolve) => {
      let elapsed = 0;
      const step = 40;
      const tick = () => {
        if (matchEpochRef.current !== epoch) {
          resolve(false);
          return;
        }
        if (gameStateRef.current === 'PAUSED') {
          window.setTimeout(tick, step);
          return;
        }
        elapsed += step;
        if (elapsed >= ms) {
          resolve(true);
        } else {
          window.setTimeout(tick, step);
        }
      };
      window.setTimeout(tick, step);
    });
  }, []);

  const animateAlongLink = useCallback(
    (playerId: string, link: BoardLink, durationMs: number, epoch: number): Promise<boolean> => {
      return new Promise((resolve) => {
        const startTime = performance.now();
        const snakeCurve =
          link.type === 'snake'
            ? buildSnakeCurve(link.from, link.to, link.curveSign || 1)
            : null;
        const startCoords = getTileCoords(link.from);
        const endCoords = getTileCoords(link.to);

        const frame = (now: number) => {
          if (matchEpochRef.current !== epoch) {
            resolve(false);
            return;
          }
          const rawT = Math.min(1, (now - startTime) / durationMs);
          const t =
            rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

          if (snakeCurve) {
            const pt = snakeCurve.samplePoint(t);
            setOverrideCoords({
              [playerId]: { xPct: pt.x / 10, yPct: pt.y / 10 },
            });
          } else {
            setOverrideCoords({
              [playerId]: {
                xPct: startCoords.xPct + (endCoords.xPct - startCoords.xPct) * t,
                yPct: startCoords.yPct + (endCoords.yPct - startCoords.yPct) * t,
              },
            });
          }

          if (rawT < 1) {
            requestAnimationFrame(frame);
          } else {
            setOverrideCoords({});
            resolve(true);
          }
        };

        requestAnimationFrame(frame);
      });
    },
    []
  );

  const askFateChoice = useCallback(
    (prompt: FateChoicePrompt): Promise<'boost' | 'shield' | 'bonus'> => {
      return new Promise((resolve) => {
        fateResolveRef.current = resolve;
        setFatePrompt(prompt);
      });
    },
    []
  );

  const handleResolveFate = useCallback((choice: 'boost' | 'shield' | 'bonus') => {
    soundEngine.playUiClick();
    setFatePrompt(null);
    if (fateResolveRef.current) {
      const fn = fateResolveRef.current;
      fateResolveRef.current = null;
      fn(choice);
    }
  }, []);

  const startNewLocalMatch = useCallback(
    (customSettings?: GameSettings) => {
      soundEngine.unlock();
      const s = customSettings || settings;
      matchEpochRef.current += 1;
      turnInFlightRef.current = false;
      fateResolveRef.current = null;
      savedMatchKeyRef.current = '';
      snakesStreakKeyRef.current = '';
      setHistorySaved(false);
      setSnakesStreakInfo(null);
      setFatePrompt(null);
      setPlayMode('local');
      setActiveRoomCode(null);
      setOnlineRoom(null);
      setOnlinePlayers([]);
      const freshPlayers = buildInitialPlayers(s);
      setPlayers(freshPlayers);
      setActiveIndex(0);
      setTurnCount(1);
      setDiceValue(6);
      setIsRolling(false);
      setIsAnimatingMove(false);
      setHoppingPlayerId(null);
      setActiveLinkId(null);
      setOverrideCoords({});
      setCallout(null);
      setMoveLog([]);
      setWinner(null);
      setStatusMessage(`${freshPlayers[0].config.name}'s turn — Roll the dice.`);
      setPortalView('snakes');
      setGameState('PLAYING');
      soundEngine.playUiClick();
    },
    [settings]
  );

  const handleQuitToTitle = useCallback(() => {
    matchEpochRef.current += 1;
    turnInFlightRef.current = false;
    fateResolveRef.current = null;
    savedMatchKeyRef.current = '';
    snakesStreakKeyRef.current = '';
    setHistorySaved(false);
    setSnakesStreakInfo(null);
    setFatePrompt(null);
    setIsRolling(false);
    setIsAnimatingMove(false);
    setHoppingPlayerId(null);
    setActiveLinkId(null);
    setOverrideCoords({});
    setCallout(null);
    setWinner(null);
    if (playMode === 'online') {
      const room = onlineRoomRef.current;
      if (room && room.status !== 'finished') {
        void leaveOnlineRoom({
          room,
          players: onlinePlayersRef.current,
          playerId: localPlayerId,
        });
      }
      setActiveRoomCode(null);
      setOnlineRoom(null);
      setOnlinePlayers([]);
    }
    setGameState('TITLE_MENU');
    soundEngine.playUiClick();
  }, [localPlayerId, playMode]);

  const navigatePortal = useCallback(
    (view: PortalView, roomCode?: string) => {
      soundEngine.unlock();
      soundEngine.playUiClick();
      if (view === 'home') {
        if (
          gameStateRef.current !== 'TITLE_MENU' ||
          (onlineRoomRef.current && onlineRoomRef.current.status !== 'finished')
        ) {
          handleQuitToTitle();
        }
        setPortalView('home');
        return;
      }
      if (view === 'xox' || view === 'sos' || view === 'rps') {
        if (
          portalViewRef.current === 'snakes' &&
          (gameStateRef.current !== 'TITLE_MENU' ||
            (onlineRoomRef.current && onlineRoomRef.current.status !== 'finished'))
        ) {
          handleQuitToTitle();
        }
        if (roomCode) {
          if (view === 'xox') setXoxInitialCode(roomCode);
          if (view === 'sos') setSosInitialCode(roomCode);
          if (view === 'rps') setRpsInitialCode(roomCode);
        }
        setPortalView(view);
        return;
      }
      if (roomCode) {
        setPlayMode('online');
        setJoinCodeInput(roomCode);
      }
      setPortalView('snakes');
    },
    [handleQuitToTitle]
  );

  const handleGoogleSignIn = async (): Promise<User | null> => {
    setHistoryError(null);
    try {
      const user = await signInWithGoogle();
      return user;
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Google Sign-In failed.');
      return null;
    }
  };

  const handleGoogleSignInAndSave = async () => {
    const user = await handleGoogleSignIn();
    if (user && winner) {
      await saveCurrentMatchForUser(user, winner, displayPlayers);
    }
  };

  const handleSignOut = async () => {
    setHistoryRecords([]);
    setHistoryError(null);
    await signOutUser();
  };

  const handleCreateOnlineRoom = async () => {
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const code = await createOnlineRoom(localPlayerId, settings, onlineName);
      setActiveRoomCode(code);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to create room.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleJoinOnlineRoom = async () => {
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const code = await joinOnlineRoom(localPlayerId, joinCodeInput, onlineName);
      setActiveRoomCode(code);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to join room.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleStartOnlineMatch = async () => {
    if (!onlineRoom || onlinePlayers.length < 2) return;
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const first = onlinePlayers[0];
      await startOnlineMatch(onlineRoom.code, first.playerId, first.displayName);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to start match.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleLeaveOnlineRoom = () => {
    if (onlineRoom && onlineRoom.status !== 'finished') {
      void leaveOnlineRoom({
        room: onlineRoom,
        players: onlinePlayers,
        playerId: localPlayerId,
      });
    }
    setActiveRoomCode(null);
    setOnlineRoom(null);
    setOnlinePlayers([]);
    setOnlineError(null);
    soundEngine.playUiClick();
  };

  const handleRematchOnlineSnakes = async () => {
    if (!onlineRoom || onlineRoom.playerIds.length < 2) {
      handleQuitToTitle();
      return;
    }
    soundEngine.unlock();
    soundEngine.playUiClick();
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      await rematchOnlineRoom({ room: onlineRoom, players: onlinePlayers });
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to start rematch.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleSendEmote = async (emote: EmoteType) => {
    soundEngine.unlock();
    soundEngine.playEmotePop();
    const targetPlayerId = isOnlinePlaying ? localPlayerId : activePlayer?.config.id;
    if (!targetPlayerId) return;

    if (isOnlinePlaying && onlineRoom) {
      await sendOnlineEmote(onlineRoom.code, localPlayerId, emote);
    } else {
      setPlayers((prev) =>
        prev.map((p) =>
          p.config.id === targetPlayerId
            ? { ...p, lastEmote: emote, lastEmoteAt: Date.now() }
            : p
        )
      );
    }
  };

  const executeTurn = useCallback(async () => {
    if (
      turnInFlightRef.current ||
      portalViewRef.current !== 'snakes' ||
      gameStateRef.current !== 'PLAYING' ||
      isRolling ||
      isAnimatingMove ||
      winner ||
      fatePrompt
    ) {
      return;
    }

    const currentList = isOnlinePlaying ? mapOnlinePlayers(onlinePlayers) : players;
    const activeTurnList =
      isOnlinePlaying && onlineRoom
        ? currentList.filter((p) => onlineRoom.playerIds.includes(p.config.id))
        : currentList;
    const currentIdx =
      isOnlinePlaying && onlineRoom
        ? Math.max(0, activeTurnList.findIndex((p) => p.config.id === onlineRoom.activePlayerId))
        : activeIndex;
    const currentPlayer = activeTurnList[currentIdx];
    if (!currentPlayer) return;

    if (isOnlinePlaying && localPlayerId !== currentPlayer.config.id) {
      return;
    }

    turnInFlightRef.current = true;
    try {
      if (isOnlinePlaying) {
        setPlayers(currentList);
      }

      const epoch = matchEpochRef.current;
      setIsRolling(true);
      setStatusMessage(`${currentPlayer.config.name} is rolling...`);

    for (let i = 0; i < 6; i++) {
      setDiceValue(Math.floor(Math.random() * 6) + 1);
      soundEngine.playDiceTick();
      const ok = await waitMs(60, epoch);
      if (!ok) return;
    }

    const rolled = Math.floor(Math.random() * 6) + 1;
    setDiceValue(rolled);
    setIsRolling(false);
    soundEngine.playDiceLand();

    setIsAnimatingMove(true);
    const startPos = currentPlayer.position;

    const stepPath: number[] = [];
    let stayPut = false;
    let bounced = false;

    if (startPos + rolled <= 100) {
      for (let sq = startPos + 1; sq <= startPos + rolled; sq++) {
        stepPath.push(sq);
      }
    } else if (effectiveFinishRule === 'any') {
      for (let sq = startPos + 1; sq <= 100; sq++) {
        stepPath.push(sq);
      }
    } else if (effectiveFinishRule === 'bounce') {
      bounced = true;
      for (let sq = startPos + 1; sq <= 100; sq++) {
        stepPath.push(sq);
      }
      const overshoot = startPos + rolled - 100;
      for (let sq = 99; sq >= 100 - overshoot; sq--) {
        stepPath.push(sq);
      }
    } else {
      stayPut = true;
    }

    let currentPos = stayPut ? startPos : stepPath[stepPath.length - 1];
    let hasShield = currentPlayer.hasShield;
    let extraBonusTurn = false;
    let specialOutcome = '';

    if (stayPut) {
      setStatusMessage(
        `${currentPlayer.config.name} rolled ${rolled} — needs ${100 - startPos} to land on 100.`
      );
      const ok = await waitMs(480, epoch);
      if (!ok) return;
    } else {
      setStatusMessage(
        `${currentPlayer.config.name} rolled ${rolled}${bounced ? ' and bounced back!' : '!'}`
      );
      for (let i = 0; i < stepPath.length; i++) {
        const nextSq = stepPath[i];
        setHoppingPlayerId(currentPlayer.config.id);
        soundEngine.playHop(i);
        setPlayers((prev) =>
          prev.map((p) =>
            p.config.id === currentPlayer.config.id ? { ...p, position: nextSq } : p
          )
        );
        const ok = await waitMs(185, epoch);
        if (!ok) return;
      }
      setHoppingPlayerId(null);
    }

    if (effectiveSpecialTiles && !stayPut && currentPos < 100) {
      const tileEffect = SPECIAL_TILES[currentPos];
      if (tileEffect === 'gust') {
        const targetSq = Math.min(100, currentPos + 3);
        specialOutcome = `Wind Gust (+${targetSq - currentPos})`;
        soundEngine.playWindBoost();
        showCallout(currentPos, `+${targetSq - currentPos} Wind Gust!`, 'gust');
        setStatusMessage(`${currentPlayer.config.name} caught a Wind Gust forward!`);
        const pauseOk = await waitMs(220, epoch);
        if (!pauseOk) return;
        for (let sq = currentPos + 1; sq <= targetSq; sq++) {
          setHoppingPlayerId(currentPlayer.config.id);
          soundEngine.playHop(sq - currentPos);
          setPlayers((prev) =>
            prev.map((p) =>
              p.config.id === currentPlayer.config.id ? { ...p, position: sq } : p
            )
          );
          const stepOk = await waitMs(160, epoch);
          if (!stepOk) return;
        }
        setHoppingPlayerId(null);
        currentPos = targetSq;
      } else if (tileEffect === 'shield') {
        hasShield = true;
        specialOutcome = 'Shield Equipped';
        soundEngine.playShieldPickup();
        showCallout(currentPos, 'Serpent Shield!', 'shield');
        setStatusMessage(`${currentPlayer.config.name} equipped a Serpent Shield!`);
        setPlayers((prev) =>
          prev.map((p) =>
            p.config.id === currentPlayer.config.id ? { ...p, hasShield: true } : p
          )
        );
        const pauseOk = await waitMs(350, epoch);
        if (!pauseOk) return;
      } else if (tileEffect === 'fate') {
        let choice: 'boost' | 'shield' | 'bonus';
        if (currentPlayer.config.isBot) {
          choice = hasShield ? 'boost' : 'shield';
        } else {
          choice = await askFateChoice({
            playerId: currentPlayer.config.id,
            playerName: currentPlayer.config.name,
            tile: currentPos,
            alreadyShielded: hasShield,
          });
          if (matchEpochRef.current !== epoch) return;
        }

        if (choice === 'boost') {
          const targetSq = Math.min(100, currentPos + 3);
          specialOutcome = `Fate Wind (+${targetSq - currentPos})`;
          soundEngine.playWindBoost();
          showCallout(currentPos, `+${targetSq - currentPos} Fate Leap!`, 'fate');
          for (let sq = currentPos + 1; sq <= targetSq; sq++) {
            setHoppingPlayerId(currentPlayer.config.id);
            soundEngine.playHop(sq - currentPos);
            setPlayers((prev) =>
              prev.map((p) =>
                p.config.id === currentPlayer.config.id ? { ...p, position: sq } : p
              )
            );
            const stepOk = await waitMs(160, epoch);
            if (!stepOk) return;
          }
          setHoppingPlayerId(null);
          currentPos = targetSq;
        } else if (choice === 'shield') {
          hasShield = true;
          specialOutcome = 'Fate Shield';
          soundEngine.playShieldPickup();
          showCallout(currentPos, 'Shield Gained!', 'shield');
          setPlayers((prev) =>
            prev.map((p) =>
              p.config.id === currentPlayer.config.id ? { ...p, hasShield: true } : p
            )
          );
          const pauseOk = await waitMs(320, epoch);
          if (!pauseOk) return;
        } else {
          extraBonusTurn = true;
          specialOutcome = 'Fate Bonus Roll';
          soundEngine.playSixBonus();
          showCallout(currentPos, 'Bonus Roll!', 'fate');
          const pauseOk = await waitMs(320, epoch);
          if (!pauseOk) return;
        }
      }
    }

    const triggeredLink = !stayPut ? linksByStart.get(currentPos) || null : null;
    let finalPos = currentPos;
    let climbedLadder = false;
    let bittenBySnake = false;

    if (triggeredLink) {
      if (triggeredLink.type === 'snake' && hasShield) {
        hasShield = false;
        specialOutcome = 'Shield Blocked Bite!';
        soundEngine.playShieldBlock();
        showCallout(currentPos, 'Shield Blocked!', 'shield');
        setStatusMessage(
          `${currentPlayer.config.name}'s Serpent Shield blocked the bite on Square ${currentPos}!`
        );
        setPlayers((prev) =>
          prev.map((p) =>
            p.config.id === currentPlayer.config.id ? { ...p, hasShield: false } : p
          )
        );
        const pauseOk = await waitMs(480, epoch);
        if (!pauseOk) return;
      } else {
        finalPos = triggeredLink.to;
        setActiveLinkId(triggeredLink.id);
        const delta = triggeredLink.to - triggeredLink.from;

        if (triggeredLink.type === 'ladder') {
          climbedLadder = true;
          setStatusMessage(
            `${currentPlayer.config.name} climbs ladder ${triggeredLink.from} → ${triggeredLink.to}!`
          );
          showCallout(triggeredLink.to, `+${delta} Climb!`, 'ladder');
        } else {
          bittenBySnake = true;
          triggerShake();
          setStatusMessage(
            `${currentPlayer.config.name} slides down serpent ${triggeredLink.from} → ${triggeredLink.to}!`
          );
          showCallout(triggeredLink.to, `${delta} Bite!`, 'snake');
        }

        const pauseOk = await waitMs(220, epoch);
        if (!pauseOk) return;

        if (triggeredLink.type === 'ladder') {
          soundEngine.playLadderClimb();
        } else {
          soundEngine.playSnakeSlide();
        }

        const slideOk = await animateAlongLink(
          currentPlayer.config.id,
          triggeredLink,
          triggeredLink.type === 'ladder' ? 620 : 720,
          epoch
        );
        if (!slideOk) return;

        setPlayers((prev) =>
          prev.map((p) =>
            p.config.id === currentPlayer.config.id ? { ...p, position: finalPos } : p
          )
        );
        setActiveLinkId(null);
        const settleOk = await waitMs(180, epoch);
        if (!settleOk) return;
      }
    }

    const wonMatch = finalPos === 100;
    const bonusTurn = !wonMatch && (extraBonusTurn || (effectiveBonusOnSix && rolled === 6));

    const nextStats = {
      rolls: currentPlayer.stats.rolls + 1,
      laddersClimbed: currentPlayer.stats.laddersClimbed + (climbedLadder ? 1 : 0),
      snakesBitten: currentPlayer.stats.snakesBitten + (bittenBySnake ? 1 : 0),
      sixesRolled: currentPlayer.stats.sixesRolled + (rolled === 6 ? 1 : 0),
    };

    const updatedPlayerObj: PlayerState = {
      ...currentPlayer,
      position: finalPos,
      hasShield,
      stats: nextStats,
    };

    const updatedAllPlayers = currentList.map((p) =>
      p.config.id === currentPlayer.config.id ? updatedPlayerObj : p
    );
    setPlayers(updatedAllPlayers);

    const summaryText = wonMatch
      ? `${currentPlayer.config.name} rolled ${rolled} and reached Square 100!`
      : climbedLadder
        ? `${currentPlayer.config.name} rolled ${rolled} and climbed ladder to ${finalPos}!`
        : bittenBySnake
          ? `${currentPlayer.config.name} rolled ${rolled} and slid down serpent to ${finalPos}.`
          : specialOutcome
            ? `${currentPlayer.config.name} rolled ${rolled} · ${specialOutcome} (Sq ${finalPos})`
            : bonusTurn
              ? `${currentPlayer.config.name} rolled ${rolled} — Bonus turn!`
              : `${currentPlayer.config.name} rolled ${rolled} → Square ${finalPos}.`;

    const event: MoveEvent = {
      id: `${Date.now()}-${Math.random()}`,
      playerId: currentPlayer.config.id,
      playerName: currentPlayer.config.name,
      playerColor: currentPlayer.config.palette.fill,
      roll: rolled,
      fromPos: startPos,
      landedPos: currentPos,
      toPos: finalPos,
      linkType: climbedLadder ? 'ladder' : bittenBySnake ? 'snake' : null,
      bounced,
      stayPut,
      bonusTurn,
      specialOutcome,
    };
    setMoveLog((prev) => [event, ...prev].slice(0, 6));

    if (isOnlinePlaying && onlineRoom) {
      const nextIdx = bonusTurn ? currentIdx : (currentIdx + 1) % activeTurnList.length;
      const nextId = activeTurnList[nextIdx].config.id;
      const actionId = `${currentPlayer.config.id}-${Date.now()}`;
      localCommittedActionRef.current = actionId;

      try {
        await commitOnlineTurn({
          roomCode: onlineRoom.code,
          playerId: currentPlayer.config.id,
          nextActivePlayerId: nextId,
          turnCount: turnCount + 1,
          lastRoll: rolled,
          lastMoveSummary: summaryText,
          lastActionId: actionId,
          wonMatch,
          winnerId: wonMatch ? currentPlayer.config.id : '',
          winnerName: wonMatch ? currentPlayer.config.name : '',
          position: finalPos,
          hasShield,
          rolls: nextStats.rolls,
          laddersClimbed: nextStats.laddersClimbed,
          snakesBitten: nextStats.snakesBitten,
          sixesRolled: nextStats.sixesRolled,
        });

        if (wonMatch) {
          recordSnakesStreak(updatedPlayerObj, true, onlineRoom.code, turnCount + 1);
          setWinner(updatedPlayerObj);
          setGameState('GAME_OVER');
          if (authUser) {
            saveCurrentMatchForUser(authUser, updatedPlayerObj, updatedAllPlayers);
          }
        } else if (bonusTurn) {
          soundEngine.playSixBonus();
        }
        setStatusMessage(summaryText);
      } catch (err) {
        setStatusMessage(
          err instanceof Error ? `Sync retry needed: ${err.message}` : 'Sync failed — try rolling again.'
        );
      } finally {
        setIsAnimatingMove(false);
      }
      return;
    }

    if (wonMatch) {
      recordSnakesStreak(updatedPlayerObj, false, '', turnCount);
      setWinner(updatedPlayerObj);
      setStatusMessage(summaryText);
      setIsAnimatingMove(false);
      setGameState('GAME_OVER');
      if (authUser) {
        saveCurrentMatchForUser(authUser, updatedPlayerObj, updatedAllPlayers);
      }
      return;
    }

    if (bonusTurn) {
      soundEngine.playSixBonus();
      setStatusMessage(`${currentPlayer.config.name} rolled a 6 — Bonus roll!`);
      setTurnCount((t) => t + 1);
      setIsAnimatingMove(false);
      return;
    }

    const nextIdx = (currentIdx + 1) % currentList.length;
    setActiveIndex(nextIdx);
    setTurnCount((t) => t + 1);
    setStatusMessage(`${currentList[nextIdx].config.name}'s turn.`);
    setIsAnimatingMove(false);
    } finally {
      turnInFlightRef.current = false;
    }
  }, [
    activeIndex,
    animateAlongLink,
    askFateChoice,
    authUser,
    effectiveBonusOnSix,
    effectiveFinishRule,
    effectiveSpecialTiles,
    fatePrompt,
    isAnimatingMove,
    isOnlinePlaying,
    isRolling,
    linksByStart,
    localPlayerId,
    onlinePlayers,
    onlineRoom,
    players,
    recordSnakesStreak,
    saveCurrentMatchForUser,
    showCallout,
    triggerShake,
    turnCount,
    waitMs,
    winner,
  ]);

  useEffect(() => {
    if (
      portalView !== 'snakes' ||
      isOnlinePlaying ||
      gameState !== 'PLAYING' ||
      isRolling ||
      isAnimatingMove ||
      winner ||
      fatePrompt ||
      !activePlayer?.config.isBot
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      executeTurn();
    }, 520);
    return () => window.clearTimeout(timer);
  }, [
    activePlayer,
    executeTurn,
    fatePrompt,
    gameState,
    isAnimatingMove,
    isOnlinePlaying,
    isRolling,
    portalView,
    winner,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
      if (isTyping) return;

      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        toggleMute();
        return;
      }

      if (e.key === 'Escape') {
        if (showHistoryModal) {
          e.preventDefault();
          setShowHistoryModal(false);
          return;
        }
        if (portalViewRef.current === 'snakes') {
          if (gameStateRef.current === 'PLAYING') {
            e.preventDefault();
            soundEngine.playUiClick();
            setGameState('PAUSED');
          } else if (gameStateRef.current === 'PAUSED') {
            e.preventDefault();
            soundEngine.playUiClick();
            setGameState('PLAYING');
          }
        }
        return;
      }

      if (
        e.key === 'Enter' &&
        portalViewRef.current === 'snakes' &&
        gameStateRef.current === 'TITLE_MENU' &&
        playMode === 'local'
      ) {
        e.preventDefault();
        startNewLocalMatch();
        return;
      }

      if (
        e.code === 'Space' &&
        portalViewRef.current === 'snakes' &&
        gameStateRef.current === 'PLAYING'
      ) {
        e.preventDefault();
        const myTurnOnline =
          !isOnlinePlaying || activePlayer?.config.id === localPlayerId;
        if (
          myTurnOnline &&
          !activePlayer?.config.isBot &&
          !isRolling &&
          !isAnimatingMove &&
          !fatePrompt
        ) {
          soundEngine.unlock();
          executeTurn();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activePlayer,
    executeTurn,
    fatePrompt,
    isAnimatingMove,
    isOnlinePlaying,
    isRolling,
    localPlayerId,
    playMode,
    showHistoryModal,
    startNewLocalMatch,
    toggleMute,
  ]);

  const canHumanRoll =
    gameState === 'PLAYING' &&
    !isRolling &&
    !isAnimatingMove &&
    !winner &&
    !fatePrompt &&
    !activePlayer?.config.isBot &&
    (!isOnlinePlaying || activePlayer?.config.id === localPlayerId);

  const nearVictoryHint =
    activePlayer && activePlayer.position >= 94 && activePlayer.position < 100
      ? `Needs ${100 - activePlayer.position} to win!`
      : null;

  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden bg-[#F1F6FC] text-slate-900 flex flex-col">
      {/* Poki-Style Clean 3-Zone Portal Header */}
      <header className="sticky top-0 z-30 w-full bg-white/95 backdrop-blur-sm border-b border-[#D7E3F4]">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigatePortal('home')}
            className="flex items-center gap-2.5 text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <svg
              width="32"
              height="32"
              viewBox="0 0 64 64"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="shrink-0"
              aria-hidden="true"
            >
              <rect width="64" height="64" rx="16" fill="#0066FF" />
              <rect x="13" y="13" width="38" height="38" rx="10" fill="#FFFFFF" />
              <circle cx="24" cy="24" r="3.6" fill="#0066FF" />
              <circle cx="40" cy="24" r="3.6" fill="#0066FF" />
              <circle cx="32" cy="32" r="3.6" fill="#F43F5E" />
              <circle cx="24" cy="40" r="3.6" fill="#0066FF" />
              <circle cx="40" cy="40" r="3.6" fill="#0066FF" />
            </svg>
            <span>Reclan Dice</span>
          </button>

          {/* Zone 2: Concise Single-Line Navigation Links */}
          <nav
            aria-label="Arcade Games"
            className="flex items-center gap-4 sm:gap-7 text-xs sm:text-sm font-bold overflow-x-auto"
          >
            <button
              type="button"
              onClick={() => navigatePortal('home')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                portalView === 'home'
                  ? 'border-[#0066FF] text-[#0066FF]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              All Games
            </button>
            <button
              type="button"
              onClick={() => navigatePortal('snakes')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                portalView === 'snakes'
                  ? 'border-[#0066FF] text-[#0066FF]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Snakes &amp; Ladders
            </button>
            <button
              type="button"
              onClick={() => navigatePortal('xox')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                portalView === 'xox'
                  ? 'border-[#0066FF] text-[#0066FF]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              XOX
            </button>
            <button
              type="button"
              onClick={() => navigatePortal('sos')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                portalView === 'sos'
                  ? 'border-[#0066FF] text-[#0066FF]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              SOS
            </button>
            <button
              type="button"
              onClick={() => navigatePortal('rps')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                portalView === 'rps'
                  ? 'border-[#0066FF] text-[#0066FF]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              RPS
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setShowHistoryModal(true);
              }}
              className="min-h-[38px] px-3 sm:px-4 py-1.5 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-[0_3px_0_#0044AA] active:translate-y-0.5 transition-all cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>{authUser ? 'History' : 'Save Wins'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Arcade Content Area */}
      <main className="flex-1 w-full px-4 sm:px-6 py-5 sm:py-8">
        {portalView === 'home' ? (
          <PortalHome onSelectGame={(game) => navigatePortal(game)} />
        ) : portalView === 'xox' ? (
          <XoxGame
            localPlayerId={localPlayerId}
            initialOnlineCode={xoxInitialCode}
            authUser={authUser}
            isMuted={isMuted}
            onToggleMute={toggleMute}
            onGoogleSignIn={handleGoogleSignIn}
            onOpenHistory={() => setShowHistoryModal(true)}
            onBackToPortal={() => navigatePortal('home')}
          />
        ) : portalView === 'sos' ? (
          <SosGame
            localPlayerId={localPlayerId}
            initialOnlineCode={sosInitialCode}
            authUser={authUser}
            isMuted={isMuted}
            onToggleMute={toggleMute}
            onGoogleSignIn={handleGoogleSignIn}
            onOpenHistory={() => setShowHistoryModal(true)}
            onBackToPortal={() => navigatePortal('home')}
          />
        ) : portalView === 'rps' ? (
          <RpsGame
            localPlayerId={localPlayerId}
            initialOnlineCode={rpsInitialCode}
            authUser={authUser}
            isMuted={isMuted}
            onToggleMute={toggleMute}
            onGoogleSignIn={handleGoogleSignIn}
            onOpenHistory={() => setShowHistoryModal(true)}
            onBackToPortal={() => navigatePortal('home')}
          />
        ) : gameState === 'TITLE_MENU' ? (
          <TitleScreen
            playMode={playMode}
            onChangePlayMode={setPlayMode}
            settings={settings}
            isMuted={isMuted}
            onToggleMute={toggleMute}
            onUpdateSettings={setSettings}
            onStartLocalGame={() => startNewLocalMatch()}
            localPlayerId={localPlayerId}
            onlineName={onlineName}
            onChangeOnlineName={setOnlineName}
            joinCodeInput={joinCodeInput}
            onChangeJoinCodeInput={setJoinCodeInput}
            onlineRoom={onlineRoom}
            onlinePlayers={onlinePlayers}
            onlineBusy={onlineBusy}
            onlineError={onlineError}
            onCreateOnlineRoom={handleCreateOnlineRoom}
            onJoinOnlineRoom={handleJoinOnlineRoom}
            onStartOnlineMatch={handleStartOnlineMatch}
            onLeaveOnlineRoom={handleLeaveOnlineRoom}
            authUser={authUser}
            onOpenHistory={() => setShowHistoryModal(true)}
            onBackToPortal={() => navigatePortal('home')}
          />
        ) : (
          /* Active Snakes & Ladders Poki Stage */
          <div className="w-full max-w-[1160px] mx-auto flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => navigatePortal('home')}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#F1F6FC] border border-[#D7E3F4] shadow-[0_3px_0_#D7E3F4] text-xs font-bold text-slate-700 hover:text-[#0066FF] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Games</span>
              </button>
              <button
                type="button"
                onClick={handleQuitToTitle}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#F1F6FC] border border-[#D7E3F4] text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
              >
                Game Setup
              </button>
            </div>
            <div className="rounded-3xl bg-white border border-[#D7E3F4] shadow-[0_10px_0_#D7E3F4] p-3 sm:p-5 lg:p-7 flex flex-col lg:flex-row items-center justify-center gap-6 lg:gap-8">
              {/* Primary 10x10 Board */}
              <div className="w-full flex items-center justify-center lg:flex-1">
                <div className="w-full max-w-[min(92vw,72dvh)] lg:max-w-[660px]">
                  <GameBoard
                    links={activePreset.links}
                    players={displayPlayers}
                    activePlayerId={activePlayer?.config.id}
                    activeLinkId={activeLinkId}
                    hoppingPlayerId={hoppingPlayerId}
                    overrideCoords={overrideCoords}
                    specialTilesEnabled={effectiveSpecialTiles}
                    callout={callout}
                    boardShake={boardShake}
                  />
                </div>
              </div>

              {/* Bright Modern Control Rail */}
              <aside className="w-full max-w-[min(92vw,72dvh)] lg:w-[350px] lg:max-w-[350px] shrink-0 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3 px-1">
                  <div className="min-w-0">
                    <h1
                      className="text-lg font-extrabold text-slate-900 leading-tight truncate"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Snakes &amp; Ladders
                      {isOnlinePlaying && onlineRoom ? ` · ${onlineRoom.code}` : ''}
                    </h1>
                    <div className="flex items-center gap-2 mt-0.5">
                      <p className="text-xs text-slate-500 font-mono tabular-nums">
                        Turn {turnCount} · {activePreset.name}
                      </p>
                      {isOnlinePlaying && onlineRoom?.status === 'playing' && (
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[11px] font-extrabold tabular-nums px-1.5 py-0.5 rounded-md border ${
                            onlineTurnSecondsLeft <= 5
                              ? 'bg-rose-50 text-rose-600 border-rose-200'
                              : onlineTurnSecondsLeft <= 10
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-[#F1F6FC] text-[#0066FF] border-[#D7E3F4]'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          <span>{onlineTurnSecondsLeft}s</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={toggleMute}
                      aria-label={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
                      className="w-10 h-10 rounded-xl bg-[#F1F6FC] border border-[#D7E3F4] flex items-center justify-center text-slate-700 hover:text-[#0066FF] transition-colors cursor-pointer"
                    >
                      {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setGameState('PAUSED');
                      }}
                      aria-label="Pause game"
                      className="w-10 h-10 rounded-xl bg-[#F1F6FC] border border-[#D7E3F4] flex items-center justify-center text-slate-700 hover:text-[#0066FF] transition-colors cursor-pointer"
                    >
                      <Pause className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Live 1 -> 100 Race Tension Bar */}
                <div className="rounded-2xl bg-[#F4F8FF] px-3.5 py-2.5 border border-[#DCE6F5]">
                  <div className="flex items-center justify-between text-[11px] text-slate-600 mb-2">
                    <span className="font-bold">Race to 100</span>
                    <span className="font-mono tabular-nums font-bold text-[#0066FF]">
                      Lead: Sq {Math.max(...displayPlayers.map((p) => p.position))}
                    </span>
                  </div>
                  <div className="relative h-2.5 w-full rounded-full bg-white border border-[#D7E3F4]">
                    {displayPlayers.map((p) => (
                      <span
                        key={p.config.id}
                        title={`${p.config.name}: Sq ${p.position}`}
                        style={{
                          left: `${p.position}%`,
                          backgroundColor: p.config.palette.fill,
                          transition: 'left 200ms cubic-bezier(0.16, 1, 0.3, 1)',
                        }}
                        className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full ring-2 ring-white shadow"
                      />
                    ))}
                  </div>
                </div>

                {/* Dice Widget */}
                <DiceWidget
                  value={diceValue}
                  isRolling={isRolling}
                  canRoll={canHumanRoll}
                  statusText={statusMessage}
                  targetHint={nearVictoryHint}
                  onRoll={executeTurn}
                />

                {isOnlinePlaying &&
                  onlineRoom?.status === 'playing' &&
                  onlineTurnSecondsLeft === 0 &&
                  onlineRoom.activePlayerId !== localPlayerId && (
                    <button
                      type="button"
                      onClick={() =>
                        void skipInactiveOnlineTurn({
                          room: onlineRoom,
                          players: onlinePlayers,
                        })
                      }
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Opponent Timed Out — Skip Turn
                    </button>
                  )}

                {/* Player Roster */}
                <div className="rounded-2xl bg-[#F8FAFC] p-2.5 border border-[#DCE6F5] flex flex-col gap-1.5">
                  {displayPlayers.map((p, idx) => {
                    const hasLeft =
                      isOnlinePlaying &&
                      onlineRoom &&
                      !onlineRoom.playerIds.includes(p.config.id);
                    const isTurn = idx === effectiveActiveIndex && !winner && !hasLeft;
                    const isMe = isOnlinePlaying && localPlayerId === p.config.id;
                    return (
                      <div
                        key={p.config.id}
                        className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl transition-colors duration-150 ${
                          hasLeft
                            ? 'opacity-50 bg-transparent border border-transparent'
                            : isTurn
                              ? 'bg-white border border-[#93C5FD] shadow-xs'
                              : 'bg-transparent border border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <TokenIcon
                            shape={p.config.palette.shape}
                            fill={p.config.palette.fill}
                            rim={p.config.palette.rim}
                            size={26}
                            className="shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`text-sm font-bold truncate ${
                                  isTurn ? 'text-slate-900' : 'text-slate-600'
                                }`}
                              >
                                {p.config.name}
                              </span>
                              {isMe && (
                                <span className="text-[11px] font-bold text-[#0066FF]">
                                  · You
                                </span>
                              )}
                              {p.config.isBot && (
                                <span className="text-[11px] text-slate-400">· Bot</span>
                              )}
                              {hasLeft && (
                                <span className="text-[11px] font-semibold text-rose-500">· Left</span>
                              )}
                              {p.hasShield && (
                                <Shield
                                  className="w-3.5 h-3.5 text-amber-500 shrink-0"
                                  aria-label="Serpent Shield Active"
                                />
                              )}
                            </div>
                            {isTurn && (
                              <span className="block text-[11px] text-[#0066FF] leading-tight font-bold">
                                {p.config.isBot
                                  ? 'Bot Turn'
                                  : isOnlinePlaying && !isMe
                                    ? 'Rolling...'
                                    : 'Your Turn'}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="font-mono text-sm font-extrabold tabular-nums text-slate-900">
                            Sq {p.position}
                          </span>
                          <span className="block font-mono text-[10px] tabular-nums text-slate-400">
                            {100 - p.position} left
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Quick Table Reactions */}
                <div className="grid grid-cols-4 gap-1.5">
                  {(['nice', 'lucky', 'whoa', 'oops'] as EmoteType[]).map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => handleSendEmote(em)}
                      className="min-h-[38px] px-2 py-1.5 rounded-xl bg-white hover:bg-[#F1F6FC] text-xs font-bold text-slate-700 hover:text-[#0066FF] border border-[#D7E3F4] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {EMOTE_LABELS[em]}
                    </button>
                  ))}
                </div>

                {/* Recent Moves */}
                <div className="rounded-2xl bg-[#F8FAFC] p-3.5 border border-[#DCE6F5] flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-bold text-slate-800">Recent Moves</span>
                    <span>Tap links to trace</span>
                  </div>

                  {moveLog.length === 0 ? (
                    <p className="text-xs text-slate-500 py-1">
                      {isOnlinePlaying
                        ? statusMessage
                        : 'Land on ladders to climb, shields to guard, or gusts to leap ahead.'}
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-1.5 text-xs">
                      {moveLog.slice(0, 4).map((ev) => (
                        <li
                          key={ev.id}
                          className="flex items-center justify-between gap-2 text-slate-600"
                        >
                          <span className="truncate">
                            <span className="font-bold text-slate-900">{ev.playerName}</span>{' '}
                            rolled <span className="font-mono font-bold">{ev.roll}</span>
                            {ev.stayPut
                              ? ' (stayed)'
                              : ev.linkType
                                ? ` (${ev.fromPos}→${ev.landedPos})`
                                : ''}
                          </span>
                          <span className="shrink-0 font-mono tabular-nums text-slate-800 font-semibold flex items-center gap-0.5">
                            {ev.linkType === 'ladder' && (
                              <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                            {ev.linkType === 'snake' && (
                              <ArrowDownRight className="w-3.5 h-3.5 text-rose-500" />
                            )}
                            <span>Sq {ev.toPos}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </aside>
            </div>
          </div>
        )}
      </main>

      {fatePrompt && (
        <FateChoiceModal prompt={fatePrompt} onChoose={handleResolveFate} />
      )}

      {showHistoryModal && (
        <MatchHistoryModal
          authUser={authUser}
          records={historyRecords}
          loading={historyLoading}
          error={historyError}
          onGoogleSignIn={handleGoogleSignIn}
          onSignOut={handleSignOut}
          onClose={() => setShowHistoryModal(false)}
        />
      )}

      {gameState === 'PAUSED' && portalView === 'snakes' && (
        <PauseModal
          isMuted={isMuted}
          isOnline={isOnlinePlaying}
          onToggleMute={toggleMute}
          onResume={() => {
            soundEngine.playUiClick();
            setGameState('PLAYING');
          }}
          onRestart={() => startNewLocalMatch()}
          onQuitToTitle={handleQuitToTitle}
        />
      )}

      {gameState === 'GAME_OVER' && winner && portalView === 'snakes' && (
        <VictoryModal
          winner={winner}
          players={displayPlayers}
          totalTurns={turnCount}
          isOnline={isOnlinePlaying}
          canRematchOnline={Boolean(
            isOnlinePlaying &&
              onlineRoom &&
              onlineRoom.playerIds.length >= 2 &&
              onlineRoom.winnerName !== 'Room Closed'
          )}
          didLocalPlayerWin={
            isOnlinePlaying
              ? winner.config.id === localPlayerId
              : !winner.config.isBot
          }
          streakInfo={snakesStreakInfo}
          authUser={authUser}
          historySaved={historySaved}
          onGoogleSignInAndSave={handleGoogleSignInAndSave}
          onPlayAgain={() => {
            if (isOnlinePlaying) {
              void handleRematchOnlineSnakes();
            } else {
              startNewLocalMatch();
            }
          }}
          onChangeSetup={handleQuitToTitle}
        />
      )}
    </div>
  );
}
