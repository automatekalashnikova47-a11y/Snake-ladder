export type PortalView = 'home' | 'snakes' | 'xox' | 'sos' | 'rps';

export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type PlayMode = 'local' | 'online';

export type BoardPreset = 'classic' | 'wild';

export type FinishRule = 'exact' | 'bounce' | 'any';

export type TokenShape = 'crown' | 'compass' | 'owl' | 'stag';

export type SpecialTileType = 'gust' | 'shield' | 'fate';

export type EmoteType = 'nice' | 'lucky' | 'whoa' | 'oops';

export interface PlayerPalette {
  id: 'crimson' | 'cobalt' | 'emerald' | 'amber';
  label: string;
  fill: string;
  rim: string;
  text: string;
  glow: string;
  shape: TokenShape;
}

export interface PlayerConfig {
  id: string;
  name: string;
  isBot: boolean;
  palette: PlayerPalette;
}

export interface PlayerStats {
  rolls: number;
  laddersClimbed: number;
  snakesBitten: number;
  sixesRolled: number;
}

export interface PlayerState {
  config: PlayerConfig;
  position: number;
  hasShield: boolean;
  stats: PlayerStats;
  lastEmote?: EmoteType | '';
  lastEmoteAt?: number;
}

export interface BoardLink {
  id: string;
  type: 'ladder' | 'snake';
  from: number;
  to: number;
  variant: number;
  curveSign?: 1 | -1;
}

export interface GameSettings {
  boardPreset: BoardPreset;
  finishRule: FinishRule;
  bonusOnSix: boolean;
  specialTiles: boolean;
  playerCount: number;
  players: PlayerConfig[];
}

export interface MoveEvent {
  id: string;
  playerId: string;
  playerName: string;
  playerColor: string;
  roll: number;
  fromPos: number;
  landedPos: number;
  toPos: number;
  linkType: 'ladder' | 'snake' | null;
  bounced?: boolean;
  stayPut?: boolean;
  bonusTurn?: boolean;
  specialOutcome?: string;
}

export interface BoardCallout {
  id: string;
  tile: number;
  text: string;
  tone: 'ladder' | 'snake' | 'shield' | 'gust' | 'fate';
}

export interface FateChoicePrompt {
  playerId: string;
  playerName: string;
  tile: number;
  alreadyShielded: boolean;
}

export interface OnlineRoomDoc {
  code: string;
  hostId: string;
  status: 'waiting' | 'playing' | 'finished';
  boardPreset: BoardPreset;
  finishRule: FinishRule;
  bonusOnSix: boolean;
  specialTiles: boolean;
  maxPlayers: number;
  playerIds: string[];
  activePlayerId: string;
  turnCount: number;
  lastRoll: number;
  lastMoveSummary: string;
  lastActionId: string;
  winnerId: string;
  winnerName: string;
  updatedAtMs?: number;
}

export interface OnlineRoomPlayerDoc {
  playerId: string;
  displayName: string;
  seatIndex: number;
  paletteId: 'crimson' | 'cobalt' | 'emerald' | 'amber';
  position: number;
  hasShield: boolean;
  rolls: number;
  laddersClimbed: number;
  snakesBitten: number;
  sixesRolled: number;
  lastEmote: string;
  lastEmoteAt: number;
}

export type XoxVariant = 'classic' | 'bolt';
export type XoxPlayMode = 'bot' | 'local' | 'online';
export type XoxBotDifficulty = 'casual' | 'master';
export type XoxCell = '' | 'X' | 'O';

export interface XoxRoomDoc {
  code: string;
  hostId: string;
  guestId: string;
  hostName: string;
  guestName: string;
  status: 'waiting' | 'playing' | 'finished';
  variant: XoxVariant;
  board: string;
  xQueue: string;
  oQueue: string;
  activePlayerId: string;
  turnCount: number;
  winnerSymbol: '' | 'X' | 'O' | 'DRAW';
  winnerName: string;
  updatedAtMs?: number;
}

export type SosGridSize = 5 | 6 | 10;
export type SosLetter = 'S' | 'O';
export type SosCell = '' | 'S' | 'O';
export type SosPlayMode = 'bot' | 'local' | 'online';

export interface SosLine {
  owner: 1 | 2;
  a: number;
  b: number;
  c: number;
}

export interface SosRoomDoc {
  code: string;
  hostId: string;
  guestId: string;
  hostName: string;
  guestName: string;
  status: 'waiting' | 'playing' | 'finished';
  gridSize: SosGridSize;
  board: string;
  hostScore: number;
  guestScore: number;
  scoredLines: string;
  activePlayerId: string;
  turnCount: number;
  winnerSymbol: '' | 'HOST' | 'GUEST' | 'DRAW';
  winnerName: string;
  updatedAtMs?: number;
}

export type RpsChoice = 'rock' | 'paper' | 'scissors';
export type RpsPlayMode = 'bot' | 'local' | 'online';
export type RpsTargetWins = 3 | 5;

export interface RpsRoomDoc {
  code: string;
  hostId: string;
  guestId: string;
  hostName: string;
  guestName: string;
  status: 'waiting' | 'playing' | 'finished';
  targetWins: RpsTargetWins;
  round: number;
  hostScore: number;
  guestScore: number;
  hostMove: '' | RpsChoice;
  guestMove: '' | RpsChoice;
  lastHostMove: '' | RpsChoice;
  lastGuestMove: '' | RpsChoice;
  lastRoundWinner: '' | 'HOST' | 'GUEST' | 'DRAW';
  winnerSymbol: '' | 'HOST' | 'GUEST';
  winnerName: string;
  updatedAtMs?: number;
}

export type HistoryBoardPreset =
  | 'classic'
  | 'wild'
  | 'xox_classic'
  | 'xox_bolt'
  | 'sos'
  | 'rps';

export interface MatchHistoryRecord {
  id: string;
  userId: string;
  mode: 'local' | 'online';
  boardPreset: HistoryBoardPreset;
  outcome: 'win' | 'loss';
  winnerName: string;
  finalPosition: number;
  rolls: number;
  laddersClimbed: number;
  snakesBitten: number;
  playerCount: number;
  roomCode: string;
  playedAtMs: number;
}
