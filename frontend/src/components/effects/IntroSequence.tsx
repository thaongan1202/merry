import { useEffect, useState } from "react";
import { INTRO_VISUAL } from "../../config/visualConfig";

interface IntroSequenceProps {
  onRevealChange: (progress: number) => void;
  onComplete: () => void;
  reducedMotion: boolean;
}

/**
 * Brief, skippable cinematic introduction (0.0 - 4.1s), played once per session.
 * Zero fake loading percentages; reveals the real-time 3D Earth smoothly beneath.
 */
export default function IntroSequence({
  onRevealChange,
  onComplete,
  reducedMotion,
}: IntroSequenceProps) {
  const [stage, setStage] = useState<"title" | "fading">("title");

  useEffect(() => {
    if (reducedMotion) {
      onRevealChange(1);
      onComplete();
      return;
    }

    const t1 = window.setTimeout(() => onRevealChange(0.45), 650);
    const t2 = window.setTimeout(() => onRevealChange(0.85), 1450);
    const t3 = window.setTimeout(() => {
      onRevealChange(1);
      setStage("fading");
    }, 2450);
    const t4 = window.setTimeout(
      () => onComplete(),
      INTRO_VISUAL.totalDurationMs,
    );

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [onComplete, onRevealChange, reducedMotion]);

  const handleSkip = () => {
    onRevealChange(1);
    onComplete();
  };

  return (
    <div
      role="region"
      aria-label="Opening sequence"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center transition-opacity duration-1000 ${
        stage === "fading"
          ? "pointer-events-none opacity-0"
          : "bg-[rgba(22,26,56,0.48)] opacity-100"
      }`}
    >
      <div className="flex flex-col items-center gap-3 px-6 text-center">
        <div
          className="h-2.5 w-2.5 rotate-45 border border-[var(--champagne)] bg-[var(--champagne-light)]"
          style={{ boxShadow: "0 0 24px rgba(246, 207, 131, 0.85)" }}
        />
        <h1 className="font-display text-5xl font-medium tracking-[0.06em] text-[var(--warm-ivory)] sm:text-7xl">
          MerryMetrics
        </h1>
        <p className="text-xs uppercase tracking-[0.34em] text-[var(--champagne)]/90 sm:text-sm">
          A Christmas Written in Lights
        </p>
      </div>

      {stage === "title" && (
        <button
          type="button"
          onClick={handleSkip}
          className="mm-btn fixed bottom-8 right-8 text-xs tracking-wide"
        >
          Skip intro
        </button>
      )}
    </div>
  );
}
