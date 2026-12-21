/*
 * ============================================================================
 * 3-MINUTE ATMOSPHERIC SAXOPHONE ENGINE (js/jazz.js)
 * ============================================================================
 * Zero-dependency, offline-ready Web Audio API engine that performs an
 * original 3-minute (180s) hypnotic nu-jazz / deep-house saxophone piece
 * inspired by the brooding, nocturnal, soaring aura of live rooftop sax sets
 * (think Jimmy Sax's "No Man No Cry" mood: warm pulsing kick, deep rolling
 * bass, breathing sidechained pads, dotted-eighth dub delay, and a passionate
 * breathy alto/tenor saxophone leading the entire journey).
 *
 * ARCHITECTURE:
 *   - Uses a low-CPU lookahead scheduler (checks every 80ms, schedules 0.35s
 *     ahead) so a full 3-minute evolving arrangement plays cleanly with zero
 *     startup stutter and minimal memory usage.
 *   - Song structure (A minor, 114 BPM, ~86 bars = 180 seconds):
 *       Bars  1–8  : Atmospheric Intro (warm pad, distant echoes, heartbeat)
 *       Bars  9–24 : Groove & Main Theme (deep pulse + soaring sax entry)
 *       Bars 25–40 : Emotional Lift (higher register sax + Rhodes chords)
 *       Bars 41–52 : Breakdown Cadenza (drums drop, cavernous reverb solo)
 *       Bars 53–76 : Peak Climax (full hypnotic drop + passionate sax riffs)
 *       Bars 77–86 : Outro & Fade (percussion strips back into warm echo)
 *
 * OPTIONAL CUSTOM MP3:
 *   If you later add your own royalty-free/licensed audio file to `assets/`,
 *   set `CUSTOM_AUDIO_URL = "assets/your-track.mp3"` below. It will play for
 *   3 minutes with a smooth fade-out and hide the speaker icon when finished.
 * ============================================================================
 */

(function () {
  /*
   * --------------------------------------------------------------------------
   * TUNING CONSTANTS
   * --------------------------------------------------------------------------
   */
  const DURATION_SEC = 60;        /* Exact 1-minute clip (1:20 -> 2:20) */
  const START_OFFSET_SEC = 80;    /* Start playback at 1:20 (80 seconds) */
  const FADE_IN_SEC = 2.5;        /* Gentle natural fade-in at start */
  const FADE_OUT_SEC = 3.5;       /* Smooth atmospheric fade-out at end */
  const BPM = 114;                /* Fallback synth groove tempo */
  const BEAT_SEC = 60 / BPM;      /* ~0.5263s per beat */
  const STEP_SEC = BEAT_SEC / 4;  /* 16th-note resolution (~0.1316s) */
  const LOOKAHEAD_MS = 80;        /* Scheduler wake interval */
  const SCHEDULE_AHEAD_SEC = 0.38;/* How far ahead to queue audio events */
  /* Drop licensed "Blinding Lights" MP3 at assets/blinding-lights.mp3 to play from 1:20–2:20 */
  const CUSTOM_AUDIO_URL = "assets/blinding-lights.mp3";

  /*
   * --------------------------------------------------------------------------
   * MUSICAL SCORE (Original A minor nocturnal progression: Am - F - C - G)
   * --------------------------------------------------------------------------
   * Chord voicings chosen for wide, warm, yearning emotional resonance.
   */
  const CHORD_LOOP = [
    { name: "Am9",   pad: [45, 52, 55, 59, 60], ep: [55, 59, 60, 64], bassRoot: 33 },
    { name: "Fmaj9", pad: [41, 48, 52, 55, 57], ep: [52, 55, 57, 60], bassRoot: 29 },
    { name: "Cmaj9", pad: [36, 48, 52, 55, 59], ep: [50, 55, 59, 64], bassRoot: 36 },
    { name: "G6/9",  pad: [43, 50, 52, 57, 59], ep: [52, 57, 59, 62], bassRoot: 31 }
  ];

  /*
   * Expressive original saxophone phrases (4 bars = 64 sixteenth steps each).
   * Tuple: [stepOffset (0..63), midiNote, durationSteps, velocity (0..1)]
   */
  const SAX_PHRASES = {
    /* Soft haunting motif for the intro & outro */
    intro: [
      [8,  64, 10, 0.56],
      [20, 62, 5,  0.48],
      [26, 60, 12, 0.58],
      [44, 67, 8,  0.54],
      [54, 64, 10, 0.52]
    ],
    /* Main hypnotic singing theme */
    themeA: [
      [0,  69, 9,  0.86], /* A4 */
      [10, 67, 4,  0.74], /* G4 */
      [14, 64, 10, 0.88], /* E4 */
      [26, 62, 4,  0.72], /* D4 */
      [30, 60, 6,  0.78], /* C4 */
      [36, 64, 6,  0.82], /* E4 */
      [44, 67, 5,  0.84], /* G4 */
      [50, 64, 12, 0.82]  /* E4 lingering */
    ],
    /* Yearning answer phrase climbing toward B4/C5 */
    themeB: [
      [0,  69, 6,  0.88],
      [6,  72, 9,  0.95], /* C5 */
      [16, 71, 6,  0.88], /* B4 */
      [23, 69, 8,  0.84], /* A4 */
      [32, 67, 6,  0.82], /* G4 */
      [39, 64, 7,  0.80], /* E4 */
      [47, 62, 5,  0.76], /* D4 */
      [53, 64, 10, 0.84]
    ],
    /* Soaring emotional lift (upper register) */
    lift: [
      [0,  72, 7,  0.94], /* C5 */
      [8,  74, 5,  0.96], /* D5 */
      [14, 76, 11, 1.00], /* E5 cry */
      [26, 74, 5,  0.88], /* D5 */
      [32, 72, 7,  0.90], /* C5 */
      [40, 71, 6,  0.86], /* B4 */
      [47, 69, 6,  0.84], /* A4 */
      [54, 67, 9,  0.80]  /* G4 */
    ],
    /* Intimate cavernous breakdown cadenza */
    breakdown: [
      [2,  64, 12, 0.72],
      [16, 69, 10, 0.80],
      [28, 72, 7,  0.86],
      [36, 71, 5,  0.76],
      [42, 69, 6,  0.74],
      [50, 67, 5,  0.70],
      [56, 64, 8,  0.78]
    ],
    /* Passionate peak climax call */
    climax: [
      [0,  76, 10, 1.00], /* E5 */
      [11, 74, 4,  0.90], /* D5 */
      [16, 72, 7,  0.94], /* C5 */
      [24, 76, 6,  0.98], /* E5 */
      [31, 79, 8,  1.00], /* G5 soaring peak */
      [40, 76, 6,  0.92], /* E5 */
      [47, 74, 5,  0.88], /* D5 */
      [53, 72, 5,  0.88], /* C5 */
      [58, 69, 6,  0.86]  /* A4 */
    ],
    /* Syncopated groovy peak response */
    grooveLead: [
      [2,  69, 4,  0.88],
      [7,  72, 4,  0.92],
      [12, 74, 6,  0.95],
      [20, 72, 4,  0.86],
      [25, 69, 7,  0.88],
      [34, 67, 4,  0.84],
      [39, 69, 6,  0.90],
      [47, 72, 5,  0.94],
      [54, 69, 9,  0.86]
    ],
    /* Tender descending outro */
    outro: [
      [4,  72, 8,  0.64],
      [14, 69, 8,  0.58],
      [24, 67, 7,  0.52],
      [32, 64, 14, 0.56],
      [48, 62, 6,  0.46],
      [55, 60, 9,  0.44]
    ]
  };

  /*
   * --------------------------------------------------------------------------
   * RUNTIME AUDIO STATE
   * --------------------------------------------------------------------------
   */
  let audioCtx = null;
  let noiseBuffer = null;
  let reverbBuffer = null;
  let warmCurve = null;
  let busNodes = null;
  let customAudio = null;

  let schedulerTimer = null;
  let stopTimer = null;
  let fadeTimer = null;
  let isPlaying = false;
  let playStartTime = 0;
  let nextStepTime = 0;
  let currentStep = 0;
  let totalSteps = Math.floor(DURATION_SEC / STEP_SEC);
  let lastSaxMidi = 69;
  let onStateChangeCallback = null;

  /*
   * --------------------------------------------------------------------------
   * UTILITY & DSP BUILDING BLOCKS
   * --------------------------------------------------------------------------
   */
  function midiToHz(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function notify(playing) {
    if (typeof onStateChangeCallback === "function") {
      onStateChangeCallback(playing);
    }
  }

  /* Gentle analog tape-style soft saturation curve for warmth & glue */
  function createWarmthCurve(amount) {
    const samples = 512;
    const curve = new Float32Array(samples);
    const k = amount || 1.35;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * k) / Math.tanh(k);
    }
    return curve;
  }

  /* Wide warm stereo club/rooftop reverb impulse (~2.8s tail) */
  function createReverbImpulse(ctx) {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * 2.8);
    const impulse = ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const decay = Math.pow(1 - t, 2.35);
        /* Slightly softer high-frequency tail for silky dark ambience */
        const raw = Math.random() * 2 - 1;
        data[i] = raw * decay * (ch === 0 ? 0.44 : 0.41);
      }
    }
    return impulse;
  }

  function createNoiseBuffer(ctx) {
    const length = Math.floor(ctx.sampleRate * 1.0);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /*
   * Build fresh session audio bus with:
   *   - Warm master saturation + compressor glue
   *   - Sidechain-pumped atmospheric pad bus
   *   - Lush stereo reverb send
   *   - Dreamy dotted-eighth dub delay send (with lowpass-damped feedback)
   */
  function createSessionBus(ctx) {
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.88, now + 0.45);
    master.gain.setValueAtTime(0.88, now + DURATION_SEC - FADE_OUT_SEC);
    master.gain.linearRampToValueAtTime(0.0001, now + DURATION_SEC);

    const shaper = ctx.createWaveShaper();
    shaper.curve = warmCurve;
    shaper.oversample = "2x";

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-16, now);
    comp.knee.setValueAtTime(18, now);
    comp.ratio.setValueAtTime(3.2, now);
    comp.attack.setValueAtTime(0.012, now);
    comp.release.setValueAtTime(0.19, now);

    const dryBus = ctx.createGain();
    dryBus.gain.value = 0.86;

    const padBus = ctx.createGain();
    padBus.gain.value = 0.9;

    /* Lush stereo reverb send (reuses pre-built buffer — zero re-generation lag) */
    const reverb = ctx.createConvolver();
    reverb.buffer = reverbBuffer;
    const reverbFilter = ctx.createBiquadFilter();
    reverbFilter.type = "lowpass";
    reverbFilter.frequency.value = 3200;
    const reverbGain = ctx.createGain();
    reverbGain.gain.value = 0.56;

    /* Dotted-eighth stereo dub delay send for hypnotic Jimmy Sax space */
    const delayL = ctx.createDelay(1.2);
    const delayR = ctx.createDelay(1.2);
    delayL.delayTime.value = BEAT_SEC * 0.75; /* dotted 8th */
    delayR.delayTime.value = BEAT_SEC * 0.5;  /* 8th */

    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.value = 0.38;
    fbR.gain.value = 0.32;

    const dlp = ctx.createBiquadFilter();
    dlp.type = "lowpass";
    dlp.frequency.value = 2100;

    const delayWet = ctx.createGain();
    delayWet.gain.value = 0.38;

    const delayIn = ctx.createGain();
    delayIn.gain.value = 1;

    delayIn.connect(delayL);
    delayL.connect(dlp);
    dlp.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(delayL);

    delayL.connect(delayWet);
    delayR.connect(delayWet);

    dryBus.connect(comp);
    padBus.connect(comp);
    reverb.connect(reverbFilter);
    reverbFilter.connect(reverbGain);
    reverbGain.connect(comp);
    delayWet.connect(comp);
    delayWet.connect(reverb);

    comp.connect(shaper);
    shaper.connect(master);
    master.connect(ctx.destination);

    return { master, dryBus, padBus, reverb, delayIn, comp, shaper, reverbGain, delayWet };
  }

  /*
   * --------------------------------------------------------------------------
   * INSTRUMENT VOICES
   * --------------------------------------------------------------------------
   */

  /* Deep warm four-on-the-floor kick + subtle sidechain ducking on pads */
  function triggerKick(time, intensity) {
    if (!busNodes) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(128, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);

    const peak = 0.36 * intensity;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.36);

    osc.connect(gain);
    gain.connect(busNodes.dryBus);
    osc.start(time);
    osc.stop(time + 0.4);

    /* Subtle breathing sidechain pump on padBus */
    const pGain = busNodes.padBus.gain;
    pGain.cancelScheduledValues(time);
    pGain.setValueAtTime(0.92, time);
    pGain.linearRampToValueAtTime(0.92 - 0.38 * intensity, time + 0.025);
    pGain.exponentialRampToValueAtTime(0.92, time + BEAT_SEC * 0.88);
  }

  /* Soft crisp offbeat hi-hat / shaker */
  function triggerHat(time, open, vol) {
    if (!busNodes || !noiseBuffer) return;
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;
    const hp = audioCtx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(open ? 6800 : 8200, time);

    const gain = audioCtx.createGain();
    const dur = open ? 0.14 : 0.048;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(busNodes.dryBus);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  /* Moody nocturnal rim/clap on beats 2 & 4 */
  function triggerRim(time, vol) {
    if (!busNodes || !noiseBuffer) return;
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;
    const bp = audioCtx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1650, time);
    bp.Q.setValueAtTime(1.4, time);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(busNodes.dryBus);
    gain.connect(busNodes.reverb);
    src.start(time);
    src.stop(time + 0.15);
  }

  /* Deep rolling hypnotic bassline note */
  function triggerBass(time, midi, dur, vel) {
    if (!busNodes) return;
    const freq = midiToHz(midi);
    const osc = audioCtx.createOscillator();
    const sub = audioCtx.createOscillator();
    osc.type = "sawtooth";
    sub.type = "sine";
    osc.frequency.setValueAtTime(freq, time);
    sub.frequency.setValueAtTime(freq * 0.5, time);

    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.setValueAtTime(1.8, time);
    filter.frequency.setValueAtTime(380, time);
    filter.frequency.exponentialRampToValueAtTime(135, time + dur);

    const subGain = audioCtx.createGain();
    subGain.gain.value = 0.65;

    const gain = audioCtx.createGain();
    const peak = 0.21 * vel;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter);
    sub.connect(subGain);
    subGain.connect(filter);
    filter.connect(gain);
    gain.connect(busNodes.dryBus);

    osc.start(time);
    sub.start(time);
    osc.stop(time + dur + 0.03);
    sub.stop(time + dur + 0.03);
  }

  /* Warm floating nocturnal synth pad chord */
  function triggerPad(time, notes, dur, vol) {
    if (!busNodes) return;
    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(680, time);
    filter.frequency.linearRampToValueAtTime(1120, time + dur * 0.45);
    filter.frequency.linearRampToValueAtTime(620, time + dur);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + Math.min(0.85, dur * 0.25));
    gain.gain.setValueAtTime(vol * 0.88, time + dur * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.35);

    notes.forEach((midi, idx) => {
      const osc = audioCtx.createOscillator();
      osc.type = idx % 2 === 0 ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(midiToHz(midi), time);
      osc.detune.setValueAtTime((idx - 2) * 5.5, time);
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.4);
    });

    filter.connect(gain);
    gain.connect(busNodes.padBus);
    gain.connect(busNodes.reverb);
  }

  /* Warm soft Rhodes / electric piano stab */
  function triggerRhodes(time, notes, dur, vol) {
    if (!busNodes) return;
    notes.forEach((midi, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      const onset = time + idx * 0.018;
      osc.frequency.setValueAtTime(midiToHz(midi), onset);

      gain.gain.setValueAtTime(0.0001, onset);
      gain.gain.linearRampToValueAtTime(vol, onset + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      osc.connect(gain);
      gain.connect(busNodes.padBus);
      gain.connect(busNodes.delayIn);
      osc.start(onset);
      osc.stop(time + dur + 0.04);
    });
  }

  /*
   * EXPRESSIVE ALTO / TENOR SAXOPHONE VOICE
   * Features: legato scoop/slide from previous note, delayed singing vibrato,
   * formant-shaped reed filter that brightens with dynamics, breath noise on
   * attack, plus sends to both lush reverb and dotted-eighth dub delay.
   */
  function triggerSax(time, midi, dur, vel, sendDelay) {
    if (!busNodes) return;
    const freq = midiToHz(midi);
    const prevFreq = midiToHz(lastSaxMidi);
    lastSaxMidi = midi;

    const oscSaw = audioCtx.createOscillator();
    const oscPulse = audioCtx.createOscillator();
    oscSaw.type = "sawtooth";
    oscPulse.type = "triangle";

    /* Expressive scoop or gentle legato slide when intervals are close */
    const interval = Math.abs(freq - prevFreq) / freq;
    const startFreq = interval < 0.2 && interval > 0.01 ? prevFreq : freq * 0.968;
    const slideDur = Math.min(0.085, dur * 0.24);

    oscSaw.frequency.setValueAtTime(startFreq, time);
    oscSaw.frequency.exponentialRampToValueAtTime(freq, time + slideDur);
    oscPulse.frequency.setValueAtTime(startFreq, time);
    oscPulse.frequency.exponentialRampToValueAtTime(freq, time + slideDur);
    oscPulse.detune.setValueAtTime(-4.5, time);

    /* Singing vibrato fading in gracefully on sustained notes */
    const lfo = audioCtx.createOscillator();
    const lfoGain = audioCtx.createGain();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(5.4, time);
    lfoGain.gain.setValueAtTime(0.0001, time);
    if (dur > 0.28) {
      lfoGain.gain.linearRampToValueAtTime(0.0001, time + 0.14);
      lfoGain.gain.linearRampToValueAtTime(freq * 0.013, time + Math.min(0.45, dur * 0.58));
    }
    lfo.connect(lfoGain);
    lfoGain.connect(oscSaw.frequency);
    lfoGain.connect(oscPulse.frequency);

    /* Dynamic formant bandpass + resonant lowpass mimics real brassy reed bite */
    const formant = audioCtx.createBiquadFilter();
    formant.type = "peaking";
    formant.frequency.setValueAtTime(1180, time);
    formant.Q.setValueAtTime(1.5, time);
    formant.gain.setValueAtTime(4.5, time);

    const lp = audioCtx.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.setValueAtTime(2.6, time);
    const peakCutoff = 1400 + vel * 1450;
    lp.frequency.setValueAtTime(540, time);
    lp.frequency.exponentialRampToValueAtTime(peakCutoff, time + Math.min(0.14, dur * 0.3));
    lp.frequency.exponentialRampToValueAtTime(980, time + dur * 0.94);

    const amp = 0.22 * vel;
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(amp, time + Math.min(0.07, dur * 0.22));
    gain.gain.setValueAtTime(amp * 0.9, time + dur * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.12);

    const pulseMix = audioCtx.createGain();
    pulseMix.gain.value = 0.58;

    oscSaw.connect(formant);
    oscPulse.connect(pulseMix);
    pulseMix.connect(formant);
    formant.connect(lp);
    lp.connect(gain);

    gain.connect(busNodes.dryBus);
    gain.connect(busNodes.reverb);
    if (sendDelay) {
      const ds = audioCtx.createGain();
      ds.gain.value = 0.55;
      gain.connect(ds);
      ds.connect(busNodes.delayIn);
    }

    /* Subtle reed breath transient */
    if (noiseBuffer) {
      const breath = audioCtx.createBufferSource();
      breath.buffer = noiseBuffer;
      const bp = audioCtx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1650, time);
      bp.Q.setValueAtTime(1.5, time);
      const bGain = audioCtx.createGain();
      bGain.gain.setValueAtTime(0.0001, time);
      bGain.gain.linearRampToValueAtTime(amp * 0.16, time + 0.03);
      bGain.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(0.18, dur * 0.45));
      breath.connect(bp);
      bp.connect(bGain);
      bGain.connect(busNodes.reverb);
      breath.start(time);
      breath.stop(time + Math.min(0.22, dur * 0.5));
    }

    const end = time + dur + 0.18;
    oscSaw.start(time);
    oscPulse.start(time);
    lfo.start(time);
    oscSaw.stop(end);
    oscPulse.stop(end);
    lfo.stop(end);
  }

  /*
   * --------------------------------------------------------------------------
   * 3-MINUTE ARRANGEMENT SEQUENCER (Step-by-step lookahead)
   * --------------------------------------------------------------------------
   */
  function getSectionForBar(bar) {
    if (bar < 8)  return "intro";
    if (bar < 24) return "groove";
    if (bar < 40) return "lift";
    if (bar < 52) return "breakdown";
    if (bar < 76) return "climax";
    return "outro";
  }

  function getPhraseForBar(bar) {
    const cycle = Math.floor(bar / 4);
    const section = getSectionForBar(bar);
    if (section === "intro")     return bar >= 4 ? SAX_PHRASES.intro : null;
    if (section === "groove")    return cycle % 2 === 0 ? SAX_PHRASES.themeA : SAX_PHRASES.themeB;
    if (section === "lift")      return cycle % 2 === 0 ? SAX_PHRASES.lift : SAX_PHRASES.themeB;
    if (section === "breakdown") return SAX_PHRASES.breakdown;
    if (section === "climax")    return cycle % 2 === 0 ? SAX_PHRASES.climax : SAX_PHRASES.grooveLead;
    return bar < 82 ? SAX_PHRASES.outro : null;
  }

  function scheduleStep(stepIndex, time) {
    const bar = Math.floor(stepIndex / 16);
    const stepInBar = stepIndex % 16;
    const stepInPhrase = stepIndex % 64;
    const chord = CHORD_LOOP[bar % CHORD_LOOP.length];
    const section = getSectionForBar(bar);

    /* 1. Atmospheric floating pad chord every bar */
    if (stepInBar === 0) {
      const padVol = section === "breakdown" ? 0.045 : section === "climax" ? 0.036 : 0.03;
      triggerPad(time, chord.pad, 16 * STEP_SEC, padVol);
    }

    /* 2. Warm Rhodes chord stabs (offbeat hypnotic comping) */
    if (section !== "intro" && section !== "outro") {
      if (stepInBar === 6 || stepInBar === 14) {
        triggerRhodes(time, chord.ep, 4.5 * STEP_SEC, section === "climax" ? 0.028 : 0.02);
      }
    }

    /* 3. Hypnotic deep-house drums */
    if (section === "intro" && bar >= 4) {
      if (stepInBar % 4 === 0) triggerKick(time, 0.55);
    } else if (section === "groove" || section === "lift" || section === "climax") {
      const kickInt = section === "climax" ? 1.0 : section === "lift" ? 0.92 : 0.84;
      if (stepInBar % 4 === 0) triggerKick(time, kickInt);
      if (stepInBar === 2 || stepInBar === 6 || stepInBar === 10 || stepInBar === 14) {
        triggerHat(time, section === "climax", section === "climax" ? 0.036 : 0.026);
      }
      if (stepInBar === 4 || stepInBar === 12) {
        triggerRim(time, section === "climax" ? 0.075 : 0.055);
      }
      if (section === "climax" && (stepInBar === 3 || stepInBar === 11 || stepInBar === 15)) {
        triggerHat(time, false, 0.016);
      }
    } else if (section === "outro" && bar < 80) {
      if (stepInBar % 4 === 0) triggerKick(time, 0.45);
    }

    /* 4. Rolling syncopated deep bassline */
    if (section === "groove" || section === "lift" || section === "climax") {
      if (stepInBar === 0 || stepInBar === 6 || stepInBar === 10 || stepInBar === 14) {
        const octaveBump = stepInBar === 10 ? 12 : 0;
        const vel = stepInBar === 0 ? 1.0 : 0.78;
        triggerBass(time, chord.bassRoot + octaveBump, 3.2 * STEP_SEC, vel);
      }
    } else if (section === "breakdown" && stepInBar === 0) {
      triggerBass(time, chord.bassRoot, 14 * STEP_SEC, 0.65);
    }

    /* 5. Soaring Saxophone Lead Melody */
    const phrase = getPhraseForBar(bar);
    if (phrase) {
      for (let i = 0; i < phrase.length; i++) {
        const [offset, midi, durSteps, vel] = phrase[i];
        if (offset === stepInPhrase) {
          const saxVel = section === "climax" ? Math.min(1, vel * 1.08) : vel;
          triggerSax(time, midi, durSteps * STEP_SEC, saxVel, true);

          /* Subtle octave shimmer harmony on emotional peaks in climax */
          if (section === "climax" && midi >= 76 && durSteps >= 8) {
            triggerSax(time + 0.02, midi - 12, durSteps * STEP_SEC * 0.9, saxVel * 0.34, false);
          }
        }
      }
    }
  }

  function runScheduler() {
    if (!isPlaying || !audioCtx) return;

    while (currentStep < totalSteps && nextStepTime < audioCtx.currentTime + SCHEDULE_AHEAD_SEC) {
      scheduleStep(currentStep, nextStepTime);
      nextStepTime += STEP_SEC;
      currentStep += 1;
    }

    if (audioCtx.currentTime - playStartTime >= DURATION_SEC) {
      stopPlayback();
    }
  }

  /*
   * --------------------------------------------------------------------------
   * START / STOP / TOGGLE CONTROLS
   * --------------------------------------------------------------------------
   */
  function clearTimers() {
    if (schedulerTimer) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
    if (stopTimer) {
      clearTimeout(stopTimer);
      stopTimer = null;
    }
    if (fadeTimer) {
      clearTimeout(fadeTimer);
      fadeTimer = null;
    }
  }

  function stopPlayback() {
    clearTimers();
    isPlaying = false;
    notify(false);

    if (customAudio) {
      try {
        customAudio.pause();
        customAudio.currentTime = 0;
      } catch (_) {}
      customAudio = null;
    }

    const oldBus = busNodes;
    busNodes = null;
    if (oldBus && audioCtx) {
      const now = audioCtx.currentTime;
      try {
        oldBus.master.gain.cancelScheduledValues(now);
        oldBus.master.gain.setValueAtTime(oldBus.master.gain.value, now);
        oldBus.master.gain.linearRampToValueAtTime(0.0001, now + 0.22);
      } catch (_) {}

      window.setTimeout(() => {
        Object.values(oldBus).forEach((node) => {
          try { node.disconnect(); } catch (_) {}
        });
      }, 280);
    }
  }

  function startSynthFallback() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      stopPlayback();
      return;
    }

    if (!audioCtx) {
      audioCtx = new AudioContextClass();
      noiseBuffer = createNoiseBuffer(audioCtx);
      reverbBuffer = createReverbImpulse(audioCtx);
      warmCurve = createWarmthCurve(1.35);
    }

    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }

    busNodes = createSessionBus(audioCtx);
    const now = audioCtx.currentTime;
    try {
      busNodes.master.gain.cancelScheduledValues(now);
      busNodes.master.gain.setValueAtTime(0.0001, now);
      busNodes.master.gain.linearRampToValueAtTime(0.92, now + FADE_IN_SEC);
      busNodes.master.gain.setValueAtTime(0.92, now + Math.max(FADE_IN_SEC, DURATION_SEC - FADE_OUT_SEC));
      busNodes.master.gain.linearRampToValueAtTime(0.0001, now + DURATION_SEC);
    } catch (_) {}

    playStartTime = now + 0.05;
    nextStepTime = playStartTime;
    currentStep = 0;

    runScheduler();
    schedulerTimer = window.setInterval(runScheduler, LOOKAHEAD_MS);

    /* Safety auto-stop right at 1:00 (hides speaker icon automatically) */
    stopTimer = window.setTimeout(stopPlayback, DURATION_SEC * 1000 + 150);
  }

  function startPlayback() {
    stopPlayback();
    isPlaying = true;
    notify(true);

    /* Try playing the 1:20–2:20 clip of Blinding Lights with smooth natural fades */
    if (CUSTOM_AUDIO_URL) {
      const targetVol = 0.82;
      const audio = new Audio(CUSTOM_AUDIO_URL);
      customAudio = audio;
      audio.preload = "auto";
      audio.volume = 0;
      audio.loop = false;

      let fellBack = false;
      const fallbackOnce = () => {
        if (fellBack || !isPlaying || customAudio !== audio) return;
        fellBack = true;
        customAudio = null;
        startSynthFallback();
      };

      audio.addEventListener("error", fallbackOnce, { once: true });

      const beginClip = () => {
        if (!isPlaying || customAudio !== audio) return;
        try {
          if (Number.isFinite(audio.duration) && audio.duration > START_OFFSET_SEC) {
            audio.currentTime = START_OFFSET_SEC;
          }
        } catch (_) {}

        audio.play().then(() => {
          if (!isPlaying || customAudio !== audio) return;

          /* Smooth cosine-eased fade-in over FADE_IN_SEC (zero jitter, light 50ms interval) */
          const fadeInStart = performance.now();
          const fadeInTimer = window.setInterval(() => {
            if (!isPlaying || customAudio !== audio) {
              window.clearInterval(fadeInTimer);
              return;
            }
            const t = Math.min(1, (performance.now() - fadeInStart) / (FADE_IN_SEC * 1000));
            const eased = 0.5 - 0.5 * Math.cos(t * Math.PI);
            audio.volume = targetVol * eased;
            if (t >= 1) window.clearInterval(fadeInTimer);
          }, 50);

          /* Smooth cosine-eased fade-out over FADE_OUT_SEC before stopping at 2:20 */
          fadeTimer = window.setTimeout(() => {
            const startVol = audio.volume || targetVol;
            const fadeOutStart = performance.now();
            const fadeOutTimer = window.setInterval(() => {
              if (!isPlaying || customAudio !== audio) {
                window.clearInterval(fadeOutTimer);
                return;
              }
              const t = Math.min(1, (performance.now() - fadeOutStart) / (FADE_OUT_SEC * 1000));
              const eased = 0.5 + 0.5 * Math.cos(t * Math.PI);
              audio.volume = Math.max(0, startVol * eased);
              if (t >= 1) window.clearInterval(fadeOutTimer);
            }, 50);
          }, Math.max(0, (DURATION_SEC - FADE_OUT_SEC) * 1000));

          stopTimer = window.setTimeout(stopPlayback, DURATION_SEC * 1000 + 120);
        }).catch(fallbackOnce);
      };

      if (audio.readyState >= 1) {
        beginClip();
      } else {
        audio.addEventListener("loadedmetadata", beginClip, { once: true });
      }
      return;
    }

    startSynthFallback();
  }

  /*
   * Public Controller Exposed to js/app.js
   */
  window.JazzController = {
    toggle(onChange) {
      if (typeof onChange === "function") {
        onStateChangeCallback = onChange;
      }
      if (isPlaying) {
        stopPlayback();
      } else {
        startPlayback();
      }
      return isPlaying;
    },
    stop() {
      stopPlayback();
    },
    isPlaying() {
      return isPlaying;
    }
  };
})();
