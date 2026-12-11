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
    <div className="flex flex-col gap-3 rounded-2xl bg-white p-4 border border-[#D7E3F4] shadow-[0_5px_0_#D7E3F4]">
      <div className="flex items-center justify-between w-full gap-4">
        <button
          type="button"
          onClick={handlePress}
          disabled={!canRoll}
          aria-label={`Roll dice, current value ${value}`}
          className={`relative shrink-0 w-20 h-20 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF] transition-transform duration-150 ${
            canRoll ? 'cursor-pointer hover:scale-[1.05] active:scale-[0.95]' : 'cursor-default opacity-90'
          } ${isRolling ? 'animate-dice-tumble' : ''}`}
        >
          <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-[0_6px_10px_rgba(15,23,42,0.18)]">
            <defs>
              <linearGradient id="die-face" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#EFF6FF" />
              </linearGradient>
            </defs>
            <rect
              x="4"
              y="4"
              width="92"
              height="92"
              rx="22"
              fill="url(#die-face)"
              stroke="#93C5FD"
              strokeWidth="3"
            />
            {pips.map(([cx, cy], idx) => (
              <circle
                key={idx}
                cx={cx}
                cy={cy}
                r={value === 1 ? 11 : 8.2}
                fill={value === 1 ? '#F43F5E' : '#0F172A'}
              />
            ))}
          </svg>
        </button>

        <div className="flex flex-col flex-1 min-w-0 gap-2">
          <p className="text-xs font-semibold text-slate-700 leading-snug line-clamp-2">
            {statusText}
          </p>
          <button
            type="button"
            onClick={handlePress}
            disabled={!canRoll}
            className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl font-extrabold text-sm tracking-wide uppercase whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF] ${
              canRoll
                ? 'bg-[#0066FF] text-white hover:bg-[#0052CC] shadow-[0_4px_0_#0044AA] active:translate-y-0.5 active:shadow-[0_2px_0_#0044AA] cursor-pointer'
                : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
            }`}
          >
            {isRolling ? 'Rolling...' : canRoll ? 'Roll Dice' : 'Waiting...'}
          </button>
        </div>
      </div>

      <div className="w-full flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
        <span className="font-medium text-slate-600">{targetHint ? targetHint : 'Tap die or press Space'}</span>
        <span className="font-mono tabular-nums text-slate-900 font-bold">Rolled: {value}</span>
      </div>
    </div>
  );
};
