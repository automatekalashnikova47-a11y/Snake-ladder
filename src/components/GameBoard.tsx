import React, { useMemo, useState } from 'react';
import { buildSnakeCurve, getGridRenderTiles, getTileCoords } from '../data/boards';
import { BoardLink, PlayerState } from '../types/game';
import { TokenIcon } from './TokenIcon';

interface GameBoardProps {
  links: BoardLink[];
  players: PlayerState[];
  activePlayerId?: string;
  activeLinkId?: string | null;
  hoppingPlayerId?: string | null;
  overrideCoords?: Record<string, { xPct: number; yPct: number }>;
  interactive?: boolean;
}

const SNAKE_PALETTES = [
  { body: '#15803D', belly: '#86EFAC', scale: '#14532D', eye: '#FEF08A' }, // Forest Jade
  { body: '#B45309', belly: '#FDE68A', scale: '#78350F', eye: '#FEF3C7' }, // Ochre Amber
  { body: '#4338CA', belly: '#A5B4FC', scale: '#312E81', eye: '#E0E7FF' }, // Royal Indigo
];

const LADDER_PALETTES = [
  { rail: '#78350F', trim: '#D97706', rung: '#B45309' },
  { rail: '#5C3A21', trim: '#EAB308', rung: '#92400E' },
];

export const GameBoard: React.FC<GameBoardProps> = ({
  links,
  players,
  activePlayerId,
  activeLinkId,
  hoppingPlayerId,
  overrideCoords = {},
  interactive = true,
}) => {
  const [hoveredTile, setHoveredTile] = useState<number | null>(null);

  const renderTiles = useMemo(() => getGridRenderTiles(), []);

  const linkByFromTile = useMemo(() => {
    const map = new Map<number, BoardLink>();
    links.forEach((l) => map.set(l.from, l));
    return map;
  }, [links]);

  const hoveredLink = useMemo(() => {
    if (!hoveredTile) return null;
    return linkByFromTile.get(hoveredTile) || null;
  }, [hoveredTile, linkByFromTile]);

  const focusedLinkId = activeLinkId || hoveredLink?.id || null;

  // Group stationary players by tile so multiple pawns on the same tile offset neatly
  const tileOccupants = useMemo(() => {
    const map = new Map<number, string[]>();
    players.forEach((p) => {
      if (overrideCoords[p.config.id]) return;
      const list = map.get(p.position) || [];
      list.push(p.config.id);
      map.set(p.position, list);
    });
    return map;
  }, [players, overrideCoords]);

  const getPawnOffset = (playerId: string, tile: number) => {
    const group = tileOccupants.get(tile);
    if (!group || group.length <= 1) return { dx: 0, dy: 0, scale: 1 };
    const idx = group.indexOf(playerId);
    if (group.length === 2) {
      return idx === 0 ? { dx: -1.7, dy: 0.6, scale: 0.86 } : { dx: 1.7, dy: -0.6, scale: 0.86 };
    }
    const offsets = [
      { dx: -1.8, dy: -1.6, scale: 0.78 },
      { dx: 1.8, dy: -1.6, scale: 0.78 },
      { dx: -1.8, dy: 1.6, scale: 0.78 },
      { dx: 1.8, dy: 1.6, scale: 0.78 },
    ];
    return offsets[idx % 4];
  };

  const ladders = useMemo(() => links.filter((l) => l.type === 'ladder'), [links]);
  const snakes = useMemo(() => links.filter((l) => l.type === 'snake'), [links]);

  return (
    <div className="relative w-full aspect-square select-none rounded-2xl bg-[#2A1D15] p-2 sm:p-3 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.75)] ring-1 ring-amber-200/15">
      {/* Inner brass hairline frame */}
      <div className="relative w-full h-full rounded-xl overflow-hidden ring-2 ring-[#926C3D]/60 bg-[#EFE4D4]">
        {/* 10x10 Tile Grid */}
        <div className="grid grid-cols-10 grid-rows-10 w-full h-full">
          {renderTiles.map((tile) => {
            const coords = getTileCoords(tile);
            const isDarkSquare = (coords.rowFromTop + coords.col) % 2 === 1;
            const linkFromHere = linkByFromTile.get(tile);
            const isHighlightedTarget = hoveredLink?.to === tile || hoveredLink?.from === tile;
            const isStart = tile === 1;
            const isFinish = tile === 100;

            let bgClass = isDarkSquare ? 'bg-[#E2D1BA]' : 'bg-[#F6EDE0]';
            if (isStart) bgClass = 'bg-[#E7EED8]';
            if (isFinish) bgClass = 'bg-[#FCE8A6]';

            // Directional chevron on row boundaries (10->11, 20->21, etc.)
            const isRowEnd = tile % 10 === 0 && tile < 100;

            return (
              <div
                key={tile}
                onMouseEnter={interactive && linkFromHere ? () => setHoveredTile(tile) : undefined}
                onMouseLeave={interactive && linkFromHere ? () => setHoveredTile(null) : undefined}
                className={`relative border-[0.5px] border-[#8B7355]/25 ${bgClass} transition-colors duration-150 ${
                  linkFromHere && interactive ? 'cursor-help' : ''
                }`}
              >
                {/* Tile Number */}
                <span
                  className={`absolute top-0.5 left-1 sm:top-1 sm:left-1.5 font-mono text-[9px] sm:text-[11px] leading-none font-bold tabular-nums ${
                    isFinish
                      ? 'text-amber-900'
                      : isStart
                        ? 'text-emerald-900'
                        : isDarkSquare
                          ? 'text-[#5C4530]/80'
                          : 'text-[#6E5640]/75'
                  }`}
                >
                  {tile}
                </span>

                {/* Start / Finish subtle markings */}
                {isStart && (
                  <span className="absolute bottom-0.5 right-1 font-sans text-[7px] sm:text-[9px] font-bold tracking-wider text-emerald-800/80 uppercase">
                    Start
                  </span>
                )}
                {isFinish && (
                  <svg
                    viewBox="0 0 24 24"
                    className="absolute inset-0 m-auto w-5 h-5 sm:w-7 sm:h-7 text-amber-700/85 pointer-events-none"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M5 16L3 6l5.5 4L12 4l3.5 6L21 6l-2 10H5zm1 2h12v2H6v-2z" />
                  </svg>
                )}

                {/* Row Turn Arrow Hint */}
                {isRowEnd && (
                  <span
                    className="absolute bottom-0.5 right-0.5 sm:bottom-1 sm:right-1 text-[8px] sm:text-[10px] leading-none text-[#7A6048]/45 font-bold pointer-events-none"
                    aria-hidden="true"
                  >
                    ↑
                  </span>
                )}

                {/* Link hover target ring */}
                {isHighlightedTarget && (
                  <div
                    className={`absolute inset-0 ring-2 ring-inset pointer-events-none ${
                      hoveredLink?.type === 'ladder' ? 'ring-emerald-600 bg-emerald-400/15' : 'ring-rose-600 bg-rose-400/15'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Vector Ladders & Serpents Overlay */}
        <svg
          viewBox="0 0 1000 1000"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <defs>
            <filter id="board-shadow" x="-15%" y="-15%" width="130%" height="130%">
              <feDropShadow dx="2" dy="5" stdDeviation="4" floodColor="#1E140D" floodOpacity="0.32" />
            </filter>
            <filter id="link-glow" x="-25%" y="-25%" width="150%" height="150%">
              <feDropShadow dx="0" dy="0" stdDeviation="7" floodColor="#F59E0B" floodOpacity="0.85" />
            </filter>
          </defs>

          {/* Ladders */}
          {ladders.map((ladder) => {
            const start = getTileCoords(ladder.from);
            const end = getTileCoords(ladder.to);
            const dx = end.xSvg - start.xSvg;
            const dy = end.ySvg - start.ySvg;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len;
            const uy = dy / len;
            // Perpendicular offset for the two side rails
            const px = (-dy / len) * 14;
            const py = (dx / len) * 14;

            // Trim ladder slightly from exact tile centers for cleaner readability
            const trim = 14;
            const sx = start.xSvg + ux * trim;
            const sy = start.ySvg + uy * trim;
            const ex = end.xSvg - ux * trim;
            const ey = end.ySvg - uy * trim;
            const innerLen = Math.max(20, len - trim * 2);
            const rungCount = Math.max(3, Math.floor(innerLen / 34));

            const palette = LADDER_PALETTES[ladder.variant % LADDER_PALETTES.length];
            const isFocused = focusedLinkId === ladder.id;
            const isDimmed = focusedLinkId !== null && !isFocused;

            const rungs = [];
            for (let i = 1; i <= rungCount; i++) {
              const t = i / (rungCount + 1);
              const cx = sx + (ex - sx) * t;
              const cy = sy + (ey - sy) * t;
              rungs.push({
                x1: cx - px,
                y1: cy - py,
                x2: cx + px,
                y2: cy + py,
              });
            }

            return (
              <g
                key={ladder.id}
                filter={isFocused ? 'url(#link-glow)' : 'url(#board-shadow)'}
                opacity={isDimmed ? 0.35 : 0.96}
                style={{ transition: 'opacity 180ms ease' }}
              >
                {/* Rungs */}
                {rungs.map((r, idx) => (
                  <g key={idx}>
                    <line
                      x1={r.x1}
                      y1={r.y1}
                      x2={r.x2}
                      y2={r.y2}
                      stroke={palette.rung}
                      strokeWidth="7"
                      strokeLinecap="round"
                    />
                    <line
                      x1={r.x1}
                      y1={r.y1}
                      x2={r.x2}
                      y2={r.y2}
                      stroke="#FDE68A"
                      strokeOpacity="0.45"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </g>
                ))}
                {/* Left Rail */}
                <line
                  x1={sx - px}
                  y1={sy - py}
                  x2={ex - px}
                  y2={ey - py}
                  stroke={palette.rail}
                  strokeWidth="8.5"
                  strokeLinecap="round"
                />
                <line
                  x1={sx - px}
                  y1={sy - py}
                  x2={ex - px}
                  y2={ey - py}
                  stroke={palette.trim}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                {/* Right Rail */}
                <line
                  x1={sx + px}
                  y1={sy + py}
                  x2={ex + px}
                  y2={ey + py}
                  stroke={palette.rail}
                  strokeWidth="8.5"
                  strokeLinecap="round"
                />
                <line
                  x1={sx + px}
                  y1={sy + py}
                  x2={ex + px}
                  y2={ey + py}
                  stroke={palette.trim}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </g>
            );
          })}

          {/* Snakes */}
          {snakes.map((snake) => {
            const curve = buildSnakeCurve(snake.from, snake.to, snake.curveSign || 1);
            const palette = SNAKE_PALETTES[snake.variant % SNAKE_PALETTES.length];
            const isFocused = focusedLinkId === snake.id;
            const isDimmed = focusedLinkId !== null && !isFocused;

            // Sample tapered tail tip
            const tailNear = curve.samplePoint(0.92);
            const tailEnd = curve.end;

            return (
              <g
                key={snake.id}
                filter={isFocused ? 'url(#link-glow)' : 'url(#board-shadow)'}
                opacity={isDimmed ? 0.32 : 0.96}
                style={{ transition: 'opacity 180ms ease' }}
              >
                {/* Outer body outline */}
                <path
                  d={curve.pathD}
                  fill="none"
                  stroke={palette.scale}
                  strokeWidth="17"
                  strokeLinecap="round"
                />
                {/* Main serpent body */}
                <path
                  d={curve.pathD}
                  fill="none"
                  stroke={palette.body}
                  strokeWidth="12.5"
                  strokeLinecap="round"
                />
                {/* Patterned dorsal stripe */}
                <path
                  d={curve.pathD}
                  fill="none"
                  stroke={palette.belly}
                  strokeWidth="5"
                  strokeDasharray="6 14"
                  strokeLinecap="round"
                  opacity="0.72"
                />
                {/* Tapered tail tip */}
                <line
                  x1={tailNear.x}
                  y1={tailNear.y}
                  x2={tailEnd.xSvg}
                  y2={tailEnd.ySvg}
                  stroke={palette.body}
                  strokeWidth="6"
                  strokeLinecap="round"
                />

                {/* Sculpted Serpent Head */}
                <g transform={`translate(${curve.start.xSvg}, ${curve.start.ySvg}) rotate(${curve.headAngleDeg})`}>
                  {/* Tiny forked tongue */}
                  <path
                    d="M 13 0 L 21 0 M 19 0 L 23 -3 M 19 0 L 23 3"
                    stroke="#DC2626"
                    strokeWidth="2"
                    strokeLinecap="round"
                    fill="none"
                  />
                  {/* Head silhouette */}
                  <ellipse
                    cx="1"
                    cy="0"
                    rx="14"
                    ry="10.5"
                    fill={palette.body}
                    stroke={palette.scale}
                    strokeWidth="2.4"
                  />
                  {/* Eyes */}
                  <circle cx="4" cy="-4.5" r="2.6" fill={palette.eye} />
                  <circle cx="4" cy="4.5" r="2.6" fill={palette.eye} />
                  <circle cx="4.8" cy="-4.5" r="1.2" fill="#111827" />
                  <circle cx="4.8" cy="4.5" r="1.2" fill="#111827" />
                </g>
              </g>
            );
          })}
        </svg>

        {/* Animated Player Tokens Layer */}
        <div className="absolute inset-0 pointer-events-none">
          {players.map((player) => {
            const override = overrideCoords[player.config.id];
            const coords = getTileCoords(player.position);
            const offset = override ? { dx: 0, dy: 0, scale: 1.08 } : getPawnOffset(player.config.id, player.position);
            const xPct = (override ? override.xPct : coords.xPct) + offset.dx;
            const yPct = (override ? override.yPct : coords.yPct) + offset.dy;
            const isActive = activePlayerId === player.config.id;
            const isHopping = hoppingPlayerId === player.config.id;

            return (
              <div
                key={player.config.id}
                style={{
                  left: `${xPct}%`,
                  top: `${yPct}%`,
                  transform: `translate(-50%, -50%) scale(${offset.scale * (isActive ? 1.08 : 1)})`,
                  zIndex: isActive ? 30 : 20,
                  transition: override
                    ? 'none'
                    : 'left 170ms cubic-bezier(0.16, 1, 0.3, 1), top 170ms cubic-bezier(0.16, 1, 0.3, 1), transform 170ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
                className={`absolute w-[7.2%] h-[7.2%] flex items-center justify-center ${
                  isHopping ? 'animate-pawn-hop' : ''
                }`}
              >
                {isActive && (
                  <span
                    className="absolute inset-[-14%] rounded-full border-2 border-amber-300/90 shadow-[0_0_12px_rgba(251,191,36,0.75)]"
                    aria-hidden="true"
                  />
                )}
                <TokenIcon
                  shape={player.config.palette.shape}
                  fill={player.config.palette.fill}
                  rim={player.config.palette.rim}
                  size={40}
                  className="w-full h-full drop-shadow-[0_4px_6px_rgba(0,0,0,0.45)]"
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
