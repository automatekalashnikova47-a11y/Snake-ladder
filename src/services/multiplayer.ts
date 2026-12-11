import { User } from 'firebase/auth';
import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { PLAYER_PALETTES } from '../data/boards';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  EmoteType,
  GameSettings,
  MatchHistoryRecord,
  OnlineRoomDoc,
  OnlineRoomPlayerDoc,
  RpsChoice,
  RpsRoomDoc,
  RpsTargetWins,
  SosGridSize,
  SosRoomDoc,
  XoxRoomDoc,
  XoxVariant,
} from '../types/game';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const GUEST_ID_KEY = 'reclan_dice_guest_id_v1';

export function getOrCreateGuestPlayerId(): string {
  try {
    const existing = localStorage.getItem(GUEST_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const fresh = `guest_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
    localStorage.setItem(GUEST_ID_KEY, fresh);
    return fresh;
  } catch {
    return `guest_${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
  }
  return code;
}

export function sanitizeDisplayName(raw: string, fallback = 'Player'): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 24);
  return cleaned.length > 0 ? cleaned : fallback;
}

export async function createOnlineRoom(
  playerId: string,
  settings: GameSettings,
  rawName: string
): Promise<string> {
  const displayName = sanitizeDisplayName(rawName, 'Host');
  const code = generateRoomCode();
  const roomPath = `rooms/${code}`;
  const playerPath = `rooms/${code}/players/${playerId}`;

  try {
    const batch = writeBatch(db);
    const roomRef = doc(db, 'rooms', code);
    const playerRef = doc(db, 'rooms', code, 'players', playerId);

    batch.set(roomRef, {
      code,
      hostId: playerId,
      status: 'waiting',
      boardPreset: settings.boardPreset,
      finishRule: settings.finishRule,
      bonusOnSix: settings.bonusOnSix,
      specialTiles: settings.specialTiles,
      maxPlayers: Math.max(2, Math.min(4, settings.playerCount)),
      playerIds: [playerId],
      activePlayerId: playerId,
      turnCount: 1,
      lastRoll: 6,
      lastMoveSummary: 'Room ready. Share code to invite players.',
      lastActionId: 'init',
      winnerId: '',
      winnerName: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(playerRef, {
      playerId,
      displayName,
      seatIndex: 0,
      paletteId: PLAYER_PALETTES[0].id,
      position: 1,
      hasShield: false,
      rolls: 0,
      laddersClimbed: 0,
      snakesBitten: 0,
      sixesRolled: 0,
      lastEmote: '',
      lastEmoteAt: 0,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${roomPath} & ${playerPath}`);
  }
}

export async function joinOnlineRoom(
  playerId: string,
  rawCode: string,
  rawName: string
): Promise<string> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) {
    throw new Error('Room code must be 6 letters or numbers.');
  }

  const roomPath = `rooms/${code}`;
  const roomRef = doc(db, 'rooms', code);

  let snap;
  try {
    snap = await getDoc(roomRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, roomPath);
  }

  if (!snap.exists()) {
    throw new Error(`No room found with code ${code}.`);
  }

  const room = snap.data() as OnlineRoomDoc;
  if (room.playerIds.includes(playerId)) {
    return code;
  }
  if (room.status !== 'waiting') {
    throw new Error('That match has already started.');
  }
  if (room.playerIds.length >= room.maxPlayers) {
    throw new Error('That room is already full.');
  }

  const seatIndex = room.playerIds.length;
  const palette = PLAYER_PALETTES[seatIndex % PLAYER_PALETTES.length];
  const displayName = sanitizeDisplayName(rawName, `Player ${seatIndex + 1}`);

  try {
    const batch = writeBatch(db);
    const playerRef = doc(db, 'rooms', code, 'players', playerId);

    batch.update(roomRef, {
      playerIds: arrayUnion(playerId),
      updatedAt: serverTimestamp(),
    });

    batch.set(playerRef, {
      playerId,
      displayName,
      seatIndex,
      paletteId: palette.id,
      position: 1,
      hasShield: false,
      rolls: 0,
      laddersClimbed: 0,
      snakesBitten: 0,
      sixesRolled: 0,
      lastEmote: '',
      lastEmoteAt: 0,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, roomPath);
  }
}

export async function startOnlineMatch(
  roomCode: string,
  firstPlayerId: string,
  firstPlayerName: string
): Promise<void> {
  const path = `rooms/${roomCode}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode), {
      status: 'playing',
      activePlayerId: firstPlayerId,
      lastMoveSummary: `Match started! ${firstPlayerName}'s turn.`,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function commitOnlineTurn(params: {
  roomCode: string;
  playerId: string;
  nextActivePlayerId: string;
  turnCount: number;
  lastRoll: number;
  lastMoveSummary: string;
  lastActionId: string;
  wonMatch: boolean;
  winnerId: string;
  winnerName: string;
  position: number;
  hasShield: boolean;
  rolls: number;
  laddersClimbed: number;
  snakesBitten: number;
  sixesRolled: number;
}): Promise<void> {
  const roomPath = `rooms/${params.roomCode}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'rooms', params.roomCode), {
      activePlayerId: params.nextActivePlayerId,
      turnCount: params.turnCount,
      lastRoll: params.lastRoll,
      lastMoveSummary: params.lastMoveSummary.slice(0, 140),
      lastActionId: params.lastActionId.slice(0, 64),
      status: params.wonMatch ? 'finished' : 'playing',
      winnerId: params.wonMatch ? params.winnerId : '',
      winnerName: params.wonMatch ? params.winnerName.slice(0, 32) : '',
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'rooms', params.roomCode, 'players', params.playerId), {
      position: params.position,
      hasShield: params.hasShield,
      rolls: params.rolls,
      laddersClimbed: params.laddersClimbed,
      snakesBitten: params.snakesBitten,
      sixesRolled: params.sixesRolled,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, roomPath);
  }
}

export async function sendOnlineEmote(
  roomCode: string,
  playerId: string,
  emote: EmoteType
): Promise<void> {
  const path = `rooms/${roomCode}/players/${playerId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode, 'players', playerId), {
      lastEmote: emote,
      lastEmoteAt: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToRoom(
  roomCode: string,
  onRoom: (room: OnlineRoomDoc | null) => void,
  onPlayers: (players: OnlineRoomPlayerDoc[]) => void,
  onError: (err: Error) => void
): () => void {
  const roomPath = `rooms/${roomCode}`;
  const playersPath = `rooms/${roomCode}/players`;

  const unsubRoom = onSnapshot(
    doc(db, 'rooms', roomCode),
    (snapshot) => {
      if (!snapshot.exists()) {
        onRoom(null);
        return;
      }
      const data = snapshot.data() as OnlineRoomDoc & { updatedAt?: Timestamp };
      onRoom({
        ...data,
        updatedAtMs: data.updatedAt?.toMillis ? data.updatedAt.toMillis() : Date.now(),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, roomPath);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );

  const playersQuery = query(
    collection(db, 'rooms', roomCode, 'players'),
    orderBy('seatIndex', 'asc'),
    limit(4)
  );

  const unsubPlayers = onSnapshot(
    playersQuery,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as OnlineRoomPlayerDoc);
      onPlayers(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, playersPath);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );

  return () => {
    unsubRoom();
    unsubPlayers();
  };
}

export async function leaveOnlineRoom(params: {
  room: OnlineRoomDoc;
  players: OnlineRoomPlayerDoc[];
  playerId: string;
}): Promise<void> {
  const { room, players, playerId } = params;
  if (room.status === 'finished') return;

  const roomRef = doc(db, 'rooms', room.code);
  const leaverName =
    players.find((p) => p.playerId === playerId)?.displayName || 'Player';

  try {
    if (room.status === 'waiting') {
      if (playerId === room.hostId) {
        await updateDoc(roomRef, {
          status: 'finished',
          winnerId: room.hostId,
          winnerName: 'Room Closed',
          lastMoveSummary: 'Host closed the room.',
          updatedAt: serverTimestamp(),
        });
      } else if (room.playerIds.includes(playerId) && room.playerIds.length >= 2) {
        const remainingIds = room.playerIds.filter((id) => id !== playerId);
        await updateDoc(roomRef, {
          playerIds: remainingIds,
          lastMoveSummary: `${leaverName} left the lobby.`,
          updatedAt: serverTimestamp(),
        });
      }
      return;
    }

    if (room.status === 'playing' && room.playerIds.includes(playerId)) {
      const remainingIds = room.playerIds.filter((id) => id !== playerId);
      if (remainingIds.length === 0) return;

      if (remainingIds.length === 1) {
        const winnerId = remainingIds[0];
        const winnerName =
          players.find((p) => p.playerId === winnerId)?.displayName || 'Opponent';
        await updateDoc(roomRef, {
          playerIds: remainingIds,
          activePlayerId: winnerId,
          turnCount: room.turnCount + 1,
          lastMoveSummary: `${leaverName} left — ${winnerName} wins!`.slice(0, 140),
          lastActionId: `leave-${playerId}-${Date.now()}`.slice(0, 64),
          status: 'finished',
          winnerId,
          winnerName: winnerName.slice(0, 32),
          updatedAt: serverTimestamp(),
        });
      } else {
        let nextActiveId = room.activePlayerId;
        let nextTurnCount = room.turnCount;
        if (room.activePlayerId === playerId) {
          const leaverIdx = room.playerIds.indexOf(playerId);
          nextActiveId = room.playerIds[(leaverIdx + 1) % room.playerIds.length];
          if (!remainingIds.includes(nextActiveId)) {
            nextActiveId = remainingIds[0];
          }
          nextTurnCount = room.turnCount + 1;
        }
        await updateDoc(roomRef, {
          playerIds: remainingIds,
          activePlayerId: nextActiveId,
          turnCount: nextTurnCount,
          lastMoveSummary: `${leaverName} left the match.`.slice(0, 140),
          lastActionId: `leave-${playerId}-${Date.now()}`.slice(0, 64),
          status: 'playing',
          winnerId: '',
          winnerName: '',
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch {
    // Non-fatal during unmount/pagehide exit
  }
}

export async function skipInactiveOnlineTurn(params: {
  room: OnlineRoomDoc;
  players: OnlineRoomPlayerDoc[];
}): Promise<void> {
  const { room, players } = params;
  if (room.status !== 'playing' || room.playerIds.length < 2) return;

  const currentIdx = Math.max(0, room.playerIds.indexOf(room.activePlayerId));
  const nextId = room.playerIds[(currentIdx + 1) % room.playerIds.length];
  const timedOutName =
    players.find((p) => p.playerId === room.activePlayerId)?.displayName || 'Player';
  const nextName =
    players.find((p) => p.playerId === nextId)?.displayName || 'Next player';

  const roomPath = `rooms/${room.code}`;
  try {
    await updateDoc(doc(db, 'rooms', room.code), {
      activePlayerId: nextId,
      turnCount: room.turnCount + 1,
      lastRoll: room.lastRoll,
      lastMoveSummary: `${timedOutName} timed out — ${nextName}'s turn.`.slice(0, 140),
      lastActionId: `timeout-${room.turnCount}-${Date.now()}`.slice(0, 64),
      status: 'playing',
      winnerId: '',
      winnerName: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, roomPath);
  }
}

export async function rematchOnlineRoom(params: {
  room: OnlineRoomDoc;
  players: OnlineRoomPlayerDoc[];
}): Promise<void> {
  const { room, players } = params;
  if (room.status !== 'finished' || room.playerIds.length < 2) return;

  const firstId = room.playerIds[0];
  const firstName =
    players.find((p) => p.playerId === firstId)?.displayName || 'Player 1';
  const roomPath = `rooms/${room.code}`;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'rooms', room.code), {
      status: 'playing',
      activePlayerId: firstId,
      turnCount: 1,
      lastRoll: 6,
      lastMoveSummary: `Rematch started! ${firstName}'s turn.`,
      lastActionId: `rematch-${Date.now()}`.slice(0, 64),
      winnerId: '',
      winnerName: '',
      updatedAt: serverTimestamp(),
    });

    for (const pid of room.playerIds) {
      batch.update(doc(db, 'rooms', room.code, 'players', pid), {
        position: 1,
        hasShield: false,
        rolls: 0,
        laddersClimbed: 0,
        snakesBitten: 0,
        sixesRolled: 0,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, roomPath);
  }
}

// ============================================================================
// XOX Online Multiplayer Rooms (Login-free by 6-char room code)
// ============================================================================

export async function createXoxRoom(
  playerId: string,
  variant: XoxVariant,
  rawName: string
): Promise<string> {
  const hostName = sanitizeDisplayName(rawName, 'Player X');
  const code = generateRoomCode();
  const path = `xoxRooms/${code}`;

  try {
    await setDoc(doc(db, 'xoxRooms', code), {
      code,
      hostId: playerId,
      guestId: '',
      hostName,
      guestName: '',
      status: 'waiting',
      variant,
      board: '.........',
      xQueue: '',
      oQueue: '',
      activePlayerId: playerId,
      turnCount: 1,
      winnerSymbol: '',
      winnerName: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinXoxRoom(
  playerId: string,
  rawCode: string,
  rawName: string
): Promise<string> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) {
    throw new Error('Room code must be 6 letters or numbers.');
  }

  const path = `xoxRooms/${code}`;
  const roomRef = doc(db, 'xoxRooms', code);

  let snap;
  try {
    snap = await getDoc(roomRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    throw new Error(`No XOX room found with code ${code}.`);
  }

  const room = snap.data() as XoxRoomDoc;
  if (room.hostId === playerId || room.guestId === playerId) {
    return code;
  }
  if (room.status !== 'waiting' || room.guestId !== '') {
    throw new Error('That XOX room is already full.');
  }

  const guestName = sanitizeDisplayName(rawName, 'Player O');
  try {
    await updateDoc(roomRef, {
      guestId: playerId,
      guestName,
      status: 'playing',
      updatedAt: serverTimestamp(),
    });
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function commitXoxMove(params: {
  roomCode: string;
  board: string;
  xQueue: string;
  oQueue: string;
  activePlayerId: string;
  turnCount: number;
  status: 'playing' | 'finished';
  winnerSymbol: '' | 'X' | 'O' | 'DRAW';
  winnerName: string;
}): Promise<void> {
  const path = `xoxRooms/${params.roomCode}`;
  try {
    await updateDoc(doc(db, 'xoxRooms', params.roomCode), {
      board: params.board,
      xQueue: params.xQueue,
      oQueue: params.oQueue,
      activePlayerId: params.activePlayerId,
      turnCount: params.turnCount,
      status: params.status,
      winnerSymbol: params.winnerSymbol,
      winnerName: params.winnerName.slice(0, 24),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToXoxRoom(
  roomCode: string,
  onRoom: (room: XoxRoomDoc | null) => void,
  onError: (err: Error) => void
): () => void {
  const path = `xoxRooms/${roomCode}`;
  return onSnapshot(
    doc(db, 'xoxRooms', roomCode),
    (snapshot) => {
      if (!snapshot.exists()) {
        onRoom(null);
        return;
      }
      const data = snapshot.data() as XoxRoomDoc & { updatedAt?: Timestamp };
      onRoom({
        ...data,
        updatedAtMs: data.updatedAt?.toMillis ? data.updatedAt.toMillis() : Date.now(),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );
}

export async function leaveXoxRoom(params: {
  room: XoxRoomDoc;
  playerId: string;
}): Promise<void> {
  const { room, playerId } = params;
  if (room.status === 'finished') return;
  const roomRef = doc(db, 'xoxRooms', room.code);

  try {
    if (room.status === 'waiting') {
      if (playerId === room.hostId) {
        await updateDoc(roomRef, {
          status: 'finished',
          winnerSymbol: 'DRAW',
          winnerName: 'Room Closed',
          updatedAt: serverTimestamp(),
        });
      }
      return;
    }

    if (room.status === 'playing' && room.guestId) {
      if (playerId === room.hostId) {
        await updateDoc(roomRef, {
          status: 'finished',
          winnerSymbol: 'O',
          winnerName: (room.guestName || 'Guest').slice(0, 24),
          updatedAt: serverTimestamp(),
        });
      } else if (playerId === room.guestId) {
        await updateDoc(roomRef, {
          status: 'finished',
          winnerSymbol: 'X',
          winnerName: (room.hostName || 'Host').slice(0, 24),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch {
    // Non-fatal during exit
  }
}

export async function claimXoxTimeoutWin(params: {
  room: XoxRoomDoc;
  winnerPlayerId: string;
}): Promise<void> {
  const { room, winnerPlayerId } = params;
  if (
    room.status !== 'playing' ||
    !room.guestId ||
    room.activePlayerId === winnerPlayerId
  ) {
    return;
  }

  const isHostWinner = winnerPlayerId === room.hostId;
  const isGuestWinner = winnerPlayerId === room.guestId;
  if (!isHostWinner && !isGuestWinner) return;

  const path = `xoxRooms/${room.code}`;
  try {
    await updateDoc(doc(db, 'xoxRooms', room.code), {
      status: 'finished',
      winnerSymbol: isHostWinner ? 'X' : 'O',
      winnerName: (isHostWinner ? room.hostName : room.guestName).slice(0, 24),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rematchXoxRoom(room: XoxRoomDoc): Promise<void> {
  if (room.status !== 'finished' || !room.guestId || room.winnerName === 'Room Closed') {
    return;
  }
  const nextStarterId = room.winnerSymbol === 'X' ? room.guestId : room.hostId;
  const path = `xoxRooms/${room.code}`;
  try {
    await updateDoc(doc(db, 'xoxRooms', room.code), {
      board: '.........',
      xQueue: '',
      oQueue: '',
      activePlayerId: nextStarterId,
      turnCount: 1,
      status: 'playing',
      winnerSymbol: '',
      winnerName: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================================
// SOS Online Multiplayer Rooms (Login-free by 6-char room code)
// ============================================================================

export async function createSosRoom(
  playerId: string,
  gridSize: SosGridSize,
  rawName: string
): Promise<string> {
  const hostName = sanitizeDisplayName(rawName, 'Player 1');
  const code = generateRoomCode();
  const path = `sosRooms/${code}`;

  try {
    await setDoc(doc(db, 'sosRooms', code), {
      code,
      hostId: playerId,
      guestId: '',
      hostName,
      guestName: '',
      status: 'waiting',
      gridSize,
      board: '.'.repeat(gridSize * gridSize),
      hostScore: 0,
      guestScore: 0,
      scoredLines: '',
      activePlayerId: playerId,
      turnCount: 1,
      winnerSymbol: '',
      winnerName: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinSosRoom(
  playerId: string,
  rawCode: string,
  rawName: string
): Promise<string> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) {
    throw new Error('Room code must be 6 letters or numbers.');
  }

  const path = `sosRooms/${code}`;
  const roomRef = doc(db, 'sosRooms', code);

  let snap;
  try {
    snap = await getDoc(roomRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    throw new Error(`No SOS room found with code ${code}.`);
  }

  const room = snap.data() as SosRoomDoc;
  if (room.hostId === playerId || room.guestId === playerId) {
    return code;
  }
  if (room.status !== 'waiting' || room.guestId !== '') {
    throw new Error('That SOS room is already full.');
  }

  const guestName = sanitizeDisplayName(rawName, 'Player 2');
  try {
    await updateDoc(roomRef, {
      guestId: playerId,
      guestName,
      status: 'playing',
      updatedAt: serverTimestamp(),
    });
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function commitSosMove(params: {
  roomCode: string;
  board: string;
  hostScore: number;
  guestScore: number;
  scoredLines: string;
  activePlayerId: string;
  turnCount: number;
  status: 'playing' | 'finished';
  winnerSymbol: '' | 'HOST' | 'GUEST' | 'DRAW';
  winnerName: string;
}): Promise<void> {
  const path = `sosRooms/${params.roomCode}`;
  try {
    await updateDoc(doc(db, 'sosRooms', params.roomCode), {
      board: params.board,
      hostScore: params.hostScore,
      guestScore: params.guestScore,
      scoredLines: params.scoredLines.slice(0, 3200),
      activePlayerId: params.activePlayerId,
      turnCount: params.turnCount,
      status: params.status,
      winnerSymbol: params.winnerSymbol,
      winnerName: params.winnerName.slice(0, 24),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToSosRoom(
  roomCode: string,
  onRoom: (room: SosRoomDoc | null) => void,
  onError: (err: Error) => void
): () => void {
  const path = `sosRooms/${roomCode}`;
  return onSnapshot(
    doc(db, 'sosRooms', roomCode),
    (snapshot) => {
      if (!snapshot.exists()) {
        onRoom(null);
        return;
      }
      const data = snapshot.data() as SosRoomDoc & { updatedAt?: Timestamp };
      onRoom({
        ...data,
        updatedAtMs: data.updatedAt?.toMillis ? data.updatedAt.toMillis() : Date.now(),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );
}

export async function leaveSosRoom(params: {
  room: SosRoomDoc;
  playerId: string;
}): Promise<void> {
  const { room, playerId } = params;
  if (room.status === 'finished') return;
  const roomRef = doc(db, 'sosRooms', room.code);

  try {
    if (room.status === 'waiting') {
      if (playerId === room.hostId) {
        await updateDoc(roomRef, {
          status: 'finished',
          winnerSymbol: 'DRAW',
          winnerName: 'Room Closed',
          updatedAt: serverTimestamp(),
        });
      }
      return;
    }

    if (room.status === 'playing' && room.guestId) {
      if (playerId === room.hostId) {
        await updateDoc(roomRef, {
          status: 'finished',
          winnerSymbol: 'GUEST',
          winnerName: (room.guestName || 'Guest').slice(0, 24),
          updatedAt: serverTimestamp(),
        });
      } else if (playerId === room.guestId) {
        await updateDoc(roomRef, {
          status: 'finished',
          winnerSymbol: 'HOST',
          winnerName: (room.hostName || 'Host').slice(0, 24),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch {
    // Non-fatal during exit
  }
}

export async function claimSosTimeoutWin(params: {
  room: SosRoomDoc;
  winnerPlayerId: string;
}): Promise<void> {
  const { room, winnerPlayerId } = params;
  if (
    room.status !== 'playing' ||
    !room.guestId ||
    room.activePlayerId === winnerPlayerId
  ) {
    return;
  }

  const isHostWinner = winnerPlayerId === room.hostId;
  const isGuestWinner = winnerPlayerId === room.guestId;
  if (!isHostWinner && !isGuestWinner) return;

  const path = `sosRooms/${room.code}`;
  try {
    await updateDoc(doc(db, 'sosRooms', room.code), {
      status: 'finished',
      winnerSymbol: isHostWinner ? 'HOST' : 'GUEST',
      winnerName: (isHostWinner ? room.hostName : room.guestName).slice(0, 24),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rematchSosRoom(room: SosRoomDoc): Promise<void> {
  if (room.status !== 'finished' || !room.guestId || room.winnerName === 'Room Closed') {
    return;
  }
  const nextStarterId = room.winnerSymbol === 'HOST' ? room.guestId : room.hostId;
  const path = `sosRooms/${room.code}`;
  try {
    await updateDoc(doc(db, 'sosRooms', room.code), {
      board: '.'.repeat(room.gridSize * room.gridSize),
      hostScore: 0,
      guestScore: 0,
      scoredLines: '',
      activePlayerId: nextStarterId,
      turnCount: 1,
      status: 'playing',
      winnerSymbol: '',
      winnerName: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================================
// Rock Paper Scissors Online Multiplayer Rooms (Login-free by 6-char room code)
// ============================================================================

export async function createRpsRoom(
  playerId: string,
  targetWins: RpsTargetWins,
  rawName: string
): Promise<string> {
  const hostName = sanitizeDisplayName(rawName, 'Player 1');
  const code = generateRoomCode();
  const path = `rpsRooms/${code}`;

  try {
    await setDoc(doc(db, 'rpsRooms', code), {
      code,
      hostId: playerId,
      guestId: '',
      hostName,
      guestName: '',
      status: 'waiting',
      targetWins,
      round: 1,
      hostScore: 0,
      guestScore: 0,
      hostMove: '',
      guestMove: '',
      lastHostMove: '',
      lastGuestMove: '',
      lastRoundWinner: '',
      winnerSymbol: '',
      winnerName: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinRpsRoom(
  playerId: string,
  rawCode: string,
  rawName: string
): Promise<string> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) {
    throw new Error('Room code must be 6 letters or numbers.');
  }

  const path = `rpsRooms/${code}`;
  const roomRef = doc(db, 'rpsRooms', code);

  let snap;
  try {
    snap = await getDoc(roomRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    throw new Error(`No Rock Paper Scissors room found with code ${code}.`);
  }

  const room = snap.data() as RpsRoomDoc;
  if (room.hostId === playerId || room.guestId === playerId) {
    return code;
  }
  if (room.status !== 'waiting' || room.guestId !== '') {
    throw new Error('That RPS room is already full.');
  }

  const guestName = sanitizeDisplayName(rawName, 'Player 2');
  try {
    await updateDoc(roomRef, {
      guestId: playerId,
      guestName,
      status: 'playing',
      updatedAt: serverTimestamp(),
    });
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function resolveRpsRound(host: RpsChoice, guest: RpsChoice): 'HOST' | 'GUEST' | 'DRAW' {
  if (host === guest) return 'DRAW';
  if (
    (host === 'rock' && guest === 'scissors') ||
    (host === 'paper' && guest === 'rock') ||
    (host === 'scissors' && guest === 'paper')
  ) {
    return 'HOST';
  }
  return 'GUEST';
}

export async function submitRpsMove(params: {
  roomCode: string;
  playerId: string;
  choice: RpsChoice;
}): Promise<void> {
  const path = `rpsRooms/${params.roomCode}`;
  const roomRef = doc(db, 'rpsRooms', params.roomCode);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) {
        throw new Error('RPS room no longer exists.');
      }
      const room = snap.data() as RpsRoomDoc;
      if (room.status !== 'playing' || !room.guestId) {
        return;
      }

      const isHost = params.playerId === room.hostId;
      const isGuest = params.playerId === room.guestId;
      if (!isHost && !isGuest) return;

      if (isHost && room.hostMove) return;
      if (isGuest && room.guestMove) return;

      const nextHostMove = isHost ? params.choice : room.hostMove;
      const nextGuestMove = isGuest ? params.choice : room.guestMove;

      if (nextHostMove && nextGuestMove) {
        const roundWinner = resolveRpsRound(nextHostMove, nextGuestMove);
        const nextHostScore = room.hostScore + (roundWinner === 'HOST' ? 1 : 0);
        const nextGuestScore = room.guestScore + (roundWinner === 'GUEST' ? 1 : 0);
        const hostWonMatch = nextHostScore >= room.targetWins;
        const guestWonMatch = nextGuestScore >= room.targetWins;
        const finished = hostWonMatch || guestWonMatch;

        tx.update(roomRef, {
          round: finished ? room.round : room.round + 1,
          hostScore: nextHostScore,
          guestScore: nextGuestScore,
          hostMove: '',
          guestMove: '',
          lastHostMove: nextHostMove,
          lastGuestMove: nextGuestMove,
          lastRoundWinner: roundWinner,
          status: finished ? 'finished' : 'playing',
          winnerSymbol: hostWonMatch ? 'HOST' : guestWonMatch ? 'GUEST' : '',
          winnerName: hostWonMatch
            ? room.hostName.slice(0, 24)
            : guestWonMatch
              ? room.guestName.slice(0, 24)
              : '',
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(roomRef, {
          ...(isHost ? { hostMove: params.choice } : { guestMove: params.choice }),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToRpsRoom(
  roomCode: string,
  onRoom: (room: RpsRoomDoc | null) => void,
  onError: (err: Error) => void
): () => void {
  const path = `rpsRooms/${roomCode}`;
  return onSnapshot(
    doc(db, 'rpsRooms', roomCode),
    (snapshot) => {
      if (!snapshot.exists()) {
        onRoom(null);
        return;
      }
      const data = snapshot.data() as RpsRoomDoc & { updatedAt?: Timestamp };
      onRoom({
        ...data,
        updatedAtMs: data.updatedAt?.toMillis ? data.updatedAt.toMillis() : Date.now(),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );
}

export async function leaveRpsRoom(params: {
  room: RpsRoomDoc;
  playerId: string;
}): Promise<void> {
  const { room, playerId } = params;
  if (room.status === 'finished') return;
  const roomRef = doc(db, 'rpsRooms', room.code);

  try {
    if (room.status === 'waiting') {
      if (playerId === room.hostId) {
        await updateDoc(roomRef, {
          status: 'finished',
          winnerSymbol: '',
          winnerName: 'Room Closed',
          updatedAt: serverTimestamp(),
        });
      }
      return;
    }

    if (room.status === 'playing' && room.guestId) {
      if (playerId === room.hostId) {
        await updateDoc(roomRef, {
          status: 'finished',
          winnerSymbol: 'GUEST',
          winnerName: (room.guestName || 'Guest').slice(0, 24),
          updatedAt: serverTimestamp(),
        });
      } else if (playerId === room.guestId) {
        await updateDoc(roomRef, {
          status: 'finished',
          winnerSymbol: 'HOST',
          winnerName: (room.hostName || 'Host').slice(0, 24),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch {
    // Non-fatal during exit
  }
}

export async function claimRpsTimeoutWin(params: {
  room: RpsRoomDoc;
  winnerPlayerId: string;
}): Promise<void> {
  const { room, winnerPlayerId } = params;
  if (room.status !== 'playing' || !room.guestId) return;

  const isHostWinner = winnerPlayerId === room.hostId;
  const isGuestWinner = winnerPlayerId === room.guestId;
  if (!isHostWinner && !isGuestWinner) return;

  // Only award timeout if winner locked in their move and opponent stalled
  if (isHostWinner && (!room.hostMove || room.guestMove)) return;
  if (isGuestWinner && (!room.guestMove || room.hostMove)) return;

  const path = `rpsRooms/${room.code}`;
  try {
    await updateDoc(doc(db, 'rpsRooms', room.code), {
      status: 'finished',
      winnerSymbol: isHostWinner ? 'HOST' : 'GUEST',
      winnerName: (isHostWinner ? room.hostName : room.guestName).slice(0, 24),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rematchRpsRoom(room: RpsRoomDoc): Promise<void> {
  if (room.status !== 'finished' || !room.guestId || room.winnerName === 'Room Closed') {
    return;
  }
  const path = `rpsRooms/${room.code}`;
  try {
    await updateDoc(doc(db, 'rpsRooms', room.code), {
      round: 1,
      hostScore: 0,
      guestScore: 0,
      hostMove: '',
      guestMove: '',
      lastHostMove: '',
      lastGuestMove: '',
      lastRoundWinner: '',
      status: 'playing',
      winnerSymbol: '',
      winnerName: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================================
// Private Match History (Google Sign-In required only here)
// ============================================================================

export async function saveUserMatchHistory(
  user: User,
  payload: Omit<MatchHistoryRecord, 'id' | 'userId' | 'playedAtMs'>
): Promise<void> {
  const path = `users/${user.uid}/history`;
  try {
    await addDoc(collection(db, 'users', user.uid, 'history'), {
      userId: user.uid,
      mode: payload.mode,
      boardPreset: payload.boardPreset,
      outcome: payload.outcome,
      winnerName: payload.winnerName.slice(0, 32),
      finalPosition: Math.max(0, Math.min(100, payload.finalPosition)),
      rolls: Math.max(0, payload.rolls),
      laddersClimbed: Math.max(0, payload.laddersClimbed),
      snakesBitten: Math.max(0, payload.snakesBitten),
      playerCount: Math.max(2, Math.min(4, payload.playerCount)),
      roomCode: payload.roomCode.slice(0, 6),
      playedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadUserMatchHistory(user: User): Promise<MatchHistoryRecord[]> {
  const path = `users/${user.uid}/history`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'history'),
      orderBy('playedAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.playedAt as Timestamp | undefined;
      return {
        id: d.id,
        userId: data.userId,
        mode: data.mode,
        boardPreset: data.boardPreset,
        outcome: data.outcome,
        winnerName: data.winnerName,
        finalPosition: data.finalPosition,
        rolls: data.rolls,
        laddersClimbed: data.laddersClimbed,
        snakesBitten: data.snakesBitten,
        playerCount: data.playerCount,
        roomCode: data.roomCode,
        playedAtMs: ts ? ts.toMillis() : Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
