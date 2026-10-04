/**
 * 403 Ancient Greek Sacred & Tenebrous Sound Engine
 * Dynamic, evolving dark cinematic soundscape:
 * - Shifting ancient modal chord progressions (D Dorian, A Phrygian, Bb Lydian)
 * - Occasional resonant sacred bronze bell tones and singing bowl harmonics
 * - Subterranean ritual heartbeat pulses
 * - Vocal formant oracle sweeps and spatial stereo movement
 */

interface ChordProgression {
  bass: number;
  pad1: number;
  pad2: number;
  pad3: number;
  air: number;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterCompressor: DynamicsCompressorNode | null = null;
  private isMuted: boolean = false;
  private masterAmbientGain: GainNode | null = null;
  private isAmbientPlaying: boolean = false;

  // Canción personalizada por evento (subida desde King) — cuando existe,
  // reemplaza el paisaje sonoro sintetizado en vez de sonar junto a él.
  private customTrackEl: HTMLAudioElement | null = null;
  private customTrackUrl: string | null = null;

  // Active oscillator nodes for ambient pads
  private bassOsc: OscillatorNode | null = null;
  private pad1Osc: OscillatorNode | null = null;
  private pad2Osc: OscillatorNode | null = null;
  private pad3Osc: OscillatorNode | null = null;
  private airOsc: OscillatorNode | null = null;

  private bassGain: GainNode | null = null;
  private pad1Gain: GainNode | null = null;
  private pad2Gain: GainNode | null = null;
  private pad3Gain: GainNode | null = null;
  private airGain: GainNode | null = null;

  private formantFilter: BiquadFilterNode | null = null;
  private noiseNode: AudioBufferSourceNode | null = null;

  // Event timers for dynamic evolution
  private progressionTimer: ReturnType<typeof setInterval> | null = null;
  private bellTimer: ReturnType<typeof setTimeout> | null = null;
  private pulseTimer: ReturnType<typeof setInterval> | null = null;
  private currentChordIndex: number = 0;

  // Evolving Chords (Hz frequencies for D Minor / Dorian / Phrygian ritual modalities)
  private readonly chordModes: ChordProgression[] = [
    // 1. D Minor Mystery (D2 73.4, A2 110, F3 174.6, C4 261.6, E4 329.6)
    { bass: 73.42, pad1: 110.0, pad2: 174.61, pad3: 261.63, air: 329.63 },
    // 2. Bb Maj7 Sublime Dark (Bb1 58.27, F2 87.31, D3 146.83, A3 220.0, F4 349.23)
    { bass: 58.27, pad1: 87.31, pad2: 146.83, pad3: 220.0, air: 349.23 },
    // 3. G Dorian Sacred (G1 49.0, D2 73.42, Bb2 116.54, F3 174.61, D4 293.66)
    { bass: 49.0, pad1: 73.42, pad2: 116.54, pad3: 174.61, air: 293.66 },
    // 4. A Phrygian Oracle Tension (A1 55.0, E2 82.41, Bb2 116.54, G3 196.0, E4 329.63)
    { bass: 55.0, pad1: 82.41, pad2: 116.54, pad3: 196.0, air: 329.63 },
    // 5. C Lydian Nocturne (C2 65.41, G2 98.0, E3 164.81, B3 246.94, D4 293.66)
    { bass: 65.41, pad1: 98.0, pad2: 164.81, pad3: 246.94, air: 293.66 }
  ];

  constructor() {
    // Initialized on user interaction
  }

  private initContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        // Master Limiter / Compressor prevents any digital saturation or clipping
        this.masterCompressor = this.ctx.createDynamicsCompressor();
        this.masterCompressor.threshold.setValueAtTime(-18, this.ctx.currentTime);
        this.masterCompressor.knee.setValueAtTime(12, this.ctx.currentTime);
        this.masterCompressor.ratio.setValueAtTime(4, this.ctx.currentTime);
        this.masterCompressor.attack.setValueAtTime(0.01, this.ctx.currentTime);
        this.masterCompressor.release.setValueAtTime(0.25, this.ctx.currentTime);
        this.masterCompressor.connect(this.ctx.destination);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  private getDestination(): AudioNode {
    return this.masterCompressor || (this.ctx ? this.ctx.destination : null as unknown as AudioNode);
  }

  // El beep real de censura (1000Hz, el tono clásico de TV) — de la
  // nada, mientras alguien navega la página UNCENSORED.
  public playCensorshipBeep() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(1000, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.01);
    gain.gain.setValueAtTime(0.12, now + 0.28);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    osc.connect(gain);
    gain.connect(this.getDestination());

    osc.start(now);
    osc.stop(now + 0.35);
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (this.isMuted) {
      this.stopAmbient();
      if (this.customTrackEl) this.customTrackEl.pause();
    } else {
      if (this.customTrackUrl) {
        // Si esta ciudad tiene canción propia, se reanuda esa — no el
        // paisaje sonoro genérico — al desmutear.
        this.customTrackEl?.play().catch(() => {});
      } else {
        this.startAmbient();
      }
    }
    return !this.isMuted;
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  // ¿Ya hay algo sonando (el paisaje genérico o una canción propia)? — se
  // usa para que el "gatillo" global del primer click de toda la app no
  // le gane al click específico de romper la máscara de una ciudad.
  public isSoundActive(): boolean {
    return this.isAmbientPlaying || (this.customTrackEl !== null && !this.customTrackEl.paused);
  }

  /**
   * Canción personalizada de esta ciudad (subida desde King). Reemplaza al
   * paisaje sonoro sintetizado — se llama desde el mismo click de "romper
   * la máscara" que ya inicia el ambiente, para respetar la política de
   * autoplay de los navegadores (necesita un gesto real del usuario).
   */
  public playCustomTrack(url: string, volume: number = 0.35) {
    // Si ya está sonando exactamente esta misma canción, no reinicia nada.
    if (this.customTrackUrl === url && this.customTrackEl && !this.customTrackEl.paused) {
      return;
    }

    this.stopAmbient();
    this.stopCustomTrack();

    this.customTrackUrl = url;
    const el = new Audio(url);
    el.loop = true;
    el.volume = volume;
    this.customTrackEl = el;

    if (!this.isMuted) {
      el.play().catch(() => {
        // Autoplay bloqueado (poco común, ya que esto se llama desde un
        // click) — queda listo para sonar en la próxima interacción.
      });
    }
  }

  public stopCustomTrack() {
    if (this.customTrackEl) {
      this.customTrackEl.pause();
      this.customTrackEl.src = '';
      this.customTrackEl = null;
    }
    this.customTrackUrl = null;
  }

  /**
   * Ambient: Dynamic Living Sanctuary Soundscape
   * Continuous morphing harmony + intermittent ceremonial bells and subterranean pulses
   */
  public startAmbient() {
    if (this.isMuted || this.isAmbientPlaying) return;
    // Si venía sonando la canción propia de otra ciudad, se detiene antes
    // de arrancar el paisaje sonoro genérico — nunca deben sonar juntos.
    this.stopCustomTrack();
    try {
      this.initContext();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      
      // Master ambient gain with smooth, warm entry
      this.masterAmbientGain = this.ctx.createGain();
      this.masterAmbientGain.gain.setValueAtTime(0.0001, now);
      this.masterAmbientGain.gain.exponentialRampToValueAtTime(0.20, now + 3.0);
      this.masterAmbientGain.connect(this.getDestination());

      const initialChord = this.chordModes[0];
      this.currentChordIndex = 0;

      // 1. Subterranean Bass Drone (Sine + slow drift)
      this.bassOsc = this.ctx.createOscillator();
      this.bassGain = this.ctx.createGain();
      const bassFilter = this.ctx.createBiquadFilter();
      this.bassOsc.type = 'sine';
      this.bassOsc.frequency.setValueAtTime(initialChord.bass, now);
      bassFilter.type = 'lowpass';
      bassFilter.frequency.setValueAtTime(160, now);
      this.bassGain.gain.setValueAtTime(0.16, now);
      this.bassOsc.connect(bassFilter);
      bassFilter.connect(this.bassGain);
      this.bassGain.connect(this.masterAmbientGain);
      this.bassOsc.start(now);

      // 2. Pad 1 (Low Mid Harmonic Triangle)
      this.pad1Osc = this.ctx.createOscillator();
      this.pad1Gain = this.ctx.createGain();
      const pad1Filter = this.ctx.createBiquadFilter();
      this.pad1Osc.type = 'triangle';
      this.pad1Osc.frequency.setValueAtTime(initialChord.pad1, now);
      pad1Filter.type = 'lowpass';
      pad1Filter.frequency.setValueAtTime(320, now);
      this.pad1Gain.gain.setValueAtTime(0.10, now);
      this.pad1Osc.connect(pad1Filter);
      pad1Filter.connect(this.pad1Gain);
      this.pad1Gain.connect(this.masterAmbientGain);
      this.pad1Osc.start(now);

      // 3. Pad 2 (Formant Voice Sweeper - Mid Range)
      this.pad2Osc = this.ctx.createOscillator();
      this.pad2Gain = this.ctx.createGain();
      this.formantFilter = this.ctx.createBiquadFilter();
      this.pad2Osc.type = 'sine';
      this.pad2Osc.frequency.setValueAtTime(initialChord.pad2, now);
      this.formantFilter.type = 'bandpass';
      this.formantFilter.frequency.setValueAtTime(450, now);
      this.formantFilter.Q.setValueAtTime(2.2, now);
      this.pad2Gain.gain.setValueAtTime(0.09, now);
      
      // Slow vocal filter sweep
      const sweepLfo = this.ctx.createOscillator();
      const sweepGain = this.ctx.createGain();
      sweepLfo.frequency.setValueAtTime(0.07, now);
      sweepGain.gain.setValueAtTime(220, now);
      sweepLfo.connect(this.formantFilter.frequency);
      sweepLfo.start(now);

      this.pad2Osc.connect(this.formantFilter);
      this.formantFilter.connect(this.pad2Gain);
      this.pad2Gain.connect(this.masterAmbientGain);
      this.pad2Osc.start(now);

      // 4. Pad 3 (High Ethereal Warmth)
      this.pad3Osc = this.ctx.createOscillator();
      this.pad3Gain = this.ctx.createGain();
      const pad3Filter = this.ctx.createBiquadFilter();
      this.pad3Osc.type = 'sine';
      this.pad3Osc.frequency.setValueAtTime(initialChord.pad3, now);
      pad3Filter.type = 'lowpass';
      pad3Filter.frequency.setValueAtTime(520, now);
      this.pad3Gain.gain.setValueAtTime(0.06, now);
      this.pad3Osc.connect(pad3Filter);
      pad3Filter.connect(this.pad3Gain);
      this.pad3Gain.connect(this.masterAmbientGain);
      this.pad3Osc.start(now);

      // 5. Air Shimmer (Soft ambient high harmonic)
      this.airOsc = this.ctx.createOscillator();
      this.airGain = this.ctx.createGain();
      const airFilter = this.ctx.createBiquadFilter();
      this.airOsc.type = 'sine';
      this.airOsc.frequency.setValueAtTime(initialChord.air, now);
      airFilter.type = 'lowpass';
      airFilter.frequency.setValueAtTime(700, now);
      this.airGain.gain.setValueAtTime(0.04, now);
      this.airOsc.connect(airFilter);
      airFilter.connect(this.airGain);
      this.airGain.connect(this.masterAmbientGain);
      this.airOsc.start(now);

      // 6. Atmospheric Velvet Air (Smooth filtered pink noise)
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let j = 0; j < bufferSize; j++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        output[j] = (b0 + b1 + b2) * 0.04;
      }

      this.noiseNode = this.ctx.createBufferSource();
      this.noiseNode.buffer = noiseBuffer;
      this.noiseNode.loop = true;

      const noiseFilter = this.ctx.createBiquadFilter();
      noiseFilter.type = 'lowpass';
      noiseFilter.frequency.setValueAtTime(260, now);
      noiseFilter.Q.setValueAtTime(1.0, now);

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.02, now);

      this.noiseNode.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(this.masterAmbientGain);
      this.noiseNode.start(now);

      this.isAmbientPlaying = true;

      // Start dynamic progression cycles
      this.startDynamicModulations();

    } catch {
      // Audio policy safety
    }
  }

  /**
   * Schedules live chord morphing, ritual bells, and pulse events
   */
  private startDynamicModulations() {
    this.clearDynamicTimers();

    // 1. Evolving Chord Progression (Morphs every 9 seconds with 4-second silky glide)
    this.progressionTimer = setInterval(() => {
      if (!this.ctx || !this.isAmbientPlaying) return;
      this.currentChordIndex = (this.currentChordIndex + 1) % this.chordModes.length;
      const nextChord = this.chordModes[this.currentChordIndex];
      const now = this.ctx.currentTime;
      const glideDuration = 4.5;

      try {
        if (this.bassOsc) {
          this.bassOsc.frequency.cancelScheduledValues(now);
          this.bassOsc.frequency.exponentialRampToValueAtTime(nextChord.bass, now + glideDuration);
        }
        if (this.pad1Osc) {
          this.pad1Osc.frequency.cancelScheduledValues(now);
          this.pad1Osc.frequency.exponentialRampToValueAtTime(nextChord.pad1, now + glideDuration);
        }
        if (this.pad2Osc) {
          this.pad2Osc.frequency.cancelScheduledValues(now);
          this.pad2Osc.frequency.exponentialRampToValueAtTime(nextChord.pad2, now + glideDuration);
        }
        if (this.pad3Osc) {
          this.pad3Osc.frequency.cancelScheduledValues(now);
          this.pad3Osc.frequency.exponentialRampToValueAtTime(nextChord.pad3, now + glideDuration);
        }
        if (this.airOsc) {
          this.airOsc.frequency.cancelScheduledValues(now);
          this.airOsc.frequency.exponentialRampToValueAtTime(nextChord.air, now + glideDuration);
        }
      } catch {
        // Frequency ramp safe
      }
    }, 9000);

    // 2. Periodic Sacred Chime / Singing Bowl Harmonic (Spontaneously rings every 6-12s)
    const scheduleNextBell = () => {
      const delay = 6000 + Math.random() * 6000;
      this.bellTimer = setTimeout(() => {
        if (this.isAmbientPlaying && !this.isMuted) {
          this.playSacredAtmosphericChime();
          scheduleNextBell();
        }
      }, delay);
    };
    scheduleNextBell();

    // 3. Subterranean Ritual Pulse / Heartbeat (Every 4.5 seconds)
    this.pulseTimer = setInterval(() => {
      if (this.isAmbientPlaying && !this.isMuted) {
        this.playSubterraneanPulse();
      }
    }, 4500);
  }

  /**
   * Plays a delicate, crystalline sacred bell harmonic aligned to the current chord
   */
  private playSacredAtmosphericChime() {
    if (!this.ctx || !this.masterAmbientGain) return;
    try {
      const now = this.ctx.currentTime;
      const currentChord = this.chordModes[this.currentChordIndex];
      // Pick a harmonic from the active mode
      const harmonicPitches = [
        currentChord.pad2 * 2,
        currentChord.pad3 * 2,
        currentChord.air * 1.5,
        currentChord.pad1 * 4
      ];
      const pitch = harmonicPitches[Math.floor(Math.random() * harmonicPitches.length)];

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch, now);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(pitch, now);
      filter.Q.setValueAtTime(8, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterAmbientGain);

      osc.start(now);
      osc.stop(now + 4.0);
    } catch {
      // Safe
    }
  }

  /**
   * Plays a deep, organic sub pulse (like distant ritual drums or the pulse of the subterranean oracle)
   */
  private playSubterraneanPulse() {
    if (!this.ctx || !this.masterAmbientGain) return;
    try {
      const now = this.ctx.currentTime;
      const pOsc = this.ctx.createOscillator();
      const pGain = this.ctx.createGain();

      pOsc.type = 'sine';
      pOsc.frequency.setValueAtTime(46, now);
      pOsc.frequency.exponentialRampToValueAtTime(28, now + 0.8);

      pGain.gain.setValueAtTime(0.0001, now);
      pGain.gain.linearRampToValueAtTime(0.09, now + 0.08);
      pGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);

      pOsc.connect(pGain);
      pGain.connect(this.masterAmbientGain);

      pOsc.start(now);
      pOsc.stop(now + 1.3);
    } catch {
      // Safe
    }
  }

  private clearDynamicTimers() {
    if (this.progressionTimer) {
      clearInterval(this.progressionTimer);
      this.progressionTimer = null;
    }
    if (this.bellTimer) {
      clearTimeout(this.bellTimer);
      this.bellTimer = null;
    }
    if (this.pulseTimer) {
      clearInterval(this.pulseTimer);
      this.pulseTimer = null;
    }
  }

  public stopAmbient() {
    this.clearDynamicTimers();
    if (!this.isAmbientPlaying || !this.ctx || !this.masterAmbientGain) return;
    try {
      const now = this.ctx.currentTime;
      this.masterAmbientGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
      setTimeout(() => {
        const nodesToStop = [this.bassOsc, this.pad1Osc, this.pad2Osc, this.pad3Osc, this.airOsc, this.noiseNode];
        nodesToStop.forEach(n => {
          try { n?.stop(); n?.disconnect(); } catch {}
        });
        this.bassOsc = null;
        this.pad1Osc = null;
        this.pad2Osc = null;
        this.pad3Osc = null;
        this.airOsc = null;
        this.noiseNode = null;
        this.masterAmbientGain?.disconnect();
        this.isAmbientPlaying = false;
      }, 1200);
    } catch {
      this.isAmbientPlaying = false;
    }
  }

  /**
   * PLAY BUTTON / RITUAL:
   * Smooth, deep temple knell and solemn resonance with balanced levels.
   */
  public playGreekOlymposRitual() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dest = this.getDestination();

      // 1. Deep Subterranean Seismic Impact
      const subOsc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(70, now);
      subOsc.frequency.exponentialRampToValueAtTime(28, now + 1.0);

      subGain.gain.setValueAtTime(0.28, now);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);

      subOsc.connect(subGain);
      subGain.connect(dest);
      subOsc.start(now);
      subOsc.stop(now + 1.5);

      // 2. Bronze Sanctuary Bell
      const bellPartials = [
        { ratio: 1.0, gain: 0.18, decay: 2.8 },
        { ratio: 1.5, gain: 0.10, decay: 2.2 },
        { ratio: 1.98, gain: 0.08, decay: 1.8 },
        { ratio: 2.44, gain: 0.05, decay: 1.4 },
      ];

      const bellBaseFreq = 108;

      bellPartials.forEach(p => {
        if (!this.ctx) return;
        const bOsc = this.ctx.createOscillator();
        const bGain = this.ctx.createGain();
        const bFilter = this.ctx.createBiquadFilter();

        bOsc.type = 'sine';
        bOsc.frequency.setValueAtTime(bellBaseFreq * p.ratio, now);

        bFilter.type = 'lowpass';
        bFilter.frequency.setValueAtTime(900, now);
        bFilter.frequency.exponentialRampToValueAtTime(220, now + p.decay);

        bGain.gain.setValueAtTime(p.gain, now);
        bGain.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);

        bOsc.connect(bFilter);
        bFilter.connect(bGain);
        bGain.connect(dest);

        bOsc.start(now);
        bOsc.stop(now + p.decay + 0.1);
      });

      // 3. Dark Choir Chord
      const choirFreqs = [144, 216, 256.8];
      choirFreqs.forEach((freq, i) => {
        if (!this.ctx) return;
        const cOsc = this.ctx.createOscillator();
        const cGain = this.ctx.createGain();
        const cFilter = this.ctx.createBiquadFilter();

        cOsc.type = 'sine';
        cOsc.frequency.setValueAtTime(freq, now + 0.05);

        cFilter.type = 'lowpass';
        cFilter.frequency.setValueAtTime(360, now);

        cGain.gain.setValueAtTime(0.0001, now + 0.05);
        cGain.gain.linearRampToValueAtTime(0.035 / (i + 1), now + 0.4);
        cGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);

        cOsc.connect(cFilter);
        cFilter.connect(cGain);
        cGain.connect(dest);

        cOsc.start(now + 0.05);
        cOsc.stop(now + 2.6);
      });

    } catch {
      // Audio playback safety
    }
  }

  /**
   * TENEBROUS BUTTON CLICK:
   * Soft stone monolith latch / subtle tactile feedback.
   */
  public playClick() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dest = this.getDestination();

      const thudOsc = this.ctx.createOscillator();
      const thudGain = this.ctx.createGain();
      thudOsc.type = 'sine';
      thudOsc.frequency.setValueAtTime(80, now);
      thudOsc.frequency.exponentialRampToValueAtTime(30, now + 0.07);

      thudGain.gain.setValueAtTime(0.20, now);
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

      thudOsc.connect(thudGain);
      thudGain.connect(dest);
      thudOsc.start(now);
      thudOsc.stop(now + 0.08);

    } catch {
      // Ignore
    }
  }

  public playSuccess() {
    this.playSuccessRitual();
  }

  /**
   * Voz real diciendo "No todos entran" — suena justo cuando alguien
   * envía su solicitud de acceso de verdad (no en el honeypot para
   * bots). Baja el volumen de lo que esté sonando de fondo (canción
   * propia o paisaje sonoro genérico) mientras habla la voz, y lo
   * regresa a su volumen normal cuando termina — así no se pisan.
   */
  public playNoTodosEntranVoice() {
    if (this.isMuted) return;

    const DUCK_FACTOR = 0.12; // qué tan abajo baja el fondo mientras habla la voz
    const FADE_SECONDS = 0.3;

    // Baja la canción propia (si hay una sonando).
    const originalTrackVolume = this.customTrackEl?.volume ?? null;
    if (this.customTrackEl) {
      this.customTrackEl.volume = originalTrackVolume! * DUCK_FACTOR;
    }

    // Baja el paisaje sonoro sintetizado (si es el que está sonando).
    if (this.masterAmbientGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterAmbientGain.gain.cancelScheduledValues(now);
      this.masterAmbientGain.gain.setTargetAtTime(0.20 * DUCK_FACTOR, now, FADE_SECONDS / 3);
    }

    const restoreVolumes = () => {
      if (this.customTrackEl && originalTrackVolume !== null) {
        this.customTrackEl.volume = originalTrackVolume;
      }
      if (this.masterAmbientGain && this.ctx) {
        const now = this.ctx.currentTime;
        this.masterAmbientGain.gain.cancelScheduledValues(now);
        this.masterAmbientGain.gain.setTargetAtTime(0.20, now, FADE_SECONDS / 3);
      }
    };

    try {
      const el = new Audio('/no-todos-entran.mp3');
      el.volume = 0.9;
      el.addEventListener('ended', restoreVolumes);
      // Respaldo por si 'ended' nunca dispara (ej. el audio falla a medias).
      el.addEventListener('loadedmetadata', () => {
        setTimeout(restoreVolumes, (el.duration || 8) * 1000 + 300);
      });
      el.play().catch(() => {
        restoreVolumes();
      });
    } catch {
      restoreVolumes();
    }
  }

  /**
   * Delicate crystal / titanium tick on hover
   */
  public playHover() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dest = this.getDestination();

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(880 + Math.random() * 220, now);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1200, now);
      filter.Q.setValueAtTime(4, now);

      gain.gain.setValueAtTime(0.015, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.045);
    } catch {
      // Safe
    }
  }

  /**
   * Warm button hover breath / air tone
   */
  public playButtonHover() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dest = this.getDestination();

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.08);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(300, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.02, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.1);
    } catch {
      // Safe
    }
  }

  /**
   * Tactile input keystroke tap (dynamic pentatonic pitches)
   */
  public playKeyType() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dest = this.getDestination();

      const pitches = [220, 247.5, 293.6, 329.6, 392, 440];
      const pitch = pitches[Math.floor(Math.random() * pitches.length)];

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.7, now + 0.035);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(800, now);

      gain.gain.setValueAtTime(0.025, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.04);
    } catch {
      // Safe
    }
  }

  /**
   * Portal transition sound when changing screen views
   */
  public playPortalTransition() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dest = this.getDestination();

      // Sweeping ether air
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(120, now);
      osc.frequency.exponentialRampToValueAtTime(360, now + 0.3);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.7);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(300, now);
      filter.frequency.exponentialRampToValueAtTime(600, now + 0.35);
      filter.frequency.exponentialRampToValueAtTime(150, now + 0.7);
      filter.Q.setValueAtTime(2.0, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.75);
    } catch {
      // Safe
    }
  }

  /**
   * Grand ceremonial success / access granted fanfare
   */
  public playSuccessRitual() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dest = this.getDestination();

      // Deep sub bloom
      const sub = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(65, now);
      sub.frequency.exponentialRampToValueAtTime(32, now + 1.2);
      subGain.gain.setValueAtTime(0.25, now);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
      sub.connect(subGain);
      subGain.connect(dest);
      sub.start(now);
      sub.stop(now + 1.4);

      // Ascending Dorian triad (D4, F4, A4, C5, D5)
      const triad = [293.66, 349.23, 440.0, 523.25, 587.33];
      triad.forEach((freq, i) => {
        if (!this.ctx) return;
        const noteOsc = this.ctx.createOscillator();
        const noteGain = this.ctx.createGain();
        const noteFilter = this.ctx.createBiquadFilter();

        const delay = i * 0.08;
        noteOsc.type = 'sine';
        noteOsc.frequency.setValueAtTime(freq, now + delay);

        noteFilter.type = 'lowpass';
        noteFilter.frequency.setValueAtTime(1200, now + delay);

        noteGain.gain.setValueAtTime(0.0001, now + delay);
        noteGain.gain.linearRampToValueAtTime(0.07 / (i * 0.3 + 1), now + delay + 0.04);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 1.8);

        noteOsc.connect(noteFilter);
        noteFilter.connect(noteGain);
        noteGain.connect(dest);

        noteOsc.start(now + delay);
        noteOsc.stop(now + delay + 1.9);
      });
    } catch {
      // Safe
    }
  }

  /**
   * Heavy stone gateway opening
   */
  public playModalOpen() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dest = this.getDestination();

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(60, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.25);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(240, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.12, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.45);
    } catch {
      // Safe
    }
  }

  /**
   * Heavy stone lock / gateway close
   */
  public playModalClose() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dest = this.getDestination();

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(40, now + 0.15);

      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

      osc.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.2);
    } catch {
      // Safe
    }
  }

  /**
   * Twin crystalline harmonic chime for copy / share
   */
  public playCopySuccess() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dest = this.getDestination();

      [659.25, 987.77].forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const delay = idx * 0.06;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + delay);

        gain.gain.setValueAtTime(0.05, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.6);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(now + delay);
        osc.stop(now + delay + 0.65);
      });
    } catch {
      // Safe
    }
  }

  /**
   * Scanner barcode / QR validation pulse
   */
  public playPassVerify() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dest = this.getDestination();

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(880, now + 0.08);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.Q.setValueAtTime(3.0, now);

      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.3);
    } catch {
      // Safe
    }
  }

  /**
   * Tab switch / filter pill change click
   */
  public playTabSwitch() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dest = this.getDestination();

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.05);

      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

      osc.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.07);
    } catch {
      // Safe
    }
  }

  /**
   * GLITCH / ERROR:
   * Subterranean fracture note.
   */
  // Ruido blanco corto, base de los golpes, el crujido de la puerta y el
  // lacre (sonidos de materia real, no tonos).
  private noiseBuffer(seconds: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  // Un golpe de nudillo sobre madera gruesa (el toque secreto 4-0-3).
  public playKnock() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dest = this.getDestination();

      const body = this.ctx.createOscillator();
      const bodyGain = this.ctx.createGain();
      body.type = 'sine';
      body.frequency.setValueAtTime(190, now);
      body.frequency.exponentialRampToValueAtTime(70, now + 0.09);
      bodyGain.gain.setValueAtTime(0.38, now);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      body.connect(bodyGain);
      bodyGain.connect(dest);
      body.start(now);
      body.stop(now + 0.13);

      const buf = this.noiseBuffer(0.05);
      if (buf) {
        const src = this.ctx.createBufferSource();
        const band = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        src.buffer = buf;
        band.type = 'bandpass';
        band.frequency.setValueAtTime(1100, now);
        band.Q.setValueAtTime(1.4, now);
        g.gain.setValueAtTime(0.32, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        src.connect(band);
        band.connect(g);
        g.connect(dest);
        src.start(now);
      }
    } catch {
      // Ignore
    }
  }

  // La puerta pesada que cede: crujido grave y un golpe sordo al final.
  public playDoorOpen() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dest = this.getDestination();

      const creak = this.ctx.createOscillator();
      const creakFilter = this.ctx.createBiquadFilter();
      const creakGain = this.ctx.createGain();
      creak.type = 'sawtooth';
      creak.frequency.setValueAtTime(62, now);
      for (let i = 1; i <= 12; i++) {
        creak.frequency.linearRampToValueAtTime(58 + Math.random() * 22, now + i * 0.11);
      }
      creakFilter.type = 'bandpass';
      creakFilter.frequency.setValueAtTime(420, now);
      creakFilter.frequency.linearRampToValueAtTime(900, now + 1.3);
      creakFilter.Q.setValueAtTime(6, now);
      creakGain.gain.setValueAtTime(0.0001, now);
      creakGain.gain.exponentialRampToValueAtTime(0.16, now + 0.15);
      creakGain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
      creak.connect(creakFilter);
      creakFilter.connect(creakGain);
      creakGain.connect(dest);
      creak.start(now);
      creak.stop(now + 1.45);

      const boom = this.ctx.createOscillator();
      const boomGain = this.ctx.createGain();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(55, now + 1.25);
      boom.frequency.exponentialRampToValueAtTime(32, now + 2.1);
      boomGain.gain.setValueAtTime(0.0001, now + 1.25);
      boomGain.gain.exponentialRampToValueAtTime(0.32, now + 1.3);
      boomGain.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
      boom.connect(boomGain);
      boomGain.connect(dest);
      boom.start(now + 1.25);
      boom.stop(now + 2.25);
    } catch {
      // Ignore
    }
  }

  // El lacre que se agrieta y se parte: chasquidos secos y un "crack" final.
  public playWaxCrack() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dest = this.getDestination();
      const snaps = [0, 0.07, 0.11, 0.19, 0.24, 0.33];
      snaps.forEach((t, i) => {
        const buf = this.noiseBuffer(0.03);
        if (!buf || !this.ctx) return;
        const src = this.ctx.createBufferSource();
        const hp = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        src.buffer = buf;
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(1800 + Math.random() * 1600, now + t);
        const peak = i === snaps.length - 1 ? 0.42 : 0.12 + Math.random() * 0.1;
        g.gain.setValueAtTime(peak, now + t);
        g.gain.exponentialRampToValueAtTime(0.001, now + t + 0.03);
        src.connect(hp);
        hp.connect(g);
        g.connect(dest);
        src.start(now + t);
      });

      const thump = this.ctx.createOscillator();
      const thumpGain = this.ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(140, now + 0.33);
      thump.frequency.exponentialRampToValueAtTime(60, now + 0.45);
      thumpGain.gain.setValueAtTime(0.22, now + 0.33);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      thump.connect(thumpGain);
      thumpGain.connect(dest);
      thump.start(now + 0.33);
      thump.stop(now + 0.52);
    } catch {
      // Ignore
    }
  }

  public playGlitch() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const dest = this.getDestination();

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(50, now);
      osc.frequency.setValueAtTime(38, now + 0.06);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(200, now);

      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(dest);

      osc.start(now);
      osc.stop(now + 0.26);
    } catch {
      // Ignore
    }
  }
}

export const sound = new SoundEngine();

