export type WeatherMode = 'clear' | 'rain' | 'fog';

export interface Soundscape {
  setEnabled: (enabled: boolean) => void;
  isEnabled: () => boolean;
  setMusicEnabled: (enabled: boolean) => void;
  isMusicEnabled: () => boolean;
  setWeatherMode: (mode: WeatherMode) => void;
  update: (speed: number, isBike: boolean, nearOceanFactor: number) => void;
  playStep: (isBike: boolean, speed: number) => void;
  playThreadPluck: (intensity?: number) => void;
  playBrassClick: (pitchOffset?: number) => void;
  playLoomCompile: () => void;
  playBikeLanding: (impact: number) => void;
  playClapperSnap: () => void;
  playDiscoveryChime: () => void;
  playGateChime: (gateIndex: number) => void;
  playSegmentFinish: (isRecord: boolean) => void;
  playStitchChord: () => void;
  playBurstTick: (towerIndex: number) => void;
  playShutterClick: () => void;
  playMiniGameWin: () => void;
  playSpoolCollect: (collectedIndex: number) => void;
  playJump: (isBike: boolean) => void;
  playMapSwoosh: (entering: boolean) => void;
}

// Dsus2 Nordic acoustic chord palette (Hz)
const THREAD_NOTES = [73.42, 110.0, 146.83, 164.81, 220.0, 293.66];
// Ascending Dsus2 pentatonic notes for Time Trial gates (Hz)
const GATE_NOTES = [293.66, 329.63, 440.0, 587.33, 659.25, 880.0];
// Dsus2 pentatonic brushed-brass / marimba notes for The Loom's 5 towers (Hz)
const BURST_NOTES = [293.66, 329.63, 440.0, 587.33, 659.25];
// Ascending Dsus2 notes for Red Wool Spools 1 -> 5 (Hz)
const SPOOL_NOTES = [293.66, 329.63, 440.0, 587.33, 659.25];
// Generative Nordic felt-piano / ambient Rhodes chord cycle: Dsus2 -> Bm7 -> Gmaj9 -> Asus4
const AMBIENT_CHORDS: readonly (readonly number[])[] = [
  [146.83, 220.0, 293.66, 329.63, 440.0], // Dsus2
  [123.47, 185.0, 220.0, 293.66, 369.99], // Bm7
  [98.0, 196.0, 246.94, 293.66, 369.99, 440.0], // Gmaj9
  [110.0, 164.81, 220.0, 293.66, 329.63] // Asus4
];
// Whisper-soft upper felt-piano ornaments in D major / Dsus2
const AMBIENT_ORNAMENTS = [587.33, 659.25, 739.99, 880.0];
const AMBIENT_CYCLE_MS = 4400;

export function createSoundscape(): Soundscape {
  let ctx: AudioContext | null = null;
  let enabled = false;
  let musicEnabled = false;
  let initialized = false;

  let masterGain: GainNode | null = null;
  let surfGain: GainNode | null = null;
  let surfFilter: BiquadFilterNode | null = null;
  let windGain: GainNode | null = null;
  let windFilter: BiquadFilterNode | null = null;

  // Weather ambience buses (coastal rain patter bed + Nordic sea-fog hush & distant foghorn)
  let weatherMode: WeatherMode = 'clear';
  let rainGain: GainNode | null = null;
  let fogGain: GainNode | null = null;
  let rainDropTimer: number | null = null;
  let fogHornTimer: number | null = null;

  // Generative Nordic felt-piano / ambient Rhodes bus
  let musicGain: GainNode | null = null;
  let musicSend: GainNode | null = null;
  let musicTimer: number | null = null;
  let musicKickTimer: number | null = null;
  let chordIndex = 0;

  // Aero carbon disc wheel hum (S-Works Shiv)
  let bikeGain: GainNode | null = null;
  let bikeOsc1: OscillatorNode | null = null;
  let bikeOsc2: OscillatorNode | null = null;
  let bikeFilter: BiquadFilterNode | null = null;

  // Shared noise buffers for granular steps, clicks, rain & swooshes
  let shortNoiseBuffer: AudioBuffer | null = null;
  let pinkNoiseBuffer: AudioBuffer | null = null;
  let pluckIndex = 0;

  function createNoiseBuffer(audioCtx: AudioContext, seconds: number, color: 'white' | 'pink' | 'brown'): AudioBuffer {
    const length = Math.floor(audioCtx.sampleRate * seconds);
    const buffer = audioCtx.createBuffer(2, length, audioCtx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      if (color === 'white') {
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      } else if (color === 'pink') {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.085;
          b6 = white * 0.115926;
        }
      } else {
        let lastOut = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.024 * white) / 1.024;
          data[i] = lastOut * 2.8;
        }
      }

      const fadeSamples = Math.min(2048, Math.floor(length * 0.05));
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        data[i] *= t;
        data[length - 1 - i] *= t;
      }
    }
    return buffer;
  }

  function ensureGraph(): boolean {
    if (initialized && ctx) return true;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.0001;
      masterGain.connect(ctx.destination);

      shortNoiseBuffer = createNoiseBuffer(ctx, 1.0, 'white');
      pinkNoiseBuffer = createNoiseBuffer(ctx, 5.5, 'pink');

      // 1. North Sea ocean surf (brown noise + slow 0.11 Hz wave swell LFO)
      const surfSource = ctx.createBufferSource();
      surfSource.buffer = createNoiseBuffer(ctx, 6.0, 'brown');
      surfSource.loop = true;

      surfFilter = ctx.createBiquadFilter();
      surfFilter.type = 'lowpass';
      surfFilter.frequency.value = 260;
      surfFilter.Q.value = 0.65;

      const surfSwellGain = ctx.createGain();
      surfSwellGain.gain.value = 0.72;

      surfGain = ctx.createGain();
      surfGain.gain.value = 0.24;

      const waveLfo = ctx.createOscillator();
      waveLfo.type = 'sine';
      waveLfo.frequency.value = 0.11;

      const waveFilterDepth = ctx.createGain();
      waveFilterDepth.gain.value = 145;
      waveLfo.connect(waveFilterDepth);
      waveFilterDepth.connect(surfFilter.frequency);

      const waveAmpDepth = ctx.createGain();
      waveAmpDepth.gain.value = 0.24;
      waveLfo.connect(waveAmpDepth);
      waveAmpDepth.connect(surfSwellGain.gain);

      surfSource.connect(surfFilter);
      surfFilter.connect(surfSwellGain);
      surfSwellGain.connect(surfGain);
      surfGain.connect(masterGain);

      surfSource.start();
      waveLfo.start();

      // 2. Coastal dune wind (airy bandpass pink noise with slow drift)
      const windSource = ctx.createBufferSource();
      windSource.buffer = pinkNoiseBuffer;
      windSource.loop = true;

      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 560;
      windFilter.Q.value = 1.6;

      windGain = ctx.createGain();
      windGain.gain.value = 0.085;

      const windLfo = ctx.createOscillator();
      windLfo.type = 'sine';
      windLfo.frequency.value = 0.07;

      const windLfoDepth = ctx.createGain();
      windLfoDepth.gain.value = 170;
      windLfo.connect(windLfoDepth);
      windLfoDepth.connect(windFilter.frequency);

      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(masterGain);

      windSource.start();
      windLfo.start();

      // 3. S-Works Shiv carbon disc wheel subtle aero hum
      bikeOsc1 = ctx.createOscillator();
      bikeOsc1.type = 'sine';
      bikeOsc1.frequency.value = 96;

      bikeOsc2 = ctx.createOscillator();
      bikeOsc2.type = 'triangle';
      bikeOsc2.frequency.value = 144;

      bikeFilter = ctx.createBiquadFilter();
      bikeFilter.type = 'bandpass';
      bikeFilter.frequency.value = 190;
      bikeFilter.Q.value = 2.2;

      bikeGain = ctx.createGain();
      bikeGain.gain.value = 0.0001;

      bikeOsc1.connect(bikeFilter);
      bikeOsc2.connect(bikeFilter);
      bikeFilter.connect(bikeGain);
      bikeGain.connect(masterGain);

      bikeOsc1.start();
      bikeOsc2.start();

      // 4. Generative Nordic felt-piano / Rhodes sub-bus with delicate stereo ping-pong delay
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.0001;
      musicGain.connect(masterGain);

      musicSend = ctx.createGain();
      musicSend.gain.value = 1.0;

      const musicDry = ctx.createGain();
      musicDry.gain.value = 0.76;
      musicSend.connect(musicDry);
      musicDry.connect(musicGain);

      const musicWet = ctx.createGain();
      musicWet.gain.value = 0.34;
      musicWet.connect(musicGain);

      const delayL = ctx.createDelay(1.5);
      delayL.delayTime.value = 0.37;
      const delayR = ctx.createDelay(1.5);
      delayR.delayTime.value = 0.54;

      const delayLpL = ctx.createBiquadFilter();
      delayLpL.type = 'lowpass';
      delayLpL.frequency.value = 1520;
      delayLpL.Q.value = 0.55;

      const delayLpR = ctx.createBiquadFilter();
      delayLpR.type = 'lowpass';
      delayLpR.frequency.value = 1340;
      delayLpR.Q.value = 0.55;

      const sendToL = ctx.createGain();
      sendToL.gain.value = 0.58;
      const sendToR = ctx.createGain();
      sendToR.gain.value = 0.44;

      const fbL = ctx.createGain();
      fbL.gain.value = 0.34;
      const fbR = ctx.createGain();
      fbR.gain.value = 0.3;

      musicSend.connect(sendToL);
      musicSend.connect(sendToR);
      sendToL.connect(delayL);
      sendToR.connect(delayR);

      delayL.connect(delayLpL);
      delayR.connect(delayLpR);

      // Gentle cross-feedback ping-pong
      delayLpL.connect(fbL);
      fbL.connect(delayR);
      delayLpR.connect(fbR);
      fbR.connect(delayL);

      if (typeof ctx.createStereoPanner === 'function') {
        const panL = ctx.createStereoPanner();
        panL.pan.value = -0.52;
        const panR = ctx.createStereoPanner();
        panR.pan.value = 0.52;
        delayLpL.connect(panL);
        delayLpR.connect(panR);
        panL.connect(musicWet);
        panR.connect(musicWet);
      } else {
        delayLpL.connect(musicWet);
        delayLpR.connect(musicWet);
      }

      // 5. Coastal Rain Patter Bed (filtered pink + white noise + droplet shimmer LFO)
      rainGain = ctx.createGain();
      rainGain.gain.value = 0.0001;
      rainGain.connect(masterGain);

      const rainPinkSrc = ctx.createBufferSource();
      rainPinkSrc.buffer = createNoiseBuffer(ctx, 5.2, 'pink');
      rainPinkSrc.loop = true;

      const rainMainBp = ctx.createBiquadFilter();
      rainMainBp.type = 'bandpass';
      rainMainBp.frequency.value = 1400;
      rainMainBp.Q.value = 0.72;

      const rainWarmLp = ctx.createBiquadFilter();
      rainWarmLp.type = 'lowpass';
      rainWarmLp.frequency.value = 4600;
      rainWarmLp.Q.value = 0.5;

      const rainBodyGain = ctx.createGain();
      rainBodyGain.gain.value = 0.78;

      // Subtle droplet shimmer LFO gently breathing the rainband cutoff & density
      const rainFilterLfo = ctx.createOscillator();
      rainFilterLfo.type = 'sine';
      rainFilterLfo.frequency.value = 0.23;
      const rainFilterDepth = ctx.createGain();
      rainFilterDepth.gain.value = 240;
      rainFilterLfo.connect(rainFilterDepth);
      rainFilterDepth.connect(rainMainBp.frequency);

      const rainWhiteSrc = ctx.createBufferSource();
      rainWhiteSrc.buffer = createNoiseBuffer(ctx, 4.4, 'white');
      rainWhiteSrc.loop = true;

      const rainPatterBp = ctx.createBiquadFilter();
      rainPatterBp.type = 'bandpass';
      rainPatterBp.frequency.value = 2750;
      rainPatterBp.Q.value = 1.45;

      const rainPatterGain = ctx.createGain();
      rainPatterGain.gain.value = 0.16;

      const rainShimmerLfo = ctx.createOscillator();
      rainShimmerLfo.type = 'sine';
      rainShimmerLfo.frequency.value = 0.41;
      const rainShimmerDepth = ctx.createGain();
      rainShimmerDepth.gain.value = 0.055;
      rainShimmerLfo.connect(rainShimmerDepth);
      rainShimmerDepth.connect(rainPatterGain.gain);

      rainPinkSrc.connect(rainMainBp);
      rainMainBp.connect(rainWarmLp);
      rainWarmLp.connect(rainBodyGain);
      rainBodyGain.connect(rainGain);

      rainWhiteSrc.connect(rainPatterBp);
      rainPatterBp.connect(rainPatterGain);
      rainPatterGain.connect(rainGain);

      rainPinkSrc.start();
      rainWhiteSrc.start();
      rainFilterLfo.start();
      rainShimmerLfo.start();

      // 6. Nordic Sea-Fog Sub-Bus (whisper-soft coastal mist bed + distant lighthouse foghorn)
      fogGain = ctx.createGain();
      fogGain.gain.value = 0.0001;
      fogGain.connect(masterGain);

      const fogMistSrc = ctx.createBufferSource();
      fogMistSrc.buffer = pinkNoiseBuffer;
      fogMistSrc.loop = true;

      const fogMistLp = ctx.createBiquadFilter();
      fogMistLp.type = 'lowpass';
      fogMistLp.frequency.value = 185;
      fogMistLp.Q.value = 0.55;

      const fogMistGain = ctx.createGain();
      fogMistGain.gain.value = 0.18;

      fogMistSrc.connect(fogMistLp);
      fogMistLp.connect(fogMistGain);
      fogMistGain.connect(fogGain);
      fogMistSrc.start();

      initialized = true;
      return true;
    } catch {
      return false;
    }
  }

  function stopMusicScheduling(): void {
    if (musicKickTimer !== null) {
      window.clearTimeout(musicKickTimer);
      musicKickTimer = null;
    }
    if (musicTimer !== null) {
      window.clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function stopWeatherScheduling(): void {
    if (rainDropTimer !== null) {
      window.clearTimeout(rainDropTimer);
      rainDropTimer = null;
    }
    if (fogHornTimer !== null) {
      window.clearTimeout(fogHornTimer);
      fogHornTimer = null;
    }
  }

  function playRainDroplet(): void {
    if (!enabled || weatherMode !== 'rain' || !ctx || !rainGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const baseFreq = 1650 + Math.random() * 1650;

    const drop = ctx.createOscillator();
    drop.type = 'sine';
    drop.frequency.setValueAtTime(baseFreq, now);
    drop.frequency.exponentialRampToValueAtTime(baseFreq * 1.24, now + 0.022);

    const env = ctx.createGain();
    const peak = 0.032 + Math.random() * 0.036;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);

    drop.connect(env);
    env.connect(rainGain);
    drop.start(now);
    drop.stop(now + 0.045);
  }

  function scheduleNextRainDroplet(): void {
    if (!enabled || weatherMode !== 'rain') return;
    const delayMs = 190 + Math.random() * 340;
    rainDropTimer = window.setTimeout(() => {
      rainDropTimer = null;
      playRainDroplet();
      scheduleNextRainDroplet();
    }, delayMs);
  }

  function playDistantFoghorn(): void {
    if (!enabled || weatherMode !== 'fog' || !ctx || !fogGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // Ultra-subtle distant muffled Nordic lighthouse diaphone (D2 + A2 + D3 whisper)
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(215, now);
    lp.frequency.linearRampToValueAtTime(255, now + 1.4);
    lp.frequency.exponentialRampToValueAtTime(155, now + 5.2);
    lp.Q.value = 0.85;

    const hornEnv = ctx.createGain();
    hornEnv.gain.setValueAtTime(0.0001, now);
    hornEnv.gain.linearRampToValueAtTime(1.0, now + 0.95);
    hornEnv.gain.setValueAtTime(0.92, now + 2.55);
    hornEnv.gain.exponentialRampToValueAtTime(0.0001, now + 5.35);

    const partials = [
      { freq: 73.42, amp: 0.145, type: 'sawtooth' as OscillatorType },
      { freq: 110.0, amp: 0.062, type: 'triangle' as OscillatorType },
      { freq: 146.83, amp: 0.034, type: 'sine' as OscillatorType }
    ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      osc.type = p.type;
      osc.frequency.setValueAtTime(p.freq, now);
      // Slight authentic air-pressure pitch sag at the end of the foghorn blast
      osc.frequency.setValueAtTime(p.freq, now + 2.35);
      osc.frequency.linearRampToValueAtTime(p.freq * 0.986, now + 5.2);

      const g = ctx.createGain();
      g.gain.value = p.amp;
      osc.connect(g);
      g.connect(lp);
      osc.start(now);
      osc.stop(now + 5.45);
    }

    lp.connect(hornEnv);
    hornEnv.connect(fogGain);
  }

  function scheduleNextFoghorn(initial = false): void {
    if (!enabled || weatherMode !== 'fog') return;
    const delayMs = initial ? 3200 : 17200 + Math.random() * 2400;
    fogHornTimer = window.setTimeout(() => {
      fogHornTimer = null;
      playDistantFoghorn();
      scheduleNextFoghorn(false);
    }, delayMs);
  }

  function applyWeatherAudioState(): void {
    stopWeatherScheduling();
    if (!ctx || !rainGain || !fogGain || !surfFilter) return;
    const now = ctx.currentTime;

    rainGain.gain.cancelScheduledValues(now);
    fogGain.gain.cancelScheduledValues(now);
    surfFilter.frequency.cancelScheduledValues(now);

    if (!enabled || weatherMode === 'clear') {
      rainGain.gain.setTargetAtTime(0.0001, now, 0.55);
      fogGain.gain.setTargetAtTime(0.0001, now, 0.55);
      surfFilter.frequency.setTargetAtTime(260, now, 0.65);
      return;
    }

    if (weatherMode === 'rain') {
      rainGain.gain.setTargetAtTime(0.155, now, 0.72);
      fogGain.gain.setTargetAtTime(0.0001, now, 0.5);
      surfFilter.frequency.setTargetAtTime(255, now, 0.65);
      scheduleNextRainDroplet();
    } else if (weatherMode === 'fog') {
      rainGain.gain.setTargetAtTime(0.0001, now, 0.5);
      fogGain.gain.setTargetAtTime(0.165, now, 0.95);
      // Gently deepen the North Sea lowpass warmth in coastal fog (stays safely above 30 Hz with ±145 Hz wave LFO)
      surfFilter.frequency.setTargetAtTime(175, now, 0.95);
      scheduleNextFoghorn(true);
    }
  }

  function setWeatherMode(mode: WeatherMode): void {
    if (weatherMode === mode && initialized) {
      return;
    }
    weatherMode = mode;
    if (initialized && ctx) {
      applyWeatherAudioState();
    }
  }

  function playFeltVoice(
    freq: number,
    startTime: number,
    peakGain: number,
    attackSec: number,
    decaySec: number,
    brightMult = 3.2
  ): void {
    if (!ctx || !musicSend) return;

    const oscBody = ctx.createOscillator();
    oscBody.type = 'triangle';
    oscBody.frequency.setValueAtTime(freq, startTime);
    oscBody.detune.setValueAtTime((Math.random() - 0.5) * 4.5, startTime);

    const oscOver = ctx.createOscillator();
    oscOver.type = 'sine';
    oscOver.frequency.setValueAtTime(freq * 2.0, startTime);
    const overGain = ctx.createGain();
    overGain.gain.value = 0.16;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    const startCutoff = Math.max(420, Math.min(1850, freq * brightMult));
    const endCutoff = Math.max(220, freq * 1.25);
    lp.frequency.setValueAtTime(startCutoff, startTime);
    lp.frequency.exponentialRampToValueAtTime(endCutoff, startTime + decaySec * 0.78);
    lp.Q.value = 0.65;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + attackSec);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + decaySec);

    oscBody.connect(lp);
    oscOver.connect(overGain);
    overGain.connect(lp);
    lp.connect(env);
    env.connect(musicSend);

    oscBody.start(startTime);
    oscOver.start(startTime);
    oscBody.stop(startTime + decaySec + 0.12);
    oscOver.stop(startTime + decaySec + 0.12);
  }

  function scheduleAmbientChord(): void {
    if (!musicEnabled || !enabled || !ctx || !musicSend || ctx.state !== 'running') return;
    const now = ctx.currentTime + 0.03;
    const chord = AMBIENT_CHORDS[chordIndex % AMBIENT_CHORDS.length];
    const currentStep = chordIndex;
    chordIndex = (chordIndex + 1) % AMBIENT_CHORDS.length;

    chord.forEach((freq, idx) => {
      const strumOffset = idx * 0.072 + Math.random() * 0.024;
      const isBass = idx === 0;
      const peak = isBass ? 0.031 : 0.021 - idx * 0.0012;
      const attack = isBass ? 0.14 : 0.095 + idx * 0.012;
      const decay = isBass ? 4.95 : 4.55;
      playFeltVoice(freq, now + strumOffset, Math.max(0.012, peak), attack, decay, isBass ? 2.6 : 3.3);
    });

    // Sparse meditative upper felt-piano accent halfway through the chord cycle
    const ornA = AMBIENT_ORNAMENTS[(currentStep + Math.floor(Math.random() * 2)) % AMBIENT_ORNAMENTS.length];
    playFeltVoice(ornA, now + 1.85 + Math.random() * 0.35, 0.0135, 0.055, 3.1, 2.8);

    if (currentStep % 2 === 1) {
      const ornB = AMBIENT_ORNAMENTS[(currentStep + 2) % AMBIENT_ORNAMENTS.length];
      playFeltVoice(ornB, now + 3.05 + Math.random() * 0.25, 0.0105, 0.05, 2.5, 2.5);
    }
  }

  function setEnabled(next: boolean): void {
    enabled = next;
    if (next) {
      if (!ensureGraph() || !ctx || !masterGain) return;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(0.75, now, 0.28);
      applyWeatherAudioState();
    } else {
      musicEnabled = false;
      stopMusicScheduling();
      stopWeatherScheduling();
      if (ctx && masterGain) {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(0.0001, now, 0.14);
        if (musicGain) {
          musicGain.gain.cancelScheduledValues(now);
          musicGain.gain.setTargetAtTime(0.0001, now, 0.14);
        }
        if (rainGain) {
          rainGain.gain.cancelScheduledValues(now);
          rainGain.gain.setTargetAtTime(0.0001, now, 0.18);
        }
        if (fogGain) {
          fogGain.gain.cancelScheduledValues(now);
          fogGain.gain.setTargetAtTime(0.0001, now, 0.18);
        }
      }
    }
  }

  function isEnabled(): boolean {
    return enabled;
  }

  function setMusicEnabled(next: boolean): void {
    if (next) {
      if (!enabled) {
        setEnabled(true);
      }
      if (!ensureGraph() || !ctx || !musicGain) return;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const wasActive = musicEnabled;
      musicEnabled = true;
      const now = ctx.currentTime;
      musicGain.gain.cancelScheduledValues(now);
      musicGain.gain.setTargetAtTime(0.68, now, 0.45);

      if (!wasActive || musicTimer === null) {
        stopMusicScheduling();
        musicKickTimer = window.setTimeout(() => {
          musicKickTimer = null;
          scheduleAmbientChord();
        }, 90);
        musicTimer = window.setInterval(scheduleAmbientChord, AMBIENT_CYCLE_MS);
      }
    } else {
      musicEnabled = false;
      stopMusicScheduling();
      if (ctx && musicGain) {
        const now = ctx.currentTime;
        musicGain.gain.cancelScheduledValues(now);
        musicGain.gain.setTargetAtTime(0.0001, now, 0.24);
      }
    }
  }

  function isMusicEnabled(): boolean {
    return musicEnabled;
  }

  function update(speed: number, isBike: boolean, nearOceanFactor: number): void {
    if (!enabled || !ctx || !surfGain || !windGain || !windFilter || !bikeGain || !bikeOsc1 || !bikeOsc2 || !bikeFilter) {
      return;
    }
    const now = ctx.currentTime;
    const clampedOcean = Math.max(0, Math.min(1, nearOceanFactor));
    const speedNorm = Math.max(0, Math.min(1, speed / 15));

    surfGain.gain.setTargetAtTime(0.14 + clampedOcean * 0.28, now, 0.35);

    windGain.gain.setTargetAtTime(0.065 + speedNorm * (isBike ? 0.11 : 0.04), now, 0.25);
    windFilter.frequency.setTargetAtTime(480 + speedNorm * (isBike ? 640 : 220), now, 0.25);

    if (isBike && speed > 0.6) {
      const targetBikeGain = Math.min(0.055, speedNorm * 0.055);
      bikeGain.gain.setTargetAtTime(targetBikeGain, now, 0.18);
      bikeOsc1.frequency.setTargetAtTime(84 + speedNorm * 68, now, 0.15);
      bikeOsc2.frequency.setTargetAtTime(126 + speedNorm * 102, now, 0.15);
      bikeFilter.frequency.setTargetAtTime(160 + speedNorm * 320, now, 0.15);
    } else {
      bikeGain.gain.setTargetAtTime(0.0001, now, 0.2);
    }
  }

  function playStep(isBike: boolean, speed: number): void {
    if (!enabled || !ctx || !masterGain || !shortNoiseBuffer || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const speedFactor = Math.max(0.25, Math.min(1.2, speed / 6));

    if (!isBike) {
      const isRunning = speed > 6.0;
      const runFactor = isRunning ? Math.min(1.45, 1.0 + (speed - 6.0) * 0.08) : 1.0;

      const src = ctx.createBufferSource();
      src.buffer = shortNoiseBuffer;
      const offset = Math.random() * 0.7;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = isRunning
        ? 1760 + Math.random() * 820
        : 1450 + Math.random() * 650;
      bp.Q.value = isRunning ? 1.9 : 1.4;

      const gain = ctx.createGain();
      const peak = (isRunning ? 0.05 : 0.038) * speedFactor * runFactor;
      const attack = isRunning ? 0.008 : 0.014;
      const decay = isRunning ? 0.058 : 0.085;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(masterGain);

      src.start(now, offset, isRunning ? 0.075 : 0.11);

      const thud = ctx.createOscillator();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(
        isRunning ? 138 + Math.random() * 24 : 115 + Math.random() * 20,
        now
      );
      thud.frequency.exponentialRampToValueAtTime(isRunning ? 58 : 52, now + (isRunning ? 0.042 : 0.055));

      const thudGain = ctx.createGain();
      thudGain.gain.setValueAtTime((isRunning ? 0.034 : 0.022) * speedFactor * runFactor, now);
      thudGain.gain.exponentialRampToValueAtTime(0.0001, now + (isRunning ? 0.046 : 0.06));

      thud.connect(thudGain);
      thudGain.connect(masterGain);
      thud.start(now);
      thud.stop(now + (isRunning ? 0.056 : 0.07));
    } else {
      const src = ctx.createBufferSource();
      src.buffer = shortNoiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(340 + speed * 26, now);
      bp.frequency.exponentialRampToValueAtTime(210 + speed * 14, now + 0.14);
      bp.Q.value = 3.2;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.028 * Math.min(1, speed / 10), now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(masterGain);
      src.start(now, Math.random() * 0.5, 0.18);
    }
  }

  function playThreadPluck(intensity = 0.7): void {
    if (!enabled || !ctx || !masterGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const level = Math.max(0.25, Math.min(1.0, intensity));

    const rootFreq = THREAD_NOTES[pluckIndex % THREAD_NOTES.length];
    pluckIndex = (pluckIndex + 1) % THREAD_NOTES.length;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(rootFreq * (5.5 + level * 4), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(140, rootFreq * 1.45), now + 1.35);
    filter.Q.value = 1.8;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.16 * level, now + 0.009);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.75);

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(rootFreq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(rootFreq * 2.0, now);
    const overGain2 = ctx.createGain();
    overGain2.gain.value = 0.32;

    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(rootFreq * 1.498, now);
    const overGain3 = ctx.createGain();
    overGain3.gain.value = 0.14;

    osc1.connect(filter);
    osc2.connect(overGain2);
    overGain2.connect(filter);
    osc3.connect(overGain3);
    overGain3.connect(filter);

    filter.connect(env);
    env.connect(masterGain);

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);

    osc1.stop(now + 1.85);
    osc2.stop(now + 1.85);
    osc3.stop(now + 1.85);
  }

  function playBrassClick(pitchOffset = 0): void {
    if (!enabled || !ctx || !masterGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const ratio = Math.pow(2, pitchOffset / 12);

    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(1820 * ratio, now);
    oscA.frequency.exponentialRampToValueAtTime(1240 * ratio, now + 0.045);

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(3140 * ratio, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.0025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    oscA.connect(gain);
    oscB.connect(gain);
    gain.connect(masterGain);

    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + 0.065);
    oscB.stop(now + 0.065);
  }

  function playLoomCompile(): void {
    if (!enabled || !ctx || !masterGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const chord = [146.83, 220.0, 293.66, 329.63, 440.0];
    chord.forEach((freq, idx) => {
      if (!ctx || !masterGain) return;
      const start = now + idx * 0.065;

      const osc = ctx.createOscillator();
      osc.type = idx < 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq * 0.985, start);
      osc.frequency.exponentialRampToValueAtTime(freq, start + 0.24);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(600, start);
      lp.frequency.exponentialRampToValueAtTime(2400, start + 0.45);
      lp.frequency.exponentialRampToValueAtTime(750, start + 1.45);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.048, start + 0.22);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.5);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(masterGain);

      osc.start(start);
      osc.stop(start + 1.58);
    });
  }

  function playBikeLanding(impact: number): void {
    if (!enabled || !ctx || !masterGain || !shortNoiseBuffer || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const level = Math.max(0.2, Math.min(1.0, impact));

    // Soft low sand thud
    const thud = ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(94 + level * 22, now);
    thud.frequency.exponentialRampToValueAtTime(36, now + 0.14);

    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.0001, now);
    thudGain.gain.linearRampToValueAtTime(0.11 * level, now + 0.008);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    thud.connect(thudGain);
    thudGain.connect(masterGain);
    thud.start(now);
    thud.stop(now + 0.18);

    // Granular sand displacement puff
    const puff = ctx.createBufferSource();
    puff.buffer = shortNoiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(780 + level * 360, now);
    lp.Q.value = 1.1;

    const puffGain = ctx.createGain();
    puffGain.gain.setValueAtTime(0.0001, now);
    puffGain.gain.linearRampToValueAtTime(0.055 * level, now + 0.012);
    puffGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    puff.connect(lp);
    lp.connect(puffGain);
    puffGain.connect(masterGain);
    puff.start(now, Math.random() * 0.5, 0.16);

    // Subtle hollow carbon frame resonance
    const carbon = ctx.createOscillator();
    carbon.type = 'triangle';
    carbon.frequency.setValueAtTime(248, now);
    carbon.frequency.exponentialRampToValueAtTime(196, now + 0.09);

    const carbonBp = ctx.createBiquadFilter();
    carbonBp.type = 'bandpass';
    carbonBp.frequency.value = 235;
    carbonBp.Q.value = 4.2;

    const carbonGain = ctx.createGain();
    carbonGain.gain.setValueAtTime(0.0001, now);
    carbonGain.gain.linearRampToValueAtTime(0.032 * level, now + 0.005);
    carbonGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    carbon.connect(carbonBp);
    carbonBp.connect(carbonGain);
    carbonGain.connect(masterGain);
    carbon.start(now);
    carbon.stop(now + 0.13);
  }

  function playClapperSnap(): void {
    if (!enabled || !ctx || !masterGain || !shortNoiseBuffer || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // Sharp cinema wood slap noise transient
    const slap = ctx.createBufferSource();
    slap.buffer = shortNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1850, now);
    bp.Q.value = 2.1;

    const slapGain = ctx.createGain();
    slapGain.gain.setValueAtTime(0.0001, now);
    slapGain.gain.linearRampToValueAtTime(0.14, now + 0.002);
    slapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

    slap.connect(bp);
    bp.connect(slapGain);
    slapGain.connect(masterGain);
    slap.start(now, Math.random() * 0.4, 0.06);

    // Dual crisp hardwood & brass hinge resonance
    const tones = [
      { f0: 1020, f1: 760, amp: 0.065, dur: 0.042 },
      { f0: 2980, f1: 2420, amp: 0.028, dur: 0.032 }
    ];
    for (const t of tones) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(t.f0, now);
      osc.frequency.exponentialRampToValueAtTime(t.f1, now + t.dur);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(t.amp, now + 0.0018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + t.dur);

      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + t.dur + 0.01);
    }
  }

  function playDiscoveryChime(): void {
    if (!enabled || !ctx || !masterGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // Delicate two-note Nordic brass harmonic shimmer (A4 -> E5)
    const notes = [440.0, 659.25];
    notes.forEach((freq, idx) => {
      if (!ctx || !masterGain) return;
      const start = now + idx * 0.095;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, start);

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2.0, start);

      const overGain = ctx.createGain();
      overGain.gain.value = 0.16;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.062, start + 0.016);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.88);

      osc1.connect(env);
      osc2.connect(overGain);
      overGain.connect(env);
      env.connect(masterGain);

      osc1.start(start);
      osc2.start(start);
      osc1.stop(start + 0.94);
      osc2.stop(start + 0.94);
    });
  }

  function playGateChime(gateIndex: number): void {
    if (!enabled || !ctx || !masterGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const safeIdx = Math.max(0, Math.min(GATE_NOTES.length - 1, Math.floor(gateIndex)));
    const freq = GATE_NOTES[safeIdx];

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const harmonic = ctx.createOscillator();
    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(freq * 1.498, now);
    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.22;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.075, now + 0.009);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);

    osc.connect(env);
    harmonic.connect(harmGain);
    harmGain.connect(env);
    env.connect(masterGain);

    osc.start(now);
    harmonic.start(now);
    osc.stop(now + 0.62);
    harmonic.stop(now + 0.62);
  }

  function playSegmentFinish(isRecord: boolean): void {
    if (!enabled || !ctx || !masterGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const notes = isRecord
      ? [293.66, 329.63, 440.0, 587.33, 880.0, 1174.66]
      : [293.66, 329.63, 440.0, 587.33];

    notes.forEach((freq, idx) => {
      if (!ctx || !masterGain) return;
      const start = now + idx * 0.068;

      const osc = ctx.createOscillator();
      osc.type = idx < 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2800, start);
      lp.frequency.exponentialRampToValueAtTime(950, start + 1.2);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(isRecord ? 0.056 : 0.048, start + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, start + (isRecord ? 1.45 : 1.1));

      osc.connect(lp);
      lp.connect(env);
      env.connect(masterGain);

      osc.start(start);
      osc.stop(start + (isRecord ? 1.52 : 1.16));
    });
  }

  function playStitchChord(): void {
    if (!enabled || !ctx || !masterGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // Deep resonant Nordic sea-cello + wool bass triad: D2 (73.42), A2 (110.0), E3 (164.81)
    const voices = [
      { freq: 73.42, amp: 0.085, delay: 0.0 },
      { freq: 110.0, amp: 0.062, delay: 0.035 },
      { freq: 164.81, amp: 0.048, delay: 0.075 }
    ];

    for (const v of voices) {
      const start = now + v.delay;

      const bodyOsc = ctx.createOscillator();
      bodyOsc.type = 'sawtooth';
      bodyOsc.frequency.setValueAtTime(v.freq, start);
      bodyOsc.detune.setValueAtTime(-4, start);

      const woolOsc = ctx.createOscillator();
      woolOsc.type = 'triangle';
      woolOsc.frequency.setValueAtTime(v.freq, start);
      woolOsc.detune.setValueAtTime(4, start);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(v.freq * 6.5, start);
      lp.frequency.exponentialRampToValueAtTime(Math.max(150, v.freq * 2.1), start + 2.3);
      lp.Q.value = 1.65;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(v.amp, start + 0.065);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 2.45);

      const bodyMix = ctx.createGain();
      bodyMix.gain.value = 0.42;

      bodyOsc.connect(bodyMix);
      bodyMix.connect(lp);
      woolOsc.connect(lp);
      lp.connect(env);
      env.connect(masterGain);

      bodyOsc.start(start);
      woolOsc.start(start);
      bodyOsc.stop(start + 2.55);
      woolOsc.stop(start + 2.55);
    }

    // Soft North Sea surf swell underneath the plucked shoreline stitch
    if (shortNoiseBuffer) {
      const surfBurst = ctx.createBufferSource();
      surfBurst.buffer = shortNoiseBuffer;
      surfBurst.loop = true;

      const swellFilter = ctx.createBiquadFilter();
      swellFilter.type = 'lowpass';
      swellFilter.frequency.setValueAtTime(175, now);
      swellFilter.frequency.linearRampToValueAtTime(410, now + 0.42);
      swellFilter.frequency.exponentialRampToValueAtTime(150, now + 1.85);
      swellFilter.Q.value = 0.85;

      const swellGain = ctx.createGain();
      swellGain.gain.setValueAtTime(0.0001, now);
      swellGain.gain.linearRampToValueAtTime(0.042, now + 0.34);
      swellGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);

      surfBurst.connect(swellFilter);
      swellFilter.connect(swellGain);
      swellGain.connect(masterGain);

      surfBurst.start(now, Math.random() * 0.4, 1.95);
    }
  }

  function playBurstTick(towerIndex: number): void {
    if (!enabled || !ctx || !masterGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const idx = ((Math.floor(towerIndex) % BURST_NOTES.length) + BURST_NOTES.length) % BURST_NOTES.length;
    const freq = BURST_NOTES[idx];

    // Warm woody marimba fundamental
    const fund = ctx.createOscillator();
    fund.type = 'sine';
    fund.frequency.setValueAtTime(freq, now);

    const fundEnv = ctx.createGain();
    fundEnv.gain.setValueAtTime(0.0001, now);
    fundEnv.gain.linearRampToValueAtTime(0.052, now + 0.003);
    fundEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

    fund.connect(fundEnv);
    fundEnv.connect(masterGain);
    fund.start(now);
    fund.stop(now + 0.21);

    // Crisp brushed-brass upper partial
    const brass = ctx.createOscillator();
    brass.type = 'triangle';
    brass.frequency.setValueAtTime(freq * 2.0, now);

    const shimmer = ctx.createOscillator();
    shimmer.type = 'sine';
    shimmer.frequency.setValueAtTime(freq * 3.01, now);

    const brassFilter = ctx.createBiquadFilter();
    brassFilter.type = 'bandpass';
    brassFilter.frequency.setValueAtTime(freq * 2.4, now);
    brassFilter.Q.value = 1.6;

    const brassEnv = ctx.createGain();
    brassEnv.gain.setValueAtTime(0.0001, now);
    brassEnv.gain.linearRampToValueAtTime(0.022, now + 0.002);
    brassEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.082);

    const shimmerGain = ctx.createGain();
    shimmerGain.gain.value = 0.35;

    brass.connect(brassFilter);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(brassFilter);
    brassFilter.connect(brassEnv);
    brassEnv.connect(masterGain);

    brass.start(now);
    shimmer.start(now);
    brass.stop(now + 0.095);
    shimmer.stop(now + 0.095);
  }

  function playShutterClick(): void {
    if (!enabled || !ctx || !masterGain || !shortNoiseBuffer || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // 1st Curtain Release — ultra-crisp Leica mechanical focal-plane snap
    const snap1 = ctx.createBufferSource();
    snap1.buffer = shortNoiseBuffer;
    const bp1 = ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    bp1.frequency.setValueAtTime(2950, now);
    bp1.Q.value = 2.6;
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(0.14, now + 0.0014);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
    snap1.connect(bp1);
    bp1.connect(g1);
    g1.connect(masterGain);
    snap1.start(now, Math.random() * 0.4, 0.028);

    // Machined brass shutter-release mechanism tick + damped camera body thump
    const tick1 = ctx.createOscillator();
    tick1.type = 'triangle';
    tick1.frequency.setValueAtTime(1740, now);
    tick1.frequency.exponentialRampToValueAtTime(920, now + 0.022);
    const tick1Gain = ctx.createGain();
    tick1Gain.gain.setValueAtTime(0.0001, now);
    tick1Gain.gain.linearRampToValueAtTime(0.055, now + 0.0012);
    tick1Gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
    tick1.connect(tick1Gain);
    tick1Gain.connect(masterGain);
    tick1.start(now);
    tick1.stop(now + 0.03);

    const body = ctx.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime(220, now);
    body.frequency.exponentialRampToValueAtTime(92, now + 0.028);
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.048, now + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
    body.connect(bodyGain);
    bodyGain.connect(masterGain);
    body.start(now);
    body.stop(now + 0.036);

    // 2nd Curtain Close (+38ms) — softer dry cloth-shutter settle
    const t2 = now + 0.038;
    const snap2 = ctx.createBufferSource();
    snap2.buffer = shortNoiseBuffer;
    const bp2 = ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.frequency.setValueAtTime(2240, t2);
    bp2.Q.value = 2.2;
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, t2);
    g2.gain.linearRampToValueAtTime(0.095, t2 + 0.0016);
    g2.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.024);
    snap2.connect(bp2);
    bp2.connect(g2);
    g2.connect(masterGain);
    snap2.start(t2, Math.random() * 0.4, 0.032);

    const tick2 = ctx.createOscillator();
    tick2.type = 'triangle';
    tick2.frequency.setValueAtTime(1320, t2);
    tick2.frequency.exponentialRampToValueAtTime(760, t2 + 0.024);
    const tick2Gain = ctx.createGain();
    tick2Gain.gain.setValueAtTime(0.0001, t2);
    tick2Gain.gain.linearRampToValueAtTime(0.034, t2 + 0.0015);
    tick2Gain.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.026);
    tick2.connect(tick2Gain);
    tick2Gain.connect(masterGain);
    tick2.start(t2);
    tick2.stop(t2 + 0.032);
  }

  function playMiniGameWin(): void {
    if (!enabled || !ctx || !masterGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // Warm ascending Dmaj9 Nordic bell/chime arpeggio: D4 -> F#4 -> A4 -> C#5 -> E5 -> A5
    const notes = [293.66, 369.99, 440.0, 554.37, 659.25, 880.0];
    notes.forEach((freq, idx) => {
      if (!ctx || !masterGain) return;
      const start = now + idx * 0.072;
      const isCrown = idx === notes.length - 1;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, start);

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2.0, start);
      const gain2 = ctx.createGain();
      gain2.gain.value = 0.22;

      const osc3 = ctx.createOscillator();
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(freq * 3.0, start);
      const gain3 = ctx.createGain();
      gain3.gain.value = 0.075;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3600, start);
      lp.frequency.exponentialRampToValueAtTime(1250, start + (isCrown ? 1.75 : 1.25));

      const env = ctx.createGain();
      const peak = isCrown ? 0.068 : 0.052;
      const decay = isCrown ? 1.85 : 1.35;
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(peak, start + 0.011);
      env.gain.exponentialRampToValueAtTime(0.0001, start + decay);

      osc1.connect(lp);
      osc2.connect(gain2);
      gain2.connect(lp);
      osc3.connect(gain3);
      gain3.connect(lp);
      lp.connect(env);
      env.connect(masterGain);

      osc1.start(start);
      osc2.start(start);
      osc3.start(start);
      osc1.stop(start + decay + 0.08);
      osc2.stop(start + decay + 0.08);
      osc3.stop(start + decay + 0.08);
    });
  }

  function playSpoolCollect(collectedIndex: number): void {
    if (!enabled || !ctx || !masterGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const normalizedStep = collectedIndex >= 1 ? collectedIndex - 1 : collectedIndex;
    const step = Math.max(0, Math.min(SPOOL_NOTES.length - 1, Math.floor(normalizedStep)));
    const isFinal = collectedIndex >= 5;
    const rootFreq = SPOOL_NOTES[step];

    // 1. Warm wool-harp plucked body (fundamental + soft octave)
    const harpOsc = ctx.createOscillator();
    harpOsc.type = 'triangle';
    harpOsc.frequency.setValueAtTime(rootFreq * 0.5, now);

    const harpFilter = ctx.createBiquadFilter();
    harpFilter.type = 'lowpass';
    harpFilter.frequency.setValueAtTime(rootFreq * 4.5, now);
    harpFilter.frequency.exponentialRampToValueAtTime(Math.max(240, rootFreq * 1.15), now + 1.15);
    harpFilter.Q.value = 1.4;

    const harpEnv = ctx.createGain();
    harpEnv.gain.setValueAtTime(0.0001, now);
    harpEnv.gain.linearRampToValueAtTime(0.085, now + 0.01);
    harpEnv.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);

    harpOsc.connect(harpFilter);
    harpFilter.connect(harpEnv);
    harpEnv.connect(masterGain);
    harpOsc.start(now);
    harpOsc.stop(now + 1.32);

    // 2. Crystalline ascending Dsus2 brass-bell shimmer (root -> fifth -> octave)
    const bellPair = [rootFreq, rootFreq * 1.498, rootFreq * 2.0];
    bellPair.forEach((freq, idx) => {
      if (!ctx || !masterGain) return;
      const start = now + idx * 0.052;

      const bell = ctx.createOscillator();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(freq, start);

      const partial = ctx.createOscillator();
      partial.type = 'triangle';
      partial.frequency.setValueAtTime(freq * 2.003, start);
      const partialGain = ctx.createGain();
      partialGain.gain.value = 0.2;

      const bellEnv = ctx.createGain();
      const peak = idx === 0 ? 0.068 : idx === 1 ? 0.044 : 0.032;
      const dur = idx === 2 ? 1.15 : 0.92;
      bellEnv.gain.setValueAtTime(0.0001, start);
      bellEnv.gain.linearRampToValueAtTime(peak, start + 0.007);
      bellEnv.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      bell.connect(bellEnv);
      partial.connect(partialGain);
      partialGain.connect(bellEnv);
      bellEnv.connect(masterGain);

      bell.start(start);
      partial.start(start);
      bell.stop(start + dur + 0.06);
      partial.stop(start + dur + 0.06);
    });

    // 3. Full majestic Dsus2 -> Dmaj9 chord shimmer on spool 5/5!
    if (isFinal) {
      const finaleChord = [293.66, 369.99, 440.0, 587.33, 659.25, 880.0, 1174.66];
      finaleChord.forEach((freq, idx) => {
        if (!ctx || !masterGain) return;
        const start = now + 0.14 + idx * 0.058;

        const oscA = ctx.createOscillator();
        oscA.type = idx < 2 ? 'triangle' : 'sine';
        oscA.frequency.setValueAtTime(freq, start);

        const oscB = ctx.createOscillator();
        oscB.type = 'sine';
        oscB.frequency.setValueAtTime(freq * 2.0, start);
        const overGain = ctx.createGain();
        overGain.gain.value = 0.16;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(4200, start);
        lp.frequency.exponentialRampToValueAtTime(1400, start + 2.1);

        const env = ctx.createGain();
        const peak = idx === finaleChord.length - 1 ? 0.052 : 0.044;
        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(peak, start + 0.016);
        env.gain.exponentialRampToValueAtTime(0.0001, start + 2.25);

        oscA.connect(lp);
        oscB.connect(overGain);
        overGain.connect(lp);
        lp.connect(env);
        env.connect(masterGain);

        oscA.start(start);
        oscB.start(start);
        oscA.stop(start + 2.35);
        oscB.stop(start + 2.35);
      });
    }
  }

  function playJump(isBike: boolean): void {
    if (!enabled || !ctx || !masterGain || !shortNoiseBuffer || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    if (!isBike) {
      // Soft airy sand push-off on foot
      const whoosh = ctx.createBufferSource();
      whoosh.buffer = shortNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(640, now);
      bp.frequency.exponentialRampToValueAtTime(1420, now + 0.13);
      bp.Q.value = 1.25;

      const whooshGain = ctx.createGain();
      whooshGain.gain.setValueAtTime(0.0001, now);
      whooshGain.gain.linearRampToValueAtTime(0.046, now + 0.022);
      whooshGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

      whoosh.connect(bp);
      bp.connect(whooshGain);
      whooshGain.connect(masterGain);
      whoosh.start(now, Math.random() * 0.5, 0.18);

      // Gentle upward sand push-off thump
      const push = ctx.createOscillator();
      push.type = 'sine';
      push.frequency.setValueAtTime(92, now);
      push.frequency.exponentialRampToValueAtTime(158, now + 0.068);

      const pushGain = ctx.createGain();
      pushGain.gain.setValueAtTime(0.0001, now);
      pushGain.gain.linearRampToValueAtTime(0.028, now + 0.008);
      pushGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

      push.connect(pushGain);
      pushGain.connect(masterGain);
      push.start(now);
      push.stop(now + 0.085);
    } else {
      // Crisp light carbon-spring pop when bunny-hopping the S-Works Shiv
      const carbon = ctx.createOscillator();
      carbon.type = 'triangle';
      carbon.frequency.setValueAtTime(186, now);
      carbon.frequency.exponentialRampToValueAtTime(328, now + 0.078);

      const carbonBp = ctx.createBiquadFilter();
      carbonBp.type = 'bandpass';
      carbonBp.frequency.setValueAtTime(275, now);
      carbonBp.Q.value = 3.4;

      const carbonGain = ctx.createGain();
      carbonGain.gain.setValueAtTime(0.0001, now);
      carbonGain.gain.linearRampToValueAtTime(0.052, now + 0.005);
      carbonGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.092);

      carbon.connect(carbonBp);
      carbonBp.connect(carbonGain);
      carbonGain.connect(masterGain);
      carbon.start(now);
      carbon.stop(now + 0.105);

      // Crisp mechanical spring-pop / freehub click
      const pop = ctx.createBufferSource();
      pop.buffer = shortNoiseBuffer;
      const popBp = ctx.createBiquadFilter();
      popBp.type = 'bandpass';
      popBp.frequency.setValueAtTime(2050, now);
      popBp.Q.value = 2.4;

      const popGain = ctx.createGain();
      popGain.gain.setValueAtTime(0.0001, now);
      popGain.gain.linearRampToValueAtTime(0.044, now + 0.003);
      popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

      pop.connect(popBp);
      popBp.connect(popGain);
      popGain.connect(masterGain);
      pop.start(now, Math.random() * 0.5, 0.055);

      // Light aero lift whoosh as tires leave sand
      const lift = ctx.createBufferSource();
      lift.buffer = shortNoiseBuffer;
      const liftBp = ctx.createBiquadFilter();
      liftBp.type = 'bandpass';
      liftBp.frequency.setValueAtTime(860, now + 0.01);
      liftBp.frequency.exponentialRampToValueAtTime(1760, now + 0.11);
      liftBp.Q.value = 1.6;

      const liftGain = ctx.createGain();
      liftGain.gain.setValueAtTime(0.0001, now + 0.01);
      liftGain.gain.linearRampToValueAtTime(0.024, now + 0.032);
      liftGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

      lift.connect(liftBp);
      liftBp.connect(liftGain);
      liftGain.connect(masterGain);
      lift.start(now + 0.01, Math.random() * 0.5, 0.14);
    }
  }

  function playMapSwoosh(entering: boolean): void {
    if (!enabled || !ctx || !masterGain || ctx.state !== 'running') return;
    const buffer = pinkNoiseBuffer ?? shortNoiseBuffer;
    if (!buffer) return;
    const now = ctx.currentTime;

    // 1. Silky filtered air-swell swoosh (rising pitch entering bird's-eye map, descending swooping back down)
    const airSrc = ctx.createBufferSource();
    airSrc.buffer = buffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = entering ? 1.45 : 1.35;

    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0.0001, now);

    if (entering) {
      bp.frequency.setValueAtTime(290, now);
      bp.frequency.exponentialRampToValueAtTime(1480, now + 0.34);
      bp.frequency.exponentialRampToValueAtTime(1120, now + 0.62);

      airGain.gain.linearRampToValueAtTime(0.088, now + 0.24);
      airGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.64);
    } else {
      bp.frequency.setValueAtTime(1440, now);
      bp.frequency.exponentialRampToValueAtTime(270, now + 0.52);

      airGain.gain.linearRampToValueAtTime(0.082, now + 0.14);
      airGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
    }

    airSrc.connect(bp);
    bp.connect(airGain);
    airGain.connect(masterGain);
    const maxOffset = Math.max(0, buffer.duration - 0.72);
    airSrc.start(now, Math.random() * maxOffset, entering ? 0.68 : 0.6);

    // 2. Whisper-soft Nordic harmonic breeze glide (D4 <-> A4)
    const glide = ctx.createOscillator();
    glide.type = 'sine';
    glide.frequency.setValueAtTime(entering ? 293.66 : 440.0, now);
    glide.frequency.exponentialRampToValueAtTime(entering ? 440.0 : 293.66, now + (entering ? 0.5 : 0.46));

    const glideLp = ctx.createBiquadFilter();
    glideLp.type = 'lowpass';
    glideLp.frequency.setValueAtTime(entering ? 960 : 760, now);

    const glideEnv = ctx.createGain();
    glideEnv.gain.setValueAtTime(0.0001, now);
    glideEnv.gain.linearRampToValueAtTime(0.017, now + (entering ? 0.16 : 0.09));
    glideEnv.gain.exponentialRampToValueAtTime(0.0001, now + (entering ? 0.56 : 0.5));

    glide.connect(glideLp);
    glideLp.connect(glideEnv);
    glideEnv.connect(masterGain);
    glide.start(now);
    glide.stop(now + 0.62);
  }

  return {
    setEnabled,
    isEnabled,
    setMusicEnabled,
    isMusicEnabled,
    setWeatherMode,
    update,
    playStep,
    playThreadPluck,
    playBrassClick,
    playLoomCompile,
    playBikeLanding,
    playClapperSnap,
    playDiscoveryChime,
    playGateChime,
    playSegmentFinish,
    playStitchChord,
    playBurstTick,
    playShutterClick,
    playMiniGameWin,
    playSpoolCollect,
    playJump,
    playMapSwoosh
  };
}
