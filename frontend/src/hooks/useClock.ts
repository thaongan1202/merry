import { useEffect, useState } from "react";

/**
 * Shared 1-second UTC epoch clock hook.
 * Used exclusively by countdown/time components so the 3D globe never rerenders every second.
 */
export function useClock(intervalMs = 1000): number {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);
    return () => {
      window.clearInterval(id);
    };
  }, [intervalMs]);

  return nowMs;
}
