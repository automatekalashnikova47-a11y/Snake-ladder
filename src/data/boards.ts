import { BoardLink, BoardPreset, PlayerPalette } from '../types/game';

export const PLAYER_PALETTES: PlayerPalette[] = [
  {
    id: 'crimson',
    label: 'Ruby',
    fill: '#DC2626',
    rim: '#FCA5A5',
    text: '#FEF2F2',
    glow: 'rgba(220, 38, 38, 0.45)',
    shape: 'crown',
  },
  {
    id: 'cobalt',
    label: 'Cobalt',
    fill: '#2563EB',
    rim: '#93C5FD',
    text: '#EFF6FF',
    glow: 'rgba(37, 99, 235, 0.45)',
    shape: 'compass',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    fill: '#059669',
    rim: '#6EE7B7',
    text: '#ECFDF5',
    glow: 'rgba(5, 150, 105, 0.45)',
    shape: 'owl',
  },
  {
    id: 'amber',
    label: 'Amber',
    fill: '#D97706',
    rim: '#FDE68A',
    text: '#FFFBEB',
    glow: 'rgba(217, 119, 6, 0.45)',
    shape: 'stag',
  },
];

export const DEFAULT_PLAYER_NAMES = ['Player 1', 'Bot Jasper', 'Bot Lyra', 'Bot Orin'];

/**
 * Maps tile number 1..100 to 10x10 boustrophedon coordinates.
 * Tile 1 is bottom-left (rowFromTop=9, col=0), Tile 10 is bottom-right (9, 9),
 * Tile 11 is row above bottom-right (8, 9), ..., Tile 100 is top-left (0, 0).
 */
export function getTileCoords(tile: number) {
  const clamped = Math.max(1, Math.min(100, tile));
  const zeroBased = clamped - 1;
  const rowFromBottom = Math.floor(zeroBased / 10);
  const rowFromTop = 9 - rowFromBottom;
  const posInRow = zeroBased % 10;
  const isEvenRowFromBottom = rowFromBottom % 2 === 0;
  const col = isEvenRowFromBottom ? posInRow : 9 - posInRow;

  return {
    tile: clamped,
    rowFromBottom,
    rowFromTop,
    col,
    xPct: col * 10 + 5,
    yPct: rowFromTop * 10 + 5,
    xSvg: col * 100 + 50,
    ySvg: rowFromTop * 100 + 50,
    dir: isEvenRowFromBottom ? (1 as const) : (-1 as const),
  };
}

/**
 * Generates the 100 tiles ordered from top-left (visual grid index 0) to bottom-right (index 99).
 */
export function getGridRenderTiles(): number[] {
  const tiles: number[] = [];
  for (let rowFromTop = 0; rowFromTop < 10; rowFromTop++) {
    const rowFromBottom = 9 - rowFromTop;
    const isEvenRowFromBottom = rowFromBottom % 2 === 0;
    for (let col = 0; col < 10; col++) {
      const posInRow = isEvenRowFromBottom ? col : 9 - col;
      const tile = rowFromBottom * 10 + posInRow + 1;
      tiles.push(tile);
    }
  }
  return tiles;
}

export const BOARD_PRESETS: Record<
  BoardPreset,
  {
    name: string;
    subtitle: string;
    links: BoardLink[];
  }
> = {
  classic: {
    name: 'Classic Folio',
    subtitle: '8 ladders · 8 serpents · balanced pacing',
    links: [
      // Ladders
      { id: 'c-l1', type: 'ladder', from: 4, to: 25, variant: 0 },
      { id: 'c-l2', type: 'ladder', from: 13, to: 46, variant: 1 },
      { id: 'c-l3', type: 'ladder', from: 33, to: 49, variant: 0 },
      { id: 'c-l4', type: 'ladder', from: 42, to: 63, variant: 1 },
      { id: 'c-l5', type: 'ladder', from: 50, to: 69, variant: 0 },
      { id: 'c-l6', type: 'ladder', from: 62, to: 81, variant: 1 },
      { id: 'c-l7', type: 'ladder', from: 74, to: 92, variant: 0 },
      { id: 'c-l8', type: 'ladder', from: 85, to: 95, variant: 1 },
      // Snakes
      { id: 'c-s1', type: 'snake', from: 27, to: 5, variant: 0, curveSign: 1 },
      { id: 'c-s2', type: 'snake', from: 40, to: 3, variant: 1, curveSign: -1 },
      { id: 'c-s3', type: 'snake', from: 43, to: 18, variant: 2, curveSign: 1 },
      { id: 'c-s4', type: 'snake', from: 54, to: 31, variant: 0, curveSign: -1 },
      { id: 'c-s5', type: 'snake', from: 66, to: 45, variant: 1, curveSign: 1 },
      { id: 'c-s6', type: 'snake', from: 76, to: 58, variant: 2, curveSign: -1 },
      { id: 'c-s7', type: 'snake', from: 89, to: 53, variant: 0, curveSign: 1 },
      { id: 'c-s8', type: 'snake', from: 99, to: 41, variant: 1, curveSign: -1 },
    ],
  },
  wild: {
    name: 'Wild Canopy',
    subtitle: '10 ladders · 10 serpents · dramatic swings',
    links: [
      // Ladders
      { id: 'w-l1', type: 'ladder', from: 2, to: 38, variant: 0 },
      { id: 'w-l2', type: 'ladder', from: 7, to: 14, variant: 1 },
      { id: 'w-l3', type: 'ladder', from: 8, to: 31, variant: 0 },
      { id: 'w-l4', type: 'ladder', from: 15, to: 26, variant: 1 },
      { id: 'w-l5', type: 'ladder', from: 21, to: 42, variant: 0 },
      { id: 'w-l6', type: 'ladder', from: 28, to: 84, variant: 1 },
      { id: 'w-l7', type: 'ladder', from: 36, to: 44, variant: 0 },
      { id: 'w-l8', type: 'ladder', from: 51, to: 67, variant: 1 },
      { id: 'w-l9', type: 'ladder', from: 71, to: 91, variant: 0 },
      { id: 'w-l10', type: 'ladder', from: 78, to: 98, variant: 1 },
      // Snakes
      { id: 'w-s1', type: 'snake', from: 16, to: 6, variant: 0, curveSign: 1 },
      { id: 'w-s2', type: 'snake', from: 46, to: 25, variant: 1, curveSign: -1 },
      { id: 'w-s3', type: 'snake', from: 49, to: 11, variant: 2, curveSign: 1 },
      { id: 'w-s4', type: 'snake', from: 62, to: 19, variant: 0, curveSign: -1 },
      { id: 'w-s5', type: 'snake', from: 64, to: 60, variant: 1, curveSign: 1 },
      { id: 'w-s6', type: 'snake', from: 74, to: 53, variant: 2, curveSign: -1 },
      { id: 'w-s7', type: 'snake', from: 87, to: 32, variant: 0, curveSign: 1 },
      { id: 'w-s8', type: 'snake', from: 92, to: 73, variant: 1, curveSign: -1 },
      { id: 'w-s9', type: 'snake', from: 95, to: 75, variant: 2, curveSign: 1 },
      { id: 'w-s10', type: 'snake', from: 99, to: 80, variant: 0, curveSign: -1 },
    ],
  },
};

/**
 * Generates an organic S-curve cubic Bezier path for a snake from head (from) to tail (to).
 * Returns SVG path string and sampled points for smooth token sliding along the spine.
 */
export function buildSnakeCurve(fromTile: number, toTile: number, curveSign: 1 | -1 = 1) {
  const start = getTileCoords(fromTile);
  const end = getTileCoords(toTile);

  const dx = end.xSvg - start.xSvg;
  const dy = end.ySvg - start.ySvg;
  const len = Math.hypot(dx, dy) || 1;
  // Unit perpendicular vector
  const nx = -dy / len;
  const ny = dx / len;

  const waveAmp = Math.min(82, Math.max(42, len * 0.18)) * curveSign;

  const c1x = start.xSvg + dx * 0.28 + nx * waveAmp;
  const c1y = start.ySvg + dy * 0.28 + ny * waveAmp;

  const midX = start.xSvg + dx * 0.5;
  const midY = start.ySvg + dy * 0.5;

  const c2x = start.xSvg + dx * 0.72 - nx * waveAmp;
  const c2y = start.ySvg + dy * 0.72 - ny * waveAmp;

  // Two joined quadratic/cubic segments forming a clean S-curve
  const pathD = `M ${start.xSvg} ${start.ySvg} Q ${c1x} ${c1y}, ${midX} ${midY} T ${end.xSvg} ${end.ySvg}`;

  // Sample points along the S-curve so player pawns slide smoothly along the serpent's back
  const samplePoint = (t: number) => {
    if (t <= 0.5) {
      const u = t * 2;
      const inv = 1 - u;
      return {
        x: inv * inv * start.xSvg + 2 * inv * u * c1x + u * u * midX,
        y: inv * inv * start.ySvg + 2 * inv * u * c1y + u * u * midY,
      };
    } else {
      const u = (t - 0.5) * 2;
      const inv = 1 - u;
      // Reflected control point for T command
      const c2RefX = 2 * midX - c1x;
      const c2RefY = 2 * midY - c1y;
      return {
        x: inv * inv * midX + 2 * inv * u * c2RefX + u * u * end.xSvg,
        y: inv * inv * midY + 2 * inv * u * c2RefY + u * u * end.ySvg,
      };
    }
  };

  // Head angle pointing slightly away from the neck toward the mouth
  const neckPt = samplePoint(0.06);
  const headAngleDeg = (Math.atan2(start.ySvg - neckPt.y, start.xSvg - neckPt.x) * 180) / Math.PI;

  return {
    start,
    end,
    pathD,
    samplePoint,
    headAngleDeg,
  };
}
