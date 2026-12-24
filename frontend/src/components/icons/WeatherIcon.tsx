import { useId } from "react";

interface WeatherIconProps {
  code: number | null | undefined;
  size?: number;
  className?: string;
}

/**
 * Original minimal duotone gradient SVG weather icons inspired by dark luxury weather cards.
 * Uses WMO weather interpretation codes from Open-Meteo (zero emoji).
 */
export default function WeatherIcon({
  code,
  size = 44,
  className = "",
}: WeatherIconProps) {
  const uid = useId().replace(/:/g, "");
  const c = code ?? -1;

  // Clear / mainly clear
  if (c === 0 || c === 1) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`sun-${uid}`} x1="12" y1="12" x2="52" y2="52">
            <stop offset="0%" stopColor="#FFE4AC" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        <circle
          cx="32"
          cy="32"
          r="13"
          stroke={`url(#sun-${uid})`}
          strokeWidth="3.5"
        />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <line
            key={deg}
            x1="32"
            y1="8"
            x2="32"
            y2="13"
            stroke={`url(#sun-${uid})`}
            strokeWidth="3"
            strokeLinecap="round"
            transform={`rotate(${deg} 32 32)`}
          />
        ))}
      </svg>
    );
  }

  // Snow / snow showers / snow grains
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`snow-${uid}`} x1="10" y1="10" x2="54" y2="54">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#7DD3FC" />
          </linearGradient>
        </defs>
        <g stroke={`url(#snow-${uid})`} strokeWidth="2.8" strokeLinecap="round">
          <line x1="32" y1="12" x2="32" y2="52" />
          <line x1="14.7" y1="22" x2="49.3" y2="42" />
          <line x1="49.3" y1="22" x2="14.7" y2="42" />
          <polyline points="26,17 32,22 38,17" />
          <polyline points="26,47 32,42 38,47" />
        </g>
        <circle cx="32" cy="32" r="3" fill="#FFF8EB" />
      </svg>
    );
  }

  // Thunderstorm
  if (c >= 95) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`storm-${uid}`} x1="10" y1="10" x2="54" y2="44">
            <stop offset="0%" stopColor="#7DD3FC" />
            <stop offset="100%" stopColor="#F6CF83" />
          </linearGradient>
        </defs>
        <path
          d="M20 40h24a10 10 0 0 0 1-19.9A14 14 0 0 0 18 22a9 9 0 0 0 2 18Z"
          stroke={`url(#storm-${uid})`}
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        <polygon points="33,31 25,44 32,44 29,55 40,40 33,40" fill="#FFE4AC" />
      </svg>
    );
  }

  // Drizzle / rain / showers
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`rain-${uid}`} x1="14" y1="12" x2="50" y2="54">
            <stop offset="0%" stopColor="#BAE6FD" />
            <stop offset="100%" stopColor="#3B82F6" />
          </linearGradient>
        </defs>
        <path
          d="M21 16s-8 9.5-8 14.5a8 8 0 0 0 16 0C29 25.5 21 16 21 16Z"
          stroke={`url(#rain-${uid})`}
          strokeWidth="3"
        />
        <path
          d="M44 19s-7 8-7 12.2a7 7 0 0 0 14 0C51 27 44 19 44 19Z"
          stroke={`url(#rain-${uid})`}
          strokeWidth="3"
        />
        <path
          d="M32 31s-8 9.5-8 14.5a8 8 0 0 0 16 0C40 40.5 32 31 32 31Z"
          stroke={`url(#rain-${uid})`}
          strokeWidth="3"
        />
      </svg>
    );
  }

  // Fog
  if (c === 45 || c === 48) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <g
          stroke="#B8B1BF"
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.88"
        >
          <line x1="14" y1="24" x2="48" y2="24" />
          <line x1="18" y1="33" x2="52" y2="33" />
          <line x1="12" y1="42" x2="44" y2="42" />
        </g>
      </svg>
    );
  }

  // Partly cloudy / overcast / default
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`cloud-${uid}`} x1="12" y1="18" x2="52" y2="48">
          <stop offset="0%" stopColor={c === 2 ? "#FFE4AC" : "#F1F5FF"} />
          <stop offset="100%" stopColor="#94A3B8" />
        </linearGradient>
      </defs>
      {c === 2 && (
        <circle
          cx="43"
          cy="22"
          r="8"
          stroke="#F6CF83"
          strokeWidth="2.8"
          opacity="0.9"
        />
      )}
      <path
        d="M19 44h26a10 10 0 0 0 1-19.9A14 14 0 0 0 18.5 26 9 9 0 0 0 19 44Z"
        stroke={`url(#cloud-${uid})`}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
