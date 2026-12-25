import {
  AUDIO_TRACKS,
  AUDIO_VISUAL,
  type AudioTrack,
} from "../config/visualConfig";

/**
 * Unified Christmas audio controller supporting both local audio files
 * placed in frontend/public/audio/ and the built-in procedural Web Audio
 * ambient soundscape. Always muted by default and user-triggered.
 */

const CELESTA_NOTES_HZ = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0, // A5
  987.77, // B5
  1046.5, // C6
];

const PAD_CHORD_HZ = [130.81, 196.0, 246.94, 329.63];

export interface AudioPref {
  enabled: boolean;
  volume: number;
  trackId: string;
}

export function getAudioTrack(trackId: string): AudioTrack {
  return (
    AUDIO_TRACKS.find((t) => t.id === trackId) ??
    AUDIO_TRACKS.find((t) => t.id === AUDIO_VISUAL.defaultTrackId) ??
    AUDIO_TRACKS[0]
  );
}

export function loadAudioPref(): AudioPref {
  try {
    const raw = window.localStorage.getItem(AUDIO_VISUAL.storageKey);
    if (!raw) {
      return {
        enabled: false,
        volume: AUDIO_VISUAL.defaultVolume,
        trackId: AUDIO_VISUAL.defaultTrackId,
      };
    }
    const parsed = JSON.parse(raw) as Partial<AudioPref>;
    const trackId =
      typeof parsed.trackId === "string" &&
      AUDIO_TRACKS.some((t) => t.id === parsed.trackId)
        ? parsed.trackId
        : AUDIO_VISUAL.defaultTrackId;
    return {
      enabled: false, // Always start muted per browser autoplay policy
      volume:
        typeof parsed.volume === "number"
          ? Math.max(0, Math.min(1, parsed.volume))
          : AUDIO_VISUAL.defaultVolume,
      trackId,
    };
  } catch {
    return {
      enabled: false,
      volume: AUDIO_VISUAL.defaultVolume,
      trackId: AUDIO_VISUAL.defaultTrackId,
    };
  }
}

export function saveAudioPref(volume: number, trackId: string): void {
  try {
    window.localStorage.setItem(
      AUDIO_VISUAL.storageKey,
      JSON.stringify({
        volume: Math.max(0, Math.min(1, volume)),
        trackId,
      }),
    );
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

class ChristmasSoundscape {
  // Procedural Web Audio state
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private padOscs: OscillatorNode[] = [];
  private noteTimer: number | null = null;

  // HTMLAudioElement state for local MP3/OGG tracks
  private audioEl: HTMLAudioElement | null = null;
  private currentFileSrc: string | null = null;
  private fadeTimer: number | null = null;

  private activeMode: "none" | "file" | "procedural" = "none";
  private playing = false;
  private volume: number = AUDIO_VISUAL.defaultVolume;
  private trackId: string = AUDIO_VISUAL.defaultTrackId;

  private clearFadeTimer(): void {
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private fadeHtmlAudio(
    el: HTMLAudioElement,
    targetVol: number,
    onDone?: () => void,
  ): void {
    this.clearFadeTimer();
    const steps = 16;
    const intervalMs = Math.max(15, Math.floor(AUDIO_VISUAL.fadeMs / steps));
    const startVol = el.volume;
    let step = 0;

    this.fadeTimer = window.setInterval(() => {
      step++;
      const t = step / steps;
      const next = Math.max(
        0,
        Math.min(1, startVol + (targetVol - startVol) * t),
      );
      el.volume = next;
      if (step >= steps) {
        this.clearFadeTimer();
        onDone?.();
      }
    }, intervalMs);
  }

  private ensureContext(): boolean {
    if (this.ctx) return true;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  private startPad(): void {
    if (!this.ctx || !this.masterGain || this.padOscs.length > 0) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    filter.Q.value = 0.7;

    const padGain = this.ctx.createGain();
    padGain.gain.value = 0.12;
    filter.connect(padGain);
    padGain.connect(this.masterGain);

    for (const freq of PAD_CHORD_HZ) {
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
      this.padOscs.push(osc);
    }
  }

  private triggerCelestaNote(): void {
    if (!this.ctx || !this.masterGain || !this.playing) return;
    if (this.activeMode !== "procedural") return;
    const now = this.ctx.currentTime;
    const freq =
      CELESTA_NOTES_HZ[Math.floor(Math.random() * CELESTA_NOTES_HZ.length)];

    const osc = this.ctx.createOscillator();
    const harmonic = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    harmonic.type = "triangle";
    harmonic.frequency.setValueAtTime(freq * 2, now);

    const hGain = this.ctx.createGain();
    hGain.gain.value = 0.12;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);

    osc.connect(gain);
    harmonic.connect(hGain);
    hGain.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    harmonic.start(now);
    osc.stop(now + 3.6);
    harmonic.stop(now + 3.6);
  }

  private scheduleNotes(): void {
    if (this.noteTimer !== null) window.clearTimeout(this.noteTimer);
    if (!this.playing || this.activeMode !== "procedural") return;
    this.triggerCelestaNote();
    const delay = 1900 + Math.random() * 2400;
    this.noteTimer = window.setTimeout(() => this.scheduleNotes(), delay);
  }

  private stopProcedural(): void {
    if (this.noteTimer !== null) {
      window.clearTimeout(this.noteTimer);
      this.noteTimer = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(
        Math.max(0.0001, this.masterGain.gain.value),
        now,
      );
      this.masterGain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + AUDIO_VISUAL.fadeMs / 1000,
      );
    }
  }

  private stopFile(): void {
    if (!this.audioEl) return;
    const el = this.audioEl;
    this.fadeHtmlAudio(el, 0, () => {
      if (!this.playing || this.activeMode !== "file") {
        el.pause();
      }
    });
  }

  private async startProcedural(): Promise<boolean> {
    if (!this.ensureContext() || !this.ctx || !this.masterGain) return false;
    if (this.ctx.state === "suspended") {
      await this.ctx.resume();
    }
    this.startPad();
    this.activeMode = "procedural";
    this.playing = true;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(
      Math.max(0.0001, this.masterGain.gain.value),
      now,
    );
    this.masterGain.gain.exponentialRampToValueAtTime(
      Math.max(0.001, this.volume * 0.45),
      now + AUDIO_VISUAL.fadeMs / 1000,
    );
    this.scheduleNotes();
    return true;
  }

  private async startFile(src: string): Promise<boolean> {
    const encodedSrc = encodeURI(src);
    if (!this.audioEl || this.currentFileSrc !== encodedSrc) {
      if (this.audioEl) {
        this.audioEl.pause();
      }
      const el = new Audio(encodedSrc);
      el.loop = true;
      el.preload = "auto";
      el.volume = 0;
      this.audioEl = el;
      this.currentFileSrc = encodedSrc;
    }

    const el = this.audioEl;
    try {
      await el.play();
      this.activeMode = "file";
      this.playing = true;
      this.fadeHtmlAudio(el, this.volume);
      return true;
    } catch {
      return false;
    }
  }

  public async start(volume: number, trackId?: string): Promise<boolean> {
    this.volume = Math.max(0, Math.min(1, volume));
    if (trackId) this.trackId = trackId;
    saveAudioPref(this.volume, this.trackId);

    const track = getAudioTrack(this.trackId);
    if (track.kind === "file" && track.src) {
      this.stopProcedural();
      const ok = await this.startFile(track.src);
      if (ok) return true;
      // Graceful fallback to built-in ambient if file missing/unplayable
      return this.startProcedural();
    }

    this.stopFile();
    return this.startProcedural();
  }

  public stop(): void {
    this.playing = false;
    if (this.activeMode === "file") {
      this.stopFile();
    } else if (this.activeMode === "procedural") {
      this.stopProcedural();
    }
    this.activeMode = "none";
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    saveAudioPref(this.volume, this.trackId);
    if (!this.playing) return;
    if (this.activeMode === "file" && this.audioEl) {
      this.clearFadeTimer();
      this.audioEl.volume = this.volume;
    } else if (
      this.activeMode === "procedural" &&
      this.ctx &&
      this.masterGain
    ) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(
        Math.max(0.0001, this.volume * 0.45),
        now,
        0.15,
      );
    }
  }

  public async setTrack(trackId: string): Promise<boolean> {
    this.trackId = trackId;
    saveAudioPref(this.volume, this.trackId);
    if (this.playing) {
      return this.start(this.volume, trackId);
    }
    return false;
  }

  /** Delicate sleigh-bell sparkle chime triggered when shaking the snow globe (only when unmuted). */
  public playSleighChime(): void {
    if (!this.playing || !this.ensureContext() || !this.ctx) return;
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime;
    const notes = [1046.5, 1318.5, 1567.98]; // C6, E6, G6 sparkle triad
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      const peak = Math.max(0.001, this.volume * 0.14);
      gain.gain.setValueAtTime(0.0001, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(peak, now + i * 0.055 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.055 + 0.55);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.6);
    });
  }

  /** Subtle crystal tink / soft sparkle burst for the snow-globe crack & shatter Easter egg. */
  public playGlassEffect(kind: "crack" | "shatter"): void {
    if (!this.playing || !this.ensureContext() || !this.ctx) return;
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    const now = this.ctx.currentTime;
    const freqs =
      kind === "crack" ? [2349, 2960] : [1975, 2489, 3136, 1568, 2793];
    freqs.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      const t0 = now + i * (kind === "crack" ? 0.03 : 0.035);
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t0 + 0.28);
      const peak = Math.max(0.001, this.volume * 0.11);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.38);
    });
  }
}

export const soundscape = new ChristmasSoundscape();
