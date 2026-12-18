/**
 * WryxOS boot signature audio.
 *
 * Plays `public/WryxOS_Signature_Professional_Boot_BGM.wav` once when the boot
 * animation starts, then stops on hand-off, abort, failure or unmount. The file
 * is a 10-second phrase that fades itself out, so it is never looped.
 *
 * Browsers block audio without a user gesture. Entering the Dev Zone is
 * normally a click, so playback succeeds; when it is blocked (deep link,
 * reload), the next pointer/key press retries while the boot is still running.
 */

const BOOT_BGM_SRC = '/WryxOS_Signature_Professional_Boot_BGM.wav';
const BOOT_BGM_VOLUME = 0.55;
const STOP_FADE_MS = 320;
const GESTURE_EVENTS = ['pointerdown', 'keydown', 'touchstart'] as const;

let audio: HTMLAudioElement | null = null;
let fadeTimer: number | null = null;
let gestureBound = false;
let wantPlayback = false;

function getAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!audio) {
    audio = new Audio(BOOT_BGM_SRC);
    audio.preload = 'auto';
    audio.volume = BOOT_BGM_VOLUME;
    audio.loop = false;
  }
  return audio;
}

function clearFade() {
  if (fadeTimer !== null) {
    window.clearInterval(fadeTimer);
    fadeTimer = null;
  }
}

function unbindGestureRetry() {
  if (!gestureBound) return;
  gestureBound = false;
  for (const event of GESTURE_EVENTS) window.removeEventListener(event, onGesture);
}

function attemptPlayback() {
  const element = getAudio();
  if (!element || !wantPlayback) return;
  void element
    .play()
    .then(() => {
      unbindGestureRetry();
    })
    .catch(() => {
      // Autoplay blocked: wait for the first user gesture, then retry once.
      if (!wantPlayback || gestureBound || typeof window === 'undefined') return;
      gestureBound = true;
      for (const event of GESTURE_EVENTS) {
        window.addEventListener(event, onGesture, { passive: true });
      }
    });
}

function onGesture() {
  unbindGestureRetry();
  attemptPlayback();
}

/** Restart the boot soundtrack from the top for a new boot attempt. */
export function startBootAudio() {
  const element = getAudio();
  if (!element) return;
  clearFade();
  wantPlayback = true;
  element.volume = BOOT_BGM_VOLUME;
  try {
    element.currentTime = 0;
  } catch {
    // Not seekable until metadata loads; play() starts from 0 anyway.
  }
  attemptPlayback();
}

/**
 * Stop the boot audio, optionally fading out over `fadeMs` (0 = immediate).
 * Safe to call when nothing is playing.
 */
export function stopBootAudio(fadeMs = STOP_FADE_MS) {
  wantPlayback = false;
  unbindGestureRetry();
  const element = audio;
  if (!element) return;
  // Already fading out: let the in-flight fade finish (a later unmount or
  // phase cleanup must not restart or snap the fade).
  if (fadeTimer !== null) return;
  clearFade();

  const reset = () => {
    element.pause();
    try {
      element.currentTime = 0;
    } catch {
      // Ignore unseekable elements.
    }
    element.volume = BOOT_BGM_VOLUME;
  };

  if (fadeMs <= 0 || element.paused) {
    reset();
    return;
  }

  const startedAt = Date.now();
  fadeTimer = window.setInterval(() => {
    const progress = Math.min(1, (Date.now() - startedAt) / fadeMs);
    element.volume = Math.max(0, BOOT_BGM_VOLUME * (1 - progress));
    if (progress >= 1) {
      clearFade();
      reset();
    }
  }, 30);
}
