import React, { useMemo, useState } from 'react';
import { Play, Dice5, Grid3X3, ArrowRight, Search, X, Type, Hand, Flame } from 'lucide-react';
import { PortalView } from '../types/game';
import { soundEngine } from '../utils/sound';
import { getArcadeStreaks } from '../utils/streaks';

interface PortalHomeProps {
  onSelectGame: (game: Exclude<PortalView, 'home'>) => void;
}

type CategoryFilter = 'all' | 'board' | 'duel';

interface GameCatalogItem {
  id: Exclude<PortalView, 'home'>;
  category: Exclude<CategoryFilter, 'all'>;
  title: string;
  meta: string;
  description: string;
  ctaLabel: string;
  ctaClass: string;
  imageSrc: string;
  imageAlt: string;
  fallbackGradient: string;
  keywords: string;
}

const GAMES_CATALOG: GameCatalogItem[] = [
  {
    id: 'snakes',
    category: 'board',
    title: 'Snakes & Ladders',
    meta: '2–4 Players · Classic & Wild Boards · Shield & Fate Tiles',
    description:
      'Roll the die, climb golden ladders, block serpent bites with shields, and race to Square 100.',
    ctaLabel: 'Play Snakes & Ladders',
    ctaClass:
      'bg-[#0066FF] hover:bg-[#0052CC] text-white shadow-[0_4px_0_#0044AA] active:shadow-[0_2px_0_#0044AA]',
    imageSrc: './src/assets/images/cover_snakes_ladders_1796997552604.jpg',
    imageAlt: 'Snakes and Ladders vibrant arcade board artwork',
    fallbackGradient: 'from-sky-400 to-blue-600',
    keywords: 'snakes ladders dice board classic wild online bots multiplayer shield',
  },
  {
    id: 'xox',
    category: 'duel',
    title: 'XOX Arena',
    meta: '1–2 Players · Classic & Infinite Bolt · Smart Bot & Online',
    description:
      'Play classic 3×3 or fast Infinite Bolt where your oldest mark fades after three—never ends in a boring draw.',
    ctaLabel: 'Play XOX',
    ctaClass:
      'bg-emerald-500 hover:bg-emerald-600 text-white shadow-[0_4px_0_#047857] active:shadow-[0_2px_0_#047857]',
    imageSrc: './src/assets/images/cover_xox_arena_1796997552974.jpg',
    imageAlt: 'XOX Tic-Tac-Toe vibrant arcade grid artwork',
    fallbackGradient: 'from-rose-500 to-blue-600',
    keywords: 'xox tic tac toe bolt infinite 3x3 bot online multiplayer xo',
  },
  {
    id: 'sos',
    category: 'board',
    title: 'SOS Strategy',
    meta: '1–2 Players · 5×5, 6×6 & 10×10 Grids · Bonus Turn Scoring',
    description:
      'Place S or O on any square to complete SOS lines in any direction. Chain combos and claim bonus turns!',
    ctaLabel: 'Play SOS',
    ctaClass:
      'bg-amber-500 hover:bg-amber-600 text-white shadow-[0_4px_0_#B45309] active:shadow-[0_2px_0_#B45309]',
    imageSrc: './src/assets/images/cover_sos_arena_1797002882357.jpg',
    imageAlt: 'SOS letter grid strategy game artwork',
    fallbackGradient: 'from-amber-400 to-rose-500',
    keywords: 'sos strategy letters grid 5x5 6x6 10x10 bot online multiplayer',
  },
  {
    id: 'rps',
    category: 'duel',
    title: 'Rock Paper Scissors',
    meta: '1–2 Players · Secret Blind Pick · First to 3 or 5',
    description:
      'Outsmart bots, duel friends with secret pass-and-play, or clash simultaneously online with instant rematches.',
    ctaLabel: 'Play RPS',
    ctaClass:
      'bg-violet-600 hover:bg-violet-700 text-white shadow-[0_4px_0_#5B21B6] active:shadow-[0_2px_0_#5B21B6]',
    imageSrc: './src/assets/images/cover_rps_duel_1797002883558.jpg',
    imageAlt: 'Rock Paper Scissors arcade duel artwork',
    fallbackGradient: 'from-violet-500 to-blue-600',
    keywords: 'rock paper scissors rps duel hand clash bot online multiplayer',
  },
];

export const PortalHome: React.FC<PortalHomeProps> = ({ onSelectGame }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const streaks = useMemo(() => getArcadeStreaks(), []);

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GAMES_CATALOG.filter((game) => {
      const matchesCat = categoryFilter === 'all' || game.category === categoryFilter;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        game.title.toLowerCase().includes(q) ||
        game.description.toLowerCase().includes(q) ||
        game.keywords.includes(q)
      );
    });
  }, [categoryFilter, searchQuery]);

  return (
    <div className="w-full max-w-[1160px] mx-auto flex flex-col gap-6">
      {/* Poki-Style Game Search & Category Header */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-baseline gap-3">
              <h1
                className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Arcade Games
              </h1>
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                {filteredGames.length} {filteredGames.length === 1 ? 'game' : 'games'}
              </span>
            </div>

            {streaks.totalMatches > 0 && (
              <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
                {streaks.currentStreak >= 1 && (
                  <>
                    <span className="inline-flex items-center gap-1 text-amber-600 font-extrabold">
                      <Flame className="w-3.5 h-3.5 fill-amber-500 text-amber-600" />
                      <span>{streaks.currentStreak} Win Streak</span>
                    </span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span className="tabular-nums">Best: {streaks.bestStreak}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{streaks.totalWins} Wins</span>
              </p>
            )}
          </div>

          <div className="relative w-full sm:w-[360px]">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search games (Snakes, XOX, SOS, RPS...)"
              aria-label="Search games"
              className="w-full min-h-[44px] rounded-2xl bg-white pl-10 pr-10 py-2 text-sm font-semibold text-slate-900 placeholder:text-slate-400 border border-[#D7E3F4] shadow-[0_3px_0_#D7E3F4] focus:outline-none focus:border-[#0066FF]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5" role="group" aria-label="Filter games by category">
          {(
            [
              { id: 'all', label: 'All Games' },
              { id: 'board', label: 'Board & Grid' },
              { id: 'duel', label: 'Quick Duel' },
            ] as const
          ).map((tab) => {
            const active = categoryFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playUiClick();
                  setCategoryFilter(tab.id);
                }}
                aria-pressed={active}
                className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-extrabold border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0066FF] text-white border-[#0066FF] shadow-[0_3px_0_#0044AA]'
                    : 'bg-white text-slate-600 hover:text-slate-900 border-[#D7E3F4] hover:border-[#93C5FD]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Poki-Style Playable Game Grid */}
      {filteredGames.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#D7E3F4] shadow-[0_8px_0_#D7E3F4] p-10 text-center flex flex-col items-center gap-3">
          <p className="text-base font-bold text-slate-900">
            No games matched {searchQuery.trim() ? `“${searchQuery.trim()}”` : 'this filter'}
          </p>
          <p className="text-sm text-slate-500">
            Try searching for Snakes, XOX, SOS, or Rock Paper Scissors.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setCategoryFilter('all');
            }}
            className="mt-1 min-h-[42px] px-5 py-2 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-bold shadow-[0_3px_0_#0044AA] cursor-pointer"
          >
            Show All Games
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {filteredGames.map((game) => {
            const imgFailed = Boolean(failedImages[game.id]);
            const gameWins = streaks.perGameWins[game.id] || 0;
            return (
              <article
                key={game.id}
                className="group rounded-3xl bg-white border border-[#D7E3F4] shadow-[0_8px_0_#D7E3F4] hover:-translate-y-1 transition-transform duration-150 overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.unlock();
                    soundEngine.playUiClick();
                    onSelectGame(game.id);
                  }}
                  className={`relative w-full aspect-[4/3] overflow-hidden bg-gradient-to-br ${game.fallbackGradient} text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]`}
                  aria-label={`Play ${game.title}`}
                >
                  {!imgFailed ? (
                    <img
                      src={game.imageSrc}
                      alt={game.imageAlt}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [game.id]: true }))
                      }
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white">
                      {game.id === 'snakes' ? (
                        <Dice5 className="w-16 h-16" />
                      ) : game.id === 'xox' ? (
                        <Grid3X3 className="w-16 h-16" />
                      ) : game.id === 'sos' ? (
                        <Type className="w-16 h-16" />
                      ) : (
                        <Hand className="w-16 h-16" />
                      )}
                      <span className="font-bold text-lg">{game.title}</span>
                    </div>
                  )}
                </button>

                <div className="p-5 sm:p-6 flex flex-col flex-1 justify-between gap-4">
                  <div>
                    <h2
                      className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {game.title}
                    </h2>
                    <p className="text-xs text-slate-500 mt-1.5">
                      {game.meta}
                      {gameWins > 0 ? ` · ${gameWins} ${gameWins === 1 ? 'win' : 'wins'}` : ''}
                    </p>
                    <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                      {game.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.unlock();
                      soundEngine.playUiClick();
                      onSelectGame(game.id);
                    }}
                    className={`w-full min-h-[48px] px-5 py-3 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 active:translate-y-0.5 transition-all cursor-pointer ${game.ctaClass}`}
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>{game.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
