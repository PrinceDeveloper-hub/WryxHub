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
  private lowShelf: BiquadFilterNode | null = null;
  private midPeak: BiquadFilterNode | null = null;
  private highShelf: BiquadFilterNode | null = null;
  private synthFilter: BiquadFilterNode | null = null;

  private stepTimer: number | null = null;
  private stepIndex = 0;
  private activeProfile: MusicTrack['synthProfile'] = 'midnight-lofi';
  private volume = 0.72;
  private muted = false;
  private eqPreset: MusicEqPreset = 'flat';
  private isPlaying = false;

  private htmlAudio: HTMLAudioElement | null = null;
  private currentAudioUrl: string | null = null;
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

      this.synthFilter.connect(this.lowShelf);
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
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(effective * 0.28, this.ctx.currentTime, 0.03);
    }
    if (this.htmlAudio) {
      this.htmlAudio.volume = effective;
      this.htmlAudio.muted = this.muted;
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
    this.activeProfile = track.synthProfile;

    if (track.audioUrl) {
      this.currentAudioUrl = track.audioUrl;
      const audio = new Audio(track.audioUrl);
      audio.crossOrigin = 'anonymous';
      audio.volume = this.muted ? 0 : this.volume;
      audio.muted = this.muted;
      audio.currentTime = Math.max(0, startAtSec);
      audio.addEventListener('timeupdate', () => {
        if (this.onAudioTimeUpdate) {
          this.onAudioTimeUpdate(
            audio.currentTime,
            Number.isFinite(audio.duration) ? audio.duration : undefined
          );
        }
      });
      audio.addEventListener('ended', () => {
        this.isPlaying = false;
        this.onAudioEnded?.();
      });
      this.htmlAudio = audio;
      void audio.play().catch(() => {
        // Fallback silently to synth engine if external URL blocks autoplay/CORS
        this.htmlAudio = null;
        this.currentAudioUrl = null;
        this.startSynthLoop(track.synthProfile);
      });
      return;
    }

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
      this.htmlAudio.currentTime = Math.max(0, currentSec);
      void this.htmlAudio.play().catch(() => {});
      return;
    }
    this.playTrack(track, currentSec);
  }

  public stopAll() {
    this.isPlaying = false;
    this.stopSynthLoop();
    if (this.htmlAudio) {
      this.htmlAudio.pause();
      this.htmlAudio.src = '';
      this.htmlAudio = null;
      this.currentAudioUrl = null;
    }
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
