import { AUDIO_VISUAL } from "../config/visualConfig";

/**
 * Original procedural Web Audio API calm Christmas ambient soundscape.
 * Generates soft warm pads, delicate celesta notes, and ultra-subtle winter shimmer
 * without external copyrighted audio files. Always muted by default and user-triggered.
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

const PAD_CHORD_HZ = [130.81, 196.0, 246.94, 329.63]; // Cmaj9-ish calm drone

export interface AudioPref {
  enabled: boolean;
  volume: number;
}

export function loadAudioPref(): AudioPref {
  try {
    const raw = window.localStorage.getItem(AUDIO_VISUAL.storageKey);
    if (!raw) {
      return { enabled: false, volume: AUDIO_VISUAL.defaultVolume };
    }
    const parsed = JSON.parse(raw) as Partial<AudioPref>;
    return {
      enabled: false, // Always start muted per browser autoplay policy
      volume:
        typeof parsed.volume === "number"
          ? Math.max(0, Math.min(1, parsed.volume))
          : AUDIO_VISUAL.defaultVolume,
    };
  } catch {
    return { enabled: false, volume: AUDIO_VISUAL.defaultVolume };
  }
}

export function saveAudioVolume(volume: number): void {
  try {
    window.localStorage.setItem(
      AUDIO_VISUAL.storageKey,
      JSON.stringify({ volume: Math.max(0, Math.min(1, volume)) }),
    );
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

class ChristmasSoundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private padOscs: OscillatorNode[] = [];
  private noteTimer: number | null = null;
  private playing = false;
  private volume: number = AUDIO_VISUAL.defaultVolume;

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
    if (!this.playing) return;
    this.triggerCelestaNote();
    const delay = 1900 + Math.random() * 2400;
    this.noteTimer = window.setTimeout(() => this.scheduleNotes(), delay);
  }

  public async start(volume: number): Promise<boolean> {
    this.volume = Math.max(0, Math.min(1, volume));
    if (!this.ensureContext() || !this.ctx || !this.masterGain) return false;
    if (this.ctx.state === "suspended") {
      await this.ctx.resume();
    }
    this.startPad();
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

  public stop(): void {
    this.playing = false;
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

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    saveAudioVolume(this.volume);
    if (this.ctx && this.masterGain && this.playing) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(
        Math.max(0.0001, this.volume * 0.45),
        now,
        0.15,
      );
    }
  }
}

export const soundscape = new ChristmasSoundscape();
