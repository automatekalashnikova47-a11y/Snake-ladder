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
  { body: '#10B981', belly: '#A7F3D0', scale: '#047857', eye: '#FEF08A' },
  { body: '#F43F5E', belly: '#FECDD3', scale: '#BE123C', eye: '#FEF3C7' },
  { body: '#8B5CF6', belly: '#DDD6FE', scale: '#5B21B6', eye: '#E0E7FF' },
];

const LADDER_PALETTES = [
  { rail: '#B45309', trim: '#FBBF24', rung: '#D97706' },
  { rail: '#0369A1', trim: '#38BDF8', rung: '#0284C7' },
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
      className={`relative w-full aspect-square select-none rounded-3xl bg-[#DCE8F8] border-2 border-[#BDD3EE] p-2 sm:p-3 shadow-[0_8px_0_#BDD3EE] ${
        boardShake ? 'animate-board-shake' : ''
      }`}
    >
      {/* Inspected Snake / Ladder Route Readout */}
      {inspectedLink && (
        <div className="absolute top-3.5 left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-xl bg-slate-900/95 text-xs font-mono tabular-nums text-white shadow-lg pointer-events-none whitespace-nowrap">
          {inspectedLink.type === 'ladder' ? 'Ladder' : 'Serpent'} {inspectedLink.from} →{' '}
          {inspectedLink.to} ({inspectedLink.to > inspectedLink.from ? '+' : ''}
          {inspectedLink.to - inspectedLink.from})
        </div>
      )}

      {/* Inner Crisp Arcade Grid Frame */}
      <div className="relative w-full h-full rounded-2xl overflow-hidden ring-2 ring-[#0066FF]/35 bg-white">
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

            let bgClass = isDarkSquare ? 'bg-[#E7F0FD]' : 'bg-[#FFFFFF]';
            if (isStart) bgClass = 'bg-emerald-100';
            if (isFinish) bgClass = 'bg-amber-200';
            if (specialType === 'gust') bgClass = 'bg-teal-100';
            if (specialType === 'shield') bgClass = 'bg-amber-100';
            if (specialType === 'fate') bgClass = 'bg-violet-100';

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
                className={`relative border-[0.5px] border-sky-200/80 ${bgClass} transition-colors duration-150 ${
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
                          ? 'text-slate-700'
                          : 'text-slate-600'
                  }`}
                >
                  {tile}
                </span>

                {/* Special Interactive Tile Icons */}
                {specialType === 'gust' && (
                  <Wind
                    className="absolute bottom-1 right-1 w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-600 pointer-events-none"
                    aria-hidden="true"
                  />
                )}
                {specialType === 'shield' && (
                  <Shield
                    className="absolute bottom-1 right-1 w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-600 pointer-events-none"
                    aria-hidden="true"
                  />
                )}
                {specialType === 'fate' && (
                  <Sparkles
                    className="absolute bottom-1 right-1 w-3.5 h-3.5 sm:w-4 sm:h-4 text-violet-600 pointer-events-none"
                    aria-hidden="true"
                  />
                )}

                {isStart && (
                  <span className="absolute bottom-0.5 right-1 font-sans text-[7px] sm:text-[9px] font-extrabold tracking-wider text-emerald-800 uppercase">
                    Start
                  </span>
                )}
                {isFinish && (
                  <svg
                    viewBox="0 0 24 24"
                    className="absolute inset-0 m-auto w-5 h-5 sm:w-7 sm:h-7 text-amber-700 pointer-events-none"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M5 16L3 6l5.5 4L12 4l3.5 6L21 6l-2 10H5zm1 2h12v2H6v-2z" />
                  </svg>
                )}

                {isRowEnd && !specialType && (
                  <span
                    className="absolute bottom-0.5 right-0.5 sm:bottom-1 sm:right-1 text-[8px] sm:text-[10px] leading-none text-sky-500/60 font-bold pointer-events-none"
                    aria-hidden="true"
                  >
                    ↑
                  </span>
                )}

                {isHighlightedTarget && (
                  <div
                    className={`absolute inset-0 ring-2 ring-inset pointer-events-none ${
                      inspectedLink?.type === 'ladder'
                        ? 'ring-emerald-600 bg-emerald-400/20'
                        : 'ring-rose-600 bg-rose-400/20'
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
              <feDropShadow dx="1" dy="4" stdDeviation="3" floodColor="#0F172A" floodOpacity="0.22" />
            </filter>
            <filter id="link-glow" x="-25%" y="-25%" width="150%" height="150%">
              <feDropShadow dx="0" dy="0" stdDeviation="7" floodColor="#0066FF" floodOpacity="0.85" />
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
                      stroke="#FFFFFF"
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
                  strokeWidth="2.8"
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
                  strokeWidth="2.8"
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
                  opacity="0.78"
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
                  <circle cx="4.8" cy="-4.5" r="1.2" fill="#0F172A" />
                  <circle cx="4.8" cy="4.5" r="1.2" fill="#0F172A" />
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
                    className="absolute inset-[-14%] rounded-full border-2 border-[#0066FF] shadow-[0_0_12px_rgba(0,102,255,0.55)]"
                    aria-hidden="true"
                  />
                )}
                <TokenIcon
                  shape={player.config.palette.shape}
                  fill={player.config.palette.fill}
                  rim={player.config.palette.rim}
                  size={40}
                  className="w-full h-full drop-shadow-[0_4px_6px_rgba(15,23,42,0.35)]"
                />
                {player.hasShield && (
                  <span
                    title="Serpent Shield Active"
                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-slate-900 flex items-center justify-center shadow ring-1 ring-slate-900"
                  >
                    <Shield className="w-2.5 h-2.5 fill-current" />
                  </span>
                )}
                {showEmote && (
                  <span className="absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-slate-900 text-amber-300 text-[10px] font-bold whitespace-nowrap shadow-md">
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
                  ? 'bg-emerald-600 text-white ring-emerald-300'
                  : callout.tone === 'snake'
                    ? 'bg-rose-600 text-white ring-rose-300'
                    : callout.tone === 'shield'
                      ? 'bg-amber-500 text-slate-950 ring-amber-200'
                      : callout.tone === 'gust'
                        ? 'bg-teal-600 text-white ring-teal-300'
                        : 'bg-violet-600 text-white ring-violet-300'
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
