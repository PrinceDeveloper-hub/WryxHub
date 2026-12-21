import { useEffect, useRef, useState } from 'react';
import { getSharedCallAudioContext } from '@/utils/callMedia';

/**
 * Lightweight "who is talking" detection for party UI (overlay rings, member
 * list, active-speaker highlight). Presentation only: it taps each stream with
 * a Web Audio AnalyserNode and never touches the media pipeline or playback.
 *
 * A peer counts as speaking while its RMS stays above the threshold, with a
 * short hangover so brief pauses between words do not flicker the indicator.
 */

export interface SpeakingSource {
  id: string;
  stream: MediaStream | null;
}

const SPEAKING_THRESHOLD = 0.018;
const SPEAKING_HANGOVER_MS = 600;
const SAMPLE_INTERVAL_MS = 120;

interface Tap {
  analyser: AnalyserNode;
  source: MediaStreamAudioSourceNode;
  buffer: Float32Array<ArrayBuffer>;
  lastSpokenAt: number;
}

function hasLiveAudioTrack(stream: MediaStream | null): boolean {
  return Boolean(
    stream?.getAudioTracks().some((track) => track.readyState === 'live')
  );
}

export function usePeerSpeaking(
  sources: SpeakingSource[],
  enabled = true
): ReadonlySet<string> {
  const [speaking, setSpeaking] = useState<ReadonlySet<string>>(new Set());
  const tapsRef = useRef<Map<string, Tap>>(new Map());
  // Key the effect on a roster signature (ids + stream ids), not the array
  // identity, so unrelated renders never rebuild analysers or restart the timer.
  const signature = sources
    .map((entry) => `${entry.id}:${entry.stream?.id ?? ''}`)
    .join('|');
  const sourcesRef = useRef(sources);
  sourcesRef.current = sources;

  useEffect(() => {
    if (!enabled) {
      setSpeaking((prev) => (prev.size === 0 ? prev : new Set()));
      return;
    }
    const context = getSharedCallAudioContext();
    if (!context) return;
    // AnalyserNode output is silent while the context is suspended; nudge it
    // back to life (user gestures also resume it via the call audio unlock).
    if (context.state === 'suspended') void context.resume().catch(() => {});

    const taps = tapsRef.current;
    const wanted = new Set<string>();
    for (const { id, stream } of sourcesRef.current) {
      wanted.add(id);
      if (!hasLiveAudioTrack(stream) || !stream) continue;
      const existing = taps.get(id);
      if (existing && existing.source.mediaStream === stream) continue;
      // Stream changed (re-negotiation): rebuild just this tap.
      if (existing) {
        try {
          existing.source.disconnect();
        } catch {
          // Already detached.
        }
      }
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.2;
      source.connect(analyser);
      taps.set(id, {
        analyser,
        source,
        buffer: new Float32Array(analyser.fftSize),
        lastSpokenAt: 0,
      });
    }
    // Drop taps for peers that left the roster.
    for (const [id, tap] of taps) {
      if (wanted.has(id)) continue;
      try {
        tap.source.disconnect();
      } catch {
        // Already detached.
      }
      taps.delete(id);
    }

    const sample = () => {
      const now = Date.now();
      const next = new Set<string>();
      for (const [id, tap] of taps) {
        tap.analyser.getFloatTimeDomainData(tap.buffer);
        let sum = 0;
        for (let index = 0; index < tap.buffer.length; index += 1) {
          const value = tap.buffer[index];
          sum += value * value;
        }
        const rms = Math.sqrt(sum / tap.buffer.length);
        if (rms >= SPEAKING_THRESHOLD) tap.lastSpokenAt = now;
        if (now - tap.lastSpokenAt < SPEAKING_HANGOVER_MS) next.add(id);
      }
      setSpeaking((prev) => {
        if (prev.size === next.size && [...next].every((id) => prev.has(id))) {
          return prev;
        }
        return next;
      });
    };

    const timer = window.setInterval(sample, SAMPLE_INTERVAL_MS);
    sample();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (context.state === 'suspended') void context.resume().catch(() => {});
        sample();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, signature]);

  return speaking;
}