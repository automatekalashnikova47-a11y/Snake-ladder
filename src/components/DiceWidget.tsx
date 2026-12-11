import React from 'react';
import { soundEngine } from '../utils/sound';

interface DiceWidgetProps {
  value: number;
  isRolling: boolean;
  canRoll: boolean;
  statusText: string;
  onRoll: () => void;
}

const PIP_POSITIONS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 25],
    [72, 25],
    [28, 50],
    [72, 50],
    [28, 75],
    [72, 75],
  ],
};

export const DiceWidget: React.FC<DiceWidgetProps> = ({
  value,
  isRolling,
  canRoll,
  statusText,
  onRoll,
}) => {
  const pips = PIP_POSITIONS[value] || PIP_POSITIONS[1];

  const handlePress = () => {
    // Synchronously unlock Web Audio on mobile Safari inside direct click gesture
    soundEngine.unlock();
    onRoll();
  };

  return (
    <div className="flex flex-col items-center gap-3.5 rounded-xl bg-[#241913]/95 p-4 ring-1 ring-amber-200/12">
      <div className="flex items-center justify-between w-full gap-4">
        <button
          type="button"
          onClick={handlePress}
          disabled={!canRoll}
          aria-label={`Roll dice, current value ${value}`}
          className={`relative shrink-0 w-18 h-18 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition-transform duration-150 ${
            canRoll ? 'cursor-pointer hover:scale-[1.04] active:scale-[0.96]' : 'cursor-default opacity-90'
          } ${isRolling ? 'animate-dice-tumble' : ''}`}
        >
          <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-[0_8px_14px_rgba(0,0,0,0.5)]">
            <defs>
              <linearGradient id="die-face" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFFDF8" />
                <stop offset="100%" stopColor="#E9DEC9" />
              </linearGradient>
            </defs>
            <rect
              x="4"
              y="4"
              width="92"
              height="92"
              rx="20"
              fill="url(#die-face)"
              stroke="#B89F7D"
              strokeWidth="3"
            />
            <rect
              x="10"
              y="10"
              width="80"
              height="80"
              rx="15"
              fill="none"
              stroke="rgba(255,255,255,0.75)"
              strokeWidth="1.5"
            />
            {pips.map(([cx, cy], idx) => (
              <circle
                key={idx}
                cx={cx}
                cy={cy}
                r={value === 1 ? 10.5 : 8}
                fill={value === 1 ? '#B91C1C' : '#261A13'}
              />
            ))}
          </svg>
        </button>

        <div className="flex flex-col flex-1 min-w-0 gap-2">
          <p className="text-xs text-[#D6C5B3] leading-snug">{statusText}</p>
          <button
            type="button"
            onClick={handlePress}
            disabled={!canRoll}
            className={`w-full min-h-[44px] px-4 py-2.5 rounded-lg font-semibold text-sm tracking-tight whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
              canRoll
                ? 'bg-amber-500 text-[#1A110B] hover:bg-amber-400 active:scale-[0.98] shadow-[0_6px_20px_-4px_rgba(245,158,11,0.5)] cursor-pointer'
                : 'bg-[#382920] text-[#9A8775] cursor-not-allowed'
            }`}
          >
            {isRolling ? 'Rolling...' : canRoll ? 'Roll Dice' : 'Waiting...'}
          </button>
        </div>
      </div>

      <div className="w-full flex items-center justify-between text-[11px] text-[#A89684] pt-1 border-t border-amber-100/8">
        <span>Tap die or press Space</span>
        <span className="font-mono tabular-nums text-[#E5D7C6]">Last: {value}</span>
      </div>
    </div>
  );
};
