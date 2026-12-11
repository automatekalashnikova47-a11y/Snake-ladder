export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type BoardPreset = 'classic' | 'wild';

export type FinishRule = 'exact' | 'bounce' | 'any';

export type TokenShape = 'crown' | 'compass' | 'owl' | 'stag';

export interface PlayerPalette {
  id: string;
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
  position: number; // 1..100
  stats: PlayerStats;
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
}

export interface LocalRecords {
  gamesPlayed: number;
  winsByPlayer: Record<string, number>;
  bestTurns: number | null;
}
