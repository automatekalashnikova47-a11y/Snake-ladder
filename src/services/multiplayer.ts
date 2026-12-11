import { User } from 'firebase/auth';
import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { PLAYER_PALETTES } from '../data/boards';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  EmoteType,
  GameSettings,
  OnlineRoomDoc,
  OnlineRoomPlayerDoc,
} from '../types/game';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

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
  user: User,
  settings: GameSettings,
  rawName: string
): Promise<string> {
  const displayName = sanitizeDisplayName(rawName, user.displayName || 'Host');
  const code = generateRoomCode();
  const roomPath = `rooms/${code}`;
  const playerPath = `rooms/${code}/players/${user.uid}`;

  try {
    const batch = writeBatch(db);
    const roomRef = doc(db, 'rooms', code);
    const playerRef = doc(db, 'rooms', code, 'players', user.uid);

    batch.set(roomRef, {
      code,
      hostUid: user.uid,
      status: 'waiting',
      boardPreset: settings.boardPreset,
      finishRule: settings.finishRule,
      bonusOnSix: settings.bonusOnSix,
      specialTiles: settings.specialTiles,
      maxPlayers: Math.max(2, Math.min(4, settings.playerCount)),
      playerUids: [user.uid],
      activePlayerUid: user.uid,
      turnCount: 1,
      lastRoll: 6,
      lastMoveSummary: 'Room created. Waiting for players to join.',
      lastActionId: 'init',
      winnerUid: '',
      winnerName: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(playerRef, {
      uid: user.uid,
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
  user: User,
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
  if (room.playerUids.includes(user.uid)) {
    return code;
  }
  if (room.status !== 'waiting') {
    throw new Error('That match has already started.');
  }
  if (room.playerUids.length >= room.maxPlayers) {
    throw new Error('That room is already full.');
  }

  const seatIndex = room.playerUids.length;
  const palette = PLAYER_PALETTES[seatIndex % PLAYER_PALETTES.length];
  const displayName = sanitizeDisplayName(rawName, user.displayName || `Player ${seatIndex + 1}`);

  try {
    const batch = writeBatch(db);
    const playerRef = doc(db, 'rooms', code, 'players', user.uid);

    batch.update(roomRef, {
      playerUids: arrayUnion(user.uid),
      updatedAt: serverTimestamp(),
    });

    batch.set(playerRef, {
      uid: user.uid,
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
  firstPlayerUid: string,
  firstPlayerName: string
): Promise<void> {
  const path = `rooms/${roomCode}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode), {
      status: 'playing',
      activePlayerUid: firstPlayerUid,
      lastMoveSummary: `Match started! ${firstPlayerName}'s turn.`,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function commitOnlineTurn(params: {
  roomCode: string;
  playerUid: string;
  nextActivePlayerUid: string;
  turnCount: number;
  lastRoll: number;
  lastMoveSummary: string;
  lastActionId: string;
  wonMatch: boolean;
  winnerUid: string;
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
      activePlayerUid: params.nextActivePlayerUid,
      turnCount: params.turnCount,
      lastRoll: params.lastRoll,
      lastMoveSummary: params.lastMoveSummary.slice(0, 140),
      lastActionId: params.lastActionId.slice(0, 64),
      status: params.wonMatch ? 'finished' : 'playing',
      winnerUid: params.wonMatch ? params.winnerUid : '',
      winnerName: params.wonMatch ? params.winnerName.slice(0, 32) : '',
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'rooms', params.roomCode, 'players', params.playerUid), {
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
  playerUid: string,
  emote: EmoteType
): Promise<void> {
  const path = `rooms/${roomCode}/players/${playerUid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode, 'players', playerUid), {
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
