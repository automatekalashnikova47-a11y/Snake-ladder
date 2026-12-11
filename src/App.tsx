import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Volume2, VolumeX, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { DiceWidget } from './components/DiceWidget';
import { GameBoard } from './components/GameBoard';
import { PauseModal, VictoryModal } from './components/Modals';
import { TitleScreen } from './components/TitleScreen';
import { TokenIcon } from './components/TokenIcon';
import tabletopTextureUrl from './assets/images/tabletop_walnut_surface_1796971294855.jpg';
import {
  BOARD_PRESETS,
  buildSnakeCurve,
  DEFAULT_PLAYER_NAMES,
  getTileCoords,
  PLAYER_PALETTES,
} from './data/boards';
import {
  BoardLink,
  GameSettings,
  GameState,
  LocalRecords,
  MoveEvent,
  PlayerConfig,
  PlayerState,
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
    stats: {
      rolls: 0,
      laddersClimbed: 0,
      snakesBitten: 0,
      sixesRolled: 0,
    },
  }));
}

export default function App() {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [settings, setSettings] = useState<GameSettings>(() => ({
    boardPreset: 'classic',
    finishRule: 'exact',
    bonusOnSix: true,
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
  const [moveLog, setMoveLog] = useState<MoveEvent[]>([]);
  const [statusMessage, setStatusMessage] = useState('Roll the dice to begin.');
  const [winner, setWinner] = useState<PlayerState | null>(null);
  const [isMuted, setIsMuted] = useState(() => soundEngine.isMuted());
  const [records, setRecords] = useState<LocalRecords>(() => loadRecords());

  // Refs for clean async cancellation and pause awareness
  const matchEpochRef = useRef(0);
  const gameStateRef = useRef<GameState>(gameState);
  gameStateRef.current = gameState;

  const activePreset = BOARD_PRESETS[settings.boardPreset];
  const linksByStart = useMemo(() => {
    const map = new Map<number, BoardLink>();
    activePreset.links.forEach((l) => map.set(l.from, l));
    return map;
  }, [activePreset]);

  const activePlayer = players[activeIndex] || players[0];

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      if (!next) soundEngine.playUiClick();
      return next;
    });
  }, []);

  // Pause-aware delay that aborts immediately if matchEpoch changes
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

  // Smooth rAF curve interpolation for climbing ladders or sliding down snakes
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
          // Smooth ease-in-out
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

  const startNewMatch = useCallback(
    (customSettings?: GameSettings) => {
      const s = customSettings || settings;
      matchEpochRef.current += 1;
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
    setIsRolling(false);
    setIsAnimatingMove(false);
    setHoppingPlayerId(null);
    setActiveLinkId(null);
    setOverrideCoords({});
    setGameState('TITLE_MENU');
    soundEngine.playUiClick();
  }, []);

  const executeTurn = useCallback(async () => {
    if (
      gameStateRef.current !== 'PLAYING' ||
      isRolling ||
      isAnimatingMove ||
      winner
    ) {
      return;
    }

    const epoch = matchEpochRef.current;
    const currentPlayer = players[activeIndex];
    if (!currentPlayer) return;

    setIsRolling(true);
    setStatusMessage(`${currentPlayer.config.name} is rolling...`);

    // Dice tumble animation ticks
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

    // Compute step sequence based on Square 100 finish rule
    const stepPath: number[] = [];
    let stayPut = false;
    let bounced = false;

    if (startPos + rolled <= 100) {
      for (let sq = startPos + 1; sq <= startPos + rolled; sq++) {
        stepPath.push(sq);
      }
    } else if (settings.finishRule === 'any') {
      for (let sq = startPos + 1; sq <= 100; sq++) {
        stepPath.push(sq);
      }
    } else if (settings.finishRule === 'bounce') {
      bounced = true;
      for (let sq = startPos + 1; sq <= 100; sq++) {
        stepPath.push(sq);
      }
      const overshoot = startPos + rolled - 100;
      for (let sq = 99; sq >= 100 - overshoot; sq--) {
        stepPath.push(sq);
      }
    } else {
      // Exact rule: stay put
      stayPut = true;
    }

    const landedPos = stayPut ? startPos : stepPath[stepPath.length - 1];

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
          prev.map((p, idx) => (idx === activeIndex ? { ...p, position: nextSq } : p))
        );
        const ok = await waitMs(185, epoch);
        if (!ok) return;
      }
      setHoppingPlayerId(null);
    }

    // Check ladder or snake on landedPos
    const triggeredLink = !stayPut ? linksByStart.get(landedPos) || null : null;
    let finalPos = landedPos;

    if (triggeredLink) {
      finalPos = triggeredLink.to;
      setActiveLinkId(triggeredLink.id);
      setStatusMessage(
        triggeredLink.type === 'ladder'
          ? `${currentPlayer.config.name} climbs ladder ${triggeredLink.from} → ${triggeredLink.to}!`
          : `${currentPlayer.config.name} slides down serpent ${triggeredLink.from} → ${triggeredLink.to}!`
      );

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
        prev.map((p, idx) => (idx === activeIndex ? { ...p, position: finalPos } : p))
      );
      setActiveLinkId(null);
      const settleOk = await waitMs(180, epoch);
      if (!settleOk) return;
    }

    const wonMatch = finalPos === 100;
    const bonusTurn = !wonMatch && settings.bonusOnSix && rolled === 6;

    // Update player stats
    let updatedPlayersSnapshot: PlayerState[] = [];
    setPlayers((prev) => {
      updatedPlayersSnapshot = prev.map((p, idx) => {
        if (idx !== activeIndex) return p;
        return {
          ...p,
          position: finalPos,
          stats: {
            rolls: p.stats.rolls + 1,
            laddersClimbed:
              p.stats.laddersClimbed + (triggeredLink?.type === 'ladder' ? 1 : 0),
            snakesBitten:
              p.stats.snakesBitten + (triggeredLink?.type === 'snake' ? 1 : 0),
            sixesRolled: p.stats.sixesRolled + (rolled === 6 ? 1 : 0),
          },
        };
      });
      return updatedPlayersSnapshot;
    });

    // Record move event
    const event: MoveEvent = {
      id: `${Date.now()}-${Math.random()}`,
      playerId: currentPlayer.config.id,
      playerName: currentPlayer.config.name,
      playerColor: currentPlayer.config.palette.fill,
      roll: rolled,
      fromPos: startPos,
      landedPos,
      toPos: finalPos,
      linkType: triggeredLink?.type || null,
      bounced,
      stayPut,
      bonusTurn,
    };
    setMoveLog((prev) => [event, ...prev].slice(0, 6));

    if (wonMatch) {
      soundEngine.playVictory();
      const winningPlayer =
        updatedPlayersSnapshot[activeIndex] || {
          ...currentPlayer,
          position: 100,
          stats: {
            ...currentPlayer.stats,
            rolls: currentPlayer.stats.rolls + 1,
          },
        };

      setRecords((prev) => {
        const nextBest =
          prev.bestTurns === null
            ? winningPlayer.stats.rolls
            : Math.min(prev.bestTurns, winningPlayer.stats.rolls);
        const next: LocalRecords = {
          gamesPlayed: prev.gamesPlayed + 1,
          winsByPlayer: {
            ...prev.winsByPlayer,
            [winningPlayer.config.name]:
              (prev.winsByPlayer[winningPlayer.config.name] || 0) + 1,
          },
          bestTurns: nextBest,
        };
        saveRecords(next);
        return next;
      });

      setWinner(winningPlayer);
      setStatusMessage(`${winningPlayer.config.name} wins the match!`);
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

    // Advance to next player
    const nextIdx = (activeIndex + 1) % players.length;
    setActiveIndex(nextIdx);
    setTurnCount((t) => t + 1);
    setStatusMessage(`${players[nextIdx].config.name}'s turn.`);
    setIsAnimatingMove(false);
  }, [
    activeIndex,
    animateAlongLink,
    isAnimatingMove,
    isRolling,
    linksByStart,
    players,
    settings.bonusOnSix,
    settings.finishRule,
    waitMs,
    winner,
  ]);

  // Bot automatic turn trigger
  useEffect(() => {
    if (
      gameState !== 'PLAYING' ||
      isRolling ||
      isAnimatingMove ||
      winner ||
      !activePlayer?.config.isBot
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      executeTurn();
    }, 520);
    return () => window.clearTimeout(timer);
  }, [activePlayer, executeTurn, gameState, isAnimatingMove, isRolling, winner]);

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

      if (e.key === 'Enter' && gameStateRef.current === 'TITLE_MENU') {
        e.preventDefault();
        startNewMatch();
        return;
      }

      if (e.code === 'Space' && gameStateRef.current === 'PLAYING') {
        e.preventDefault();
        if (!activePlayer?.config.isBot && !isRolling && !isAnimatingMove) {
          executeTurn();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePlayer, executeTurn, isAnimatingMove, isRolling, startNewMatch, toggleMute]);

  const canHumanRoll =
    gameState === 'PLAYING' &&
    !isRolling &&
    !isAnimatingMove &&
    !winner &&
    !activePlayer?.config.isBot;

  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden bg-[#17100C] text-[#F5EDE2]">
      {/* Grounded Walnut Tabletop Texture with CSS Radial Fallback */}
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

      {/* Active Game Shell Screen */}
      <main className="relative z-10 min-h-dvh w-full">
        {gameState === 'TITLE_MENU' ? (
          <TitleScreen
            settings={settings}
            records={records}
            isMuted={isMuted}
            onToggleMute={toggleMute}
            onUpdateSettings={setSettings}
            onStartGame={() => startNewMatch()}
          />
        ) : (
          <div className="w-full min-h-dvh max-w-[1380px] mx-auto px-3 sm:px-6 py-3 sm:py-5 flex flex-col lg:flex-row items-center justify-center gap-5 lg:gap-8">
            {/* Primary Unobstructed 10x10 Board Playfield */}
            <div className="w-full flex items-center justify-center lg:flex-1">
              <div className="w-full max-w-[min(92vw,74dvh)] lg:max-w-[min(88dvh,760px)]">
                <GameBoard
                  links={activePreset.links}
                  players={players}
                  activePlayerId={activePlayer?.config.id}
                  activeLinkId={activeLinkId}
                  hoppingPlayerId={hoppingPlayerId}
                  overrideCoords={overrideCoords}
                />
              </div>
            </div>

            {/* Compact Side Tabletop HUD Rail */}
            <aside className="w-full max-w-[min(92vw,74dvh)] lg:w-[350px] lg:max-w-[350px] shrink-0 flex flex-col gap-3.5">
              {/* Top Utility Strip */}
              <div className="flex items-center justify-between gap-3 px-1">
                <div className="min-w-0">
                  <h1
                    className="text-lg font-bold text-[#FAF3EA] leading-tight truncate"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {activePreset.name}
                  </h1>
                  <p className="text-xs text-[#BDA995] font-mono tabular-nums">
                    Turn {turnCount} · {settings.finishRule === 'exact' ? 'Exact 100' : settings.finishRule === 'bounce' ? 'Bounce Back' : 'Any ≥ 100'}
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
                {players.map((p, idx) => {
                  const isTurn = idx === activeIndex && !winner;
                  return (
                    <div
                      key={p.config.id}
                      className={`flex items-center justify-between gap-3 px-3 py-2 rounded-lg transition-colors duration-150 ${
                        isTurn
                          ? 'bg-[#36261C] ring-1 ring-amber-400/55'
                          : 'bg-transparent'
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
                            {p.config.isBot && (
                              <span className="text-[11px] text-[#9A8775]">· Bot</span>
                            )}
                          </div>
                          {isTurn && (
                            <span className="block text-[11px] text-amber-300 leading-tight">
                              {p.config.isBot ? 'Bot Turn' : 'Your Turn'}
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

              {/* Recent Move Chronicle */}
              <div className="rounded-xl bg-[#201611]/90 p-3.5 ring-1 ring-amber-200/10 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs text-[#9E8B77]">
                  <span className="font-semibold text-[#CBB8A3]">Recent Moves</span>
                  <span>Hover snakes or ladders to trace</span>
                </div>

                {moveLog.length === 0 ? (
                  <p className="text-xs text-[#8D7A67] py-1">
                    No rolls yet. Land on ladders to climb or avoid serpent mouths.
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

      {/* Pause & Victory Modals */}
      {gameState === 'PAUSED' && (
        <PauseModal
          isMuted={isMuted}
          onToggleMute={toggleMute}
          onResume={() => {
            soundEngine.playUiClick();
            setGameState('PLAYING');
          }}
          onRestart={() => startNewMatch()}
          onQuitToTitle={handleQuitToTitle}
        />
      )}

      {gameState === 'GAME_OVER' && winner && (
        <VictoryModal
          winner={winner}
          players={players}
          totalTurns={turnCount}
          records={records}
          onPlayAgain={() => startNewMatch()}
          onChangeSetup={handleQuitToTitle}
        />
      )}
    </div>
  );
}
