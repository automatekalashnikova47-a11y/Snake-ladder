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
  serverTimestamp,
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
      onRoom(snapshot.exists() ? (snapshot.data() as OnlineRoomDoc) : null);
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
      finalPosition: Math.max(1, Math.min(100, payload.finalPosition)),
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
