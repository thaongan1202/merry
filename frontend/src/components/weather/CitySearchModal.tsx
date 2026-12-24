import { MapPin, Search, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { City, CurrentWeather } from "../../types";
import { formatTemp } from "../../utils/formatters";

interface CitySearchModalProps {
  open: boolean;
  cities: City[];
  currentWeather: CurrentWeather[];
  selectedCityId: string | null;
  onSelectCity: (cityId: string) => void;
  onClose: () => void;
}

const FEATURED_IDS = [
  "vn_ho_chi_minh_city",
  "vn_hanoi",
  "vn_sa_pa",
  "fi_rovaniemi",
  "jp_tokyo",
  "us_new_york_city",
  "gb_london",
  "au_sydney",
  "ws_apia",
];

export default function CitySearchModal({
  open,
  cities,
  currentWeather,
  selectedCityId,
  onSelectCity,
  onClose,
}: CitySearchModalProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  const weatherById = useMemo(
    () => new Map(currentWeather.map((w) => [w.city_id, w])),
    [currentWeather],
  );

  useEffect(() => {
    if (!open) return;
    setQuery("");
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const featured = FEATURED_IDS.map((id) =>
        cities.find((c) => c.city_id === id),
      ).filter((c): c is City => Boolean(c));
      return featured.length > 0 ? featured : cities.slice(0, 10);
    }
    return cities
      .filter(
        (c) =>
          c.city.toLowerCase().includes(q) ||
          c.country.toLowerCase().includes(q) ||
          (c.continent ?? "").toLowerCase().includes(q) ||
          c.timezone.toLowerCase().includes(q),
      )
      .slice(0, 18);
  }, [cities, query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Find My Christmas city search"
      className="fixed inset-0 z-50 flex items-start justify-center bg-[rgba(20,22,48,0.62)] px-4 pt-20 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="mm-glass mm-fade-up w-full max-w-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[rgba(255,241,214,0.1)] px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--champagne)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find My Christmas — search city, country, or continent…"
            aria-label="Search tracked cities"
            className="w-full bg-transparent text-sm text-[var(--warm-ivory)] placeholder:text-[var(--text-subtle)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="mm-icon-btn !h-7 !w-7 shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto mm-scroll p-2">
          {!query.trim() && (
            <div className="flex items-center gap-1.5 px-2.5 pb-1.5 pt-1 text-[10px] uppercase tracking-[0.2em] text-[var(--champagne)]/80">
              <Sparkles className="h-3 w-3" />
              Featured Christmas Destinations
            </div>
          )}
          {results.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
              No tracked city matches “{query}”.
            </div>
          ) : (
            <ul role="listbox" className="space-y-0.5">
              {results.map((city) => {
                const w = weatherById.get(city.city_id);
                const selected = city.city_id === selectedCityId;
                return (
                  <li key={city.city_id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        onSelectCity(city.city_id);
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        selected
                          ? "bg-[rgba(228,109,133,0.24)] border border-[rgba(246,213,142,0.36)]"
                          : "hover:bg-[rgba(255,244,224,0.06)] border border-transparent"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--champagne)]/75" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-[var(--warm-ivory)]">
                            {city.city}
                          </div>
                          <div className="truncate text-[11px] text-[var(--text-secondary)]">
                            {city.country} · {city.continent ?? "Global"}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 ml-3">
                        <div className="tabular-nums text-sm font-semibold text-[var(--champagne-light)]">
                          {formatTemp(w?.temperature)}
                        </div>
                        <div className="text-[10px] text-[var(--text-secondary)]">
                          {w?.weather_description ?? "Unavailable"}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
