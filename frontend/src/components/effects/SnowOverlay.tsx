import { useEffect, useRef } from "react";
import {
  QUALITY_PRESETS,
  SNOW_VISUAL,
  type QualityPreset,
  type SnowIntensity,
} from "../../config/visualConfig";

interface SnowOverlayProps {
  intensity: SnowIntensity;
  quality: QualityPreset;
  reducedMotion: boolean;
  /** Lower opacity on Analytics page so charts stay ultra-legible */
  subtle?: boolean;
}

interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  driftPhase: number;
  alpha: number;
  layer: 0 | 1 | 2;
}

/**
 * Three-layer decorative canvas snowfall (distant, mid, foreground soft bokeh).
 * Strictly decorative and separate from actual meteorological city snowfall.
 */
export default function SnowOverlay({
  intensity,
  quality,
  reducedMotion,
  subtle = false,
}: SnowOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (intensity === "off" || reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const baseCount = QUALITY_PRESETS[quality].snowFlakes;
    const scale = intensity === "low" ? 0.55 : 1.0;
    const count = Math.max(18, Math.round(baseCount * scale));

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const flakes: Flake[] = Array.from({ length: count }, (_, idx) => {
      const layer = (idx % 3 === 0 ? 2 : idx % 2 === 0 ? 1 : 0) as 0 | 1 | 2;
      const r =
        layer === 0
          ? 0.8 + Math.random() * 1.1
          : layer === 1
            ? 1.4 + Math.random() * 1.6
            : 2.3 + Math.random() * 2.2;
      const vy =
        (layer === 0 ? 12 : layer === 1 ? 22 : 34) + Math.random() * 12;
      const alpha =
        (layer === 0 ? 0.24 : layer === 1 ? 0.38 : 0.22) *
        SNOW_VISUAL.maxOpacity *
        (subtle ? 0.42 : 1.0);
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r,
        vy: vy * SNOW_VISUAL.driftSpeedMultiplier,
        vx: (Math.random() - 0.5) * 10,
        driftPhase: Math.random() * Math.PI * 2,
        alpha,
        layer,
      };
    });

    let rafId: number | null = null;
    let last = performance.now();
    let elapsed = 0;
    let hidden = document.hidden;

    const onVisibility = () => {
      hidden = document.hidden;
      if (!hidden) last = performance.now();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const draw = (now: number) => {
      rafId = window.requestAnimationFrame(draw);
      if (hidden) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        f.y += f.vy * dt;
        f.x += (f.vx + Math.sin(elapsed * 0.6 + f.driftPhase) * 8) * dt;

        if (f.y > height + 10) {
          f.y = -10;
          f.x = Math.random() * width;
        }
        if (f.x < -12) f.x = width + 12;
        if (f.x > width + 12) f.x = -12;

        if (f.layer === 2) {
          const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 2);
          grad.addColorStop(0, `rgba(255, 241, 214, ${f.alpha})`);
          grad.addColorStop(1, "rgba(255, 241, 214, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r * 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(241, 245, 255, ${f.alpha})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };
    rafId = window.requestAnimationFrame(draw);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [intensity, quality, reducedMotion, subtle]);

  if (intensity === "off" || reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10"
    />
  );
}
