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
  Lock,
  LogIn,
  RotateCcw,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  claimRpsTimeoutWin,
  createRpsRoom,
  joinRpsRoom,
  leaveRpsRoom,
  rematchRpsRoom,
  saveUserMatchHistory,
  submitRpsMove,
  subscribeToRpsRoom,
} from '../services/multiplayer';
import {
  RpsChoice,
  RpsPlayMode,
  RpsRoomDoc,
  RpsTargetWins,
} from '../types/game';
import { soundEngine } from '../utils/sound';
import { ArcadeStreakSummary, getArcadeStreaks, recordArcadeOutcome } from '../utils/streaks';
import { MatchOutcomeOverlay } from './MatchOutcomeOverlay';

interface RpsGameProps {
  localPlayerId: string;
  initialOnlineCode?: string;
  authUser: FirebaseUser | null;
  isMuted: boolean;
  onToggleMute: () => void;
  onGoogleSignIn: () => Promise<FirebaseUser | null>;
  onOpenHistory: () => void;
  onBackToPortal: () => void;
}

const CHOICES: Array<{
  id: RpsChoice;
  label: string;
  hotkey: string;
  beats: string;
  bg: string;
  border: string;
  shadow: string;
  text: string;
}> = [
  {
    id: 'rock',
    label: 'Rock',
    hotkey: '1 / R',
    beats: 'Crushes Scissors',
    bg: 'bg-rose-50 hover:bg-rose-100',
    border: 'border-rose-300',
    shadow: 'shadow-[0_5px_0_#FDA4AF]',
    text: 'text-rose-700',
  },
  {
    id: 'paper',
    label: 'Paper',
    hotkey: '2 / P',
    beats: 'Covers Rock',
    bg: 'bg-blue-50 hover:bg-blue-100',
    border: 'border-blue-300',
    shadow: 'shadow-[0_5px_0_#93C5FD]',
    text: 'text-blue-700',
  },
  {
    id: 'scissors',
    label: 'Scissors',
    hotkey: '3 / S',
    beats: 'Cuts Paper',
    bg: 'bg-amber-50 hover:bg-amber-100',
    border: 'border-amber-300',
    shadow: 'shadow-[0_5px_0_#FCD34D]',
    text: 'text-amber-800',
  },
];

function resolveLocalRps(p1: RpsChoice, p2: RpsChoice): 'P1' | 'P2' | 'DRAW' {
  if (p1 === p2) return 'DRAW';
  if (
    (p1 === 'rock' && p2 === 'scissors') ||
    (p1 === 'paper' && p2 === 'rock') ||
    (p1 === 'scissors' && p2 === 'paper')
  ) {
    return 'P1';
  }
  return 'P2';
}

const RpsHandArt: React.FC<{ choice: RpsChoice | '' | 'hidden'; className?: string }> = ({
  choice,
  className = 'w-12 h-12',
}) => {
  if (choice === 'hidden') {
    return <Lock className={`${className} text-emerald-600`} aria-hidden="true" />;
  }
  if (choice === 'rock') {
    return (
      <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
        <path
          d="M19 25C19 20.5 22.5 17 27 17H39C44.5 17 49 21.5 49 27V36C49 43.2 43.2 49 36 49H28C21.9 49 17 44.1 17 38V29C17 26.8 17.9 25 19 25Z"
          fill="#FDA4AF"
          stroke="#E11D48"
          strokeWidth="3.5"
        />
        <path
          d="M23 26V33M30 24V33M37 24V33M43 26V34"
          stroke="#E11D48"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (choice === 'paper') {
    return (
      <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
        <rect
          x="16"
          y="11"
          width="32"
          height="42"
          rx="7"
          fill="#BFDBFE"
          stroke="#2563EB"
          strokeWidth="3.5"
        />
        <path
          d="M24 23H40M24 32H40M24 41H34"
          stroke="#2563EB"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (choice === 'scissors') {
    return (
      <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
        <circle cx="21" cy="44" r="7" fill="#FDE68A" stroke="#D97706" strokeWidth="3.5" />
        <circle cx="43" cy="44" r="7" fill="#FDE68A" stroke="#D97706" strokeWidth="3.5" />
        <path
          d="M25 38L43 14M39 38L21 14"
          stroke="#D97706"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <span className="text-2xl font-extrabold text-slate-300 select-none" aria-hidden="true">
      ?
    </span>
  );
};

export const RpsGame: React.FC<RpsGameProps> = ({
  localPlayerId,
  initialOnlineCode = '',
  authUser,
  isMuted,
  onToggleMute,
  onGoogleSignIn,
  onOpenHistory,
  onBackToPortal,
}) => {
  const [playMode, setPlayMode] = useState<RpsPlayMode>(
    initialOnlineCode ? 'online' : 'bot'
  );
  const [targetWins, setTargetWins] = useState<RpsTargetWins>(3);

  // Local / Bot State
  const [round, setRound] = useState(1);
  const [p1Score, setP1Score] = useState(0);
  const [p2Score, setP2Score] = useState(0);
  const [localP1Pending, setLocalP1Pending] = useState<RpsChoice | null>(null);
  const [lastMoves, setLastMoves] = useState<{
    p1: RpsChoice | '';
    p2: RpsChoice | '';
    winner: 'P1' | 'P2' | 'DRAW' | '';
  }>({ p1: '', p2: '', winner: '' });

  // Juice & Streak State
  const [clashAnimKey, setClashAnimKey] = useState(0);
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
  const [onlineRoom, setOnlineRoom] = useState<RpsRoomDoc | null>(null);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [isSubmittingOnlineMove, setIsSubmittingOnlineMove] = useState(false);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState(30);
  const [historySaved, setHistorySaved] = useState(false);

  const savedMatchKeyRef = useRef<string>('');
  const streakMatchKeyRef = useRef<string>('');
  const prevRoundStateRef = useRef<string>('');
  const onlineRoomRef = useRef<RpsRoomDoc | null>(null);
  onlineRoomRef.current = onlineRoom;
  const timeoutClaimedForRoundRef = useRef<string>('');

  useEffect(() => {
    if (authUser?.displayName && onlineName === 'Guest Player') {
      setOnlineName(authUser.displayName);
    }
  }, [authUser, onlineName]);

  useEffect(() => {
    if (!activeRoomCode) return;
    const unsub = subscribeToRpsRoom(
      activeRoomCode,
      (room) => {
        setOnlineRoom(room);
        if (!room) {
          setOnlineError('Room closed or not found.');
          setActiveRoomCode(null);
          return;
        }
        if (room.round === 1 && room.hostScore === 0 && room.guestScore === 0 && room.status === 'playing') {
          timeoutClaimedForRoundRef.current = '';
          savedMatchKeyRef.current = '';
          streakMatchKeyRef.current = '';
          setHistorySaved(false);
          setDismissedOutcomeModal(false);
        }
        const key = `${room.round}-${room.hostScore}-${room.guestScore}-${room.lastRoundWinner}-${room.status}`;
        if (key !== prevRoundStateRef.current) {
          prevRoundStateRef.current = key;
          if (room.lastRoundWinner) {
            setClashAnimKey((k) => k + 1);
          }
          const mySym = room.hostId === localPlayerId ? 'HOST' : 'GUEST';
          if (room.status === 'finished') {
            if (room.winnerSymbol === mySym) soundEngine.playVictory();
            else soundEngine.playDefeat();
          } else if (room.lastRoundWinner) {
            if (room.lastRoundWinner === 'DRAW') soundEngine.playXoxDraw();
            else if (room.lastRoundWinner === mySym) soundEngine.playRpsRoundWin();
            else soundEngine.playRpsRoundLose();
          }
        }
      },
      (err) => setOnlineError(err.message)
    );
    return unsub;
  }, [activeRoomCode, localPlayerId]);

  useEffect(() => {
    const onPageHide = () => {
      const room = onlineRoomRef.current;
      if (room && room.status !== 'finished') {
        void leaveRpsRoom({ room, playerId: localPlayerId });
      }
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [localPlayerId]);

  const isOnlineMatch = playMode === 'online' && Boolean(onlineRoom);
  const effectiveTargetWins = isOnlineMatch && onlineRoom ? onlineRoom.targetWins : targetWins;

  const isFinished = isOnlineMatch
    ? onlineRoom?.status === 'finished'
    : p1Score >= effectiveTargetWins || p2Score >= effectiveTargetWins;

  const isRoomClosed = Boolean(
    isOnlineMatch &&
      onlineRoom?.status === 'finished' &&
      onlineRoom.winnerName === 'Room Closed'
  );
  const isForfeitWin = Boolean(
    isOnlineMatch &&
      onlineRoom?.status === 'finished' &&
      !isRoomClosed &&
      onlineRoom.hostScore < onlineRoom.targetWins &&
      onlineRoom.guestScore < onlineRoom.targetWins
  );

  const myRole: 'HOST' | 'GUEST' | null = useMemo(() => {
    if (!isOnlineMatch || !onlineRoom) return null;
    if (onlineRoom.hostId === localPlayerId) return 'HOST';
    if (onlineRoom.guestId === localPlayerId) return 'GUEST';
    return null;
  }, [isOnlineMatch, localPlayerId, onlineRoom]);

  const myCurrentMove = useMemo(() => {
    if (!isOnlineMatch || !onlineRoom || !myRole) return '';
    return myRole === 'HOST' ? onlineRoom.hostMove : onlineRoom.guestMove;
  }, [isOnlineMatch, myRole, onlineRoom]);

  const oppCurrentMove = useMemo(() => {
    if (!isOnlineMatch || !onlineRoom || !myRole) return '';
    return myRole === 'HOST' ? onlineRoom.guestMove : onlineRoom.hostMove;
  }, [isOnlineMatch, myRole, onlineRoom]);

  // 30-second round timer during active online RPS match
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
    onlineRoom?.round,
    onlineRoom?.hostMove,
    onlineRoom?.guestMove,
  ]);

  useEffect(() => {
    if (
      !isOnlineMatch ||
      !onlineRoom ||
      onlineRoom.status !== 'playing' ||
      turnSecondsLeft > 0 ||
      !myCurrentMove ||
      oppCurrentMove
    ) {
      return;
    }
    const roundKey = `${onlineRoom.code}-${onlineRoom.round}`;
    if (timeoutClaimedForRoundRef.current === roundKey) return;

    const grace = window.setTimeout(() => {
      const latest = onlineRoomRef.current;
      if (!latest || latest.status !== 'playing' || latest.round !== onlineRoom.round) return;
      timeoutClaimedForRoundRef.current = roundKey;
      void claimRpsTimeoutWin({ room: latest, winnerPlayerId: localPlayerId }).catch(() => {
        timeoutClaimedForRoundRef.current = '';
      });
    }, 1500);

    return () => window.clearTimeout(grace);
  }, [isOnlineMatch, localPlayerId, myCurrentMove, oppCurrentMove, onlineRoom, turnSecondsLeft]);

  const effectiveWinnerSymbol: 'HOST' | 'GUEST' | null = useMemo(() => {
    if (isOnlineMatch && onlineRoom?.status === 'finished') {
      return onlineRoom.winnerSymbol || null;
    }
    if (!isFinished) return null;
    return p1Score >= effectiveTargetWins ? 'HOST' : 'GUEST';
  }, [effectiveTargetWins, isFinished, isOnlineMatch, onlineRoom, p1Score]);

  // Update real win streak once per finished match
  useEffect(() => {
    if (!isFinished || !effectiveWinnerSymbol || isRoomClosed) return;
    const roomCode = isOnlineMatch && onlineRoom ? onlineRoom.code : 'local';
    const totalRounds = isOnlineMatch && onlineRoom ? onlineRoom.round : round;
    const key = `rps-${effectiveTargetWins}-${effectiveWinnerSymbol}-${totalRounds}-${roomCode}`;
    if (streakMatchKeyRef.current === key) return;
    streakMatchKeyRef.current = key;

    let outcome: 'win' | 'loss' = 'win';
    if (isOnlineMatch) {
      outcome = myRole === effectiveWinnerSymbol ? 'win' : 'loss';
    } else if (playMode === 'bot') {
      outcome = effectiveWinnerSymbol === 'HOST' ? 'win' : 'loss';
    }
    setStreakInfo(recordArcadeOutcome('rps', outcome));
  }, [
    effectiveTargetWins,
    effectiveWinnerSymbol,
    isFinished,
    isOnlineMatch,
    isRoomClosed,
    myRole,
    onlineRoom,
    playMode,
    round,
  ]);

  const saveCurrentRpsMatch = useCallback(
    async (user: FirebaseUser) => {
      if (!effectiveWinnerSymbol || isRoomClosed) return;
      const roomCode = isOnlineMatch && onlineRoom ? onlineRoom.code : '';
      const totalRounds = isOnlineMatch && onlineRoom ? onlineRoom.round : round;
      const key = `rps-${effectiveTargetWins}-${effectiveWinnerSymbol}-${totalRounds}-${roomCode}`;
      if (savedMatchKeyRef.current === key) return;
      savedMatchKeyRef.current = key;

      let outcome: 'win' | 'loss' = 'loss';
      let winnerName = 'Winner';
      const scoreA = isOnlineMatch && onlineRoom ? onlineRoom.hostScore : p1Score;
      const scoreB = isOnlineMatch && onlineRoom ? onlineRoom.guestScore : p2Score;

      if (isOnlineMatch && onlineRoom) {
        outcome = myRole === effectiveWinnerSymbol ? 'win' : 'loss';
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
          boardPreset: 'rps',
          outcome,
          winnerName,
          finalPosition: 0,
          rolls: totalRounds,
          laddersClimbed: scoreA,
          snakesBitten: scoreB,
          playerCount: 2,
          roomCode,
        });
        setHistorySaved(true);
      } catch {
        // non-fatal
      }
    },
    [
      effectiveTargetWins,
      effectiveWinnerSymbol,
      isOnlineMatch,
      isRoomClosed,
      myRole,
      onlineRoom,
      p1Score,
      p2Score,
      playMode,
      round,
    ]
  );

  useEffect(() => {
    if (effectiveWinnerSymbol && authUser) {
      saveCurrentRpsMatch(authUser);
    }
  }, [authUser, effectiveWinnerSymbol, saveCurrentRpsMatch]);

  const resetLocalMatch = useCallback((forcedTarget?: RpsTargetWins) => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    if (forcedTarget) setTargetWins(forcedTarget);
    setRound(1);
    setP1Score(0);
    setP2Score(0);
    setLocalP1Pending(null);
    setLastMoves({ p1: '', p2: '', winner: '' });
    setClashAnimKey(0);
    setDismissedOutcomeModal(false);
    setHistorySaved(false);
    savedMatchKeyRef.current = '';
    streakMatchKeyRef.current = '';
  }, []);

  const canClickChoices = isOnlineMatch
    ? Boolean(onlineRoom && onlineRoom.status === 'playing' && !myCurrentMove && !isSubmittingOnlineMove)
    : !isFinished;

  const handlePickChoice = useCallback(
    async (choice: RpsChoice) => {
      if (isFinished) return;
      soundEngine.unlock();

      if (isOnlineMatch && onlineRoom) {
        if (onlineRoom.status !== 'playing' || myCurrentMove || isSubmittingOnlineMove) {
          return;
        }
        soundEngine.playRpsPick();
        setIsSubmittingOnlineMove(true);
        setOnlineError(null);
        try {
          await submitRpsMove({
            roomCode: onlineRoom.code,
            playerId: localPlayerId,
            choice,
          });
        } catch (err) {
          setOnlineError(err instanceof Error ? err.message : 'Failed to submit choice.');
        } finally {
          setIsSubmittingOnlineMove(false);
        }
        return;
      }

      if (playMode === 'bot') {
        const botPick = CHOICES[Math.floor(Math.random() * 3)].id;
        const outcome = resolveLocalRps(choice, botPick);
        const nextP1 = p1Score + (outcome === 'P1' ? 1 : 0);
        const nextP2 = p2Score + (outcome === 'P2' ? 1 : 0);
        setP1Score(nextP1);
        setP2Score(nextP2);
        setLastMoves({ p1: choice, p2: botPick, winner: outcome });
        setClashAnimKey((k) => k + 1);

        if (nextP1 >= targetWins) {
          soundEngine.playVictory();
        } else if (nextP2 >= targetWins) {
          soundEngine.playDefeat();
        } else {
          setRound((r) => r + 1);
          if (outcome === 'P1') soundEngine.playRpsRoundWin();
          else if (outcome === 'P2') soundEngine.playRpsRoundLose();
          else soundEngine.playXoxDraw();
        }
        return;
      }

      if (!localP1Pending) {
        soundEngine.playRpsPick();
        setLocalP1Pending(choice);
      } else {
        const outcome = resolveLocalRps(localP1Pending, choice);
        const nextP1 = p1Score + (outcome === 'P1' ? 1 : 0);
        const nextP2 = p2Score + (outcome === 'P2' ? 1 : 0);
        setP1Score(nextP1);
        setP2Score(nextP2);
        setLastMoves({ p1: localP1Pending, p2: choice, winner: outcome });
        setLocalP1Pending(null);
        setClashAnimKey((k) => k + 1);

        if (nextP1 >= targetWins || nextP2 >= targetWins) {
          soundEngine.playVictory();
        } else {
          setRound((r) => r + 1);
          if (outcome === 'P1' || outcome === 'P2') soundEngine.playRpsRoundWin();
          else soundEngine.playXoxDraw();
        }
      }
    },
    [
      isFinished,
      isOnlineMatch,
      isSubmittingOnlineMove,
      localP1Pending,
      localPlayerId,
      myCurrentMove,
      onlineRoom,
      p1Score,
      p2Score,
      playMode,
      targetWins,
    ]
  );

  // Keyboard 1/2/3 or R/P/S quick duel controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return;
      if (!canClickChoices) return;
      const k = e.key.toLowerCase();
      if (k === '1' || k === 'r') void handlePickChoice('rock');
      if (k === '2' || k === 'p') void handlePickChoice('paper');
      if (k === '3' || k === 's') void handlePickChoice('scissors');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canClickChoices, handlePickChoice]);

  const handleCreateRoom = async () => {
    soundEngine.unlock();
    setOnlineBusy(true);
    setOnlineError(null);
    setHistorySaved(false);
    setDismissedOutcomeModal(false);
    savedMatchKeyRef.current = '';
    streakMatchKeyRef.current = '';
    try {
      const code = await createRpsRoom(localPlayerId, targetWins, onlineName);
      prevRoundStateRef.current = '';
      setActiveRoomCode(code);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to create RPS room.');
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
      const code = await joinRpsRoom(localPlayerId, joinCodeInput, onlineName);
      prevRoundStateRef.current = '';
      setActiveRoomCode(code);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Failed to join RPS room.');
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
      await rematchRpsRoom(onlineRoom);
    } catch (err) {
      setOnlineError(err instanceof Error ? err.message : 'Could not start rematch.');
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleLeaveRoom = () => {
    soundEngine.playUiClick();
    if (onlineRoom && onlineRoom.status !== 'finished') {
      void leaveRpsRoom({ room: onlineRoom, playerId: localPlayerId });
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
      void leaveRpsRoom({ room: onlineRoom, playerId: localPlayerId });
    }
    setActiveRoomCode(null);
    setOnlineRoom(null);
    onBackToPortal();
  };

  const copyInviteLink = async () => {
    if (!onlineRoom) return;
    const url = `${window.location.origin}${window.location.pathname}?game=rps&room=${onlineRoom.code}`;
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
        return `${onlineRoom.winnerName} Wins the Duel!`;
      }
      if (myCurrentMove && !oppCurrentMove) return `Round ${onlineRoom.round} · Waiting for opponent...`;
      if (!myCurrentMove && oppCurrentMove) return `Round ${onlineRoom.round} · Opponent locked! Pick now`;
      return `Round ${onlineRoom.round} · Choose Rock, Paper, or Scissors`;
    }

    if (isFinished) {
      if (p1Score >= effectiveTargetWins) {
        return playMode === 'bot' ? 'You Win the Duel!' : 'Player 1 Wins the Duel!';
      }
      return playMode === 'bot' ? 'Bot Wins the Duel!' : 'Player 2 Wins the Duel!';
    }
    if (playMode === 'local') {
      return localP1Pending
        ? `Round ${round} · Pass to Player 2 (P1 Locked)`
        : `Round ${round} · Player 1 Pick Secret Move`;
    }
    return `Round ${round} · Pick Your Move`;
  }, [
    effectiveTargetWins,
    isFinished,
    isForfeitWin,
    isOnlineMatch,
    isRoomClosed,
    localP1Pending,
    myCurrentMove,
    onlineRoom,
    oppCurrentMove,
    p1Score,
    playMode,
    round,
  ]);

  const canRematchSameRoom = Boolean(
    isOnlineMatch &&
      onlineRoom?.status === 'finished' &&
      onlineRoom.guestId &&
      !isRoomClosed &&
      !isForfeitWin
  );

  const leftCardLabel = isOnlineMatch && onlineRoom
    ? myRole === 'GUEST'
      ? onlineRoom.guestName
      : onlineRoom.hostName
    : playMode === 'bot'
      ? 'You'
      : 'Player 1';
  const rightCardLabel = isOnlineMatch && onlineRoom
    ? myRole === 'GUEST'
      ? onlineRoom.hostName
      : onlineRoom.guestName || 'Opponent'
    : playMode === 'bot'
      ? 'Reclan Bot'
      : 'Player 2';

  const leftScore = isOnlineMatch && onlineRoom
    ? myRole === 'GUEST'
      ? onlineRoom.guestScore
      : onlineRoom.hostScore
    : p1Score;
  const rightScore = isOnlineMatch && onlineRoom
    ? myRole === 'GUEST'
      ? onlineRoom.hostScore
      : onlineRoom.guestScore
    : p2Score;

  const leftHandVisual: RpsChoice | '' | 'hidden' = useMemo(() => {
    if (isOnlineMatch && onlineRoom) {
      if (myCurrentMove) return myCurrentMove;
      return myRole === 'GUEST' ? onlineRoom.lastGuestMove : onlineRoom.lastHostMove;
    }
    if (playMode === 'local' && localP1Pending) return 'hidden';
    return lastMoves.p1;
  }, [isOnlineMatch, lastMoves.p1, localP1Pending, myCurrentMove, myRole, onlineRoom, playMode]);

  const rightHandVisual: RpsChoice | '' | 'hidden' = useMemo(() => {
    if (isOnlineMatch && onlineRoom) {
      if (oppCurrentMove) return 'hidden';
      if (myCurrentMove) return '';
      return myRole === 'GUEST' ? onlineRoom.lastHostMove : onlineRoom.lastGuestMove;
    }
    if (playMode === 'local' && localP1Pending) return '';
    return lastMoves.p2;
  }, [isOnlineMatch, lastMoves.p2, localP1Pending, myCurrentMove, myRole, onlineRoom, oppCurrentMove, playMode]);

  const roundResultForLeft: 'win' | 'loss' | 'draw' | '' = useMemo(() => {
    if (isOnlineMatch && onlineRoom) {
      if (myCurrentMove || oppCurrentMove || !onlineRoom.lastRoundWinner) return '';
      if (onlineRoom.lastRoundWinner === 'DRAW') return 'draw';
      return onlineRoom.lastRoundWinner === myRole ? 'win' : 'loss';
    }
    if (playMode === 'local' && localP1Pending) return '';
    if (!lastMoves.winner) return '';
    if (lastMoves.winner === 'DRAW') return 'draw';
    return lastMoves.winner === 'P1' ? 'win' : 'loss';
  }, [isOnlineMatch, lastMoves.winner, localP1Pending, myCurrentMove, myRole, onlineRoom, oppCurrentMove, playMode]);

  const roundBannerText = useMemo(() => {
    if (isOnlineMatch && onlineRoom) {
      if (myCurrentMove || oppCurrentMove) return 'Simultaneous blind pick — moves lock secretly.';
      if (!onlineRoom.lastRoundWinner) return `First to ${onlineRoom.targetWins} wins takes the match.`;
      if (onlineRoom.lastRoundWinner === 'DRAW') return 'Draw round — throw again!';
      const didIWin = onlineRoom.lastRoundWinner === myRole;
      return didIWin ? 'Round Won (+1)! Keep the momentum!' : 'Opponent took that round (+1)!';
    }
    if (playMode === 'local' && localP1Pending) {
      return 'Player 1 choice hidden. Player 2, choose now!';
    }
    if (!lastMoves.winner) return `First to ${targetWins} wins takes the match.`;
    if (lastMoves.winner === 'DRAW') return 'Draw round — throw again!';
    if (lastMoves.winner === 'P1') return playMode === 'bot' ? 'You won that round (+1)!' : 'Player 1 won that round (+1)!';
    return playMode === 'bot' ? 'Bot won that round (+1)!' : 'Player 2 won that round (+1)!';
  }, [isOnlineMatch, lastMoves.winner, localP1Pending, myCurrentMove, myRole, onlineRoom, oppCurrentMove, playMode, targetWins]);

  const modalOutcomeData = useMemo(() => {
    if (!isFinished || !effectiveWinnerSymbol || isRoomClosed) return null;
    let outcome: 'win' | 'loss' = 'win';
    let title = '';
    let subtitle = '';

    if (isOnlineMatch && onlineRoom) {
      const iWon = myRole === effectiveWinnerSymbol;
      outcome = iWon ? 'win' : 'loss';
      title = iWon ? 'Duel Victory!' : `${onlineRoom.winnerName} Wins`;
      subtitle = isForfeitWin
        ? 'Your opponent disconnected or timed out.'
        : iWon
          ? 'Clean reads! Want another quick duel in the same room?'
          : 'Just a few throws short — hit Play Again for an instant rematch!';
    } else if (playMode === 'bot') {
      const iWon = effectiveWinnerSymbol === 'HOST';
      outcome = iWon ? 'win' : 'loss';
      title = iWon ? 'You Won the Duel!' : 'Bot Won the Duel';
      subtitle = iWon
        ? 'Great intuition! Keep your winning streak rolling.'
        : 'Read the pattern and jump right back in!';
    } else {
      title = effectiveWinnerSymbol === 'HOST' ? 'Player 1 Wins!' : 'Player 2 Wins!';
      subtitle = 'Great clash! Ready for another best-of series?';
    }

    return {
      outcome,
      title,
      subtitle,
      scoreSummary: `First to ${effectiveTargetWins} · ${leftScore} – ${rightScore}`,
    };
  }, [
    effectiveTargetWins,
    effectiveWinnerSymbol,
    isFinished,
    isForfeitWin,
    isOnlineMatch,
    isRoomClosed,
    leftScore,
    myRole,
    onlineRoom,
    playMode,
    rightScore,
  ]);

  return (
    <div className="w-full max-w-[1160px] mx-auto flex flex-col gap-5">
      <div className="rounded-3xl bg-white border border-[#D7E3F4] shadow-[0_10px_0_#D7E3F4] p-4 sm:p-6 lg:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
          {/* Left: RPS Mode & Room Panel */}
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
                Rock Paper Scissors
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                Fast blind-pick duels. First to <strong className="text-slate-800">{effectiveTargetWins}</strong> wins claims victory!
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
                    if (id !== 'online') resetLocalMatch();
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

            {/* Target Score Selector */}
            {!isOnlineMatch && (
              <div className="grid grid-cols-2 gap-2">
                {([3, 5] as RpsTargetWins[]).map((target) => (
                  <button
                    key={target}
                    type="button"
                    onClick={() => resetLocalMatch(target)}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      targetWins === target
                        ? 'bg-violet-50 border-violet-400 text-violet-800 shadow-[0_3px_0_#C4B5FD]'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    First to {target} Wins
                  </button>
                ))}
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
                          Room Code · First to {onlineRoom.targetWins}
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
                      <label htmlFor="rps-name" className="text-xs font-semibold text-slate-600">
                        Nickname
                      </label>
                      <input
                        id="rps-name"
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
                      {onlineBusy ? 'Creating...' : 'Create Online RPS Room'}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right: RPS Showdown Arena */}
          <div className="lg:col-span-7 flex flex-col items-center gap-4">
            {/* Status & Action Header */}
            <div className="w-full max-w-[460px] flex items-center justify-between gap-3 rounded-2xl bg-[#F1F6FC] border border-[#D7E3F4] px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {isFinished ? (
                  <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
                ) : (
                  <span className="w-3 h-3 rounded-full bg-[#0066FF] shrink-0" />
                )}
                <span className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                  {statusHeadline}
                </span>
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
                  onClick={() => resetLocalMatch()}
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
                turnSecondsLeft === 0 && myCurrentMove && !oppCurrentMove ? (
                  <button
                    type="button"
                    onClick={() =>
                      void claimRpsTimeoutWin({ room: onlineRoom, winnerPlayerId: localPlayerId })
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

            {/* Clash Stage */}
            <div className="w-full max-w-[460px] rounded-3xl bg-[#E6EFFA] border-2 border-[#C7DAEE] p-4 sm:p-5 shadow-[0_8px_0_#C7DAEE] flex flex-col gap-4">
              <div key={clashAnimKey} className="grid grid-cols-2 gap-3 sm:gap-4">
                {/* Left Player Showdown Card */}
                <div
                  className={`rounded-2xl bg-white border-2 p-4 flex flex-col items-center gap-2 shadow-xs transition-all ${
                    clashAnimKey > 0 ? 'animate-clash-left' : ''
                  } ${
                    roundResultForLeft === 'win'
                      ? 'border-emerald-400 ring-2 ring-emerald-200'
                      : roundResultForLeft === 'loss'
                        ? 'border-rose-200 opacity-85'
                        : 'border-rose-200'
                  }`}
                >
                  <span className="text-xs font-bold text-rose-600 truncate max-w-full">
                    {leftCardLabel}
                  </span>
                  <div className="w-20 h-20 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex items-center justify-center">
                    <RpsHandArt choice={leftHandVisual} className="w-12 h-12" />
                  </div>
                  <span className="text-xs font-bold text-slate-500 capitalize">
                    {leftHandVisual === 'hidden'
                      ? 'Locked'
                      : leftHandVisual || 'Ready'}
                  </span>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: effectiveTargetWins }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`w-3 h-3 rounded-full transition-transform ${
                          idx < leftScore
                            ? 'bg-rose-500 scale-110'
                            : 'bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="font-mono text-lg font-black text-slate-900 tabular-nums">
                    {leftScore} / {effectiveTargetWins}
                  </span>
                </div>

                {/* Right Player Showdown Card */}
                <div
                  className={`rounded-2xl bg-white border-2 p-4 flex flex-col items-center gap-2 shadow-xs transition-all ${
                    clashAnimKey > 0 ? 'animate-clash-right' : ''
                  } ${
                    roundResultForLeft === 'loss'
                      ? 'border-emerald-400 ring-2 ring-emerald-200'
                      : roundResultForLeft === 'win'
                        ? 'border-blue-200 opacity-85'
                        : 'border-blue-200'
                  }`}
                >
                  <span className="text-xs font-bold text-blue-600 truncate max-w-full">
                    {rightCardLabel}
                  </span>
                  <div className="w-20 h-20 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex items-center justify-center">
                    <RpsHandArt choice={rightHandVisual} className="w-12 h-12" />
                  </div>
                  <span className="text-xs font-bold text-slate-500 capitalize">
                    {rightHandVisual === 'hidden'
                      ? 'Locked'
                      : rightHandVisual || 'Ready'}
                  </span>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: effectiveTargetWins }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`w-3 h-3 rounded-full transition-transform ${
                          idx < rightScore
                            ? 'bg-blue-600 scale-110'
                            : 'bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="font-mono text-lg font-black text-slate-900 tabular-nums">
                    {rightScore} / {effectiveTargetWins}
                  </span>
                </div>
              </div>

              <p className="text-center text-xs font-bold text-slate-700">
                {roundBannerText}
              </p>

              {/* 3 Tactile Choice Buttons */}
              <div className="grid grid-cols-3 gap-2.5">
                {CHOICES.map((c) => {
                  const selected = myCurrentMove === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={!canClickChoices}
                      onClick={() => handlePickChoice(c.id)}
                      className={`rounded-2xl border-2 p-3 flex flex-col items-center gap-1 transition-all select-none ${
                        canClickChoices
                          ? `${c.bg} ${c.border} ${c.shadow} active:translate-y-0.5 cursor-pointer`
                          : selected
                            ? `${c.bg} ${c.border} ring-2 ring-[#0066FF]`
                            : 'bg-white/75 border-slate-200 opacity-60 cursor-default'
                      }`}
                    >
                      <RpsHandArt choice={c.id} className="w-10 h-10" />
                      <span className={`text-sm font-extrabold ${c.text}`}>{c.label}</span>
                      <span className="text-[10px] font-medium text-slate-500 leading-tight text-center">
                        {c.beats}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {c.hotkey}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {isFinished && effectiveWinnerSymbol && (
              <div className="w-full max-w-[460px] text-center">
                {authUser ? (
                  <p className="text-xs font-semibold text-emerald-600">
                    {historySaved ? 'Result saved to your Match History.' : 'Saving match...'}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      const user = await onGoogleSignIn();
                      if (user) await saveCurrentRpsMatch(user);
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
          <span className="font-bold text-slate-900">Rock Paper Scissors</span>
          <span aria-hidden="true">·</span>
          <span>First to {effectiveTargetWins}</span>
          <span aria-hidden="true">·</span>
          <span>Keys: 1/2/3 or R/P/S</span>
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
          canSaveHistory={true}
          onPrimaryAction={() => {
            if (playMode !== 'online') {
              resetLocalMatch();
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
            if (user) await saveCurrentRpsMatch(user);
          }}
        />
      )}
    </div>
  );
};
