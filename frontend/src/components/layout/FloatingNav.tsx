import {
  BarChart3,
  Clock3,
  GitCompareArrows,
  Globe2,
  Search,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { AppRoute } from "../../types";

interface FloatingNavProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onOpenSearch: () => void;
  musicEnabled: boolean;
  onToggleMusic: () => void;
  settingsOpen: boolean;
  onToggleSettings: () => void;
}

const NAV_ITEMS: Array<{
  route: AppRoute;
  label: string;
  shortLabel: string;
  icon: typeof Globe2;
}> = [
  { route: "explore", label: "Explore", shortLabel: "Explore", icon: Globe2 },
  {
    route: "time-machine",
    label: "Time Machine",
    shortLabel: "History",
    icon: Clock3,
  },
  {
    route: "analytics",
    label: "Analytics",
    shortLabel: "Analytics",
    icon: BarChart3,
  },
  {
    route: "compare",
    label: "Compare",
    shortLabel: "Compare",
    icon: GitCompareArrows,
  },
];

function BrandStar() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M12 2L14.1 9.9L22 12L14.1 14.1L12 22L9.9 14.1L2 12L9.9 9.9L12 2Z"
        fill="url(#mm-brand-grad)"
      />
      <defs>
        <linearGradient id="mm-brand-grad" x1="2" y1="2" x2="22" y2="22">
          <stop offset="0%" stopColor="#FFF6E5" />
          <stop offset="60%" stopColor="#FFE4AC" />
          <stop offset="100%" stopColor="#E46D85" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export default function FloatingNav({
  activeRoute,
  onNavigate,
  onOpenSearch,
  musicEnabled,
  onToggleMusic,
  settingsOpen,
  onToggleSettings,
}: FloatingNavProps) {
  return (
    <>
      {/* Top floating bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between px-4 py-3.5 sm:px-6 sm:py-4">
        {/* Top-left wordmark */}
        <button
          type="button"
          onClick={() => onNavigate("explore")}
          className="pointer-events-auto flex items-center gap-2.5 text-left cursor-pointer group drop-shadow-[0_1px_10px_rgba(16,14,34,0.88)]"
        >
          <BrandStar />
          <div className="leading-none">
            <span className="font-display text-xl font-semibold tracking-[0.03em] text-[var(--warm-ivory)] group-hover:text-[var(--champagne-light)] transition-colors sm:text-2xl">
              MerryMetrics
            </span>
            <span className="hidden sm:block text-[9px] uppercase tracking-[0.26em] text-[var(--text-secondary)]/75 mt-0.5">
              Explore Christmas Through Data
            </span>
          </div>
        </button>

        {/* Top-center compact glass navigation (desktop/tablet) */}
        <nav
          aria-label="Primary navigation"
          className="pointer-events-auto hidden md:flex items-center gap-1 rounded-full border border-[rgba(255,244,224,0.16)] bg-[rgba(34,28,54,0.54)] p-1 backdrop-blur-xl"
        >
          {NAV_ITEMS.map(({ route, label }) => {
            const active = activeRoute === route;
            return (
              <button
                key={route}
                type="button"
                onClick={() => onNavigate(route)}
                aria-current={active ? "page" : undefined}
                className={`relative rounded-full px-4 py-1.5 text-xs font-medium tracking-[0.04em] transition-all cursor-pointer ${
                  active
                    ? "text-[var(--champagne-light)] bg-[rgba(228,109,133,0.26)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--warm-ivory)]"
                }`}
              >
                {label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-4 bottom-0.5 h-[1.5px] rounded-full bg-[var(--champagne)]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Top-right compact icon actions */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenSearch}
            className="mm-icon-btn"
            aria-label="Search cities"
            title="Search cities (⌘K)"
          >
            <Search className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleMusic}
            className="mm-icon-btn"
            data-active={musicEnabled}
            aria-label={
              musicEnabled ? "Mute ambient music" : "Play ambient music"
            }
            title={musicEnabled ? "Mute music" : "Play calm Christmas ambience"}
          >
            {musicEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onToggleSettings}
            className="mm-icon-btn"
            data-active={settingsOpen}
            aria-label="Visualization settings"
            title="Visualization settings"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Mobile bottom floating navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed inset-x-3 bottom-3 z-30 flex items-center justify-around rounded-2xl border border-[rgba(255,244,224,0.16)] bg-[rgba(30,24,50,0.8)] px-2 py-2 backdrop-blur-xl pb-safe"
      >
        {NAV_ITEMS.map(({ route, shortLabel, icon: Icon }) => {
          const active = activeRoute === route;
          return (
            <button
              key={route}
              type="button"
              onClick={() => onNavigate(route)}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[10px] font-medium transition-colors cursor-pointer ${
                active
                  ? "text-[var(--champagne-light)]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
