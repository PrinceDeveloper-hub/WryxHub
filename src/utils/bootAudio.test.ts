import test from 'node:test';
import assert from 'node:assert/strict';
import { startBootAudio, stopBootAudio } from '../devzone/wryxos/system/bootAudio';

class FakeAudio {
  static last: FakeAudio | null = null;

  src: string;
  preload = '';
  volume = 1;
  loop = false;
  paused = true;
  currentTime = 0;
  playCalls = 0;
  rejectNext = false;

  constructor(src: string) {
    this.src = src;
    FakeAudio.last = this;
  }

  play(): Promise<void> {
    this.playCalls += 1;
    if (this.rejectNext) {
      this.rejectNext = false;
      this.paused = true;
      return Promise.reject(new Error('autoplay blocked'));
    }
    this.paused = false;
    return Promise.resolve();
  }

  pause() {
    this.paused = true;
  }
}

const intervals = new Map<number, () => void>();
const listeners = new Map<string, Set<() => void>>();
let nextIntervalId = 1;

const fakeWindow = {
  setInterval(callback: () => void) {
    const id = nextIntervalId++;
    intervals.set(id, callback);
    return id;
  },
  clearInterval(id: number) {
    intervals.delete(id);
  },
  addEventListener(event: string, handler: () => void) {
    let handlers = listeners.get(event);
    if (!handlers) {
      handlers = new Set();
      listeners.set(event, handlers);
    }
    handlers.add(handler);
  },
  removeEventListener(event: string, handler: () => void) {
    listeners.get(event)?.delete(handler);
  },
};

const globals = globalThis as unknown as { window: unknown; Audio: unknown };
globals.window = fakeWindow;
globals.Audio = FakeAudio;

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

test('boot BGM plays the public asset once while the boot animation runs', () => {
  startBootAudio();
  const audio = FakeAudio.last;
  assert.ok(audio);
  assert.equal(audio.src, '/WryxOS_Signature_Professional_Boot_BGM.wav');
  assert.equal(audio.loop, false);
  assert.equal(audio.paused, false);
});

test('StrictMode setup -> cleanup -> setup leaves the boot BGM playing', () => {
  // The first setup is already playing from the previous test.
  const audio = FakeAudio.last;
  assert.ok(audio);
  assert.equal(audio.paused, false);

  // StrictMode simulated unmount starts a fade-out.
  stopBootAudio();
  assert.equal(intervals.size, 1);

  // The second setup must clear the fade and restart playback instead of
  // leaving the element paused for the whole cinematic.
  startBootAudio();
  assert.equal(intervals.size, 0);
  assert.equal(audio.paused, false);
  assert.equal(audio.volume, 0.55);
  assert.equal(audio.currentTime, 0);
});

test('stopping fades out once and then pauses at reset volume', () => {
  startBootAudio();
  const audio = FakeAudio.last;
  assert.ok(audio);

  const realNow = Date.now;
  const startedAt = 1_000_000;
  Date.now = () => startedAt;
  try {
    stopBootAudio(100);
    assert.equal(intervals.size, 1);
    const [id, fade] = [...intervals.entries()][0];

    // A repeated stop while fading (e.g. unmount after hand-off) must not
    // restart or snap the fade.
    stopBootAudio(100);
    assert.equal(intervals.size, 1);
    assert.ok(intervals.has(id));

    Date.now = () => startedAt + 200;
    fade();
    assert.equal(intervals.size, 0);
    assert.equal(audio.paused, true);
    assert.equal(audio.currentTime, 0);
    assert.equal(audio.volume, 0.55);
  } finally {
    Date.now = realNow;
  }
});

test('blocked autoplay retries on the first user gesture', async () => {
  stopBootAudio(0);
  const audio = FakeAudio.last;
  assert.ok(audio);

  audio.rejectNext = true;
  startBootAudio();
  await settle();
  assert.equal(listeners.get('pointerdown')?.size ?? 0, 1);
  assert.equal(listeners.get('keydown')?.size ?? 0, 1);

  const handler = [...(listeners.get('keydown') ?? [])][0];
  assert.ok(handler);
  handler();
  await settle();

  assert.equal(audio.paused, false);
  assert.equal(listeners.get('pointerdown')?.size ?? 0, 0);
  assert.equal(listeners.get('keydown')?.size ?? 0, 0);
  assert.equal(listeners.get('touchstart')?.size ?? 0, 0);
});
