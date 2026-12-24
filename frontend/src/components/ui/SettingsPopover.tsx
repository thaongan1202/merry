import { Sparkles, Volume2, X } from "lucide-react";
import {
  AUDIO_TRACKS,
  type QualityPreset,
  type RegionalMetric,
  type SnowIntensity,
} from "../../config/visualConfig";

interface SettingsPopoverProps {
  open: boolean;
  onClose: () => void;
  quality: QualityPreset;
  onChangeQuality: (q: QualityPreset) => void;
  snowIntensity: SnowIntensity;
  onChangeSnow: (s: SnowIntensity) => void;
  regionalMetric: RegionalMetric;
  onChangeRegionalMetric: (m: RegionalMetric) => void;
  showSantaRoute: boolean;
  onToggleSantaRoute: () => void;
  showShootingStars: boolean;
  onToggleShootingStars: () => void;
  showCountryLabels: boolean;
  onToggleCountryLabels: () => void;
  audioTrackId: string;
  onChangeTrack: (trackId: string) => void;
  musicVolume: number;
  onChangeVolume: (v: number) => void;
  reducedMotion: boolean;
  onPreviewMagic: () => void;
  fps: number | null;
}

export default function SettingsPopover({
  open,
  onClose,
  quality,
  onChangeQuality,
  snowIntensity,
  onChangeSnow,
  regionalMetric,
  onChangeRegionalMetric,
  showSantaRoute,
  onToggleSantaRoute,
  showShootingStars,
  onToggleShootingStars,
  showCountryLabels,
  onToggleCountryLabels,
  audioTrackId,
  onChangeTrack,
  musicVolume,
  onChangeVolume,
  reducedMotion,
  onPreviewMagic,
  fps,
}: SettingsPopoverProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Visualization settings"
      className="mm-glass mm-fade-up fixed right-4 top-16 z-40 w-[300px] max-w-[calc(100vw-2rem)] p-4 space-y-4 sm:right-6 sm:top-20"
    >
      <div className="flex items-center justify-between">
        <h3 className="font-display text-xl font-semibold text-[var(--warm-ivory)]">
          Atmosphere &amp; View
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close settings"
          className="mm-icon-btn !h-7 !w-7"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Particle Quality */}
      <div className="space-y-1.5 text-xs">
        <div className="flex justify-between text-[var(--text-secondary)]">
          <span>Globe particle quality</span>
          {fps !== null && (
            <span className="tabular-nums text-[var(--champagne)]">
              {fps} FPS
            </span>
          )}
        </div>
        <div className="grid grid-cols-3 gap-1">
          {(["low", "medium", "high"] as QualityPreset[]).map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onChangeQuality(q)}
              className={`mm-btn !py-1.5 text-[11px] capitalize ${
                quality === q ? "mm-btn-primary" : ""
              }`}
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Decorative Snow Intensity */}
      <div className="space-y-1.5 text-xs">
        <div className="text-[var(--text-secondary)]">
          Ambient snowfall (decorative)
        </div>
        <div className="grid grid-cols-3 gap-1">
          {(["off", "low", "normal"] as SnowIntensity[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChangeSnow(s)}
              className={`mm-btn !py-1.5 text-[11px] capitalize ${
                snowIntensity === s ? "mm-btn-primary" : ""
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Regional 3D Columns */}
      <label className="block space-y-1.5 text-xs">
        <span className="text-[var(--text-secondary)]">
          3D regional data columns
        </span>
        <select
          value={regionalMetric}
          onChange={(e) =>
            onChangeRegionalMetric(e.target.value as RegionalMetric)
          }
          className="mm-select text-xs"
        >
          <option value="none">Off (minimal markers)</option>
          <option value="current_temp">Current temperature (°C)</option>
          <option value="historical_mean">Hist. Dec 25 mean (°C)</option>
          <option value="historical_snowfall">
            Dec 25 snowfall frequency (%)
          </option>
          <option value="forecast_anomaly">Forecast anomaly (°C)</option>
        </select>
      </label>

      {/* Toggles */}
      <div className="space-y-2 border-t border-[rgba(255,241,214,0.08)] pt-3 text-xs">
        <label className="flex items-center justify-between cursor-pointer">
          <span className="text-[var(--text-secondary)]">
            Country name labels
          </span>
          <input
            type="checkbox"
            checked={showCountryLabels}
            onChange={onToggleCountryLabels}
            className="accent-[var(--champagne)] h-4 w-4 cursor-pointer"
          />
        </label>
        <label className="flex items-center justify-between cursor-pointer">
          <span className="text-[var(--text-secondary)]">
            Decorative Christmas route
          </span>
          <input
            type="checkbox"
            checked={showSantaRoute}
            onChange={onToggleSantaRoute}
            className="accent-[var(--champagne)] h-4 w-4 cursor-pointer"
          />
        </label>
        <label className="flex items-center justify-between cursor-pointer">
          <span className="text-[var(--text-secondary)]">
            Subtle shooting stars
          </span>
          <input
            type="checkbox"
            checked={showShootingStars}
            onChange={onToggleShootingStars}
            className="accent-[var(--champagne)] h-4 w-4 cursor-pointer"
          />
        </label>
      </div>

      {/* Music Track & Volume */}
      <div className="space-y-2 border-t border-[rgba(255,241,214,0.08)] pt-3 text-xs">
        <label className="block space-y-1">
          <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
            <Volume2 className="h-3.5 w-3.5 text-[var(--champagne)]" />
            Music track
          </span>
          <select
            value={audioTrackId}
            onChange={(e) => onChangeTrack(e.target.value)}
            aria-label="Music track"
            className="mm-select text-xs"
          >
            {AUDIO_TRACKS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center justify-between text-[var(--text-secondary)]">
          <span>Volume</span>
          <span className="tabular-nums">{Math.round(musicVolume * 100)}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={musicVolume}
          onChange={(e) => onChangeVolume(Number(e.target.value))}
          aria-label="Ambience volume"
          className="mm-range w-full"
        />
      </div>

      {/* Explicit celebration preview */}
      <button
        type="button"
        onClick={() => {
          onPreviewMagic();
          onClose();
        }}
        className="mm-btn mm-btn-gold w-full text-xs"
      >
        <Sparkles className="h-3.5 w-3.5" />
        Preview Christmas Magic
      </button>

      {reducedMotion && (
        <p className="text-[10px] text-[var(--champagne)]/80">
          Reduced motion preference detected — decorative motion minimized.
        </p>
      )}
    </div>
  );
}
