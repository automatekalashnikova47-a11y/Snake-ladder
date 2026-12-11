import React from 'react';
import { soundEngine } from '../utils/sound';

interface DiceWidgetProps {
  value: number;
  isRolling: boolean;
  canRoll: boolean;
  statusText: string;
  targetHint?: string | null;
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
  targetHint,
  onRoll,
}) => {
  const pips = PIP_POSITIONS[value] || PIP_POSITIONS[1];

  const handlePress = () => {
    soundEngine.unlock();
    onRoll();
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-[#161B22]/95 p-4 ring-1 ring-white/12 shadow-[0_12px_30px_-10px_rgba(0,0,0,0.6)]">
      <div className="flex items-center justify-between w-full gap-4">
        <button
          type="button"
          onClick={handlePress}
          disabled={!canRoll}
          aria-label={`Roll dice, current value ${value}`}
          className={`relative shrink-0 w-20 h-20 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition-transform duration-150 ${
            canRoll ? 'cursor-pointer hover:scale-[1.05] active:scale-[0.95]' : 'cursor-default opacity-90'
          } ${isRolling ? 'animate-dice-tumble' : ''}`}
        >
          <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-[0_10px_18px_rgba(0,0,0,0.55)]">
            <defs>
              <linearGradient id="die-face" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#E6DEC8" />
              </linearGradient>
            </defs>
            <rect
              x="4"
              y="4"
              width="92"
              height="92"
              rx="22"
              fill="url(#die-face)"
              stroke="#CBD5E1"
              strokeWidth="2.5"
            />
            {pips.map(([cx, cy], idx) => (
              <circle
                key={idx}
                cx={cx}
                cy={cy}
                r={value === 1 ? 11 : 8.2}
                fill={value === 1 ? '#DC2626' : '#0F172A'}
              />
            ))}
          </svg>
        </button>

        <div className="flex flex-col flex-1 min-w-0 gap-2">
          <p className="text-xs font-medium text-slate-300 leading-snug line-clamp-2">
            {statusText}
          </p>
          <button
            type="button"
            onClick={handlePress}
            disabled={!canRoll}
            className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl font-extrabold text-sm tracking-wide uppercase whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
              canRoll
                ? 'bg-amber-400 text-[#0B0E14] hover:bg-amber-300 active:scale-[0.97] shadow-[0_8px_24px_-4px_rgba(251,191,36,0.55)] cursor-pointer'
                : 'bg-[#21262D] text-slate-500 cursor-not-allowed'
            }`}
          >
            {isRolling ? 'Rolling...' : canRoll ? 'Roll Dice' : 'Waiting...'}
          </button>
        </div>
      </div>

      <div className="w-full flex items-center justify-between text-[11px] text-slate-400 pt-1.5 border-t border-white/8">
        <span>{targetHint ? targetHint : 'Tap die or press Space'}</span>
        <span className="font-mono tabular-nums text-slate-200 font-semibold">Rolled: {value}</span>
      </div>
    </div>
  );
};
