import assert from 'node:assert/strict';
import test from 'node:test';
import { BIRTHDAY_TRACKS } from '../src/config/tracks.js';
import { SoundEngine } from '../src/audio/SoundEngine.js';
import { PhotoFireworks, sampleFireworkImage } from '../src/scene/PhotoFireworks.js';
import { BlessingFinale } from '../src/ui/BlessingFinale.js';

function createAudioParam(initial = 0, logList = null) {
  const param = {
    value: initial,
    setValueAtTime(val, at) {
      param.value = val;
      logList?.push(['set', val, at]);
    },
    linearRampToValueAtTime(val, at) {
      param.value = val;
      logList?.push(['linear', val, at]);
    },
    exponentialRampToValueAtTime(val, at) {
      param.value = val;
      logList?.push(['exp', val, at]);
    },
    cancelScheduledValues() {},
  };
  return param;
}

function createFakeAudioContextClass(log) {
  return class FakeAudioContext {
    constructor() {
      this.state = 'suspended';
      this.currentTime = 1.0;
      this.sampleRate = 44100;
      this.destination = { kind: 'destination' };
      log.instances.push(this);
    }
    createGain() {
      return { gain: createAudioParam(1), connect() {} };
    }
    createOscillator() {
      const freqLog = [];
      const osc = {
        type: 'sine',
        frequency: createAudioParam(440, freqLog),
        connect() {},
        start() {
          log.oscillators.push({ type: osc.type, freqLog });
        },
        stop() {
          if (arguments.length === 0) log.forcedStops = (log.forcedStops || 0) + 1;
        },
      };
      return osc;
    }
    createBiquadFilter() {
      const filter = {
        type: 'lowpass',
        frequency: createAudioParam(1000),
        Q: createAudioParam(1),
        connect() {},
      };
      log.filters.push(filter);
      return filter;
    }
    createBufferSource() {
      const source = {
        buffer: null,
        playbackRate: { value: 1 },
        connect() {},
        start(when = 0) {
          log.buffersStarted++;
          log.bufferStarts?.push({ buffer: source.buffer, when, rate: source.playbackRate.value });
        },
        stop() {
          if (arguments.length === 0) log.forcedStops = (log.forcedStops || 0) + 1;
        },
      };
      return source;
    }
    createStereoPanner() {
      const panner = { pan: createAudioParam(0), connect() {} };
      log.panners?.push(panner);
      return panner;
    }
    createDynamicsCompressor() {
      return {
        threshold: createAudioParam(-10),
        knee: createAudioParam(16),
        ratio: createAudioParam(4),
        attack: createAudioParam(0.003),
        release: createAudioParam(0.18),
        connect() {},
      };
    }
    createBuffer(channels, length) {
      return { getChannelData: () => new Float32Array(length), numberOfChannels: channels, length };
    }
    async resume() {
      this.state = 'running';
      log.resumes++;
    }
    async suspend() {
      this.state = 'suspended';
      log.suspends++;
    }
    async close() {
      this.state = 'closed';
    }
  };
}

test('BIRTHDAY_TRACKS defines 3 switchable birthday tracks with aligned 8-step bars', () => {
  assert.equal(BIRTHDAY_TRACKS.length, 3);
  assert.deepEqual(
    BIRTHDAY_TRACKS.map((t) => [t.tempoMs, t.sleighBell]),
    [
      [260, false],
      [340, false],
      [235, true],
    ]
  );
  assert.match(BIRTHDAY_TRACKS[0].name, /Happy Birthday Music Box/);
  assert.match(BIRTHDAY_TRACKS[1].name, /Happy Birthday Starlight/);
  assert.match(BIRTHDAY_TRACKS[2].name, /Birthday Celebration Swing/);

  for (const track of BIRTHDAY_TRACKS) {
    assert.equal(track.melody.length % 8, 0);
    const bars = track.melody.length / 8;
    assert.equal(track.chords.length, bars);
    assert.equal(track.bass.length, bars);
  }
});

test('SoundEngine schedules Happy Birthday melody, warm pad + bass, shaker on swing track, and switches tracks', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const log = { instances: [], oscillators: [], filters: [], buffersStarted: 0, resumes: 0, suspends: 0 };
  globalThis.AudioContext = createFakeAudioContextClass(log);
  t.after(() => {
    delete globalThis.AudioContext;
  });

  const engine = new SoundEngine();
  t.after(() => engine.dispose());

  const unlocked = await engine.unlock();
  assert.equal(unlocked, true);
  assert.equal(engine.isPlaying, true);
  assert.equal(engine.currentTrack.tempoMs, 260);

  // Step 0 of Happy Birthday Music Box: melody note G4 (2 osc) + warm pad (3 triangle osc) + bass (2 osc) = 7 osc
  assert.equal(log.oscillators.length, 7);
  assert.equal(log.buffersStarted, 0);

  // Advance to step 1 (second G4 note -> +2 osc)
  t.mock.timers.tick(260);
  assert.equal(log.oscillators.length, 9);

  // Switch to Happy Birthday Starlight (340ms, sleighBell: false)
  const track2 = await engine.nextTrack();
  assert.equal(track2.tempoMs, 340);
  assert.equal(track2.sleighBell, false);
  const bufBeforeTrack2 = log.buffersStarted;
  t.mock.timers.tick(680);
  assert.equal(log.buffersStarted, bufBeforeTrack2);

  // Switch to Birthday Celebration Swing (235ms, sleighBell: true)
  const track3 = await engine.nextTrack();
  assert.equal(track3.tempoMs, 235);
  assert.equal(track3.sleighBell, true);
  assert.equal(log.buffersStarted, bufBeforeTrack2 + 1);
  assert.ok(log.filters.some((f) => f.type === 'highpass' && f.frequency.value === 5800));
});

test('SoundEngine defaults to enabled and unified toggle controls both music and all 5 SFX', async (t) => {
  const log = { instances: [], oscillators: [], filters: [], buffersStarted: 0, resumes: 0, suspends: 0 };
  globalThis.AudioContext = createFakeAudioContextClass(log);
  t.after(() => {
    delete globalThis.AudioContext;
  });

  const engine = new SoundEngine();
  t.after(() => engine.dispose());
  assert.equal(engine.enabled, true);

  await engine.unlock();
  assert.equal(engine.isPlaying, true);

  const countBeforeFirework = log.oscillators.length;
  engine.playSfx('firework');
  const fireworkOscs = log.oscillators.slice(countBeforeFirework);
  assert.equal(fireworkOscs.length, 7);
  assert.equal(fireworkOscs[0].type, 'sine');
  assert.equal(fireworkOscs[0].freqLog[0][1], 210);
  assert.equal(fireworkOscs[0].freqLog[1][1], 48);

  const countBeforeFlip = log.oscillators.length;
  engine.playSfx('flip');
  assert.equal(log.oscillators.length - countBeforeFlip, 4);

  const countBeforeExplode = log.oscillators.length;
  engine.playSfx('explode');
  assert.equal(log.oscillators.length - countBeforeExplode, 10);

  const countBeforeGather = log.oscillators.length;
  engine.playSfx('gather');
  assert.equal(log.oscillators.length - countBeforeGather, 8);

  const countBeforeTheme = log.oscillators.length;
  engine.playSfx('theme');
  assert.equal(log.oscillators.length - countBeforeTheme, 8);

  const countBeforeGrow = log.oscillators.length;
  const musicGainBeforeGrow = engine.musicGain.gain.value;
  assert.equal(engine.playTreeGrow(0), true);
  assert.ok(log.oscillators.length > countBeforeGrow + 10);
  assert.ok(engine.musicGain.gain.value >= musicGainBeforeGrow, 'playTreeGrow should not duck Happy Birthday melody');

  // Unified toggle off mutes BOTH background music and all SFX
  const afterMute = await engine.toggle();
  assert.equal(afterMute, false);
  assert.equal(engine.enabled, false);
  assert.equal(engine.isPlaying, false);

  const countMuted = log.oscillators.length;
  for (const type of ['flip', 'explode', 'gather', 'theme', 'firework']) {
    engine.playSfx(type);
  }
  engine.playCountdownTick(3);
  engine.playSpark();
  assert.equal(log.oscillators.length, countMuted);

  // Unified toggle back on re-enables music and SFX
  const afterUnmute = await engine.toggle();
  assert.equal(afterUnmute, true);
  assert.equal(engine.enabled, true);
  assert.equal(engine.isPlaying, true);
  const countBeforeResumeFlip = log.oscillators.length;
  engine.playSfx('flip');
  assert.equal(log.oscillators.length - countBeforeResumeFlip, 4);

  // Page visibility suspend/resume
  await engine.setPageHidden(true);
  assert.equal(engine.isPlaying, false);
  assert.equal(log.suspends, 1);
  await engine.setPageHidden(false);
  assert.equal(engine.isPlaying, true);
});

test('SoundEngine no-ops gracefully when AudioContext is unavailable', async () => {
  const prevCtx = globalThis.AudioContext;
  const prevWebkit = globalThis.webkitAudioContext;
  delete globalThis.AudioContext;
  delete globalThis.webkitAudioContext;
  try {
    const engine = new SoundEngine();
    assert.equal(await engine.unlock(), false);
    engine.playSfx('firework');
    engine.playCountdownTick(3);
    engine.playSpark();
    assert.equal(await engine.toggle(), false);
    engine.dispose();
  } finally {
    if (prevCtx) globalThis.AudioContext = prevCtx;
    if (prevWebkit) globalThis.webkitAudioContext = prevWebkit;
  }
});

test('PhotoFireworks emits launch once and burst once per photo with stereo pan', async (t) => {
  const frame = sampleFireworkImage(new Uint8ClampedArray([200, 150, 100, 255]), 1, 1);
  const events = [];
  const show = new PhotoFireworks(
    () => {},
    async () => frame,
    (done) => done(),
    (type, detail) => events.push({ type, ...detail })
  );
  t.after(() => show.dispose());

  show.start(['a']);
  await new Promise((r) => setImmediate(r));

  show.update(0.2, true, 1280, 720);
  show.update(0.2, true, 1280, 720);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'launch');

  show.update(0.4, true, 1280, 720);
  show.update(0.4, true, 1280, 720);
  assert.equal(events.length, 2);
  assert.equal(events[1].type, 'burst');
});

test('BlessingFinale emits launch, burst, and chime sound events in sync with fireworks', (t) => {
  t.mock.method(Math, 'random', () => 0.5);
  const noop = () => {};
  let frame;
  globalThis.requestAnimationFrame = (render) => { frame = render; return 1; };
  globalThis.cancelAnimationFrame = () => { frame = null; };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });

  const ctx = {
    createRadialGradient: () => ({ addColorStop: noop }),
    measureText: () => ({ width: 30 }),
    getImageData: () => ({ data: [] }),
    setTransform: noop, clearRect: noop, fillRect: noop, fillText: noop, strokeText: noop,
    beginPath: noop, moveTo: noop, lineTo: noop, stroke: noop, drawImage: noop,
  };
  const canvas = { getContext: () => ctx, setAttribute: noop };
  globalThis.window = { innerWidth: 1280, innerHeight: 720, matchMedia: () => ({ matches: false }) };
  globalThis.document = { createElement: () => canvas };

  const events = [];
  const finale = new BlessingFinale(
    canvas,
    () => ({ accent: '#ffd082', textColor: '#fff7e2' }),
    (type, detail) => events.push({ type, ...(detail || {}) })
  );
  finale.play({ fireworkText: '生日快乐' }, noop);

  for (let now = 0; frame && now <= 8000; now += 50) frame(now);

  assert.equal(events.filter((e) => e.type === 'launch').length, 7);
  assert.equal(events.filter((e) => e.type === 'burst').length, 7);
  assert.equal(events.filter((e) => e.type === 'chime').length, 1);
});

test('SoundEngine preloads real firework MP3 samples and plays stereo lift, burst, and delayed crackle', async (t) => {
  const fetched = [];
  const log = {
    instances: [],
    oscillators: [],
    filters: [],
    buffersStarted: 0,
    bufferStarts: [],
    panners: [],
    resumes: 0,
    suspends: 0,
  };
  const FakeAudio = createFakeAudioContextClass(log);
  FakeAudio.prototype.decodeAudioData = async function decode(arrayBuffer) {
    return { decodedFrom: new TextDecoder().decode(arrayBuffer) };
  };
  globalThis.AudioContext = FakeAudio;
  globalThis.fetch = async (url) => {
    fetched.push(url);
    return {
      ok: true,
      async arrayBuffer() {
        return new TextEncoder().encode(url).buffer;
      },
    };
  };
  t.after(() => {
    delete globalThis.AudioContext;
    delete globalThis.fetch;
  });

  const engine = new SoundEngine();
  t.after(() => engine.dispose());

  await engine.unlock();
  await engine.preloadFireworkSamples();

  assert.equal(fetched.length, 9);
  assert.equal(engine.samples.lift.length, 3);
  assert.equal(engine.samples.burst.length, 2);
  assert.equal(engine.samples.burstSmall.length, 2);
  assert.equal(engine.samples.crackle.length, 1);
  assert.equal(engine.samples.crackleSmall.length, 1);

  const oscBefore = log.oscillators.length;
  const bufBefore = log.bufferStarts.length;

  assert.equal(engine.playFireworkEvent('launch', { pan: -0.5, big: true }) ?? true, true);
  assert.equal(log.oscillators.length, oscBefore);
  assert.equal(log.bufferStarts.length, bufBefore + 1);
  assert.match(log.bufferStarts.at(-1).buffer.decodedFrom, /lift[123]\.mp3$/);
  assert.equal(log.panners.at(-1).pan.value, -0.5);

  engine.playFireworkEvent('burst', { pan: 0.6, big: true });
  assert.equal(log.oscillators.length, oscBefore); // real samples skip synth fallback oscillator
  assert.equal(log.bufferStarts.length, bufBefore + 3); // burst + delayed crackle
  assert.match(log.bufferStarts.at(-2).buffer.decodedFrom, /burst[12]\.mp3$/);
  assert.match(log.bufferStarts.at(-1).buffer.decodedFrom, /crackle1\.mp3$/);
  assert.ok(log.bufferStarts.at(-1).when > log.bufferStarts.at(-2).when);
});

test('SoundEngine recovers from a hung pre-gesture resume() and starts on first user gesture', async (t) => {
  const log = { instances: [], oscillators: [], filters: [], buffersStarted: 0, resumes: 0, suspends: 0 };
  let resumeCalls = 0;
  const BaseCtx = createFakeAudioContextClass(log);
  class BlockedThenRunningCtx extends BaseCtx {
    resume() {
      resumeCalls++;
      if (resumeCalls === 1) {
        // Simulates Chrome/Safari pre-gesture resume() returning a promise that never settles
        return new Promise(() => {});
      }
      return super.resume();
    }
  }
  globalThis.AudioContext = BlockedThenRunningCtx;
  t.after(() => {
    delete globalThis.AudioContext;
  });

  const engine = new SoundEngine();
  t.after(() => engine.dispose());
  assert.equal(engine.enabled, true);

  // Pre-gesture unlock times out cleanly without deadlocking future unlocks
  const preGesture = await engine.unlock();
  assert.equal(preGesture, false);
  assert.equal(resumeCalls, 1);
  assert.equal(engine.isPlaying, false);

  // First user-gesture unlock calls ctx.resume() again and starts BGM
  const gestureUnlock = await engine.unlock();
  assert.equal(resumeCalls, 2);
  assert.equal(gestureUnlock, true);
  assert.equal(engine.isPlaying, true);
});

test('SoundEngine handles iOS interrupted state, audioSession playback, silent Audio kick, and MP3 retry', async (t) => {
  const log = { instances: [], oscillators: [], filters: [], buffersStarted: 0, resumes: 0, suspends: 0 };
  const BaseCtx = createFakeAudioContextClass(log);
  class InterruptedIosCtx extends BaseCtx {
    constructor() {
      super();
      this.state = 'interrupted';
    }
  }
  const playedAudio = [];
  const audioSession = { type: 'auto' };
  const prevNav = globalThis.navigator;
  const prevAudio = globalThis.Audio;

  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15',
      maxTouchPoints: 5,
      audioSession,
    },
  });
  globalThis.Audio = class MockHtmlAudio {
    constructor(src) {
      this.src = src;
      this.playsInline = false;
      this.volume = 1;
    }
    setAttribute() {}
    async play() {
      playedAudio.push(this);
    }
    pause() {}
  };
  globalThis.AudioContext = InterruptedIosCtx;

  let fetchAttempt = 0;
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => ({
    ok: fetchAttempt > 0,
    async arrayBuffer() {
      return new TextEncoder().encode(url).buffer;
    },
  });
  InterruptedIosCtx.prototype.decodeAudioData = async function decode(arrayBuffer) {
    return { decodedFrom: new TextDecoder().decode(arrayBuffer) };
  };

  t.after(() => {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNav });
    if (prevAudio) globalThis.Audio = prevAudio;
    else delete globalThis.Audio;
    if (prevFetch) globalThis.fetch = prevFetch;
    else delete globalThis.fetch;
    delete globalThis.AudioContext;
  });

  const engine = new SoundEngine();
  t.after(() => engine.dispose());

  // Gesture unlock on iPhone activates playback session, plays silent WAV, kicks Web Audio, and resumes 'interrupted'
  const ok = await engine.unlock({ fromGesture: true });
  assert.equal(ok, true);
  assert.equal(audioSession.type, 'playback');
  assert.equal(playedAudio.length, 1);
  assert.equal(playedAudio[0].playsInline, true);
  assert.equal(log.buffersStarted, 1); // 1-sample Web Audio gesture kick

  // First preload attempt fails -> resets _samplesPromise so retry succeeds
  await engine.preloadFireworkSamples();
  assert.equal(engine.samples.lift.length, 0);
  assert.equal(engine._samplesPromise, null);

  fetchAttempt = 1;
  await engine.preloadFireworkSamples();
  assert.equal(engine.samples.lift.length, 3);
});
