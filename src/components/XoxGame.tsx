import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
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
  Zap,
  ArrowLeft,
} from 'lucide-react';
import {
  claimXoxTimeoutWin,
  commitXoxMove,
  createXoxRoom,
  joinXoxRoom,
  leaveXoxRoom,
  rematchXoxRoom,
  saveUserMatchHistory,
  subscribeToXoxRoom,
} from '../services/multiplayer';
import {
  XoxBotDifficulty,
  XoxCell,
  XoxPlayMode,
  XoxRoomDoc,
  XoxVariant,
} from '../types/game';
import { soundEngine } from '../utils/sound';
import { ArcadeStreakSummary, getArcadeStreaks, recordArcadeOutcome } from '../utils/streaks';
import { MatchOutcomeOverlay } from './MatchOutcomeOverlay';

interface XoxGameProps {
  localPlayerId: string;
  initialOnlineCode?: string;
  authUser: FirebaseUser | null;
  isMuted: boolean;
  onToggleMute: () => void;
  onGoogleSignIn: () => Promise<FirebaseUser | null>;
  onOpenHistory: () => void;
  onBackToPortal: () => void;
}

const WIN_LINES: Array<[number, number, number]> = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

// Winning SVG line coordinates in a 300x300 grid viewBox (each cell center = 50, 150, 250)
const WIN_LINE_COORDS: Record<number, { x1: number; y1: number; x2: number; y2: number }> = {
  0: { x1: 28, y1: 50, x2: 272, y2: 50 },
  1: { x1: 28, y1: 150, x2: 272, y2: 150 },
  2: { x1: 28, y1: 250, x2: 272, y2: 250 },
  3: { x1: 50, y1: 28, x2: 50, y2: 272 },
  4: { x1: 150, y1: 28, x2: 150, y2: 272 },
  5: { x1: 250, y1: 28, x2: 250, y2: 272 },
  6: { x1: 30, y1: 30, x2: 270, y2: 270 },
  7: { x1: 270, y1: 30, x2: 30, y2: 270 },
};

function checkWinner(board: XoxCell[]): {
  winner: 'X' | 'O' | 'DRAW' | null;
  lineIndex: number | null;
  line: [number, number, number] | null;
} {
  for (let i = 0; i < WIN_LINES.length; i++) {
    const [a, b, c] = WIN_LINES[i];
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a] as 'X' | 'O', lineIndex: i, line: [a, b, c] };
    }
  }
  if (board.every((cell) => cell !== '')) {
    return { winner: 'DRAW', lineIndex: null, line: null };
  }
  return { winner: null, lineIndex: null, line: null };
}

function applyMoveState(
  board: XoxCell[],
  xQueue: number[],
  oQueue: number[],
  index: number,
  symbol: 'X' | 'O',
  variant: XoxVariant
): { nextBoard: XoxCell[]; nextXQueue: number[]; nextOQueue: number[] } {
  const nextBoard = [...board];

  if (variant !== 'bolt') {
    nextBoard[index] = symbol;
    return { nextBoard, nextXQueue: [], nextOQueue: [] };
  }

  let nextXQueue = [...xQueue];
  let nextOQueue = [...oQueue];

  const activeQ = symbol === 'X' ? nextXQueue : nextOQueue;
  if (activeQ.length >= 3) {
    const oldest = activeQ[0];
    nextBoard[oldest] = '';
    if (symbol === 'X') {
      nextXQueue = activeQ.slice(1);
    } else {
      nextOQueue = activeQ.slice(1);
    }
  }

  nextBoard[index] = symbol;
  if (symbol === 'X') {
    nextXQueue = [...nextXQueue, index];
  } else {
    nextOQueue = [...nextOQueue, index];
  }

  return { nextBoard, nextXQueue, nextOQueue };
}

function chooseBotMove(
  board: XoxCell[],
  xQueue: number[],
  oQueue: number[],
  variant: XoxVariant,
  difficulty: XoxBotDifficulty
): number {
  const emptyIndices = board
    .map((v, i) => (v === '' ? i : -1))
    .filter((i) => i !== -1);
  if (emptyIndices.length === 0) return -1;

  if (difficulty === 'casual' && Math.random() < 0.45) {
    return emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
  }

  // Classic minimax or depth-limited Bolt search
  const maxDepth = variant === 'bolt' ? 6 : 9;

  function scoreState(
    b: XoxCell[],
    xq: number[],
    oq: number[],
    isMaximizing: boolean,
    depth: number
  ): number {
    const res = checkWinner(b);
    if (res.winner === 'O') return 100 - depth;
    if (res.winner === 'X') return depth - 100;
    if (res.winner === 'DRAW' || depth >= maxDepth) return 0;

    const moves = b.map((v, i) => (v === '' ? i : -1)).filter((i) => i !== -1);
    if (isMaximizing) {
      let best = -Infinity;
      for (const m of moves) {
        const next = applyMoveState(b, xq, oq, m, 'O', variant);
        best = Math.max(best, scoreState(next.nextBoard, next.nextXQueue, next.nextOQueue, false, depth + 1));
      }
      return best;
    } else {
      let best = Infinity;
      for (const m of moves) {
        const next = applyMoveState(b, xq, oq, m, 'X', variant);
        best = Math.min(best, scoreState(next.nextBoard, next.nextXQueue, next.nextOQueue, true, depth + 1));
      }
      return best;
    }
  }

  let bestScore = -Infinity;
  let bestMoves: number[] = [];

  for (const idx of emptyIndices) {
    const next = applyMoveState(board, xQueue, oQueue, idx, 'O', variant);
    const val = scoreState(next.nextBoard, next.nextXQueue, next.nextOQueue, false, 0);
    if (val > bestScore) {
      bestScore = val;
      bestMoves = [idx];
    } else if (val === bestScore) {
      bestMoves.push(idx);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? emptyIndices[0];
}

function boardStringToArray(str: string): XoxCell[] {
  return Array.from({ length: 9 }, (_, i) => {
    const ch = str[i];
    return ch === 'X' || ch === 'O' ? ch : '';
  });
}

function boardArrayToString(arr: XoxCell[]): string {
  return arr.map((c) => (c === 'X' || c === 'O' ? c : '.')).join('');
}

function queueStringToArray(str: string): number[] {
  return str
    .split('')
    .map((c) => Number(c))
    .filter((n) => !Number.isNaN(n) && n >= 0 && n <= 8);
}

export const XoxGame: React.FC<XoxGameProps> = ({
  localPlayerId,
  initialOnlineCode = '',
  authUser,
  isMuted,
  onToggleMute,
  onGoogleSignIn,
  onOpenHistory,
  onBackToPortal,
}) => {
  const [playMode, setPlayMode] = useState<XoxPlayMode>(
    initialOnlineCode ? 'online' : 'bot'
  );
  const [variant, setVariant] = useState<XoxVariant>('classic');
  const [difficulty, setDifficulty] = useState<XoxBotDifficulty>('master');

  // Local & Bot state
  const [board, setBoard] = useState<XoxCell[]>(Array(9).fill(''));
  const [xQueue, setXQueue] = useState<number[]>([]);
  const [oQueue, setOQueue] = useState<number[]>([]);
  const [turn, setTurn] = useState<'X' | 'O'>('X');
  const [moveCount, setMoveCount] = useState(0);
  const [startingTurn, setStartingTurn] = useState<'X' | 'O'>('X');
  const [scores, setScores] = useState({ x: 0, o: 0, draws: 0 });
  const [isBotThinking, setIsBotThinking] = useState(false);

  // Online state (login-free!)
  const [onlineName, setOnlineName] = useState(() =>
    authUser?.displayName ? authUser.displayName : 'Guest Player'
  );
  const [joinCodeInput, setJoinCodeInput] = useState(initialOnlineCode);
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [onlineRoom, setOnlineRoom] = useState<XoxRoomDoc | null>(null);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // History & juice state
  const [historySaved, setHistorySaved] = useState(false);
  const [isSubmittingOnlineMove, setIsSubmittingOnlineMove] = useState(false);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState(30);
  const [lastPlacedCell, setLastPlacedCell] = useState<number | null>(null);
  const [streakInfo, setStreakInfo] = useState<ArcadeStreakSummary>(() =>
    getArcadeStreaks()
  );
  const [dismissedOutcomeModal, setDismissedOutcomeModal] = useState(false);
  const savedMatchKeyRef = useRef<string>('');
  const streakMatchKeyRef = useRef<string>('');
  const prevBoardStrRef = useRef<string>('.........');
  const submittingMoveRef = useRef(false);
  const onlineRoomRef = useRef<XoxRoomDoc | null>(null);
  onlineRoomRef.current = onlineRoom;
  const timeoutClaimedForTurnRef = useRef<string>('');

  useEffect(() => {
    if (authUser?.displayName && onlineName === 'Guest Player') {
      setOnlineName(authUser.displayName);
    }
  }, [authUser, onlineName]);

  useEffect(() => {
    if (!activeRoomCode) return;
    const unsub = subscribeToXoxRoom(
      activeRoomCode,
      (room) => {
        setOnlineRoom(room);
        if (!room) {
          setOnlineError('Room closed or not found.');
          setActiveRoomCode(null);
          return;
        }
        if (room.turnCount === 1 && room.status === 'playing' && room.board === '.........') {
          timeoutClaimedForTurnRef.current = '';
          savedMatchKeyRef.current = '';
          streakMatchKeyRef.current = '';
          setHistorySaved(false);
          setDismissedOutcomeModal(false);
          setLastPlacedCell(null);
        }
        if (room.board !== prevBoardStrRef.current) {
          for (let i = 0; i < 9; i++) {
            if (room.board[i] !== prevBoardStrRef.current[i] && room.board[i] !== '.') {
              setLastPlacedCell(i);
              break;
            }
          }
          prevBoardStrRef.current = room.board;
          if (room.winnerSymbol === 'X' || room.winnerSymbol === 'O') {
            const mySym = room.hostId === localPlayerId ? 'X' : 'O';
            if (room.winnerSymbol === mySym) soundEngine.playVictory();
            else soundEngine.playDefeat();
          } else if (room.winnerSymbol === 'DRAW') {
            soundEngine.playXoxDraw();
          } else if (room.board !== '.........') {
            soundEngine.playXoxPlace(room.turnCount % 2 === 0 ? 'X' : 'O');
          }
        }
      },
      (err) => setOnlineError(err.message)
    );
    return unsub;
  }, [activeRoomCode, localPlayerId]);

  // Ensure leaving/closing browser tab notifies opponent instead of leaving them waiting forever
  useEffect(() => {
    const onPageHide = () => {
      const room = onlineRoomRef.current;
      if (room && room.status !== 'finished') {
        void leaveXoxRoom({ room, playerId: localPlayerId });
      }
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [localPlayerId]);

  const isOnlineMatch = playMode === 'online' && Boolean(onlineRoom);
  const effectiveVariant = isOnlineMatch && onlineRoom ? onlineRoom.variant : variant;
  const activeBoard = useMemo(
    () =>
      isOnlineMatch && onlineRoom ? boardStringToArray(onlineRoom.board) : board,
    [board, isOnlineMatch, onlineRoom]
  );
  const activeXQueue = useMemo(
    () =>
      isOnlineMatch && onlineRoom ? queueStringToArray(onlineRoom.xQueue) : xQueue,
    [isOnlineMatch, onlineRoom, xQueue]
  );
  const activeOQueue = useMemo(
    () =>
      isOnlineMatch && onlineRoom ? queueStringToArray(onlineRoom.oQueue) : oQueue,
    [isOnlineMatch, onlineRoom, oQueue]
  );

  const result = useMemo(() => checkWinner(activeBoard), [activeBoard]);
  const isFinished = isOnlineMatch
    ? onlineRoom?.status === 'finished'
    : result.winner !== null;
  const effectiveWinnerSymbol: 'X' | 'O' | 'DRAW' | null = isOnlineMatch && onlineRoom?.status === 'finished'
    ? (onlineRoom.winnerSymbol || result.winner)
    : result.winner;
  const isRoomClosed = Boolean(
    isOnlineMatch &&
      onlineRoom?.status === 'finished' &&
      onlineRoom.winnerSymbol === 'DRAW' &&
      onlineRoom.winnerName === 'Room Closed'
  );
  const isForfeitWin = Boolean(
    isOnlineMatch &&
      onlineRoom?.status === 'finished' &&
      !isRoomClosed &&
      result.winner === null &&
      (onlineRoom.winnerSymbol === 'X' || onlineRoom.winnerSymbol === 'O')
  );

  // 30-second turn timer during active online XOX match so AFK/disconnected players never block forever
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
      const remaining = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setTurnSecondsLeft(remaining);
    }, 500);

    return () => window.clearInterval(timer);
  }, [isOnlineMatch, onlineRoom?.code, onlineRoom?.status, onlineRoom?.turnCount, onlineRoom?.activePlayerId]);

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
        void claimXoxTimeoutWin({ room: latest, winnerPlayerId: localPlayerId }).catch(() => {
          timeoutClaimedForTurnRef.current = '';
        });
      }
    }, 1500);

    return () => window.clearTimeout(grace);
  }, [isOnlineMatch, localPlayerId, onlineRoom, turnSecondsLeft]);

  const activeTurnSymbol: 'X' | 'O' = isOnlineMatch && onlineRoom
    ? onlineRoom.activePlayerId === onlineRoom.hostId
      ? 'X'
      : 'O'
    : turn;

  // Which cell is about to vanish next in Bolt mode
  const fadingCellIndex: number | null = useMemo(() => {
    if (effectiveVariant !== 'bolt' || isFinished) return null;
    if (activeTurnSymbol === 'X' && activeXQueue.length >= 3) {
      return activeXQueue[0];
    }
    if (activeTurnSymbol === 'O' && activeOQueue.length >= 3) {
      return activeOQueue[0];
    }
    return null;
  }, [activeOQueue, activeTurnSymbol, activeXQueue, effectiveVariant, isFinished]);

  const myOnlineSymbol: 'X' | 'O' | null = useMemo(() => {
    if (!isOnlineMatch || !onlineRoom) return null;
    if (onlineRoom.hostId === localPlayerId) return 'X';
    if (onlineRoom.guestId === localPlayerId) return 'O';
    return null;
  }, [isOnlineMatch, localPlayerId, onlineRoom]);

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
      return turn === 'X';
    }
    return true;
  }, [isBotThinking, isFinished, isSubmittingOnlineMove, localPlayerId, onlineRoom, playMode, turn]);

  const saveCurrentXoxMatch = useCallback(
    async (user: FirebaseUser) => {
      if (!effectiveWinnerSymbol || isRoomClosed) return;
      const roomCode = isOnlineMatch && onlineRoom ? onlineRoom.code : '';
      const totalMoves = isOnlineMatch && onlineRoom ? onlineRoom.turnCount - 1 : moveCount;
      const key = `xox-${effectiveVariant}-${effectiveWinnerSymbol}-${totalMoves}-${roomCode}`;
      if (savedMatchKeyRef.current === key) return;
      savedMatchKeyRef.current = key;

      let outcome: 'win' | 'loss' = 'loss';
      let winnerName = 'Draw';

      if (isOnlineMatch && onlineRoom) {
        if (effectiveWinnerSymbol === 'DRAW') {
          outcome = 'loss';
          winnerName = 'Draw';
        } else {
          const didWin = myOnlineSymbol === effectiveWinnerSymbol;
          outcome = didWin ? 'win' : 'loss';
          winnerName =
            onlineRoom.winnerName ||
            (effectiveWinnerSymbol === 'X' ? onlineRoom.hostName : onlineRoom.guestName);
        }
      } else {
        if (effectiveWinnerSymbol === 'X') {
          outcome = 'win';
          winnerName = playMode === 'bot' ? 'You (X)' : 'Player X';
        } else if (effectiveWinnerSymbol === 'O') {
          outcome = 'loss';
          winnerName = playMode === 'bot' ? 'Reclan Bot' : 'Player O';
        } else {
          outcome = 'loss';
          winnerName = 'Draw';
        }
      }

      try {
        await saveUserMatchHistory(user, {
          mode: isOnlineMatch ? 'online' : 'local',
          boardPreset: effectiveVariant === 'bolt' ? 'xox_bolt' : 'xox_classic',
          outcome,
          winnerName,
          finalPosition: 0,
          rolls: totalMoves,
          laddersClimbed: 0,
          snakesBitten: 0,
          playerCount: 2,
          roomCode,
        });
        setHistorySaved(true);
      } catch {
        // ignore non-fatal save errors
      }
    },
    [effectiveVariant, effectiveWinnerSymbol, isOnlineMatch, isRoomClosed, moveCount, myOnlineSymbol, onlineRoom, playMode]
  );

  // Auto-save XOX match result if signed in
  useEffect(() => {
    if (effectiveWinnerSymbol && authUser && effectiveWinnerSymbol !== 'DRAW') {
      saveCurrentXoxMatch(authUser);
    }
  }, [authUser, effectiveWinnerSymbol, saveCurrentXoxMatch]);

  useEffect(() => {
    if (!isFinished || !effectiveWinnerSymbol || isRoomClosed) return;
    const roomCode = isOnlineMatch && onlineRoom ? onlineRoom.code : 'local';
    const totalMoves = isOnlineMatch && onlineRoom ? onlineRoom.turnCount - 1 : moveCount;
    const key = `xox-${effectiveVariant}-${effectiveWinnerSymbol}-${totalMoves}-${roomCode}`;
    if (streakMatchKeyRef.current === key) return;
    streakMatchKeyRef.current = key;

    let outcome: 'win' | 'loss' | 'draw' = 'draw';
    if (effectiveWinnerSymbol !== 'DRAW') {
      if (isOnlineMatch) {
        outcome = myOnlineSymbol === effectiveWinnerSymbol ? 'win' : 'loss';
      } else if (playMode === 'bot') {
        outcome = effectiveWinnerSymbol === 'X' ? 'win' : 'loss';
      } else {
        outcome = 'win';
      }
    }
    setStreakInfo(recordArcadeOutcome('xox', outcome));
  }, [
    effectiveVariant,
    effectiveWinnerSymbol,
    isFinished,
    isOnlineMatch,
    isRoomClosed,
    moveCount,
    myOnlineSymbol,
    onlineRoom,
    playMode,
  ]);

  const resetLocalMatch = useCallback(
    (alternateStarter = true) => {
      soundEngine.unlock();
      soundEngine.playUiClick();
      const nextStarter = alternateStarter ? (startingTurn === 'X' ? 'O' : 'X') : 'X';
      setBoard(Array(9).fill(''));
      setXQueue([]);
      setOQueue([]);
      setTurn(nextStarter);
      setStartingTurn(nextStarter);
      setMoveCount(0);
      setIsBotThinking(false);
      setLastPlacedCell(null);
      setDismissedOutcomeModal(false);
      setHistorySaved(false);
      savedMatchKeyRef.current = '';
      streakMatchKeyRef.current = '';
    },
    [startingTurn]
  );

  const handleCellPress = async (index: number) => {
    if (!canHumanMove || activeBoard[index] !== '') return;
    soundEngine.unlock();
    setLastPlacedCell(index);

    if (isOnlineMatch && onlineRoom) {
      if (submittingMoveRef.current) return;
      submittingMoveRef.current = true;
      setIsSubmittingOnlineMove(true);
      setOnlineError(null);

      const symbol = myOnlineSymbol || 'X';
      const { nextBoard, nextXQueue, nextOQueue } = applyMoveState(
        activeBoard,
        activeXQueue,
        activeOQueue,
        index,
        symbol,
        onlineRoom.variant
      );
      const outcome = checkWinner(nextBoard);
      const nextPlayerId =
        symbol === 'X' ? onlineRoom.guestId : onlineRoom.hostId;
      const winnerSymbol = outcome.winner || '';
      const winnerName =
        winnerSymbol === 'X'
          ? onlineRoom.hostName
          : winnerSymbol === 'O'
            ? onlineRoom.guestName
            : winnerSymbol === 'DRAW'
              ? 'Draw'
              : '';

      if (outcome.winner === 'X' || outcome.winner === 'O') {
        soundEngine.playVictory();
      } else if (outcome.winner === 'DRAW') {
        soundEngine.playXoxDraw();
      } else {
        soundEngine.playXoxPlace(symbol);
      }

      const prevSnap = prevBoardStrRef.current;
      prevBoardStrRef.current = boardArrayToString(nextBoard);
      try {
        await commitXoxMove({
          roomCode: onlineRoom.code,
          board: boardArrayToString(nextBoard),
          xQueue: nextXQueue.join(''),
          oQueue: nextOQueue.join(''),
          activePlayerId: nextPlayerId,
          turnCount: onlineRoom.turnCount + 1,
          status: outcome.winner ? 'finished' : 'playing',
          winnerSymbol,
          winnerName,
        });
      } catch (err) {
        prevBoardStrRef.current = prevSnap;
        setOnlineError(err instanceof Error ? err.message : 'Could not sync move.');
      } finally {
        submittingMoveRef.current = false;
        setIsSubmittingOnlineMove(false);
      }
      return;
    }

    const { nextBoard, nextXQueue, nextOQueue } = applyMoveState(
      board,
      xQueue,
      oQueue,
      index,
      turn,
      variant
    );
    const outcome = checkWinner(nextBoard);

    setBoard(nextBoard);
    setXQueue(nextXQueue);
    setOQueue(nextOQueue);
    setMoveCount((c) => c + 1);

    if (outcome.winner === 'X') {
      soundEngine.playVictory();
      setScores((s) => ({ ...s, x: s.x + 1 }));
    } else if (outcome.winner === 'O') {
      soundEngine.playVictory();
      setScores((s) => ({ ...s, o: s.o + 1 }));
    } else if (outcome.winner === 'DRAW') {
      soundEngine.playXoxDraw();
      setScores((s) => ({ ...s, draws: s.draws + 1 }));
    } else {
      soundEngine.playXoxPlace(turn);
      setTurn(turn === 'X' ? 'O' : 'X');
    }
  };

  // Smart Bot turn loop
  useEffect(() => {
    if (
      playMode !== 'bot' ||
      turn !== 'O' ||
      result.winner !== null
    ) {
      return;
    }
    setIsBotThinking(true);
    const timer = window.setTimeout(() => {
      const botIndex = chooseBotMove(board, xQueue, oQueue, variant, difficulty);
      if (botIndex >= 0) {
        setLastPlacedCell(botIndex);
        const { nextBoard, nextXQueue, nextOQueue } = applyMoveState(
          board,
          xQueue,
          oQueue,
          botIndex,
          'O',
          variant
        );
        const outcome = checkWinner(nextBoard);
        setBoard(nextBoard);
        setXQueue(nextXQueue);
        setOQueue(nextOQueue);
        setMoveCount((c) => c + 1);
        if (outcome.winner === 'O') {
          soundEngine.playDefeat();
          setScores((s) => ({ ...s, o: s.o + 1 }));
        } else if (outcome.winner === 'DRAW') {
          soundEngine.playXoxDraw();
          setScores((s) => ({ ...s, draws: s.draws + 1 }));
        } else {
          soundEngine.playXoxPlace('O');
          setTurn('X');
        }
      }
      setIsBotThinking(false);
    }, 420);

    return () => {
      window.clearTimeout(timer);
      setIsBotThinking(false);
    };
  }, [board, difficulty, oQueue, playMode, result.winner, turn, variant, xQueue]);

  const handleCreateXoxRoom = async (forcedVariant?: XoxVariant) => {
    soundEngine.unlock();
    setOnlineBusy(true);
    setOnlineError(null);
    setHistorySaved(false);
    savedMatchKeyRef.current = '';
    try {
      const code = await createXoxRoom(localPlayerId, forcedVariant || variant, onlineName);
      prevBoardStrRef.current = '.........';
      setActiveRoomCode(code);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to create XOX room.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleJoinXoxRoom = async () => {
    soundEngine.unlock();
    setOnlineBusy(true);
    setOnlineError(null);
    setHistorySaved(false);
    savedMatchKeyRef.current = '';
    try {
      const code = await joinXoxRoom(localPlayerId, joinCodeInput, onlineName);
      prevBoardStrRef.current = '.........';
      setActiveRoomCode(code);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to join XOX room.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleRematchXoxRoom = async () => {
    if (!onlineRoom) return;
    soundEngine.unlock();
    soundEngine.playUiClick();
    setOnlineBusy(true);
    setOnlineError(null);
    try {
      await rematchXoxRoom(onlineRoom);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to start rematch.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleLeaveXoxRoom = () => {
    soundEngine.playUiClick();
    if (onlineRoom && onlineRoom.status !== 'finished') {
      void leaveXoxRoom({ room: onlineRoom, playerId: localPlayerId });
    }
    setActiveRoomCode(null);
    setOnlineRoom(null);
    setOnlineError(null);
    setHistorySaved(false);
  };

  const handleBackToGames = () => {
    soundEngine.playUiClick();
    if (onlineRoom && onlineRoom.status !== 'finished') {
      void leaveXoxRoom({ room: onlineRoom, playerId: localPlayerId });
    }
    setActiveRoomCode(null);
    setOnlineRoom(null);
    onBackToPortal();
  };

  const copyInviteLink = async () => {
    if (!onlineRoom) return;
    const url = `${window.location.origin}${window.location.pathname}?game=xox&room=${onlineRoom.code}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // ignore clipboard errors
    }
    soundEngine.playUiClick();
    setCopiedInvite(true);
    window.setTimeout(() => setCopiedInvite(false), 2000);
  };

  const statusHeadline = useMemo(() => {
    if (isOnlineMatch && onlineRoom) {
      if (onlineRoom.status === 'waiting') {
        return 'Waiting for opponent to join room...';
      }
      if (onlineRoom.status === 'finished') {
        if (isRoomClosed) return 'Host closed the room.';
        if (isForfeitWin) {
          return `${onlineRoom.winnerName} Wins (Opponent Left / Timed Out)!`;
        }
        if (onlineRoom.winnerSymbol === 'DRAW') return "It's a Draw!";
        return `${onlineRoom.winnerName || onlineRoom.winnerSymbol} Wins!`;
      }
      const myTurn = onlineRoom.activePlayerId === localPlayerId;
      const whoseName =
        onlineRoom.activePlayerId === onlineRoom.hostId
          ? onlineRoom.hostName
          : onlineRoom.guestName;
      return myTurn ? `Your Turn (${myOnlineSymbol})` : `${whoseName}'s Turn`;
    }

    if (result.winner === 'X') {
      return playMode === 'bot' ? 'You Win!' : 'Player X Wins!';
    }
    if (result.winner === 'O') {
      return playMode === 'bot' ? 'Bot Wins!' : 'Player O Wins!';
    }
    if (result.winner === 'DRAW') return "It's a Draw!";
    if (isBotThinking) return 'Bot is thinking...';
    if (playMode === 'bot') return turn === 'X' ? 'Your Turn (X)' : 'Bot Turn (O)';
    return turn === 'X' ? 'Player X Turn' : 'Player O Turn';
  }, [
    isBotThinking,
    isForfeitWin,
    isOnlineMatch,
    isRoomClosed,
    localPlayerId,
    myOnlineSymbol,
    onlineRoom,
    playMode,
    result.winner,
    turn,
  ]);

  const winCoords = result.lineIndex !== null ? WIN_LINE_COORDS[result.lineIndex] : null;

  return (
    <div className="w-full max-w-[1160px] mx-auto flex flex-col gap-5">
      {/* Poki-style Elevated Game Stage */}
      <div className="rounded-3xl bg-white border border-[#D7E3F4] shadow-[0_10px_0_#D7E3F4] p-4 sm:p-6 lg:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
          {/* Left: XOX Mode & Rules Setup */}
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
                XOX Arena
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                {effectiveVariant === 'bolt'
                  ? 'Bolt Mode: max 3 marks each — oldest fades out. Zero draws!'
                  : 'Classic Mode: get 3 in a row to claim victory.'}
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
                    if (id !== 'online' && activeRoomCode) {
                      handleLeaveXoxRoom();
                    }
                    setPlayMode(id);
                    if (id !== 'online') {
                      setScores({ x: 0, o: 0, draws: 0 });
                      resetLocalMatch(false);
                    }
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

            {/* Variant Selector (Classic vs Bolt Infinite) */}
            {!isOnlineMatch && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setVariant('classic');
                    resetLocalMatch(false);
                  }}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    variant === 'classic'
                      ? 'bg-blue-50 border-blue-400 text-blue-800 shadow-[0_3px_0_#93C5FD]'
                      : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                  <span>Classic 3×3</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVariant('bolt');
                    resetLocalMatch(false);
                  }}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    variant === 'bolt'
                      ? 'bg-amber-50 border-amber-400 text-amber-800 shadow-[0_3px_0_#FCD34D]'
                      : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  <span>Bolt (Infinite)</span>
                </button>
              </div>
            )}

            {/* Bot Difficulty */}
            {playMode === 'bot' && (
              <div className="flex items-center justify-between rounded-xl bg-[#F8FAFC] px-3.5 py-2.5 border border-slate-200">
                <span className="text-xs font-semibold text-slate-600">Bot Level</span>
                <div className="flex items-center gap-1.5">
                  {(['casual', 'master'] as XoxBotDifficulty[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setDifficulty(lvl);
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold capitalize transition-colors cursor-pointer ${
                        difficulty === lvl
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

            {/* Online Room Panel (No Login Required!) */}
            {playMode === 'online' && (
              <div className="rounded-2xl bg-[#F4F8FF] border border-[#D7E3F4] p-4 flex flex-col gap-3">
                {onlineRoom ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="block text-[11px] font-medium text-slate-500">
                          Room Code · {onlineRoom.variant === 'bolt' ? 'Bolt' : 'Classic'}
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
                      <div className="rounded-xl bg-white px-3 py-2 border border-rose-200">
                        <span className="block text-[10px] font-bold text-rose-500">X · Host</span>
                        <span className="font-bold text-slate-900 truncate block">
                          {onlineRoom.hostName}
                        </span>
                      </div>
                      <div className="rounded-xl bg-white px-3 py-2 border border-blue-200">
                        <span className="block text-[10px] font-bold text-blue-600">O · Guest</span>
                        <span className="font-bold text-slate-900 truncate block">
                          {onlineRoom.guestName || 'Waiting...'}
                        </span>
                      </div>
                    </div>

                    {onlineError && (
                      <p className="text-xs text-rose-600 font-medium">{onlineError}</p>
                    )}

                    <button
                      type="button"
                      onClick={handleLeaveXoxRoom}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      Leave Room
                    </button>
                  </>
                ) : (
                  <>
                    <div className="flex flex-col gap-1">
                      <label htmlFor="xox-name" className="text-xs font-semibold text-slate-600">
                        Nickname
                      </label>
                      <input
                        id="xox-name"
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
                        onClick={handleJoinXoxRoom}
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
                      onClick={() => handleCreateXoxRoom()}
                      disabled={onlineBusy}
                      className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] text-white font-extrabold text-sm shadow-[0_4px_0_#0044AA] active:translate-y-0.5 transition-all cursor-pointer"
                    >
                      {onlineBusy ? 'Creating...' : 'Create Online XOX Room'}
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Series Scoreboard (Bot / 2P Local) */}
            {playMode !== 'online' && (
              <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#F8FAFC] border border-slate-200 p-3 text-center">
                <div>
                  <span className="block text-[11px] font-bold text-rose-500">
                    {playMode === 'bot' ? 'You (X)' : 'Player X'}
                  </span>
                  <span className="font-mono text-xl font-extrabold text-slate-900 tabular-nums">
                    {scores.x}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] font-bold text-slate-400">Draws</span>
                  <span className="font-mono text-xl font-extrabold text-slate-700 tabular-nums">
                    {scores.draws}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] font-bold text-blue-600">
                    {playMode === 'bot' ? 'Bot (O)' : 'Player O'}
                  </span>
                  <span className="font-mono text-xl font-extrabold text-slate-900 tabular-nums">
                    {scores.o}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Right: Interactive 3x3 Arcade Arena */}
          <div className="lg:col-span-7 flex flex-col items-center gap-4">
            {/* Turn / Result Banner */}
            <div className="w-full max-w-[400px] flex items-center justify-between gap-3 rounded-2xl bg-[#F1F6FC] border border-[#D7E3F4] px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {isFinished ? (
                  <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
                ) : (
                  <span
                    className={`w-3 h-3 rounded-full shrink-0 ${
                      activeTurnSymbol === 'X' ? 'bg-rose-500' : 'bg-blue-600'
                    }`}
                  />
                )}
                <span className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                  {statusHeadline}
                </span>
              </div>

              {isFinished && dismissedOutcomeModal && !isRoomClosed && (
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
                onlineRoom?.guestId && !isRoomClosed && !isForfeitWin ? (
                  <button
                    type="button"
                    disabled={onlineBusy}
                    onClick={handleRematchXoxRoom}
                    className="shrink-0 min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] text-xs font-bold text-white flex items-center gap-1.5 shadow-[0_3px_0_#0044AA] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{onlineBusy ? 'Starting...' : 'Play Again'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleCreateXoxRoom(effectiveVariant)}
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
                      void claimXoxTimeoutWin({ room: onlineRoom, winnerPlayerId: localPlayerId })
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

            {/* 3x3 Glossy Board */}
            <div className="relative w-full max-w-[400px] aspect-square rounded-3xl bg-[#E6EFFA] border-2 border-[#C7DAEE] p-3 sm:p-4 shadow-[0_8px_0_#C7DAEE]">
              <div className="grid grid-cols-3 grid-rows-3 gap-2.5 sm:gap-3 w-full h-full">
                {activeBoard.map((cell, idx) => {
                  const isWinningCell = result.line?.includes(idx) ?? false;
                  const isFading = fadingCellIndex === idx;
                  const clickable = canHumanMove && cell === '';

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={!clickable}
                      onClick={() => handleCellPress(idx)}
                      aria-label={`Square ${idx + 1}${cell ? `, ${cell}` : ', empty'}`}
                      className={`group relative rounded-2xl flex items-center justify-center transition-all duration-150 select-none ${
                        isWinningCell
                          ? 'bg-amber-50 border-2 border-amber-400 shadow-[0_4px_0_#FCD34D] scale-[1.02]'
                          : cell
                            ? 'bg-white border-2 border-[#D7E3F4] shadow-[0_4px_0_#D7E3F4]'
                            : clickable
                              ? 'bg-white/95 hover:bg-white border-2 border-[#D7E3F4] hover:border-[#60A5FA] shadow-[0_4px_0_#D7E3F4] active:translate-y-0.5 active:shadow-[0_2px_0_#D7E3F4] cursor-pointer'
                              : 'bg-white/75 border-2 border-[#E2E8F0] cursor-default'
                      } ${isFading ? 'opacity-45 ring-2 ring-dashed ring-amber-400' : ''}`}
                    >
                      {cell === 'X' && (
                        <svg
                          viewBox="0 0 64 64"
                          className={`w-12 h-12 sm:w-14 sm:h-14 ${lastPlacedCell === idx ? 'animate-mark-pop' : ''}`}
                          aria-hidden="true"
                        >
                          <path
                            d="M16 16L48 48M48 16L16 48"
                            stroke="#F43F5E"
                            strokeWidth="10"
                            strokeLinecap="round"
                          />
                        </svg>
                      )}
                      {cell === 'O' && (
                        <svg
                          viewBox="0 0 64 64"
                          className={`w-12 h-12 sm:w-14 sm:h-14 ${lastPlacedCell === idx ? 'animate-mark-pop' : ''}`}
                          aria-hidden="true"
                        >
                          <circle
                            cx="32"
                            cy="32"
                            r="17"
                            fill="none"
                            stroke="#2563EB"
                            strokeWidth="10"
                          />
                        </svg>
                      )}
                      {!cell && clickable && activeTurnSymbol === 'X' && (
                        <svg
                          viewBox="0 0 64 64"
                          className="w-11 h-11 opacity-0 group-hover:opacity-20 transition-opacity"
                          aria-hidden="true"
                        >
                          <path
                            d="M16 16L48 48M48 16L16 48"
                            stroke="#F43F5E"
                            strokeWidth="9"
                            strokeLinecap="round"
                          />
                        </svg>
                      )}
                      {!cell && clickable && activeTurnSymbol === 'O' && (
                        <svg
                          viewBox="0 0 64 64"
                          className="w-11 h-11 opacity-0 group-hover:opacity-20 transition-opacity"
                          aria-hidden="true"
                        >
                          <circle
                            cx="32"
                            cy="32"
                            r="17"
                            fill="none"
                            stroke="#2563EB"
                            strokeWidth="9"
                          />
                        </svg>
                      )}
                      {isFading && (
                        <span className="absolute bottom-1 text-[9px] font-bold text-amber-600">
                          Next out
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Crisp Winning Strike SVG Overlay */}
              {winCoords && (
                <svg
                  viewBox="0 0 300 300"
                  className="pointer-events-none absolute inset-3 sm:inset-4 w-[calc(100%-1.5rem)] sm:w-[calc(100%-2rem)] h-[calc(100%-1.5rem)] sm:h-[calc(100%-2rem)]"
                  aria-hidden="true"
                >
                  <line
                    x1={winCoords.x1}
                    y1={winCoords.y1}
                    x2={winCoords.x2}
                    y2={winCoords.y2}
                    stroke="#F59E0B"
                    strokeWidth="10"
                    strokeLinecap="round"
                  />
                </svg>
              )}
            </div>

            {/* Optional Save Win/Loss Action on Finish */}
            {isFinished && effectiveWinnerSymbol && effectiveWinnerSymbol !== 'DRAW' && (
              <div className="w-full max-w-[400px] text-center">
                {authUser ? (
                  <p className="text-xs font-semibold text-emerald-600">
                    {historySaved ? 'Result saved to your Match History.' : 'Saving match...'}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      const user = await onGoogleSignIn();
                      if (user) await saveCurrentXoxMatch(user);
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

      {/* Poki-Style Bottom Game Utility Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white border border-[#D7E3F4] px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="font-bold text-slate-900">XOX Arena</span>
          <span aria-hidden="true">·</span>
          <span>{effectiveVariant === 'bolt' ? 'Infinite Bolt' : 'Classic 3×3'}</span>
          <span aria-hidden="true">·</span>
          <span>No login needed</span>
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

      {isFinished && effectiveWinnerSymbol && !isRoomClosed && !dismissedOutcomeModal && (
        <MatchOutcomeOverlay
          outcome={
            effectiveWinnerSymbol === 'DRAW'
              ? 'draw'
              : isOnlineMatch
                ? myOnlineSymbol === effectiveWinnerSymbol
                  ? 'win'
                  : 'loss'
                : playMode === 'bot'
                  ? effectiveWinnerSymbol === 'X'
                    ? 'win'
                    : 'loss'
                  : 'win'
          }
          title={statusHeadline}
          subtitle={
            effectiveWinnerSymbol === 'DRAW'
              ? 'Deadlock! Switch to Bolt mode or play a fast tiebreaker.'
              : isForfeitWin
                ? 'Your opponent left or timed out.'
                : (isOnlineMatch && myOnlineSymbol !== effectiveWinnerSymbol) ||
                    (playMode === 'bot' && effectiveWinnerSymbol === 'O')
                  ? 'So close — grab an instant rematch and turn the tables!'
                  : 'Great line! Keep your winning streak alive.'
          }
          scoreSummary={
            playMode !== 'online'
              ? `Series: X ${scores.x} · Draws ${scores.draws} · O ${scores.o}`
              : `${effectiveVariant === 'bolt' ? 'Infinite Bolt' : 'Classic 3×3'} · ${
                  Math.max(1, (onlineRoom?.turnCount || 2) - 1)
                } moves`
          }
          streakInfo={streakInfo}
          primaryActionLabel={
            playMode !== 'online'
              ? 'Play Again'
              : onlineRoom?.guestId && !isForfeitWin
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
            } else if (onlineRoom?.guestId && !isForfeitWin) {
              void handleRematchXoxRoom();
            } else {
              void handleCreateXoxRoom(effectiveVariant);
            }
          }}
          onSecondaryAction={playMode === 'online' ? handleLeaveXoxRoom : undefined}
          onInspectBoard={() => setDismissedOutcomeModal(true)}
          onGoogleSignInAndSave={async () => {
            const user = await onGoogleSignIn();
            if (user) await saveCurrentXoxMatch(user);
          }}
        />
      )}
    </div>
  );
};
