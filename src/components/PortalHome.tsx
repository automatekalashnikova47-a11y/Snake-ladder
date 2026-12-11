import React, { useState } from 'react';
import { Play, Dice5, Grid3X3, ArrowRight } from 'lucide-react';
import { PortalView } from '../types/game';
import { soundEngine } from '../utils/sound';

interface PortalHomeProps {
  onSelectGame: (game: Exclude<PortalView, 'home'>, roomCode?: string) => void;
}

export const PortalHome: React.FC<PortalHomeProps> = ({ onSelectGame }) => {
  const [quickCode, setQuickCode] = useState('');
  const [snakesImgFailed, setSnakesImgFailed] = useState(false);
  const [xoxImgFailed, setXoxImgFailed] = useState(false);

  const cleanedCode = quickCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

  return (
    <div className="w-full max-w-[1160px] mx-auto flex flex-col gap-8">
      {/* Crisp Arcade Portal Hero Strip */}
      <section className="rounded-3xl bg-white border border-[#D7E3F4] shadow-[0_8px_0_#D7E3F4] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="max-w-xl">
          <h1
            className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-slate-900 tracking-tight leading-[1.1] text-balance"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Instant arcade classics, ready in one tap
          </h1>
          <p className="text-sm sm:text-base text-slate-600 mt-3 leading-relaxed">
            Play solo against smart bots, challenge friends on one screen, or share a 6-letter room code online—no login required.
          </p>
        </div>

        {/* Instant Room Code Join Widget */}
        <div className="w-full lg:w-[340px] shrink-0 rounded-2xl bg-[#F1F6FC] border border-[#DCE6F5] p-4 flex flex-col gap-2.5">
          <span className="text-xs font-bold text-slate-700">
            Have a friend&apos;s room code?
          </span>
          <div className="flex items-center gap-2">
            <input
              type="text"
              maxLength={6}
              value={quickCode}
              onChange={(e) =>
                setQuickCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
              }
              placeholder="ABC123"
              aria-label="Enter 6-character room code"
              className="flex-1 min-w-0 min-h-[42px] rounded-xl bg-white px-3 py-2 font-mono text-sm font-bold tracking-widest uppercase text-slate-900 border border-[#C7DAEE] focus:outline-none focus:border-[#0066FF]"
            />
            <button
              type="button"
              disabled={cleanedCode.length !== 6}
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                onSelectGame('snakes', cleanedCode);
              }}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] disabled:opacity-40 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              Dice
            </button>
            <button
              type="button"
              disabled={cleanedCode.length !== 6}
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                onSelectGame('xox', cleanedCode);
              }}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 disabled:opacity-40 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              XOX
            </button>
          </div>
        </div>
      </section>

      {/* Poki-Style Game Grid (2 Live Playable Games) */}
      <section aria-labelledby="arcade-games-heading" className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-4 px-1">
          <h2
            id="arcade-games-heading"
            className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Arcade Games
          </h2>
          <span className="text-xs font-medium text-slate-500">
            2 playable games · Online &amp; Offline
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Game Card 1: Snakes & Ladders */}
          <article className="group rounded-3xl bg-white border border-[#D7E3F4] shadow-[0_8px_0_#D7E3F4] hover:-translate-y-1 transition-transform duration-150 overflow-hidden flex flex-col">
            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                onSelectGame('snakes');
              }}
              className="relative w-full aspect-[4/3] overflow-hidden bg-gradient-to-br from-sky-400 to-blue-600 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]"
              aria-label="Play Snakes and Ladders"
            >
              {!snakesImgFailed ? (
                <img
                  src="./src/assets/images/cover_snakes_ladders_1796997552604.jpg"
                  alt="Snakes and Ladders vibrant arcade board artwork"
                  referrerPolicy="no-referrer"
                  onError={() => setSnakesImgFailed(true)}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white">
                  <Dice5 className="w-16 h-16" />
                  <span className="font-bold text-lg">Snakes &amp; Ladders</span>
                </div>
              )}
            </button>

            <div className="p-5 sm:p-6 flex flex-col flex-1 justify-between gap-4">
              <div>
                <h3
                  className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Snakes &amp; Ladders
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1.5">
                  <span>2–4 Players</span>
                  <span aria-hidden="true">·</span>
                  <span>Classic &amp; Wild Boards</span>
                  <span aria-hidden="true">·</span>
                  <span>Shield &amp; Fate Tiles</span>
                </div>
                <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                  Roll the die, climb golden ladders, block serpent bites with shields, and race to Square 100.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playUiClick();
                  onSelectGame('snakes');
                }}
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#0066FF] hover:bg-[#0052CC] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-[0_4px_0_#0044AA] active:translate-y-0.5 active:shadow-[0_2px_0_#0044AA] transition-all cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play Snakes &amp; Ladders</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </article>

          {/* Game Card 2: XOX Arena */}
          <article className="group rounded-3xl bg-white border border-[#D7E3F4] shadow-[0_8px_0_#D7E3F4] hover:-translate-y-1 transition-transform duration-150 overflow-hidden flex flex-col">
            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                onSelectGame('xox');
              }}
              className="relative w-full aspect-[4/3] overflow-hidden bg-gradient-to-br from-rose-500 to-blue-600 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]"
              aria-label="Play XOX Arena"
            >
              {!xoxImgFailed ? (
                <img
                  src="./src/assets/images/cover_xox_arena_1796997552974.jpg"
                  alt="XOX Tic-Tac-Toe vibrant arcade grid artwork"
                  referrerPolicy="no-referrer"
                  onError={() => setXoxImgFailed(true)}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white">
                  <Grid3X3 className="w-16 h-16" />
                  <span className="font-bold text-lg">XOX Arena</span>
                </div>
              )}
            </button>

            <div className="p-5 sm:p-6 flex flex-col flex-1 justify-between gap-4">
              <div>
                <h3
                  className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  XOX Arena
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1.5">
                  <span>1–2 Players</span>
                  <span aria-hidden="true">·</span>
                  <span>Classic &amp; Infinite Bolt</span>
                  <span aria-hidden="true">·</span>
                  <span>Smart Bot &amp; Online</span>
                </div>
                <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                  Play classic 3×3 or fast Infinite Bolt where your oldest mark fades after three—never ends in a boring draw.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playUiClick();
                  onSelectGame('xox');
                }}
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-[0_4px_0_#047857] active:translate-y-0.5 active:shadow-[0_2px_0_#047857] transition-all cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play XOX</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </article>
        </div>
      </section>
    </div>
  );
};
