import React, { useMemo, useState } from 'react';
import { Shield, Sparkles, Wind } from 'lucide-react';
import {
  buildSnakeCurve,
  EMOTE_LABELS,
  getGridRenderTiles,
  getTileCoords,
  SPECIAL_TILES,
} from '../data/boards';
import { BoardCallout, BoardLink, EmoteType, PlayerState } from '../types/game';
import { TokenIcon } from './TokenIcon';

interface GameBoardProps {
  links: BoardLink[];
  players: PlayerState[];
  activePlayerId?: string;
  activeLinkId?: string | null;
  hoppingPlayerId?: string | null;
  overrideCoords?: Record<string, { xPct: number; yPct: number }>;
  specialTilesEnabled?: boolean;
  callout?: BoardCallout | null;
  boardShake?: boolean;
  interactive?: boolean;
}

const SNAKE_PALETTES = [
  { body: '#15803D', belly: '#86EFAC', scale: '#14532D', eye: '#FEF08A' },
  { body: '#B45309', belly: '#FDE68A', scale: '#78350F', eye: '#FEF3C7' },
  { body: '#4338CA', belly: '#A5B4FC', scale: '#312E81', eye: '#E0E7FF' },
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
  specialTilesEnabled = false,
  callout = null,
  boardShake = false,
  interactive = true,
}) => {
  const [inspectedTile, setInspectedTile] = useState<number | null>(null);

  const renderTiles = useMemo(() => getGridRenderTiles(), []);

  const linkByFromTile = useMemo(() => {
    const map = new Map<number, BoardLink>();
    links.forEach((l) => map.set(l.from, l));
    return map;
  }, [links]);

  const inspectedLink = useMemo(() => {
    if (!inspectedTile) return null;
    return linkByFromTile.get(inspectedTile) || null;
  }, [inspectedTile, linkByFromTile]);

  const focusedLinkId = activeLinkId || inspectedLink?.id || null;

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

  const calloutCoords = callout ? getTileCoords(callout.tile) : null;
  const nowMs = Date.now();

  return (
    <div
      className={`relative w-full aspect-square select-none rounded-2xl bg-[#2A1D15] p-2 sm:p-3 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.75)] ring-1 ring-amber-200/15 ${
        boardShake ? 'animate-board-shake' : ''
      }`}
    >
      {/* Inspected Snake / Ladder Route Readout */}
      {inspectedLink && (
        <div className="absolute top-3.5 left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-lg bg-[#1A110C]/95 ring-1 ring-amber-300/40 text-xs font-mono tabular-nums text-[#FAF3EA] shadow-lg pointer-events-none whitespace-nowrap">
          {inspectedLink.type === 'ladder' ? 'Ladder' : 'Serpent'} {inspectedLink.from} →{' '}
          {inspectedLink.to} ({inspectedLink.to > inspectedLink.from ? '+' : ''}
          {inspectedLink.to - inspectedLink.from})
        </div>
      )}

      {/* Inner brass hairline frame */}
      <div className="relative w-full h-full rounded-xl overflow-hidden ring-2 ring-[#926C3D]/60 bg-[#EFE4D4]">
        {/* 10x10 Tile Grid */}
        <div className="grid grid-cols-10 grid-rows-10 w-full h-full">
          {renderTiles.map((tile) => {
            const coords = getTileCoords(tile);
            const isDarkSquare = (coords.rowFromTop + coords.col) % 2 === 1;
            const linkFromHere = linkByFromTile.get(tile);
            const specialType = specialTilesEnabled ? SPECIAL_TILES[tile] : undefined;
            const isHighlightedTarget =
              inspectedLink?.to === tile || inspectedLink?.from === tile;
            const isStart = tile === 1;
            const isFinish = tile === 100;

            let bgClass = isDarkSquare ? 'bg-[#E2D1BA]' : 'bg-[#F6EDE0]';
            if (isStart) bgClass = 'bg-[#E7EED8]';
            if (isFinish) bgClass = 'bg-[#FCE8A6]';
            if (specialType === 'gust') bgClass = 'bg-[#DDF0EC]';
            if (specialType === 'shield') bgClass = 'bg-[#F7E8CC]';
            if (specialType === 'fate') bgClass = 'bg-[#EAE2F3]';

            const isRowEnd = tile % 10 === 0 && tile < 100;

            return (
              <div
                key={tile}
                onMouseEnter={interactive && linkFromHere ? () => setInspectedTile(tile) : undefined}
                onMouseLeave={interactive && linkFromHere ? () => setInspectedTile(null) : undefined}
                onClick={
                  interactive && linkFromHere
                    ? () => setInspectedTile((prev) => (prev === tile ? null : tile))
                    : undefined
                }
                className={`relative border-[0.5px] border-[#8B7355]/25 ${bgClass} transition-colors duration-150 ${
                  linkFromHere && interactive ? 'cursor-pointer' : ''
                }`}
              >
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

                {/* Special Interactive Tile Icons */}
                {specialType === 'gust' && (
                  <Wind
                    className="absolute bottom-1 right-1 w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-700/75 pointer-events-none"
                    aria-hidden="true"
                  />
                )}
                {specialType === 'shield' && (
                  <Shield
                    className="absolute bottom-1 right-1 w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-700/80 pointer-events-none"
                    aria-hidden="true"
                  />
                )}
                {specialType === 'fate' && (
                  <Sparkles
                    className="absolute bottom-1 right-1 w-3.5 h-3.5 sm:w-4 sm:h-4 text-violet-700/75 pointer-events-none"
                    aria-hidden="true"
                  />
                )}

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

                {isRowEnd && !specialType && (
                  <span
                    className="absolute bottom-0.5 right-0.5 sm:bottom-1 sm:right-1 text-[8px] sm:text-[10px] leading-none text-[#7A6048]/45 font-bold pointer-events-none"
                    aria-hidden="true"
                  >
                    ↑
                  </span>
                )}

                {isHighlightedTarget && (
                  <div
                    className={`absolute inset-0 ring-2 ring-inset pointer-events-none ${
                      inspectedLink?.type === 'ladder'
                        ? 'ring-emerald-600 bg-emerald-400/15'
                        : 'ring-rose-600 bg-rose-400/15'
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
            const px = (-dy / len) * 14;
            const py = (dx / len) * 14;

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

            const tailNear = curve.samplePoint(0.92);
            const tailEnd = curve.end;

            return (
              <g
                key={snake.id}
                filter={isFocused ? 'url(#link-glow)' : 'url(#board-shadow)'}
                opacity={isDimmed ? 0.32 : 0.96}
                style={{ transition: 'opacity 180ms ease' }}
              >
                <path
                  d={curve.pathD}
                  fill="none"
                  stroke={palette.scale}
                  strokeWidth="17"
                  strokeLinecap="round"
                />
                <path
                  d={curve.pathD}
                  fill="none"
                  stroke={palette.body}
                  strokeWidth="12.5"
                  strokeLinecap="round"
                />
                <path
                  d={curve.pathD}
                  fill="none"
                  stroke={palette.belly}
                  strokeWidth="5"
                  strokeDasharray="6 14"
                  strokeLinecap="round"
                  opacity="0.72"
                />
                <line
                  x1={tailNear.x}
                  y1={tailNear.y}
                  x2={tailEnd.xSvg}
                  y2={tailEnd.ySvg}
                  stroke={palette.body}
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                <g transform={`translate(${curve.start.xSvg}, ${curve.start.ySvg}) rotate(${curve.headAngleDeg})`}>
                  <path
                    d="M 13 0 L 21 0 M 19 0 L 23 -3 M 19 0 L 23 3"
                    stroke="#DC2626"
                    strokeWidth="2"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <ellipse
                    cx="1"
                    cy="0"
                    rx="14"
                    ry="10.5"
                    fill={palette.body}
                    stroke={palette.scale}
                    strokeWidth="2.4"
                  />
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
            const offset = override
              ? { dx: 0, dy: 0, scale: 1.08 }
              : getPawnOffset(player.config.id, player.position);
            const xPct = (override ? override.xPct : coords.xPct) + offset.dx;
            const yPct = (override ? override.yPct : coords.yPct) + offset.dy;
            const isActive = activePlayerId === player.config.id;
            const isHopping = hoppingPlayerId === player.config.id;

            const showEmote =
              player.lastEmote &&
              player.lastEmoteAt &&
              nowMs - player.lastEmoteAt < 2600;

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
                {player.hasShield && (
                  <span
                    title="Serpent Shield Active"
                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-[#1A110B] flex items-center justify-center shadow ring-1 ring-[#1A110B]"
                  >
                    <Shield className="w-2.5 h-2.5 fill-current" />
                  </span>
                )}
                {showEmote && (
                  <span className="absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-[#1A110C] text-amber-200 ring-1 ring-amber-300/50 text-[10px] font-bold whitespace-nowrap shadow-md">
                    {EMOTE_LABELS[player.lastEmote as EmoteType] || player.lastEmote}
                  </span>
                )}
              </div>
            );
          })}

          {/* Floating Event Callout */}
          {callout && calloutCoords && (
            <div
              key={callout.id}
              style={{
                left: `${calloutCoords.xPct}%`,
                top: `${calloutCoords.yPct}%`,
              }}
              className={`animate-callout-pop absolute z-40 px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap shadow-lg ring-1 ${
                callout.tone === 'ladder'
                  ? 'bg-emerald-950/95 text-emerald-200 ring-emerald-400/60'
                  : callout.tone === 'snake'
                    ? 'bg-rose-950/95 text-rose-200 ring-rose-400/60'
                    : callout.tone === 'shield'
                      ? 'bg-amber-950/95 text-amber-200 ring-amber-400/60'
                      : callout.tone === 'gust'
                        ? 'bg-teal-950/95 text-teal-200 ring-teal-400/60'
                        : 'bg-violet-950/95 text-violet-200 ring-violet-400/60'
              }`}
            >
              {callout.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
