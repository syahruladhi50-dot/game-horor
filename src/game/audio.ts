import { PlayerStance } from './types';

export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.75;
  private ambientRunning = false;
  private ambientNodes: AudioNode[] = [];
  private lastHeartbeatAt = 0;

  public init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.volume;
    this.masterGain.connect(this.ctx.destination);

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.28;
    this.ambientGain.connect(this.masterGain);

    // Pre-bake 3-second noise buffer for wind, footsteps, and static
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 3;
    this.noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.12;
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.volume,
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  public startAmbient(): void {
    this.init();
    if (!this.ctx || !this.ambientGain || !this.noiseBuffer || this.ambientRunning)
      return;

    this.ambientRunning = true;
    const now = this.ctx.currentTime;

    // 1. Howling wind through broken windows
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.setValueAtTime(240, now);
    windFilter.Q.setValueAtTime(3.2, now);

    const windLfo = this.ctx.createOscillator();
    windLfo.frequency.value = 0.11;
    const windLfoGain = this.ctx.createGain();
    windLfoGain.gain.value = 140;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);

    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.55;

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.ambientGain);
    windSrc.start();
    windLfo.start();

    // 2. Sub-bass horror house drone
    const drone1 = this.ctx.createOscillator();
    drone1.type = 'sawtooth';
    drone1.frequency.value = 44;

    const drone2 = this.ctx.createOscillator();
    drone2.type = 'triangle';
    drone2.frequency.value = 46.2; // Eerie slow beating

    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 115;

    const droneGain = this.ctx.createGain();
    droneGain.gain.value = 0.18;

    drone1.connect(droneFilter);
    drone2.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(this.ambientGain);
    drone1.start();
    drone2.start();

    this.ambientNodes.push(windSrc, windLfo, drone1, drone2);
  }

  public setAmbientLevel(level: number): void {
    if (!this.ctx || !this.ambientGain) return;
    this.ambientGain.gain.setTargetAtTime(
      level,
      this.ctx.currentTime,
      0.25,
    );
  }

  public playFootstep(stance: PlayerStance): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Dull heel thump on old floorboards
    const thump = this.ctx.createOscillator();
    thump.type = 'sine';
    const baseFreq = stance === 'crouching' ? 70 : stance === 'sprinting' ? 110 : 88;
    thump.frequency.setValueAtTime(baseFreq + Math.random() * 14, now);
    thump.frequency.exponentialRampToValueAtTime(28, now + 0.09);

    const thumpGain = this.ctx.createGain();
    const vol = stance === 'crouching' ? 0.09 : stance === 'sprinting' ? 0.28 : 0.17;
    thumpGain.gain.setValueAtTime(vol, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    thump.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.12);

    // Wood dust scuff
    const scuff = this.ctx.createBufferSource();
    scuff.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 700 + Math.random() * 400;
    filter.Q.value = 1.4;

    const scuffGain = this.ctx.createGain();
    scuffGain.gain.setValueAtTime(vol * 0.65, now);
    scuffGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    scuff.connect(filter);
    filter.connect(scuffGain);
    scuffGain.connect(this.masterGain);
    scuff.start(now, Math.random() * 1.5, 0.09);

    // Occasional old floorboard creak
    if (Math.random() < (stance === 'crouching' ? 0.12 : 0.35)) {
      const creak = this.ctx.createOscillator();
      creak.type = 'sawtooth';
      creak.frequency.setValueAtTime(190 + Math.random() * 90, now);
      creak.frequency.linearRampToValueAtTime(135 + Math.random() * 40, now + 0.18);

      const creakFilter = this.ctx.createBiquadFilter();
      creakFilter.type = 'bandpass';
      creakFilter.frequency.value = 420;
      creakFilter.Q.value = 6;

      const creakGain = this.ctx.createGain();
      creakGain.gain.setValueAtTime(0.001, now);
      creakGain.gain.linearRampToValueAtTime(vol * 0.25, now + 0.04);
      creakGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      creak.connect(creakFilter);
      creakFilter.connect(creakGain);
      creakGain.connect(this.masterGain);
      creak.start(now);
      creak.stop(now + 0.21);
    }
  }

  public playFlashlightClick(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1600, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.03);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playDoorCreak(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.linearRampToValueAtTime(220, now + 0.25);
    osc.frequency.linearRampToValueAtTime(115, now + 0.72);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(460, now);
    bp.Q.setValueAtTime(8, now);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.1);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

    osc.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.82);
  }

  public playDoorLocked(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [0, 0.09].forEach((offset) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, now + offset);
      osc.frequency.exponentialRampToValueAtTime(95, now + offset + 0.06);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.07);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.08);
    });
  }

  public playItemPickup(kind: 'key' | 'battery' | 'clue'): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (kind === 'key') {
      [980, 1340, 1760].forEach((freq, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.055);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.16, now + idx * 0.055);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.24);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + idx * 0.055);
        osc.stop(now + idx * 0.055 + 0.25);
      });
    } else if (kind === 'battery') {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.14);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.2, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.2);
    } else {
      // Clue paper rustle
      if (!this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1400;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.masterGain);
      src.start(now, 0.2, 0.24);
    }
  }

  public playPuzzleClick(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.04);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playPuzzleUnlock(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [220, 330, 440].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, now + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.35);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.36);
    });
  }

  public playFlickerBuzz(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playMysteryCreak(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95 + Math.random() * 40, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 1.1);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.25);
  }

  public playMonsterStep(distance: number): void {
    if (!this.ctx || !this.masterGain) return;
    const att = Math.max(0, 1 - distance / 18);
    if (att <= 0.02) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(68, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32 * att * att, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playMonsterGrowl(distance: number, chasing: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const att = Math.max(0.05, 1 - distance / 22);
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(chasing ? 165 : 88, now);
    osc.frequency.linearRampToValueAtTime(chasing ? 240 : 62, now + 0.45);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.9);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(chasing ? 680 : 310, now);
    filter.Q.setValueAtTime(4.5, now);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime((chasing ? 0.32 : 0.16) * att, now + 0.1);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.0);
  }

  public tickHeartbeat(dangerLevel: number, nowMs: number): void {
    if (!this.ctx || !this.masterGain || dangerLevel < 0.15) return;
    const interval = 1050 - dangerLevel * 620; // 1050ms down to 430ms
    if (nowMs - this.lastHeartbeatAt < interval) return;
    this.lastHeartbeatAt = nowMs;

    const now = this.ctx.currentTime;
    const vol = 0.1 + dangerLevel * 0.28;

    [0, 0.16].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 58 : 48, now + offset);
      osc.frequency.exponentialRampToValueAtTime(24, now + offset + 0.11);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol * (idx === 0 ? 1 : 0.72), now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.13);
    });
  }

  public playJumpscare(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Dissonant shriek cluster
    [290, 415, 610, 880].forEach((freq) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + 0.85);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.95);
    });

    // Harsh noise burst
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    n.connect(g);
    g.connect(this.masterGain);
    n.start(now, 0, 0.85);
  }

  public playEscape(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [220, 277.18, 329.63, 440].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.12);
      g.gain.linearRampToValueAtTime(0.18, now + idx * 0.12 + 0.15);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 2.2);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 2.3);
    });
  }

  public dispose(): void {
    this.ambientNodes.forEach((n) => {
      try {
        if ('stop' in n && typeof (n as OscillatorNode).stop === 'function') {
          (n as OscillatorNode).stop();
        }
        n.disconnect();
      } catch {
        // ignore already stopped
      }
    });
    this.ambientNodes = [];
    this.ambientRunning = false;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
