import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { Pause, Volume2, VolumeX, ArrowUpRight, ArrowDownRight, Shield } from 'lucide-react';
import tabletopTextureUrl from './assets/images/tabletop_walnut_surface_1796971294855.jpg';
import { DiceWidget } from './components/DiceWidget';
import { GameBoard } from './components/GameBoard';
import { FateChoiceModal, PauseModal, VictoryModal } from './components/Modals';
import { TitleScreen } from './components/TitleScreen';
import { TokenIcon } from './components/TokenIcon';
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
  joinOnlineRoom,
  sendOnlineEmote,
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
  LocalRecords,
  MoveEvent,
  OnlineRoomDoc,
  OnlineRoomPlayerDoc,
  PlayerConfig,
  PlayerState,
  PlayMode,
} from './types/game';
import { soundEngine } from './utils/sound';

const RECORDS_STORAGE_KEY = 'serpent_rung_records_v1';

function loadRecords(): LocalRecords {
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalRecords;
      if (typeof parsed.gamesPlayed === 'number') return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return { gamesPlayed: 0, winsByPlayer: {}, bestTurns: null };
}

function saveRecords(records: LocalRecords): void {
  try {
    localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage errors
  }
}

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
        id: op.uid,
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
  const [records, setRecords] = useState<LocalRecords>(() => loadRecords());

  // Online Multiplayer State
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [onlineName, setOnlineName] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomDoc | null>(null);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlineRoomPlayerDoc[]>([]);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);

  const matchEpochRef = useRef(0);
  const gameStateRef = useRef<GameState>(gameState);
  gameStateRef.current = gameState;
  const fateResolveRef = useRef<((choice: 'boost' | 'shield' | 'bonus') => void) | null>(null);
  const lastRemoteActionRef = useRef<string>('');
  const localCommittedActionRef = useRef<string>('');

  // Parse ?room=CODE invite query param on mount
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const roomParam = params.get('room');
      if (roomParam) {
        const cleaned = roomParam.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        if (cleaned.length === 6) {
          setPlayMode('online');
          setJoinCodeInput(cleaned);
        }
      }
    } catch {
      // ignore URL parsing errors
    }
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user?.displayName) {
        setOnlineName((prev) => prev || user.displayName || 'Player');
      }
    });
    return unsub;
  }, []);

  // Live Firestore room subscription
  useEffect(() => {
    if (!authReady || !authUser || !activeRoomCode) {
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

        if (room.status === 'playing' && gameStateRef.current === 'TITLE_MENU') {
          lastRemoteActionRef.current = room.lastActionId;
          setMoveLog([]);
          setWinner(null);
          setGameState('PLAYING');
        }

        // Play audio & log feedback when another player commits a remote turn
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
  }, [authReady, authUser, activeRoomCode]);

  // Keep synced online winner / game over state aligned with onlinePlayers
  useEffect(() => {
    if (playMode !== 'online' || !onlineRoom || onlineRoom.status !== 'finished') {
      return;
    }
    const mapped = mapOnlinePlayers(onlinePlayers);
    const winPlayer =
      mapped.find((p) => p.config.id === onlineRoom.winnerUid) || mapped[0] || null;
    if (winPlayer && gameStateRef.current !== 'GAME_OVER') {
      soundEngine.playVictory();
      setWinner(winPlayer);
      setGameState('GAME_OVER');
    }
  }, [onlinePlayers, onlineRoom, playMode]);

  const isOnlinePlaying = playMode === 'online' && Boolean(onlineRoom);

  const effectivePresetKey = isOnlinePlaying && onlineRoom ? onlineRoom.boardPreset : settings.boardPreset;
  const effectiveFinishRule = isOnlinePlaying && onlineRoom ? onlineRoom.finishRule : settings.finishRule;
  const effectiveBonusOnSix = isOnlinePlaying && onlineRoom ? onlineRoom.bonusOnSix : settings.bonusOnSix;
  const effectiveSpecialTiles = isOnlinePlaying && onlineRoom ? onlineRoom.specialTiles : settings.specialTiles;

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
      const idx = displayPlayers.findIndex((p) => p.config.id === onlineRoom.activePlayerUid);
      return idx >= 0 ? idx : 0;
    }
    return activeIndex;
  }, [isOnlinePlaying, onlineRoom, displayPlayers, activeIndex]);

  const activePlayer = displayPlayers[effectiveActiveIndex] || displayPlayers[0];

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
      fateResolveRef.current = null;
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
      setGameState('PLAYING');
      soundEngine.playUiClick();
    },
    [settings]
  );

  const handleQuitToTitle = useCallback(() => {
    matchEpochRef.current += 1;
    fateResolveRef.current = null;
    setFatePrompt(null);
    setIsRolling(false);
    setIsAnimatingMove(false);
    setHoppingPlayerId(null);
    setActiveLinkId(null);
    setOverrideCoords({});
    setCallout(null);
    setWinner(null);
    if (playMode === 'online') {
      setActiveRoomCode(null);
      setOnlineRoom(null);
      setOnlinePlayers([]);
    }
    setGameState('TITLE_MENU');
    soundEngine.playUiClick();
  }, [playMode]);

  // Online lobby handlers
  const handleGoogleSignIn = async () => {
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const user = await signInWithGoogle();
      setOnlineName((prev) => prev || user.displayName || 'Player');
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleSignOut = async () => {
    setActiveRoomCode(null);
    setOnlineRoom(null);
    setOnlinePlayers([]);
    setOnlineError(null);
    await signOutUser();
  };

  const handleCreateOnlineRoom = async () => {
    if (!authUser) return;
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const code = await createOnlineRoom(authUser, settings, onlineName);
      setActiveRoomCode(code);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to create room.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleJoinOnlineRoom = async () => {
    if (!authUser) return;
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      const code = await joinOnlineRoom(authUser, joinCodeInput, onlineName);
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
      await startOnlineMatch(onlineRoom.code, first.uid, first.displayName);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to start match.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleLeaveOnlineRoom = () => {
    setActiveRoomCode(null);
    setOnlineRoom(null);
    setOnlinePlayers([]);
    setOnlineError(null);
    soundEngine.playUiClick();
  };

  const handleSendEmote = async (emote: EmoteType) => {
    soundEngine.unlock();
    soundEngine.playEmotePop();
    const targetPlayerId =
      isOnlinePlaying && authUser ? authUser.uid : activePlayer?.config.id;
    if (!targetPlayerId) return;

    if (isOnlinePlaying && onlineRoom && authUser) {
      await sendOnlineEmote(onlineRoom.code, authUser.uid, emote);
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
      gameStateRef.current !== 'PLAYING' ||
      isRolling ||
      isAnimatingMove ||
      winner ||
      fatePrompt
    ) {
      return;
    }

    const currentList = isOnlinePlaying ? mapOnlinePlayers(onlinePlayers) : players;
    const currentIdx = isOnlinePlaying && onlineRoom
      ? Math.max(0, currentList.findIndex((p) => p.config.id === onlineRoom.activePlayerUid))
      : activeIndex;
    const currentPlayer = currentList[currentIdx];
    if (!currentPlayer) return;

    if (isOnlinePlaying && authUser?.uid !== currentPlayer.config.id) {
      return;
    }

    // Seed local animation state from online snapshot during move animation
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

    // Check Special Adventure Tiles (if enabled and not staying put or already on 100)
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

    // Check Ladder or Serpent on currentPos
    const triggeredLink = !stayPut ? linksByStart.get(currentPos) || null : null;
    let finalPos = currentPos;
    let climbedLadder = false;
    let bittenBySnake = false;

    if (triggeredLink) {
      if (triggeredLink.type === 'snake' && hasShield) {
        // Serpent Shield absorbs the bite!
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

    setPlayers((prev) =>
      prev.map((p) => (p.config.id === currentPlayer.config.id ? updatedPlayerObj : p))
    );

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

    // Commit to Firestore if in Online Multiplayer
    if (isOnlinePlaying && onlineRoom) {
      const nextIdx = bonusTurn ? currentIdx : (currentIdx + 1) % currentList.length;
      const nextUid = currentList[nextIdx].config.id;
      const actionId = `${currentPlayer.config.id}-${Date.now()}`;
      localCommittedActionRef.current = actionId;

      await commitOnlineTurn({
        roomCode: onlineRoom.code,
        playerUid: currentPlayer.config.id,
        nextActivePlayerUid: nextUid,
        turnCount: turnCount + 1,
        lastRoll: rolled,
        lastMoveSummary: summaryText,
        lastActionId: actionId,
        wonMatch,
        winnerUid: wonMatch ? currentPlayer.config.id : '',
        winnerName: wonMatch ? currentPlayer.config.name : '',
        position: finalPos,
        hasShield,
        rolls: nextStats.rolls,
        laddersClimbed: nextStats.laddersClimbed,
        snakesBitten: nextStats.snakesBitten,
        sixesRolled: nextStats.sixesRolled,
      });

      if (wonMatch) {
        soundEngine.playVictory();
        setWinner(updatedPlayerObj);
        setGameState('GAME_OVER');
      } else if (bonusTurn) {
        soundEngine.playSixBonus();
      }
      setStatusMessage(summaryText);
      setIsAnimatingMove(false);
      return;
    }

    // Local Match Finish / Turn Advance
    if (wonMatch) {
      soundEngine.playVictory();
      setRecords((prev) => {
        const nextBest =
          prev.bestTurns === null
            ? nextStats.rolls
            : Math.min(prev.bestTurns, nextStats.rolls);
        const next: LocalRecords = {
          gamesPlayed: prev.gamesPlayed + 1,
          winsByPlayer: {
            ...prev.winsByPlayer,
            [currentPlayer.config.name]:
              (prev.winsByPlayer[currentPlayer.config.name] || 0) + 1,
          },
          bestTurns: nextBest,
        };
        saveRecords(next);
        return next;
      });
      setWinner(updatedPlayerObj);
      setStatusMessage(summaryText);
      setIsAnimatingMove(false);
      setGameState('GAME_OVER');
      return;
    }

    if (bonusTurn) {
      soundEngine.playSixBonus();
      setStatusMessage(`${currentPlayer.config.name} rolled a 6 — Bonus roll!`);
      setTurnCount((t) => t + 1);
      setIsAnimatingMove(false);
      return;
    }

    const nextIdx = (currentIdx + 1) % players.length;
    setActiveIndex(nextIdx);
    setTurnCount((t) => t + 1);
    setStatusMessage(`${players[nextIdx].config.name}'s turn.`);
    setIsAnimatingMove(false);
  }, [
    activeIndex,
    animateAlongLink,
    askFateChoice,
    authUser?.uid,
    effectiveBonusOnSix,
    effectiveFinishRule,
    effectiveSpecialTiles,
    fatePrompt,
    isAnimatingMove,
    isOnlinePlaying,
    isRolling,
    linksByStart,
    onlinePlayers,
    onlineRoom,
    players,
    showCallout,
    triggerShake,
    turnCount,
    waitMs,
    winner,
  ]);

  // Bot automatic turn trigger (Local mode only)
  useEffect(() => {
    if (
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
    winner,
  ]);

  // Keyboard shortcuts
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
        if (gameStateRef.current === 'PLAYING') {
          e.preventDefault();
          soundEngine.playUiClick();
          setGameState('PAUSED');
        } else if (gameStateRef.current === 'PAUSED') {
          e.preventDefault();
          soundEngine.playUiClick();
          setGameState('PLAYING');
        }
        return;
      }

      if (
        e.key === 'Enter' &&
        gameStateRef.current === 'TITLE_MENU' &&
        playMode === 'local'
      ) {
        e.preventDefault();
        startNewLocalMatch();
        return;
      }

      if (e.code === 'Space' && gameStateRef.current === 'PLAYING') {
        e.preventDefault();
        const myTurnOnline =
          !isOnlinePlaying || (authUser && activePlayer?.config.id === authUser.uid);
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
    authUser,
    executeTurn,
    fatePrompt,
    isAnimatingMove,
    isOnlinePlaying,
    isRolling,
    playMode,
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
    (!isOnlinePlaying || (Boolean(authUser) && activePlayer?.config.id === authUser?.uid));

  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden bg-[#17100C] text-[#F5EDE2]">
      {/* Grounded Walnut Tabletop Texture */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 35%, #342318 0%, #1C130E 58%, #100A07 100%)',
        }}
        aria-hidden="true"
      />
      <img
        src={tabletopTextureUrl}
        alt=""
        referrerPolicy="no-referrer"
        onError={(e) => {
          e.currentTarget.style.display = 'none';
        }}
        className="fixed inset-0 w-full h-full object-cover opacity-45 pointer-events-none"
        aria-hidden="true"
      />
      <div
        className="fixed inset-0 pointer-events-none bg-radial from-transparent via-black/15 to-black/55"
        aria-hidden="true"
      />

      <main className="relative z-10 min-h-dvh w-full">
        {gameState === 'TITLE_MENU' ? (
          <TitleScreen
            playMode={playMode}
            onChangePlayMode={setPlayMode}
            settings={settings}
            records={records}
            isMuted={isMuted}
            onToggleMute={toggleMute}
            onUpdateSettings={setSettings}
            onStartLocalGame={() => startNewLocalMatch()}
            authReady={authReady}
            authUser={authUser}
            onlineName={onlineName}
            onChangeOnlineName={setOnlineName}
            joinCodeInput={joinCodeInput}
            onChangeJoinCodeInput={setJoinCodeInput}
            onlineRoom={onlineRoom}
            onlinePlayers={onlinePlayers}
            onlineBusy={onlineBusy}
            onlineError={onlineError}
            onGoogleSignIn={handleGoogleSignIn}
            onSignOut={handleSignOut}
            onCreateOnlineRoom={handleCreateOnlineRoom}
            onJoinOnlineRoom={handleJoinOnlineRoom}
            onStartOnlineMatch={handleStartOnlineMatch}
            onLeaveOnlineRoom={handleLeaveOnlineRoom}
          />
        ) : (
          <div className="w-full min-h-dvh max-w-[1380px] mx-auto px-3 sm:px-6 py-3 sm:py-5 flex flex-col lg:flex-row items-center justify-center gap-5 lg:gap-8">
            {/* Primary Unobstructed 10x10 Board Playfield */}
            <div className="w-full flex items-center justify-center lg:flex-1">
              <div className="w-full max-w-[min(92vw,74dvh)] lg:max-w-[min(88dvh,760px)]">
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

            {/* Compact Side Tabletop HUD Rail */}
            <aside className="w-full max-w-[min(92vw,74dvh)] lg:w-[350px] lg:max-w-[350px] shrink-0 flex flex-col gap-3">
              {/* Top Utility Strip */}
              <div className="flex items-center justify-between gap-3 px-1">
                <div className="min-w-0">
                  <h1
                    className="text-lg font-bold text-[#FAF3EA] leading-tight truncate"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {activePreset.name}
                    {isOnlinePlaying && onlineRoom ? ` · ${onlineRoom.code}` : ''}
                  </h1>
                  <p className="text-xs text-[#BDA995] font-mono tabular-nums">
                    Turn {turnCount} ·{' '}
                    {effectiveFinishRule === 'exact'
                      ? 'Exact 100'
                      : effectiveFinishRule === 'bounce'
                        ? 'Bounce Back'
                        : 'Any ≥ 100'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={isMuted ? 'Unmute sound effects' : 'Mute sound effects'}
                    className="w-10 h-10 rounded-lg bg-[#261A14]/90 ring-1 ring-amber-200/15 flex items-center justify-center text-[#DFCBB5] hover:text-amber-300 transition-colors cursor-pointer"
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
                    className="w-10 h-10 rounded-lg bg-[#261A14]/90 ring-1 ring-amber-200/15 flex items-center justify-center text-[#DFCBB5] hover:text-amber-300 transition-colors cursor-pointer"
                  >
                    <Pause className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Interactive Dice Console */}
              <DiceWidget
                value={diceValue}
                isRolling={isRolling}
                canRoll={canHumanRoll}
                statusText={statusMessage}
                onRoll={executeTurn}
              />

              {/* Player Roster */}
              <div className="rounded-xl bg-[#241913]/95 p-3 ring-1 ring-amber-200/12 flex flex-col gap-1.5">
                {displayPlayers.map((p, idx) => {
                  const isTurn = idx === effectiveActiveIndex && !winner;
                  const isMe = isOnlinePlaying && authUser?.uid === p.config.id;
                  return (
                    <div
                      key={p.config.id}
                      className={`flex items-center justify-between gap-3 px-3 py-2 rounded-lg transition-colors duration-150 ${
                        isTurn ? 'bg-[#36261C] ring-1 ring-amber-400/55' : 'bg-transparent'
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
                              className={`text-sm font-semibold truncate ${
                                isTurn ? 'text-[#FAF3EA]' : 'text-[#D6C5B3]'
                              }`}
                            >
                              {p.config.name}
                            </span>
                            {isMe && (
                              <span className="text-[11px] text-amber-300">· You</span>
                            )}
                            {p.config.isBot && (
                              <span className="text-[11px] text-[#9A8775]">· Bot</span>
                            )}
                            {p.hasShield && (
                              <Shield
                                className="w-3.5 h-3.5 text-amber-400 shrink-0"
                                aria-label="Serpent Shield Active"
                              />
                            )}
                          </div>
                          {isTurn && (
                            <span className="block text-[11px] text-amber-300 leading-tight">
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
                        <span className="font-mono text-sm font-bold tabular-nums text-[#FAF3EA]">
                          Sq {p.position}
                        </span>
                        <span className="block font-mono text-[10px] tabular-nums text-[#9A8775]">
                          {100 - p.position} to go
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
                    className="min-h-[38px] px-2 py-1.5 rounded-lg bg-[#241913]/95 hover:bg-[#36261C] text-xs font-semibold text-[#DFCBB5] hover:text-amber-200 ring-1 ring-amber-200/12 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {EMOTE_LABELS[em]}
                  </button>
                ))}
              </div>

              {/* Recent Move Chronicle */}
              <div className="rounded-xl bg-[#201611]/90 p-3.5 ring-1 ring-amber-200/10 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs text-[#9E8B77]">
                  <span className="font-semibold text-[#CBB8A3]">Recent Moves</span>
                  <span>Tap snakes or ladders to trace</span>
                </div>

                {moveLog.length === 0 ? (
                  <p className="text-xs text-[#8D7A67] py-1">
                    {isOnlinePlaying
                      ? statusMessage
                      : 'Land on ladders to climb, shields to guard, or gusts to leap ahead.'}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1.5 text-xs">
                    {moveLog.slice(0, 4).map((ev) => (
                      <li
                        key={ev.id}
                        className="flex items-center justify-between gap-2 text-[#D6C5B3]"
                      >
                        <span className="truncate">
                          <span className="font-semibold text-[#FAF3EA]">
                            {ev.playerName}
                          </span>{' '}
                          rolled <span className="font-mono font-bold">{ev.roll}</span>
                          {ev.stayPut
                            ? ' (stayed)'
                            : ev.linkType
                              ? ` (${ev.fromPos}→${ev.landedPos})`
                              : ''}
                        </span>
                        <span className="shrink-0 font-mono tabular-nums text-[#E5D7C6] flex items-center gap-0.5">
                          {ev.linkType === 'ladder' && (
                            <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400" />
                          )}
                          {ev.linkType === 'snake' && (
                            <ArrowDownRight className="w-3.5 h-3.5 text-rose-400" />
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
        )}
      </main>

      {/* Interactive Fate Tile Modal */}
      {fatePrompt && (
        <FateChoiceModal prompt={fatePrompt} onChoose={handleResolveFate} />
      )}

      {/* Pause & Victory Modals */}
      {gameState === 'PAUSED' && (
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

      {gameState === 'GAME_OVER' && winner && (
        <VictoryModal
          winner={winner}
          players={displayPlayers}
          totalTurns={turnCount}
          records={records}
          isOnline={isOnlinePlaying}
          onPlayAgain={() => {
            if (isOnlinePlaying) {
              handleQuitToTitle();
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
