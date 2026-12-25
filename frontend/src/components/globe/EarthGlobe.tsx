import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { QualityPreset } from "../../config/visualConfig";
import {
  ChristmasEarthEngine,
  type EngineArc,
  type EngineCityMarker,
  type HoveredMarkerScreen,
} from "../../three/ChristmasEarthEngine";

export interface EarthGlobeHandle {
  focusLatLng: (
    lat: number,
    lng: number,
    distance?: number,
    lngOffset?: number,
  ) => void;
  zoomBy: (delta: number) => void;
  resetView: () => void;
  triggerCelebration: (lat: number, lng: number) => void;
  setReveal: (progress: number) => void;
  triggerShake: (heavy?: boolean) => void;
}

interface EarthGlobeProps {
  markers: EngineCityMarker[];
  arcs?: EngineArc[];
  showRegionalColumns: boolean;
  quality: QualityPreset;
  reducedMotion: boolean;
  autoRotate: boolean;
  showShootingStars: boolean;
  showSantaRoute: boolean;
  showCountryLabels: boolean;
  snowGlobeHero?: boolean;
  revealInitially?: boolean;
  onSelectCity: (cityId: string) => void;
  onEnterSnowGlobe?: () => void;
  onShakeSnowGlobe?: (nextCrackLevel: 0 | 1 | 2 | 3) => void;
  onShatterSnowGlobe?: () => void;
  onFpsSample?: (fps: number) => void;
}

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl2") ||
        canvas.getContext("webgl") ||
        canvas.getContext("experimental-webgl")),
    );
  } catch {
    return false;
  }
}

const EarthGlobe = forwardRef<EarthGlobeHandle, EarthGlobeProps>(
  function EarthGlobe(
    {
      markers,
      arcs = [],
      showRegionalColumns,
      quality,
      reducedMotion,
      autoRotate,
      showShootingStars,
      showSantaRoute,
      showCountryLabels,
      snowGlobeHero = false,
      revealInitially = false,
      onSelectCity,
      onEnterSnowGlobe,
      onShakeSnowGlobe,
      onShatterSnowGlobe,
      onFpsSample,
    },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const engineRef = useRef<ChristmasEarthEngine | null>(null);
    const onSelectRef = useRef(onSelectCity);
    const onEnterHeroRef = useRef(onEnterSnowGlobe);
    const onShakeRef = useRef(onShakeSnowGlobe);
    const onShatterRef = useRef(onShatterSnowGlobe);
    const onFpsRef = useRef(onFpsSample);
    const [hovered, setHovered] = useState<HoveredMarkerScreen | null>(null);
    const [webglOk, setWebglOk] = useState<boolean>(() => detectWebGL());

    onSelectRef.current = onSelectCity;
    onEnterHeroRef.current = onEnterSnowGlobe;
    onShakeRef.current = onShakeSnowGlobe;
    onShatterRef.current = onShatterSnowGlobe;
    onFpsRef.current = onFpsSample;

    // Initialize / rebuild engine only when quality preset changes
    useEffect(() => {
      const container = containerRef.current;
      if (!container || !webglOk) return;

      let engine: ChristmasEarthEngine | null = null;
      try {
        engine = new ChristmasEarthEngine(
          container,
          {
            onSelectCity: (cid) => onSelectRef.current(cid),
            onHoverCity: (info) => setHovered(info),
            onEnterSnowGlobe: () => onEnterHeroRef.current?.(),
            onShakeSnowGlobe: (lvl) => onShakeRef.current?.(lvl),
            onShatterSnowGlobe: () => onShatterRef.current?.(),
            onFpsSample: (fps) => onFpsRef.current?.(fps),
          },
          {
            quality,
            reducedMotion,
            autoRotate,
            revealInitially,
            snowGlobeHero,
          },
        );
        engineRef.current = engine;
      } catch {
        setWebglOk(false);
        return;
      }

      return () => {
        engine?.dispose();
        engineRef.current = null;
      };
    }, [quality, webglOk]);

    // Push marker updates cleanly without recreating the WebGL context
    useEffect(() => {
      engineRef.current?.setMarkers(markers, showRegionalColumns);
    }, [markers, showRegionalColumns]);

    useEffect(() => {
      engineRef.current?.setArcs(arcs);
    }, [arcs]);

    useEffect(() => {
      engineRef.current?.setAutoRotate(autoRotate);
    }, [autoRotate]);

    useEffect(() => {
      engineRef.current?.setReducedMotion(reducedMotion);
    }, [reducedMotion]);

    useEffect(() => {
      engineRef.current?.setShowShootingStars(showShootingStars);
    }, [showShootingStars]);

    useEffect(() => {
      engineRef.current?.setShowSantaRoute(showSantaRoute);
    }, [showSantaRoute]);

    useEffect(() => {
      engineRef.current?.setShowCountryLabels(showCountryLabels);
    }, [showCountryLabels]);

    useEffect(() => {
      engineRef.current?.setSnowGlobeHero(snowGlobeHero);
    }, [snowGlobeHero]);

    useImperativeHandle(
      ref,
      () => ({
        focusLatLng: (lat, lng, distance, lngOffset) =>
          engineRef.current?.focusLatLng(lat, lng, distance, lngOffset),
        zoomBy: (delta) => engineRef.current?.zoomBy(delta),
        resetView: () => engineRef.current?.resetView(),
        triggerCelebration: (lat, lng) =>
          engineRef.current?.triggerCelebration(lat, lng),
        setReveal: (progress) => engineRef.current?.setReveal(progress),
        triggerShake: (heavy) => engineRef.current?.triggerShake(heavy),
      }),
      [],
    );

    if (!webglOk) {
      return (
        <div className="fixed inset-0 flex items-center justify-center p-6 pt-24 pb-24">
          <div className="mm-glass max-h-full w-full max-w-4xl overflow-y-auto mm-scroll p-6 space-y-4">
            <div>
              <h2 className="font-display text-2xl text-[var(--warm-ivory)]">
                Interactive City Directory
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                WebGL is unavailable in this browser environment. All verified
                city weather records remain fully accessible below.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {markers.map((m) => (
                <button
                  key={m.city_id}
                  type="button"
                  onClick={() => onSelectCity(m.city_id)}
                  className="mm-card-elevated flex items-center justify-between px-3 py-2 text-left text-xs hover:border-[var(--mm-border-strong)] cursor-pointer"
                >
                  <div>
                    <div className="font-medium text-[var(--text-primary)]">
                      {m.city}
                    </div>
                    <div className="text-[10px] text-[var(--text-secondary)]">
                      {m.country}
                    </div>
                  </div>
                  <div
                    className="tabular-nums font-semibold"
                    style={{ color: m.color }}
                  >
                    {m.tooltipPrimary}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        className="fixed inset-0 z-[1]"
        role="img"
        aria-label="Interactive 3D Christmas Earth displaying real-world city weather"
      >
        <div ref={containerRef} className="h-full w-full" />

        {/* Dynamic hover tooltip projected only on hover/focus (never clutters globe) */}
        {hovered && (
          <div
            className="pointer-events-none fixed z-20 mm-glass px-3 py-2 text-xs shadow-2xl"
            style={{
              left: Math.min(
                window.innerWidth - 200,
                Math.max(12, hovered.x + 14),
              ),
              top: Math.max(70, hovered.y - 54),
              minWidth: 152,
            }}
          >
            <div className="font-display text-base font-semibold leading-tight text-[var(--warm-ivory)]">
              {hovered.marker.city}
            </div>
            <div className="text-[10px] text-[var(--text-secondary)]">
              {hovered.marker.country}
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-3">
              <span
                className="tabular-nums text-sm font-semibold"
                style={{ color: hovered.marker.color }}
              >
                {hovered.marker.tooltipPrimary}
              </span>
              <span className="text-[10px] text-[var(--text-secondary)]">
                {hovered.marker.tooltipSecondary}
              </span>
            </div>
          </div>
        )}
      </div>
    );
  },
);

export default EarthGlobe;
