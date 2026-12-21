import { MusicEqPreset, MusicTrack } from '../types';

interface SynthPresetConfig {
  bpm: number;
  chords: number[][];
  bass: number[];
  arp: number[];
  padWave: OscillatorType;
  leadWave: OscillatorType;
  filterCutoff: number;
}

const SYNTH_PROFILES: Record<MusicTrack['synthProfile'], SynthPresetConfig> = {
  'midnight-lofi': {
    bpm: 84,
    chords: [
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 392.0], // G6
      [164.81, 196.0, 246.94, 293.66], // Em7
    ],
    bass: [110.0, 87.31, 98.0, 82.41],
    arp: [523.25, 659.25, 587.33, 493.88, 440.0, 523.25, 392.0, 440.0],
    padWave: 'triangle',
    leadWave: 'sine',
    filterCutoff: 1450,
  },
  'neon-synth': {
    bpm: 118,
    chords: [
      [146.83, 220.0, 293.66, 349.23], // Dm
      [116.54, 174.61, 233.08, 293.66], // Bb
      [130.81, 196.0, 261.63, 329.63], // C
      [110.0, 164.81, 220.0, 261.63], // Am
    ],
    bass: [73.42, 58.27, 65.41, 55.0],
    arp: [440.0, 523.25, 587.33, 659.25, 587.33, 523.25, 440.0, 349.23],
    padWave: 'sawtooth',
    leadWave: 'triangle',
    filterCutoff: 2400,
  },
  'raid-pulse': {
    bpm: 132,
    chords: [
      [164.81, 246.94, 329.63, 392.0], // Em
      [130.81, 196.0, 261.63, 329.63], // C
      [146.83, 220.0, 293.66, 369.99], // D
      [123.47, 185.0, 246.94, 329.63], // Bm
    ],
    bass: [82.41, 65.41, 73.42, 61.74],
    arp: [659.25, 493.88, 587.33, 659.25, 783.99, 659.25, 587.33, 493.88],
    padWave: 'sawtooth',
    leadWave: 'square',
    filterCutoff: 2800,
  },
  'orbital-chill': {
    bpm: 76,
    chords: [
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [130.81, 164.81, 196.0, 246.94], // Cmaj7
      [146.83, 220.0, 261.63, 329.63], // D9sus4
    ],
    bass: [98.0, 82.41, 65.41, 73.42],
    arp: [392.0, 493.88, 587.33, 739.99, 587.33, 493.88, 392.0, 329.63],
    padWave: 'sine',
    leadWave: 'sine',
    filterCutoff: 1200,
  },
  'cyber-drift': {
    bpm: 108,
    chords: [
      [130.81, 196.0, 246.94, 329.63], // Cmaj7
      [110.0, 164.81, 220.0, 261.63], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 349.23], // G7
    ],
    bass: [65.41, 55.0, 87.31, 98.0],
    arp: [523.25, 493.88, 440.0, 392.0, 440.0, 523.25, 659.25, 587.33],
    padWave: 'triangle',
    leadWave: 'triangle',
    filterCutoff: 2100,
  },
  'starlight-study': {
    bpm: 80,
    chords: [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [146.83, 174.61, 220.0, 261.63], // Dm7
      [130.81, 164.81, 196.0, 246.94], // Cmaj7
    ],
    bass: [87.31, 82.41, 73.42, 65.41],
    arp: [440.0, 523.25, 392.0, 493.88, 349.23, 440.0, 329.63, 392.0],
    padWave: 'sine',
    leadWave: 'triangle',
    filterCutoff: 1350,
  },
};

/**
 * Dual-mode audio engine for WryxHub Music Lounge:
 * - Plays real Web Audio API multi-voice synth tracks for built-in WryxHub tracks
 * - Plays real HTMLAudioElement streams for uploaded local audio files or custom URLs
 * - Routes output through real EQ BiquadFilterNodes and provides live visualizer bar heights
 */
export class WryxMusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  /** Synth bus is mixed quieter than full-scale streamed audio. */
  private synthGain: GainNode | null = null;
  private mediaGain: GainNode | null = null;
  private lowShelf: BiquadFilterNode | null = null;
  private midPeak: BiquadFilterNode | null = null;
  private highShelf: BiquadFilterNode | null = null;
  private synthFilter: BiquadFilterNode | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;

  private stepTimer: number | null = null;
  private stepIndex = 0;
  private volume = 0.72;
  private muted = false;
  private eqPreset: MusicEqPreset = 'flat';
  private isPlaying = false;

  /** Reusable element for streams routed through the Web Audio EQ graph. */
  private baseStreamAudio: HTMLAudioElement | null = null;
  /**
   * Playback element that bypasses Web Audio. Used when the audio host does
   * not send CORS headers (a MediaElementSource on a tainted stream outputs
   * silence), and whenever Web Audio is unavailable.
   */
  private plainAudio: HTMLAudioElement | null = null;
  private htmlAudio: HTMLAudioElement | null = null;
  private streamRouted = false;
  private currentAudioUrl: string | null = null;
  private streamCleanup: (() => void) | null = null;
  private streamPlayToken = 0;
  private onAudioEnded: (() => void) | null = null;
  private onAudioTimeUpdate: ((currentSec: number, durationSec?: number) => void) | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 1;
      this.synthGain = this.ctx.createGain();
      this.synthGain.gain.value = 0.28;
      this.mediaGain = this.ctx.createGain();
      this.mediaGain.gain.value = 1;

      this.lowShelf = this.ctx.createBiquadFilter();
      this.lowShelf.type = 'lowshelf';
      this.lowShelf.frequency.value = 180;

      this.midPeak = this.ctx.createBiquadFilter();
      this.midPeak.type = 'peaking';
      this.midPeak.frequency.value = 1200;
      this.midPeak.Q.value = 1.0;

      this.highShelf = this.ctx.createBiquadFilter();
      this.highShelf.type = 'highshelf';
      this.highShelf.frequency.value = 4200;

      this.synthFilter = this.ctx.createBiquadFilter();
      this.synthFilter.type = 'lowpass';
      this.synthFilter.frequency.value = 1600;

      // Both buses share the EQ chain and the master volume stage.
      this.synthFilter.connect(this.synthGain);
      this.synthGain.connect(this.lowShelf);
      this.mediaGain.connect(this.lowShelf);
      this.lowShelf.connect(this.midPeak);
      this.midPeak.connect(this.highShelf);
      this.highShelf.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applyVolume();
      this.applyEq();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setCallbacks(opts: {
    onEnded?: () => void;
    onTimeUpdate?: (currentSec: number, durationSec?: number) => void;
  }) {
    this.onAudioEnded = opts.onEnded ?? null;
    this.onAudioTimeUpdate = opts.onTimeUpdate ?? null;
  }

  public setVolume(vol: number, muted: boolean) {
    this.volume = Math.max(0, Math.min(1, vol));
    this.muted = muted;
    this.applyVolume();
  }

  public setEqPreset(preset: MusicEqPreset) {
    this.eqPreset = preset;
    this.applyEq();
  }

  private applyVolume() {
    const effective = this.muted ? 0 : this.volume;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.masterGain) this.masterGain.gain.setTargetAtTime(effective, now, 0.03);
      if (this.synthGain) this.synthGain.gain.setTargetAtTime(0.28, now, 0.03);
    }
    if (this.htmlAudio) {
      if (this.streamRouted) {
        // Volume lives on the shared master gain; keep the element at unity.
        this.htmlAudio.volume = 1;
        this.htmlAudio.muted = false;
      } else {
        this.htmlAudio.volume = effective;
        this.htmlAudio.muted = this.muted;
      }
    }
  }

  private applyEq() {
    if (!this.lowShelf || !this.midPeak || !this.highShelf || !this.ctx) return;
    const now = this.ctx.currentTime;
    const presets: Record<MusicEqPreset, [number, number, number]> = {
      flat: [0, 0, 0],
      bass: [7, -1, 1],
      vocal: [-2, 5, 3],
      lofi: [3, -2, -7],
    };
    const [low, mid, high] = presets[this.eqPreset];
    this.lowShelf.gain.setTargetAtTime(low, now, 0.05);
    this.midPeak.gain.setTargetAtTime(mid, now, 0.05);
    this.highShelf.gain.setTargetAtTime(high, now, 0.05);
  }

  public playTrack(track: MusicTrack, startAtSec = 0) {
    this.stopAll();
    this.isPlaying = true;

    if (track.audioUrl) {
      this.startStreamPlayback(track, startAtSec);
      return;
    }

    this.startSynthLoop(track.synthProfile);
  }

  private ensureBaseStreamAudio(): HTMLAudioElement {
    if (!this.baseStreamAudio) {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.crossOrigin = 'anonymous';
      this.baseStreamAudio = audio;
    }
    return this.baseStreamAudio;
  }

  private attachStreamListeners(audio: HTMLAudioElement, token: number): () => void {
    const onTime = () => {
      if (token !== this.streamPlayToken) return;
      this.onAudioTimeUpdate?.(
        audio.currentTime,
        Number.isFinite(audio.duration) ? audio.duration : undefined
      );
    };
    const onEnded = () => {
      if (token !== this.streamPlayToken) return;
      this.isPlaying = false;
      this.onAudioEnded?.();
    };
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('ended', onEnded);
    };
  }

  private safeSetCurrentTime(audio: HTMLAudioElement, sec: number) {
    const target = Math.max(0, Number.isFinite(sec) ? sec : 0);
    if (target <= 0) return;
    const assign = () => {
      try {
        audio.currentTime = target;
      } catch {
        // Ignore seek attempts before metadata is available.
      }
    };
    if (audio.readyState >= 1) assign();
    else audio.addEventListener('loadedmetadata', assign, { once: true });
  }

  /**
   * Streamed audio goes through `MediaElementSource -> mediaGain -> EQ ->
   * masterGain`, so EQ presets and the volume slider apply to Jamendo and
   * uploaded streams exactly like the synth engine. If the host blocks CORS
   * (or Web Audio is missing) playback falls back to a plain audio element so
   * the track still plays, just without EQ shaping.
   */
  private startStreamPlayback(track: MusicTrack, startAtSec: number) {
    const url = track.audioUrl;
    if (!url) {
      this.startSynthLoop(track.synthProfile);
      return;
    }

    this.streamPlayToken += 1;
    const token = this.streamPlayToken;
    this.streamCleanup?.();
    this.streamCleanup = null;

    if (this.plainAudio) {
      this.plainAudio.pause();
      this.plainAudio.src = '';
      this.plainAudio = null;
    }

    const ctx = this.ensureContext();
    const base = this.ensureBaseStreamAudio();
    let routed = false;
    if (ctx && this.mediaGain) {
      if (!this.mediaSource) {
        try {
          this.mediaSource = ctx.createMediaElementSource(base);
          this.mediaSource.connect(this.mediaGain);
        } catch {
          this.mediaSource = null;
        }
      }
      routed = Boolean(this.mediaSource);
    }

    const audio = routed ? base : new Audio();
    if (!routed) audio.preload = 'auto';
    this.streamRouted = routed;
    this.htmlAudio = audio;
    this.currentAudioUrl = url;
    audio.pause();
    if (routed) {
      audio.crossOrigin = 'anonymous';
      audio.volume = 1;
      audio.muted = false;
    } else {
      audio.volume = this.muted ? 0 : this.volume;
      audio.muted = this.muted;
    }
    audio.src = url;
    audio.load();

    const detach = this.attachStreamListeners(audio, token);
    let usingPlainFallback = false;

    const fallbackToPlain = () => {
      if (token !== this.streamPlayToken || usingPlainFallback) return;
      usingPlainFallback = true;
      detach();
      audio.removeEventListener('error', onError);
      audio.pause();
      try {
        audio.src = '';
      } catch {
        // Ignore element reset errors.
      }

      if (!this.plainAudio) {
        const plain = new Audio();
        plain.preload = 'auto';
        this.plainAudio = plain;
      }
      const plain = this.plainAudio;
      const detachPlain = this.attachStreamListeners(plain, token);
      const onPlainError = () => {
        if (token !== this.streamPlayToken) return;
        this.handleStreamFailure(track, token);
      };
      plain.addEventListener('error', onPlainError);
      this.htmlAudio = plain;
      this.streamRouted = false;
      this.currentAudioUrl = url;
      plain.volume = this.muted ? 0 : this.volume;
      plain.muted = this.muted;
      plain.src = url;
      plain.load();
      this.safeSetCurrentTime(plain, startAtSec);
      this.streamCleanup = () => {
        detachPlain();
        plain.removeEventListener('error', onPlainError);
      };
      void plain.play().catch(() => {
        if (token !== this.streamPlayToken) return;
        this.handleStreamFailure(track, token);
      });
    };

    const onError = () => {
      if (token !== this.streamPlayToken) return;
      if (routed) fallbackToPlain();
      else this.handleStreamFailure(track, token);
    };

    audio.addEventListener('error', onError);
    this.streamCleanup = () => {
      detach();
      audio.removeEventListener('error', onError);
    };
    this.safeSetCurrentTime(audio, startAtSec);
    void audio.play().catch(() => {
      if (token !== this.streamPlayToken) return;
      if (routed) fallbackToPlain();
      else this.handleStreamFailure(track, token);
    });
  }

  private handleStreamFailure(track: MusicTrack, token: number) {
    if (token !== this.streamPlayToken) return;
    this.streamCleanup?.();
    this.streamCleanup = null;
    if (this.htmlAudio) {
      this.htmlAudio.pause();
      this.htmlAudio = null;
    }
    if (this.plainAudio) {
      this.plainAudio.pause();
      this.plainAudio.src = '';
      this.plainAudio = null;
    }
    this.streamRouted = false;
    this.currentAudioUrl = null;
    // Preserve previous behavior: if the stream cannot play at all, fall back
    // to the synth engine rather than leaving the room silent.
    this.startSynthLoop(track.synthProfile);
  }

  public seekHtmlAudio(sec: number) {
    if (this.htmlAudio && Number.isFinite(sec)) {
      this.htmlAudio.currentTime = Math.max(0, sec);
    }
  }

  public pause() {
    this.isPlaying = false;
    this.stopSynthLoop();
    if (this.htmlAudio) {
      this.htmlAudio.pause();
    }
  }

  public resume(track: MusicTrack, currentSec: number) {
    if (track.audioUrl && this.htmlAudio && this.currentAudioUrl === track.audioUrl) {
      this.isPlaying = true;
      this.safeSetCurrentTime(this.htmlAudio, currentSec);
      void this.htmlAudio.play().catch(() => {});
      return;
    }
    this.playTrack(track, currentSec);
  }

  public stopAll() {
    this.isPlaying = false;
    this.stopSynthLoop();
    this.streamPlayToken += 1;
    this.streamCleanup?.();
    this.streamCleanup = null;

    if (this.htmlAudio) {
      this.htmlAudio.pause();
      if (this.htmlAudio !== this.baseStreamAudio) {
        try {
          this.htmlAudio.src = '';
        } catch {
          // Ignore element reset errors.
        }
      }
      this.htmlAudio = null;
    }
    if (this.baseStreamAudio) {
      try {
        this.baseStreamAudio.src = '';
      } catch {
        // Ignore element reset errors.
      }
    }
    if (this.plainAudio) {
      this.plainAudio.pause();
      this.plainAudio.src = '';
      this.plainAudio = null;
    }
    this.streamRouted = false;
    this.currentAudioUrl = null;
  }

  private stopSynthLoop() {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
  }

  private startSynthLoop(profileKey: MusicTrack['synthProfile']) {
    const ctx = this.ensureContext();
    if (!ctx || !this.synthFilter) return;

    const cfg = SYNTH_PROFILES[profileKey] || SYNTH_PROFILES['midnight-lofi'];
    this.synthFilter.frequency.setTargetAtTime(cfg.filterCutoff, ctx.currentTime, 0.08);
    this.stopSynthLoop();

    const stepMs = Math.round((60 / cfg.bpm / 2) * 1000); // Eighth-note musical grid
    this.triggerStep(ctx, cfg);

    this.stepTimer = window.setInterval(() => {
      if (!this.isPlaying) return;
      this.triggerStep(ctx, cfg);
    }, stepMs);
  }

  private triggerStep(ctx: AudioContext, cfg: SynthPresetConfig) {
    if (!this.synthFilter) return;
    const now = ctx.currentTime;
    const step = this.stepIndex % 16;
    const chordIdx = Math.floor(step / 4) % cfg.chords.length;

    // 1. Warm Chord Pad on beat 1 of each bar
    if (step % 4 === 0) {
      const chord = cfg.chords[chordIdx];
      chord.forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = cfg.padWave;
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.08, now + 0.09);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
        osc.connect(gain);
        gain.connect(this.synthFilter!);
        osc.start(now);
        osc.stop(now + 1.55);
      });
    }

    // 2. Sub-Bass Pulse on beats 1 and 3
    if (step % 2 === 0) {
      const bassFreq = cfg.bass[chordIdx];
      const bassOsc = ctx.createOscillator();
      const bassGain = ctx.createGain();
      bassOsc.type = 'sine';
      bassOsc.frequency.setValueAtTime(bassFreq, now);
      bassGain.gain.setValueAtTime(0.0001, now);
      bassGain.gain.linearRampToValueAtTime(0.22, now + 0.02);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      bassOsc.connect(bassGain);
      bassGain.connect(this.synthFilter!);
      bassOsc.start(now);
      bassOsc.stop(now + 0.45);
    }

    // 3. Soft Melodic Arpeggio Pluck
    if (step % 2 === 1 || cfg.bpm >= 115) {
      const arpFreq = cfg.arp[step % cfg.arp.length];
      const arpOsc = ctx.createOscillator();
      const arpGain = ctx.createGain();
      arpOsc.type = cfg.leadWave;
      arpOsc.frequency.setValueAtTime(arpFreq, now);
      arpGain.gain.setValueAtTime(0.0001, now);
      arpGain.gain.linearRampToValueAtTime(0.075, now + 0.015);
      arpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      arpOsc.connect(arpGain);
      arpGain.connect(this.synthFilter!);
      arpOsc.start(now);
      arpOsc.stop(now + 0.3);
    }

    this.stepIndex += 1;
  }

  public getIsUsingHtmlAudio(): boolean {
    return Boolean(this.htmlAudio);
  }

  public getStepPhase(): number {
    return this.stepIndex;
  }
}

export const wryxMusicEngine = new WryxMusicEngine();
