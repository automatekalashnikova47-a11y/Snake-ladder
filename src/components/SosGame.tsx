import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  ArrowLeft,
  Bot,
  Check,
  Clock,
  Copy,
  Flame,
  Globe,
  History,
  LogIn,
  RotateCcw,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  claimSosTimeoutWin,
  commitSosMove,
  createSosRoom,
  joinSosRoom,
  leaveSosRoom,
  rematchSosRoom,
  saveUserMatchHistory,
  subscribeToSosRoom,
} from '../services/multiplayer';
import {
  SosCell,
  SosGridSize,
  SosLetter,
  SosLine,
  SosPlayMode,
  SosRoomDoc,
} from '../types/game';
import { soundEngine } from '../utils/sound';
import { ArcadeStreakSummary, getArcadeStreaks, recordArcadeOutcome } from '../utils/streaks';
import { MatchOutcomeOverlay } from './MatchOutcomeOverlay';

interface SosGameProps {
  localPlayerId: string;
  initialOnlineCode?: string;
  authUser: FirebaseUser | null;
  isMuted: boolean;
  onToggleMute: () => void;
  onGoogleSignIn: () => Promise<FirebaseUser | null>;
  onOpenHistory: () => void;
  onBackToPortal: () => void;
}

type BotLevel = 'casual' | 'master';

const RAYS: Array<[number, number]> = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

const AXES: Array<[number, number]> = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

function findNewSosLines(
  board: SosCell[],
  gridSize: SosGridSize,
  index: number,
  letter: SosLetter,
  owner: 1 | 2
): SosLine[] {
  const row = Math.floor(index / gridSize);
  const col = index % gridSize;
  const found: SosLine[] = [];

  const inBounds = (r: number, c: number) =>
    r >= 0 && r < gridSize && c >= 0 && c < gridSize;

  if (letter === 'S') {
    for (const [dr, dc] of RAYS) {
      const r1 = row + dr;
      const c1 = col + dc;
      const r2 = row + dr * 2;
      const c2 = col + dc * 2;
      if (!inBounds(r1, c1) || !inBounds(r2, c2)) continue;
      const i1 = r1 * gridSize + c1;
      const i2 = r2 * gridSize + c2;
      if (board[i1] === 'O' && board[i2] === 'S') {
        found.push({ owner, a: index, b: i1, c: i2 });
      }
    }
  } else {
    for (const [dr, dc] of AXES) {
      const rA = row - dr;
      const cA = col - dc;
      const rB = row + dr;
      const cB = col + dc;
      if (!inBounds(rA, cA) || !inBounds(rB, cB)) continue;
      const iA = rA * gridSize + cA;
      const iB = rB * gridSize + cB;
      if (board[iA] === 'S' && board[iB] === 'S') {
        found.push({ owner, a: iA, b: index, c: iB });
      }
    }
  }

  return found;
}

function countLocalThreatsNearMove(
  board: SosCell[],
  gridSize: SosGridSize,
  placedIndex: number
): number {
  const row = Math.floor(placedIndex / gridSize);
  const col = placedIndex % gridSize;
  const visited = new Set<number>();
  let threats = 0;

  for (const [dr, dc] of RAYS) {
    for (const dist of [1, 2]) {
      const nr = row + dr * dist;
      const nc = col + dc * dist;
      if (nr < 0 || nr >= gridSize || nc < 0 || nc >= gridSize) continue;
      const idx = nr * gridSize + nc;
      if (board[idx] !== '' || visited.has(idx)) continue;
      visited.add(idx);

      for (const letter of ['S', 'O'] as SosLetter[]) {
        const testBoard = [...board];
        testBoard[idx] = letter;
        if (findNewSosLines(testBoard, gridSize, idx, letter, 1).length > 0) {
          threats += 1;
          break;
        }
      }
    }
  }
  return threats;
}

function chooseSosBotMove(
  board: SosCell[],
  gridSize: SosGridSize,
  level: BotLevel
): { index: number; letter: SosLetter } | null {
  const emptyIndices = board
    .map((v, i) => (v === '' ? i : -1))
    .filter((i) => i !== -1);
  if (emptyIndices.length === 0) return null;

  if (level === 'casual' && Math.random() < 0.45) {
    const idx = emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
    const letter: SosLetter = Math.random() < 0.5 ? 'S' : 'O';
    return { index: idx, letter };
  }

  let bestMoves: Array<{ index: number; letter: SosLetter; score: number }> = [];
  let maxScore = -Infinity;

  for (const idx of emptyIndices) {
    for (const letter of ['S', 'O'] as SosLetter[]) {
      const nextBoard = [...board];
      nextBoard[idx] = letter;
      const formed = findNewSosLines(nextBoard, gridSize, idx, letter, 2).length;

      let evalScore = formed * 100;
      if (formed === 0 && level === 'master') {
        const threats = countLocalThreatsNearMove(nextBoard, gridSize, idx);
        evalScore -= threats * 25;
      }

      if (evalScore > maxScore) {
        maxScore = evalScore;
        bestMoves = [{ index: idx, letter, score: evalScore }];
      } else if (evalScore === maxScore) {
        bestMoves.push({ index: idx, letter, score: evalScore });
      }
    }
  }

  const pick = bestMoves[Math.floor(Math.random() * bestMoves.length)];
  return pick ? { index: pick.index, letter: pick.letter } : null;
}

function boardStringToArray(str: string, gridSize: SosGridSize): SosCell[] {
  const total = gridSize * gridSize;
  return Array.from({ length: total }, (_, i) => {
    const ch = str[i];
    return ch === 'S' || ch === 'O' ? ch : '';
  });
}

function boardArrayToString(arr: SosCell[]): string {
  return arr.map((c) => (c === 'S' || c === 'O' ? c : '.')).join('');
}

function parseScoredLines(raw: string): SosLine[] {
  if (!raw) return [];
  return raw
    .split('|')
    .map((entry) => {
      const parts = entry.split(',').map((n) => Number(n));
      if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return null;
      return {
        owner: parts[0] === 2 ? 2 : 1,
        a: parts[1],
        b: parts[2],
        c: parts[3],
      } satisfies SosLine;
    })
    .filter((item): item is SosLine => item !== null);
}

function serializeScoredLines(lines: SosLine[]): string {
  return lines.map((l) => `${l.owner},${l.a},${l.b},${l.c}`).join('|');
}

export const SosGame: React.FC<SosGameProps> = ({
  localPlayerId,
  initialOnlineCode = '',
  authUser,
  isMuted,
  onToggleMute,
  onGoogleSignIn,
  onOpenHistory,
  onBackToPortal,
}) => {
  const [playMode, setPlayMode] = useState<SosPlayMode>(
    initialOnlineCode ? 'online' : 'bot'
  );
  const [gridSize, setGridSize] = useState<SosGridSize>(6);
  const [botLevel, setBotLevel] = useState<BotLevel>('master');
  const [selectedLetter, setSelectedLetter] = useState<SosLetter>('S');

  // Local / Bot State
  const [board, setBoard] = useState<SosCell[]>(() => Array(36).fill(''));
  const [turn, setTurn] = useState<1 | 2>(1);
  const [startingPlayer, setStartingPlayer] = useState<1 | 2>(1);
  const [localScores, setLocalScores] = useState({ p1: 0, p2: 0 });
  const [localLines, setLocalLines] = useState<SosLine[]>([]);
  const [moveCount, setMoveCount] = useState(0);
  const [isBotThinking, setIsBotThinking] = useState(false);

  // Interactive juice state
  const [lastPlacedIndex, setLastPlacedIndex] = useState<number | null>(null);
  const [comboBurst, setComboBurst] = useState<{
    id: number;
    text: string;
    tone: 'p1' | 'p2';
  } | null>(null);
  const [streakInfo, setStreakInfo] = useState<ArcadeStreakSummary>(() =>
    getArcadeStreaks()
  );
  const [dismissedOutcomeModal, setDismissedOutcomeModal] = useState(false);

  // Online State
  const [onlineName, setOnlineName] = useState(() =>
    authUser?.displayName ? authUser.displayName : 'Guest Player'
  );
  const [joinCodeInput, setJoinCodeInput] = useState(initialOnlineCode);
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [onlineRoom, setOnlineRoom] = useState<SosRoomDoc | null>(null);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [isSubmittingOnlineMove, setIsSubmittingOnlineMove] = useState(false);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState(30);
  const [historySaved, setHistorySaved] = useState(false);

  const savedMatchKeyRef = useRef<string>('');
  const streakMatchKeyRef = useRef<string>('');
  const prevBoardStrRef = useRef<string>('');
  const prevLinesCountRef = useRef<number>(0);
  const submittingMoveRef = useRef(false);
  const onlineRoomRef = useRef<SosRoomDoc | null>(null);
  onlineRoomRef.current = onlineRoom;
  const timeoutClaimedForTurnRef = useRef<string>('');

  const triggerComboBurst = useCallback((count: number, owner: 1 | 2) => {
    if (count <= 0) return;
    const label =
      count >= 3
        ? `MEGA +${count} SOS!`
        : count === 2
          ? 'DOUBLE SOS +2!'
          : '+1 SOS · Bonus Turn!';
    const id = Date.now();
    setComboBurst({ id, text: label, tone: owner === 1 ? 'p1' : 'p2' });
    window.setTimeout(() => {
      setComboBurst((prev) => (prev?.id === id ? null : prev));
    }, 1050);
  }, []);

  useEffect(() => {
    if (authUser?.displayName && onlineName === 'Guest Player') {
      setOnlineName(authUser.displayName);
    }
  }, [authUser, onlineName]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return;
      if (e.key === 's' || e.key === 'S') setSelectedLetter('S');
      if (e.key === 'o' || e.key === 'O') setSelectedLetter('O');
      if (e.key === ' ' || e.key === 'Tab') {
        if (e.key === ' ') {
          e.preventDefault();
          setSelectedLetter((prev) => (prev === 'S' ? 'O' : 'S'));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!activeRoomCode) return;
    const unsub = subscribeToSosRoom(
      activeRoomCode,
      (room) => {
        setOnlineRoom(room);
        if (!room) {
          setOnlineError('Room closed or not found.');
          setActiveRoomCode(null);
          return;
        }
        if (room.turnCount === 1 && room.status === 'playing') {
          timeoutClaimedForTurnRef.current = '';
          savedMatchKeyRef.current = '';
          streakMatchKeyRef.current = '';
          setHistorySaved(false);
          setDismissedOutcomeModal(false);
          setLastPlacedIndex(null);
        }
        const nextLines = parseScoredLines(room.scoredLines);
        if (room.board !== prevBoardStrRef.current) {
          // Find which cell changed for pop animation
          for (let i = 0; i < room.board.length; i++) {
            if (room.board[i] !== prevBoardStrRef.current[i] && room.board[i] !== '.') {
              setLastPlacedIndex(i);
              break;
            }
          }
          prevBoardStrRef.current = room.board;
          const addedCount = nextLines.length - prevLinesCountRef.current;

          if (room.status === 'finished') {
            if (room.winnerSymbol === 'DRAW') {
              soundEngine.playXoxDraw();
            } else {
              const mySym = room.hostId === localPlayerId ? 'HOST' : 'GUEST';
              if (room.winnerSymbol === mySym) soundEngine.playVictory();
              else soundEngine.playDefeat();
            }
          } else if (addedCount > 0) {
            soundEngine.playComboScore(addedCount);
            const owner = nextLines[nextLines.length - 1]?.owner || 1;
            triggerComboBurst(addedCount, owner);
          } else if (room.turnCount > 1) {
            soundEngine.playXoxPlace(room.activePlayerId === room.hostId ? 'X' : 'O');
          }
        }
        prevLinesCountRef.current = nextLines.length;
      },
      (err) => setOnlineError(err.message)
    );
    return unsub;
  }, [activeRoomCode, localPlayerId, triggerComboBurst]);

  useEffect(() => {
    const onPageHide = () => {
      const room = onlineRoomRef.current;
      if (room && room.status !== 'finished') {
        void leaveSosRoom({ room, playerId: localPlayerId });
      }
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [localPlayerId]);

  const isOnlineMatch = playMode === 'online' && Boolean(onlineRoom);
  const effectiveGridSize: SosGridSize =
    isOnlineMatch && onlineRoom ? onlineRoom.gridSize : gridSize;
  const activeBoard = useMemo(
    () =>
      isOnlineMatch && onlineRoom
        ? boardStringToArray(onlineRoom.board, onlineRoom.gridSize)
        : board,
    [board, isOnlineMatch, onlineRoom]
  );
  const activeLines = useMemo(
    () =>
      isOnlineMatch && onlineRoom
        ? parseScoredLines(onlineRoom.scoredLines)
        : localLines,
    [isOnlineMatch, localLines, onlineRoom]
  );
  const p1Score = isOnlineMatch && onlineRoom ? onlineRoom.hostScore : localScores.p1;
  const p2Score = isOnlineMatch && onlineRoom ? onlineRoom.guestScore : localScores.p2;

  const isBoardFull = useMemo(
    () => activeBoard.every((cell) => cell !== ''),
    [activeBoard]
  );

  const isFinished = isOnlineMatch
    ? onlineRoom?.status === 'finished'
    : isBoardFull;

  const isRoomClosed = Boolean(
    isOnlineMatch &&
      onlineRoom?.status === 'finished' &&
      onlineRoom.winnerName === 'Room Closed'
  );
  const isForfeitWin = Boolean(
    isOnlineMatch &&
      onlineRoom?.status === 'finished' &&
      !isRoomClosed &&
      !isBoardFull &&
      (onlineRoom.winnerSymbol === 'HOST' || onlineRoom.winnerSymbol === 'GUEST')
  );

  // 30-second turn timer during active online SOS match
  useEffect(() => {
    if (!isOnlineMatch || !onlineRoom || onlineRoom.status !== 'playing') {
      setTurnSecondsLeft(30);
      return;
    }

    const elapsedSec = onlineRoom.updatedAtMs
      ? Math.max(0, Math.min(28, Math.floor((Date.now() - onlineRoom.updatedAtMs) / 1000)))
      : 0;
    const deadlineMs = Date.now() + (30 - elapsedSec) * 1000;
    setTurnSecondsLeft(Math.max(0, 30 - elapsedSec));

    const timer = window.setInterval(() => {
      setTurnSecondsLeft(Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000)));
    }, 500);

    return () => window.clearInterval(timer);
  }, [
    isOnlineMatch,
    onlineRoom?.code,
    onlineRoom?.status,
    onlineRoom?.turnCount,
    onlineRoom?.activePlayerId,
  ]);

  useEffect(() => {
    if (
      !isOnlineMatch ||
      !onlineRoom ||
      onlineRoom.status !== 'playing' ||
      turnSecondsLeft > 0 ||
      onlineRoom.activePlayerId === localPlayerId
    ) {
      return;
    }
    const turnKey = `${onlineRoom.code}-${onlineRoom.turnCount}`;
    if (timeoutClaimedForTurnRef.current === turnKey) return;

    const grace = window.setTimeout(() => {
      const latest = onlineRoomRef.current;
      if (
        latest &&
        latest.status === 'playing' &&
        latest.turnCount === onlineRoom.turnCount &&
        latest.activePlayerId !== localPlayerId
      ) {
        timeoutClaimedForTurnRef.current = turnKey;
        void claimSosTimeoutWin({ room: latest, winnerPlayerId: localPlayerId }).catch(() => {
          timeoutClaimedForTurnRef.current = '';
        });
      }
    }, 1500);

    return () => window.clearTimeout(grace);
  }, [isOnlineMatch, localPlayerId, onlineRoom, turnSecondsLeft]);

  const myRole: 1 | 2 | null = useMemo(() => {
    if (!isOnlineMatch || !onlineRoom) return null;
    if (onlineRoom.hostId === localPlayerId) return 1;
    if (onlineRoom.guestId === localPlayerId) return 2;
    return null;
  }, [isOnlineMatch, localPlayerId, onlineRoom]);

  const activeTurnPlayer: 1 | 2 = isOnlineMatch && onlineRoom
    ? onlineRoom.activePlayerId === onlineRoom.hostId
      ? 1
      : 2
    : turn;

  const canHumanMove = useMemo(() => {
    if (isFinished || isBotThinking || isSubmittingOnlineMove) return false;
    if (playMode === 'online') {
      return Boolean(
        onlineRoom &&
          onlineRoom.status === 'playing' &&
          onlineRoom.activePlayerId === localPlayerId
      );
    }
    if (playMode === 'bot') {
      return turn === 1;
    }
    return true;
  }, [isBotThinking, isFinished, isSubmittingOnlineMove, localPlayerId, onlineRoom, playMode, turn]);

  const effectiveWinnerSymbol: 'HOST' | 'GUEST' | 'DRAW' | null = useMemo(() => {
    if (isOnlineMatch && onlineRoom?.status === 'finished') {
      return onlineRoom.winnerSymbol || 'DRAW';
    }
    if (!isFinished) return null;
    if (p1Score > p2Score) return 'HOST';
    if (p2Score > p1Score) return 'GUEST';
    return 'DRAW';
  }, [isFinished, isOnlineMatch, onlineRoom, p1Score, p2Score]);

  // Update real win streak once per finished match
  useEffect(() => {
    if (!isFinished || !effectiveWinnerSymbol || isRoomClosed) return;
    const roomCode = isOnlineMatch && onlineRoom ? onlineRoom.code : 'local';
    const totalMoves = isOnlineMatch && onlineRoom ? onlineRoom.turnCount : moveCount;
    const key = `sos-${effectiveGridSize}-${effectiveWinnerSymbol}-${totalMoves}-${roomCode}`;
    if (streakMatchKeyRef.current === key) return;
    streakMatchKeyRef.current = key;

    let outcome: 'win' | 'loss' | 'draw' = 'draw';
    if (effectiveWinnerSymbol !== 'DRAW') {
      if (isOnlineMatch) {
        const mySym = myRole === 1 ? 'HOST' : 'GUEST';
        outcome = mySym === effectiveWinnerSymbol ? 'win' : 'loss';
      } else if (playMode === 'bot') {
        outcome = effectiveWinnerSymbol === 'HOST' ? 'win' : 'loss';
      } else {
        outcome = 'win';
      }
    }
    setStreakInfo(recordArcadeOutcome('sos', outcome));
  }, [
    effectiveGridSize,
    effectiveWinnerSymbol,
    isFinished,
    isOnlineMatch,
    isRoomClosed,
    moveCount,
    myRole,
    onlineRoom,
    playMode,
  ]);

  const saveCurrentSosMatch = useCallback(
    async (user: FirebaseUser) => {
      if (!effectiveWinnerSymbol || isRoomClosed || effectiveWinnerSymbol === 'DRAW') return;
      const roomCode = isOnlineMatch && onlineRoom ? onlineRoom.code : '';
      const totalMoves =
        isOnlineMatch && onlineRoom ? onlineRoom.turnCount - 1 : moveCount;
      const key = `sos-${effectiveGridSize}-${effectiveWinnerSymbol}-${totalMoves}-${roomCode}`;
      if (savedMatchKeyRef.current === key) return;
      savedMatchKeyRef.current = key;

      let outcome: 'win' | 'loss' = 'loss';
      let winnerName = 'Winner';

      if (isOnlineMatch && onlineRoom) {
        const mySym = myRole === 1 ? 'HOST' : 'GUEST';
        outcome = mySym === effectiveWinnerSymbol ? 'win' : 'loss';
        winnerName =
          onlineRoom.winnerName ||
          (effectiveWinnerSymbol === 'HOST' ? onlineRoom.hostName : onlineRoom.guestName);
      } else {
        outcome = effectiveWinnerSymbol === 'HOST' ? 'win' : 'loss';
        winnerName =
          effectiveWinnerSymbol === 'HOST'
            ? playMode === 'bot'
              ? 'You'
              : 'Player 1'
            : playMode === 'bot'
              ? 'Reclan Bot'
              : 'Player 2';
      }

      try {
        await saveUserMatchHistory(user, {
          mode: isOnlineMatch ? 'online' : 'local',
          boardPreset: 'sos',
          outcome,
          winnerName,
          finalPosition: 0,
          rolls: totalMoves,
          laddersClimbed: p1Score,
          snakesBitten: p2Score,
          playerCount: 2,
          roomCode,
        });
        setHistorySaved(true);
      } catch {
        // non-fatal
      }
    },
    [
      effectiveGridSize,
      effectiveWinnerSymbol,
      isOnlineMatch,
      isRoomClosed,
      moveCount,
      myRole,
      onlineRoom,
      p1Score,
      p2Score,
      playMode,
    ]
  );

  useEffect(() => {
    if (effectiveWinnerSymbol && authUser && effectiveWinnerSymbol !== 'DRAW') {
      saveCurrentSosMatch(authUser);
    }
  }, [authUser, effectiveWinnerSymbol, saveCurrentSosMatch]);

  const resetLocalMatch = useCallback(
    (alternateStarter = true, forcedSize?: SosGridSize) => {
      soundEngine.unlock();
      soundEngine.playUiClick();
      const targetSize = forcedSize || gridSize;
      const nextStarter = alternateStarter ? (startingPlayer === 1 ? 2 : 1) : 1;
      setBoard(Array(targetSize * targetSize).fill(''));
      setLocalScores({ p1: 0, p2: 0 });
      setLocalLines([]);
      setTurn(nextStarter);
      setStartingPlayer(nextStarter);
      setMoveCount(0);
      setIsBotThinking(false);
      setLastPlacedIndex(null);
      setComboBurst(null);
      setDismissedOutcomeModal(false);
      setHistorySaved(false);
      savedMatchKeyRef.current = '';
      streakMatchKeyRef.current = '';
    },
    [gridSize, startingPlayer]
  );

  const handleCellPress = async (index: number, letterOverride?: SosLetter) => {
    if (!canHumanMove || activeBoard[index] !== '') return;
    soundEngine.unlock();
    const letter = letterOverride || selectedLetter;
    setLastPlacedIndex(index);

    if (isOnlineMatch && onlineRoom) {
      if (submittingMoveRef.current) return;
      submittingMoveRef.current = true;
      setIsSubmittingOnlineMove(true);
      setOnlineError(null);

      const owner: 1 | 2 = myRole === 2 ? 2 : 1;
      const nextBoard = [...activeBoard];
      nextBoard[index] = letter;

      const newLines = findNewSosLines(
        nextBoard,
        onlineRoom.gridSize,
        index,
        letter,
        owner
      );
      const nextLines = [...activeLines, ...newLines];
      const nextHostScore =
        onlineRoom.hostScore + (owner === 1 ? newLines.length : 0);
      const nextGuestScore =
        onlineRoom.guestScore + (owner === 2 ? newLines.length : 0);
      const boardFull = nextBoard.every((c) => c !== '');
      const scored = newLines.length > 0;

      const nextActiveId =
        scored && !boardFull
          ? onlineRoom.activePlayerId
          : owner === 1
            ? onlineRoom.guestId
            : onlineRoom.hostId;

      let winnerSymbol: '' | 'HOST' | 'GUEST' | 'DRAW' = '';
      let winnerName = '';
      if (boardFull) {
        if (nextHostScore > nextGuestScore) {
          winnerSymbol = 'HOST';
          winnerName = onlineRoom.hostName;
        } else if (nextGuestScore > nextHostScore) {
          winnerSymbol = 'GUEST';
          winnerName = onlineRoom.guestName;
        } else {
          winnerSymbol = 'DRAW';
          winnerName = 'Draw';
        }
      }

      if (boardFull) {
        if (winnerSymbol === 'DRAW') soundEngine.playXoxDraw();
        else if (
          (owner === 1 && winnerSymbol === 'HOST') ||
          (owner === 2 && winnerSymbol === 'GUEST')
        ) {
          soundEngine.playVictory();
        } else {
          soundEngine.playDefeat();
        }
      } else if (scored) {
        soundEngine.playComboScore(newLines.length);
        triggerComboBurst(newLines.length, owner);
      } else {
        soundEngine.playXoxPlace(owner === 1 ? 'X' : 'O');
      }

      const prevBoardSnap = prevBoardStrRef.current;
      const prevLinesSnap = prevLinesCountRef.current;
      const nextBoardStr = boardArrayToString(nextBoard);
      prevBoardStrRef.current = nextBoardStr;
      prevLinesCountRef.current = nextLines.length;

      try {
        await commitSosMove({
          roomCode: onlineRoom.code,
          board: nextBoardStr,
          hostScore: nextHostScore,
          guestScore: nextGuestScore,
          scoredLines: serializeScoredLines(nextLines),
          activePlayerId: nextActiveId,
          turnCount: onlineRoom.turnCount + 1,
          status: boardFull ? 'finished' : 'playing',
          winnerSymbol,
          winnerName,
        });
      } catch (err) {
        prevBoardStrRef.current = prevBoardSnap;
        prevLinesCountRef.current = prevLinesSnap;
        setOnlineError(err instanceof Error ? err.message : 'Could not sync move.');
      } finally {
        submittingMoveRef.current = false;
        setIsSubmittingOnlineMove(false);
      }
      return;
    }

    const nextBoard = [...board];
    nextBoard[index] = letter;
    const newLines = findNewSosLines(nextBoard, gridSize, index, letter, turn);
    const nextLines = [...localLines, ...newLines];
    const nextScores = {
      p1: localScores.p1 + (turn === 1 ? newLines.length : 0),
      p2: localScores.p2 + (turn === 2 ? newLines.length : 0),
    };
    const boardFull = nextBoard.every((c) => c !== '');

    setBoard(nextBoard);
    setLocalLines(nextLines);
    setLocalScores(nextScores);
    setMoveCount((c) => c + 1);

    if (boardFull) {
      if (nextScores.p1 === nextScores.p2) {
        soundEngine.playXoxDraw();
      } else if (playMode === 'bot' && nextScores.p2 > nextScores.p1) {
        soundEngine.playDefeat();
      } else {
        soundEngine.playVictory();
      }
    } else if (newLines.length > 0) {
      soundEngine.playComboScore(newLines.length);
      triggerComboBurst(newLines.length, turn);
    } else {
      soundEngine.playXoxPlace(turn === 1 ? 'X' : 'O');
      setTurn(turn === 1 ? 2 : 1);
    }
  };

  // Bot turn loop
  useEffect(() => {
    if (playMode !== 'bot' || turn !== 2 || isBoardFull) return;
    setIsBotThinking(true);
    const timer = window.setTimeout(() => {
      const move = chooseSosBotMove(board, gridSize, botLevel);
      if (move) {
        setLastPlacedIndex(move.index);
        const nextBoard = [...board];
        nextBoard[move.index] = move.letter;
        const newLines = findNewSosLines(nextBoard, gridSize, move.index, move.letter, 2);
        const nextLines = [...localLines, ...newLines];
        const nextScores = {
          p1: localScores.p1,
          p2: localScores.p2 + newLines.length,
        };
        const boardFull = nextBoard.every((c) => c !== '');

        setBoard(nextBoard);
        setLocalLines(nextLines);
        setLocalScores(nextScores);
        setMoveCount((c) => c + 1);

        if (boardFull) {
          if (nextScores.p1 === nextScores.p2) soundEngine.playXoxDraw();
          else if (nextScores.p2 > nextScores.p1) soundEngine.playDefeat();
          else soundEngine.playVictory();
        } else if (newLines.length > 0) {
          soundEngine.playComboScore(newLines.length);
          triggerComboBurst(newLines.length, 2);
        } else {
          soundEngine.playXoxPlace('O');
          setTurn(1);
        }
      }
      setIsBotThinking(false);
    }, gridSize === 10 ? 340 : 420);

    return () => {
      window.clearTimeout(timer);
      setIsBotThinking(false);
    };
  }, [board, botLevel, gridSize, isBoardFull, localLines, localScores.p1, localScores.p2, playMode, triggerComboBurst, turn]);

  const handleCreateRoom = async () => {
    soundEngine.unlock();
    setOnlineBusy(true);
    setOnlineError(null);
    setHistorySaved(false);
    setDismissedOutcomeModal(false);
    savedMatchKeyRef.current = '';
    streakMatchKeyRef.current = '';
    try {
      const code = await createSosRoom(localPlayerId, gridSize, onlineName);
      prevBoardStrRef.current = '.'.repeat(gridSize * gridSize);
      prevLinesCountRef.current = 0;
      setActiveRoomCode(code);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to create SOS room.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleJoinRoom = async () => {
    soundEngine.unlock();
    setOnlineBusy(true);
    setOnlineError(null);
    setHistorySaved(false);
    setDismissedOutcomeModal(false);
    savedMatchKeyRef.current = '';
    streakMatchKeyRef.current = '';
    try {
      const code = await joinSosRoom(localPlayerId, joinCodeInput, onlineName);
      prevBoardStrRef.current = '';
      prevLinesCountRef.current = 0;
      setActiveRoomCode(code);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to join SOS room.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleRematchOnline = async () => {
    if (!onlineRoom) return;
    soundEngine.unlock();
    soundEngine.playUiClick();
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      await rematchSosRoom(onlineRoom);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Could not start rematch.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleLeaveRoom = () => {
    soundEngine.playUiClick();
    if (onlineRoom && onlineRoom.status !== 'finished') {
      void leaveSosRoom({ room: onlineRoom, playerId: localPlayerId });
    }
    setActiveRoomCode(null);
    setOnlineRoom(null);
    setOnlineError(null);
    setHistorySaved(false);
    setDismissedOutcomeModal(false);
  };

  const handleBackToGames = () => {
    soundEngine.playUiClick();
    if (onlineRoom && onlineRoom.status !== 'finished') {
      void leaveSosRoom({ room: onlineRoom, playerId: localPlayerId });
    }
    setActiveRoomCode(null);
    setOnlineRoom(null);
    onBackToPortal();
  };

  const copyInviteLink = async () => {
    if (!onlineRoom) return;
    const url = `${window.location.origin}${window.location.pathname}?game=sos&room=${onlineRoom.code}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // ignore
    }
    soundEngine.playUiClick();
    setCopiedInvite(true);
    window.setTimeout(() => setCopiedInvite(false), 2000);
  };

  const statusHeadline = useMemo(() => {
    if (isOnlineMatch && onlineRoom) {
      if (onlineRoom.status === 'waiting') return 'Waiting for opponent to join...';
      if (onlineRoom.status === 'finished') {
        if (isRoomClosed) return 'Host closed the room.';
        if (isForfeitWin) return `${onlineRoom.winnerName} Wins (Opponent Left / Timed Out)!`;
        if (onlineRoom.winnerSymbol === 'DRAW') return `Tie Game (${p1Score}–${p2Score})!`;
        return `${onlineRoom.winnerName} Wins (${p1Score}–${p2Score})!`;
      }
      const myTurn = onlineRoom.activePlayerId === localPlayerId;
      const whoseName =
        onlineRoom.activePlayerId === onlineRoom.hostId
          ? onlineRoom.hostName
          : onlineRoom.guestName;
      return myTurn ? `Your Turn · Place ${selectedLetter}` : `${whoseName}'s Turn`;
    }

    if (isFinished) {
      if (p1Score > p2Score) return playMode === 'bot' ? `You Win (${p1Score}–${p2Score})!` : `Player 1 Wins (${p1Score}–${p2Score})!`;
      if (p2Score > p1Score) return playMode === 'bot' ? `Bot Wins (${p2Score}–${p1Score})!` : `Player 2 Wins (${p2Score}–${p1Score})!`;
      return `Tie Game (${p1Score}–${p2Score})!`;
    }
    if (isBotThinking) return 'Bot is thinking...';
    if (playMode === 'bot') return turn === 1 ? `Your Turn · Place ${selectedLetter}` : 'Bot Turn';
    return turn === 1 ? `Player 1 Turn · ${selectedLetter}` : `Player 2 Turn · ${selectedLetter}`;
  }, [
    isBotThinking,
    isFinished,
    isForfeitWin,
    isOnlineMatch,
    isRoomClosed,
    localPlayerId,
    onlineRoom,
    p1Score,
    p2Score,
    playMode,
    selectedLetter,
    turn,
  ]);

  const canRematchSameRoom = Boolean(
    isOnlineMatch &&
      onlineRoom?.status === 'finished' &&
      onlineRoom.guestId &&
      !isRoomClosed &&
      !isForfeitWin
  );

  const modalOutcomeData = useMemo(() => {
    if (!isFinished || !effectiveWinnerSymbol || isRoomClosed) return null;
    let outcome: 'win' | 'loss' | 'draw' = 'draw';
    let title = `Tie Game (${p1Score}–${p2Score})`;
    let subtitle = 'Dead even on the grid. Play a tiebreaker!';

    if (effectiveWinnerSymbol !== 'DRAW') {
      if (isOnlineMatch && onlineRoom) {
        const mySym = myRole === 1 ? 'HOST' : 'GUEST';
        const iWon = mySym === effectiveWinnerSymbol;
        outcome = iWon ? 'win' : 'loss';
        title = iWon ? 'Victory!' : `${onlineRoom.winnerName} Wins`;
        subtitle = isForfeitWin
          ? 'Your opponent disconnected or ran out of time.'
          : iWon
            ? 'Sharp combos! Ready to defend your crown?'
            : 'Close battle — hit Rematch to take the next game!';
      } else if (playMode === 'bot') {
        const iWon = effectiveWinnerSymbol === 'HOST';
        outcome = iWon ? 'win' : 'loss';
        title = iWon ? 'You Beat the Bot!' : 'Bot Took This Match';
        subtitle = iWon
          ? 'Clean SOS strategy! Try 10×10 or keep your streak alive.'
          : 'Watch those open O traps — take an instant rematch!';
      } else {
        outcome = 'win';
        title = effectiveWinnerSymbol === 'HOST' ? 'Player 1 Wins!' : 'Player 2 Wins!';
        subtitle = 'Great duel! Swap who goes first and play again.';
      }
    }

    return {
      outcome,
      title,
      subtitle,
      scoreSummary: `${effectiveGridSize}×${effectiveGridSize} Grid · ${p1Score} – ${p2Score}`,
    };
  }, [
    effectiveGridSize,
    effectiveWinnerSymbol,
    isFinished,
    isForfeitWin,
    isOnlineMatch,
    isRoomClosed,
    myRole,
    onlineRoom,
    p1Score,
    p2Score,
    playMode,
  ]);

  const svgViewSize = effectiveGridSize * 100;
  const filledCount = useMemo(
    () => activeBoard.filter((c) => c !== '').length,
    [activeBoard]
  );

  return (
    <div className="w-full max-w-[1160px] mx-auto flex flex-col gap-5">
      <div className="rounded-3xl bg-white border border-[#D7E3F4] shadow-[0_10px_0_#D7E3F4] p-4 sm:p-6 lg:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-9 items-center">
          {/* Left: SOS Controls & Scoreboard */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <button
                  type="button"
                  onClick={handleBackToGames}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-[#F1F6FC] hover:bg-[#E4EEF9] border border-[#D7E3F4] text-xs font-bold text-slate-700 hover:text-[#0066FF] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Games</span>
                </button>
                {streakInfo.currentStreak >= 1 && (
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-600 tabular-nums">
                    <Flame className="w-3.5 h-3.5 fill-amber-500 text-amber-600" />
                    <span>{streakInfo.currentStreak} Streak</span>
                  </span>
                )}
              </div>
              <h1
                className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                SOS Strategy
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                Form <strong className="text-slate-800">S-O-S</strong> in any line to score +1 and earn an immediate bonus turn!
              </p>
            </div>

            {/* 3-Tab Mode Selector */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F1F6FC] border border-[#DCE6F5]">
              {(
                [
                  { id: 'bot', label: 'vs Bot', icon: Bot },
                  { id: 'local', label: '2P Local', icon: Users },
                  { id: 'online', label: 'Online', icon: Globe },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    if (id !== 'online' && activeRoomCode) handleLeaveRoom();
                    setPlayMode(id);
                    if (id !== 'online') resetLocalMatch(false);
                  }}
                  className={`min-h-[40px] px-2.5 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    playMode === id
                      ? 'bg-[#0066FF] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {/* Grid Size Selector (5x5, 6x6, 10x10) */}
            {!isOnlineMatch && (
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { size: 5 as SosGridSize, label: '5×5 Fast' },
                    { size: 6 as SosGridSize, label: '6×6 Classic' },
                    { size: 10 as SosGridSize, label: '10×10 Grand' },
                  ] as const
                ).map(({ size, label }) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => {
                      setGridSize(size);
                      resetLocalMatch(false, size);
                    }}
                    className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                      gridSize === size
                        ? 'bg-amber-50 border-amber-400 text-amber-900 shadow-[0_3px_0_#FCD34D]'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {/* Bot Level */}
            {playMode === 'bot' && (
              <div className="flex items-center justify-between rounded-xl bg-[#F8FAFC] px-3.5 py-2.5 border border-slate-200">
                <span className="text-xs font-semibold text-slate-600">Bot Level</span>
                <div className="flex items-center gap-1.5">
                  {(['casual', 'master'] as BotLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setBotLevel(lvl);
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold capitalize transition-colors cursor-pointer ${
                        botLevel === lvl
                          ? 'bg-slate-900 text-white'
                          : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Online Room Panel */}
            {playMode === 'online' && (
              <div className="rounded-2xl bg-[#F4F8FF] border border-[#D7E3F4] p-4 flex flex-col gap-3">
                {onlineRoom ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="block text-[11px] font-medium text-slate-500">
                          Room Code · {onlineRoom.gridSize}×{onlineRoom.gridSize} SOS
                        </span>
                        <span className="font-mono text-2xl font-extrabold tracking-widest text-[#0066FF] tabular-nums">
                          {onlineRoom.code}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={copyInviteLink}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedInvite ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Invite</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-xl bg-white px-3 py-2 border border-rose-200 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="block text-[10px] font-bold text-rose-500">Host</span>
                          <span className="font-bold text-slate-900 truncate block">
                            {onlineRoom.hostName}
                          </span>
                        </div>
                        <span className="font-mono text-lg font-extrabold text-rose-600 tabular-nums">
                          {onlineRoom.hostScore}
                        </span>
                      </div>
                      <div className="rounded-xl bg-white px-3 py-2 border border-blue-200 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="block text-[10px] font-bold text-blue-600">Guest</span>
                          <span className="font-bold text-slate-900 truncate block">
                            {onlineRoom.guestName || 'Waiting...'}
                          </span>
                        </div>
                        <span className="font-mono text-lg font-extrabold text-blue-600 tabular-nums">
                          {onlineRoom.guestScore}
                        </span>
                      </div>
                    </div>

                    {onlineError && (
                      <p className="text-xs text-rose-600 font-medium">{onlineError}</p>
                    )}

                    <button
                      type="button"
                      onClick={handleLeaveRoom}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      Leave Room
                    </button>
                  </>
                ) : (
                  <>
                    <div className="flex flex-col gap-1">
                      <label htmlFor="sos-name" className="text-xs font-semibold text-slate-600">
                        Nickname
                      </label>
                      <input
                        id="sos-name"
                        type="text"
                        maxLength={24}
                        value={onlineName}
                        onChange={(e) => setOnlineName(e.target.value)}
                        placeholder="Guest Player"
                        className="w-full min-h-[40px] rounded-xl bg-white px-3 py-2 text-sm font-medium text-slate-900 border border-slate-200 focus:outline-none focus:border-[#0066FF]"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={6}
                        value={joinCodeInput}
                        onChange={(e) =>
                          setJoinCodeInput(
                            e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                          )
                        }
                        placeholder="ROOM CODE"
                        className="flex-1 min-h-[40px] rounded-xl bg-white px-3 py-2 font-mono text-sm font-bold tracking-widest uppercase text-slate-900 border border-slate-200 focus:outline-none focus:border-[#0066FF]"
                      />
                      <button
                        type="button"
                        onClick={handleJoinRoom}
                        disabled={onlineBusy || joinCodeInput.trim().length !== 6}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                      >
                        Join
                      </button>
                    </div>

                    {onlineError && (
                      <p className="text-xs text-rose-600 font-medium">{onlineError}</p>
                    )}

                    <button
                      type="button"
                      onClick={handleCreateRoom}
                      disabled={onlineBusy}
                      className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] text-white font-extrabold text-sm shadow-[0_4px_0_#0044AA] active:translate-y-0.5 transition-all cursor-pointer"
                    >
                      {onlineBusy ? 'Creating...' : `Create ${gridSize}×${gridSize} Online Room`}
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Local / Bot Scoreboard */}
            {playMode !== 'online' && (
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#F8FAFC] border border-slate-200 p-3 text-center">
                <div
                  className={`rounded-xl bg-white py-2 px-3 border-2 transition-colors ${
                    turn === 1 && !isFinished ? 'border-rose-400 shadow-xs' : 'border-rose-100'
                  }`}
                >
                  <span className="block text-[11px] font-bold text-rose-500">
                    {playMode === 'bot' ? 'You (Rose)' : 'Player 1 (Rose)'}
                  </span>
                  <span className="font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
                    {p1Score}
                  </span>
                </div>
                <div
                  className={`rounded-xl bg-white py-2 px-3 border-2 transition-colors ${
                    turn === 2 && !isFinished ? 'border-blue-400 shadow-xs' : 'border-blue-100'
                  }`}
                >
                  <span className="block text-[11px] font-bold text-blue-600">
                    {playMode === 'bot' ? 'Bot (Blue)' : 'Player 2 (Blue)'}
                  </span>
                  <span className="font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
                    {p2Score}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Right: Interactive SOS Grid Stage */}
          <div className="lg:col-span-7 flex flex-col items-center gap-3">
            {/* Status & Action Banner */}
            <div
              className={`w-full ${
                effectiveGridSize === 10 ? 'max-w-[500px]' : 'max-w-[430px]'
              } flex items-center justify-between gap-3 rounded-2xl bg-[#F1F6FC] border border-[#D7E3F4] px-4 py-3`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {isFinished ? (
                  <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
                ) : (
                  <span
                    className={`w-3 h-3 rounded-full shrink-0 ${
                      activeTurnPlayer === 1 ? 'bg-rose-500' : 'bg-blue-600'
                    }`}
                  />
                )}
                <div className="min-w-0">
                  <span className="block text-sm sm:text-base font-extrabold text-slate-900 truncate">
                    {statusHeadline}
                  </span>
                  <span className="block text-[11px] text-slate-500 font-mono tabular-nums">
                    {filledCount}/{effectiveGridSize * effectiveGridSize} squares filled
                  </span>
                </div>
              </div>

              {isFinished && dismissedOutcomeModal && modalOutcomeData && (
                <button
                  type="button"
                  onClick={() => setDismissedOutcomeModal(false)}
                  className="shrink-0 min-h-[34px] px-2.5 py-1 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold cursor-pointer"
                >
                  Summary
                </button>
              )}

              {playMode !== 'online' ? (
                <button
                  type="button"
                  onClick={() => resetLocalMatch(true)}
                  className="shrink-0 min-h-[36px] px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isFinished ? 'Play Again' : 'Reset'}</span>
                </button>
              ) : isFinished ? (
                canRematchSameRoom ? (
                  <button
                    type="button"
                    disabled={onlineBusy}
                    onClick={handleRematchOnline}
                    className="shrink-0 min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] text-xs font-bold text-white flex items-center gap-1.5 shadow-[0_3px_0_#0044AA] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{onlineBusy ? 'Starting...' : 'Play Again'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleCreateRoom}
                    className="shrink-0 min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>New Room</span>
                  </button>
                )
              ) : onlineRoom?.status === 'playing' ? (
                turnSecondsLeft === 0 && onlineRoom.activePlayerId !== localPlayerId ? (
                  <button
                    type="button"
                    onClick={() =>
                      void claimSosTimeoutWin({ room: onlineRoom, winnerPlayerId: localPlayerId })
                    }
                    className="shrink-0 min-h-[34px] px-3 py-1 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Claim Win
                  </button>
                ) : (
                  <span
                    className={`shrink-0 inline-flex items-center gap-1 font-mono text-xs font-extrabold tabular-nums px-2.5 py-1 rounded-lg border ${
                      turnSecondsLeft <= 5
                        ? 'bg-rose-50 text-rose-600 border-rose-200'
                        : turnSecondsLeft <= 10
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-white text-slate-600 border-[#D7E3F4]'
                    }`}
                  >
                    <Clock className="w-3 h-3" />
                    <span>{turnSecondsLeft}s</span>
                  </span>
                )
              ) : null}
            </div>

            {/* Effortless S / O Picker */}
            <div
              className={`w-full ${
                effectiveGridSize === 10 ? 'max-w-[500px]' : 'max-w-[430px]'
              } flex flex-col gap-1.5`}
            >
              <div className="grid grid-cols-2 gap-2.5">
                {(['S', 'O'] as SosLetter[]).map((letter) => {
                  const active = selectedLetter === letter;
                  return (
                    <button
                      key={letter}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedLetter(letter);
                      }}
                      className={`min-h-[46px] rounded-2xl border-2 font-extrabold text-sm flex items-center justify-center gap-2 transition-all active:translate-y-0.5 cursor-pointer ${
                        active
                          ? letter === 'S'
                            ? 'bg-rose-600 border-rose-700 text-white shadow-[0_4px_0_#9F1239]'
                            : 'bg-blue-600 border-blue-700 text-white shadow-[0_4px_0_#1D4ED8]'
                          : 'bg-white border-[#D7E3F4] text-slate-700 hover:border-[#60A5FA]'
                      }`}
                    >
                      <span className="text-lg font-black">{letter}</span>
                      <span className="text-xs font-semibold opacity-90">Place {letter}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-center text-slate-500">
                Tip: Tap <strong>Space</strong> to flip S/O or right-click any square to place{' '}
                <strong>{selectedLetter === 'S' ? 'O' : 'S'}</strong> directly.
              </p>
            </div>

            {/* Interactive 5x5 / 6x6 / 10x10 Grid */}
            <div
              className={`relative w-full ${
                effectiveGridSize === 10 ? 'max-w-[500px] p-2 sm:p-3' : 'max-w-[430px] p-3 sm:p-3.5'
              } aspect-square rounded-3xl bg-[#E6EFFA] border-2 border-[#C7DAEE] shadow-[0_8px_0_#C7DAEE]`}
            >
              {comboBurst && (
                <div
                  key={comboBurst.id}
                  className={`pointer-events-none absolute left-1/2 top-1/2 z-20 px-4 py-2 rounded-2xl text-sm font-black text-white shadow-lg flex items-center gap-1.5 whitespace-nowrap animate-score-float ${
                    comboBurst.tone === 'p1' ? 'bg-rose-600' : 'bg-blue-600'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{comboBurst.text}</span>
                </div>
              )}

              <div
                className={`grid w-full h-full ${
                  effectiveGridSize === 10 ? 'gap-0.5 sm:gap-1' : 'gap-1.5 sm:gap-2'
                }`}
                style={{
                  gridTemplateColumns: `repeat(${effectiveGridSize}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${effectiveGridSize}, minmax(0, 1fr))`,
                }}
              >
                {activeBoard.map((cell, idx) => {
                  const clickable = canHumanMove && cell === '';
                  const isFresh = lastPlacedIndex === idx && cell !== '';

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={!clickable}
                      onClick={() => handleCellPress(idx)}
                      onContextMenu={(e) => {
                        if (!clickable) return;
                        e.preventDefault();
                        void handleCellPress(idx, selectedLetter === 'S' ? 'O' : 'S');
                      }}
                      aria-label={`Row ${Math.floor(idx / effectiveGridSize) + 1} Col ${(idx % effectiveGridSize) + 1}${cell ? `, ${cell}` : ', empty'}`}
                      className={`group relative flex items-center justify-center font-black transition-all duration-100 select-none ${
                        effectiveGridSize === 10
                          ? 'rounded-md sm:rounded-lg text-xs sm:text-base'
                          : effectiveGridSize === 6
                            ? 'rounded-xl text-xl sm:text-2xl'
                            : 'rounded-xl text-2xl sm:text-3xl'
                      } ${
                        cell
                          ? effectiveGridSize === 10
                            ? 'bg-white border border-[#D7E3F4] shadow-[0_2px_0_#D7E3F4]'
                            : 'bg-white border-2 border-[#D7E3F4] shadow-[0_3px_0_#D7E3F4]'
                          : clickable
                            ? effectiveGridSize === 10
                              ? 'bg-white/95 hover:bg-white border border-[#D7E3F4] hover:border-[#60A5FA] shadow-[0_2px_0_#D7E3F4] active:translate-y-0.5 cursor-pointer'
                              : 'bg-white/95 hover:bg-white border-2 border-[#D7E3F4] hover:border-[#60A5FA] shadow-[0_3px_0_#D7E3F4] active:translate-y-0.5 cursor-pointer'
                            : effectiveGridSize === 10
                              ? 'bg-white/75 border border-[#E2E8F0] cursor-default'
                              : 'bg-white/75 border-2 border-[#E2E8F0] cursor-default'
                      }`}
                    >
                      {cell ? (
                        <span
                          className={`${cell === 'S' ? 'text-rose-600' : 'text-blue-600'} ${
                            isFresh ? 'animate-mark-pop' : ''
                          }`}
                        >
                          {cell}
                        </span>
                      ) : clickable ? (
                        <span
                          className={`opacity-0 group-hover:opacity-25 transition-opacity ${
                            selectedLetter === 'S' ? 'text-rose-600' : 'text-blue-600'
                          }`}
                          aria-hidden="true"
                        >
                          {selectedLetter}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {/* Crisp SOS Scored Lines SVG Overlay */}
              {activeLines.length > 0 && (
                <svg
                  viewBox={`0 0 ${svgViewSize} ${svgViewSize}`}
                  className={`pointer-events-none absolute ${
                    effectiveGridSize === 10
                      ? 'inset-2 sm:inset-3 w-[calc(100%-1rem)] sm:w-[calc(100%-1.5rem)] h-[calc(100%-1rem)] sm:h-[calc(100%-1.5rem)]'
                      : 'inset-3 sm:inset-3.5 w-[calc(100%-1.5rem)] sm:w-[calc(100%-1.75rem)] h-[calc(100%-1.5rem)] sm:h-[calc(100%-1.75rem)]'
                  }`}
                  aria-hidden="true"
                >
                  {activeLines.map((line, idx) => {
                    const r1 = Math.floor(line.a / effectiveGridSize);
                    const c1 = line.a % effectiveGridSize;
                    const r2 = Math.floor(line.c / effectiveGridSize);
                    const c2 = line.c % effectiveGridSize;
                    return (
                      <line
                        key={`${line.a}-${line.b}-${line.c}-${idx}`}
                        x1={c1 * 100 + 50}
                        y1={r1 * 100 + 50}
                        x2={c2 * 100 + 50}
                        y2={r2 * 100 + 50}
                        stroke={line.owner === 1 ? '#F43F5E' : '#2563EB'}
                        strokeOpacity="0.68"
                        strokeWidth={effectiveGridSize === 10 ? '14' : '12'}
                        strokeLinecap="round"
                      />
                    );
                  })}
                </svg>
              )}
            </div>

            {isFinished && effectiveWinnerSymbol && effectiveWinnerSymbol !== 'DRAW' && (
              <div
                className={`w-full ${
                  effectiveGridSize === 10 ? 'max-w-[500px]' : 'max-w-[430px]'
                } text-center`}
              >
                {authUser ? (
                  <p className="text-xs font-semibold text-emerald-600">
                    {historySaved ? 'Result saved to your Match History.' : 'Saving match...'}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      const user = await onGoogleSignIn();
                      if (user) await saveCurrentSosMatch(user);
                    }}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5 text-[#0066FF]" />
                    <span>Sign in with Google to save this win/loss</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Poki Utility Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white border border-[#D7E3F4] px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="font-bold text-slate-900">SOS Strategy</span>
          <span aria-hidden="true">·</span>
          <span>{effectiveGridSize}×{effectiveGridSize} Grid</span>
          <span aria-hidden="true">·</span>
          <span>S/O or Space to flip</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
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
            onClick={handleBackToGames}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-bold cursor-pointer"
          >
            All Games
          </button>
        </div>
      </div>

      {isFinished && !dismissedOutcomeModal && modalOutcomeData && (
        <MatchOutcomeOverlay
          outcome={modalOutcomeData.outcome}
          title={modalOutcomeData.title}
          subtitle={modalOutcomeData.subtitle}
          scoreSummary={modalOutcomeData.scoreSummary}
          streakInfo={streakInfo}
          primaryActionLabel={
            playMode !== 'online'
              ? 'Play Again'
              : canRematchSameRoom
                ? 'Play Again'
                : 'New Room'
          }
          primaryActionBusy={onlineBusy}
          secondaryActionLabel={playMode === 'online' ? 'Leave Room' : undefined}
          authUser={authUser}
          historySaved={historySaved}
          canSaveHistory={effectiveWinnerSymbol !== 'DRAW'}
          onPrimaryAction={() => {
            if (playMode !== 'online') {
              resetLocalMatch(true);
            } else if (canRematchSameRoom) {
              void handleRematchOnline();
            } else {
              void handleCreateRoom();
            }
          }}
          onSecondaryAction={playMode === 'online' ? handleLeaveRoom : undefined}
          onInspectBoard={() => setDismissedOutcomeModal(true)}
          onGoogleSignInAndSave={async () => {
            const user = await onGoogleSignIn();
            if (user) await saveCurrentSosMatch(user);
          }}
        />
      )}
    </div>
  );
};
