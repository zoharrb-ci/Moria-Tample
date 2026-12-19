import { STATIONS } from '../data/content';

interface SpatialSource {
  id: string;
  panner: PannerNode;
  gain: GainNode;
  cleanup: () => void;
}

/**
 * Dynamic 3D spatial Web Audio engine.
 * Positions an ambient HRTF PannerNode at Mount Moriah and each of the 4 gates,
 * and continuously tracks the player's position and heading via AudioListener.
 */
export class SpatialAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sources: SpatialSource[] = [];
  private shimmerInterval: number | null = null;
  private unlocked = false;
  private muted = false;
  private volume = 0.65;
  private integrationBoost = false;

  public unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;

    try {
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      this.buildAmbientZones();
      this.unlocked = true;
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Fail gracefully if audio is restricted
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.08);
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  public setIntegrationBoost(active: boolean): void {
    this.integrationBoost = active;
    if (active && this.ctx) {
      this.playIntegrationChord();
    }
  }

  public updateListener(x: number, y: number, z: number, yaw: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const listener = this.ctx.listener;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const t = this.ctx.currentTime;

    if (listener.positionX) {
      listener.positionX.setTargetAtTime(x, t, 0.06);
      listener.positionY.setTargetAtTime(y + 1.8, t, 0.06);
      listener.positionZ.setTargetAtTime(z, t, 0.06);
      listener.forwardX.setTargetAtTime(fx, t, 0.06);
      listener.forwardY.setTargetAtTime(0, t, 0.06);
      listener.forwardZ.setTargetAtTime(fz, t, 0.06);
      listener.upX.setTargetAtTime(0, t, 0.06);
      listener.upY.setTargetAtTime(1, t, 0.06);
      listener.upZ.setTargetAtTime(0, t, 0.06);
    } else if (typeof listener.setPosition === 'function') {
      listener.setPosition(x, y + 1.8, z);
      listener.setOrientation(fx, 0, fz, 0, 1, 0);
    }
  }

  private createPanner(x: number, y: number, z: number, refDist = 7, maxDist = 60): PannerNode {
    const panner = this.ctx!.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = refDist;
    panner.maxDistance = maxDist;
    panner.rolloffFactor = 1.15;
    if (panner.positionX) {
      panner.positionX.value = x;
      panner.positionY.value = y;
      panner.positionZ.value = z;
    } else if (typeof panner.setPosition === 'function') {
      panner.setPosition(x, y, z);
    }
    return panner;
  }

  private createNoiseBuffer(seconds = 3): AudioBuffer {
    const length = Math.floor(this.ctx!.sampleRate * seconds);
    const buffer = this.ctx!.createBuffer(1, length, this.ctx!.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Warm pink-ish noise smoothing
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 2.4;
    }
    return buffer;
  }

  private buildAmbientZones(): void {
    if (!this.ctx || !this.masterGain) return;
    const noiseBuf = this.createNoiseBuffer(4);

    // 1. Mount Moriah central sanctuary warm harmonic drone
    {
      const panner = this.createPanner(0, 8, -16, 10, 75);
      const gain = this.ctx.createGain();
      gain.gain.value = 0.09;
      panner.connect(gain);
      gain.connect(this.masterGain);

      const osc1 = this.ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.value = 130.81; // C3
      const osc2 = this.ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 196.0; // G3
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(panner);
      osc1.start();
      osc2.start();

      this.sources.push({
        id: 'temple',
        panner,
        gain,
        cleanup: () => {
          osc1.stop();
          osc2.stop();
        },
      });
    }

    // 2. Station 0 — Foundation Stone & Laver (flowing water + deep earth tone)
    {
      const s = STATIONS[0];
      const panner = this.createPanner(s.pos.x, 2, s.pos.z, 6, 48);
      const gain = this.ctx.createGain();
      gain.gain.value = 0.14;
      panner.connect(gain);
      gain.connect(this.masterGain);

      const water = this.ctx.createBufferSource();
      water.buffer = noiseBuf;
      water.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 680;
      bp.Q.value = 0.9;
      const waterGain = this.ctx.createGain();
      waterGain.gain.value = 0.55;
      water.connect(bp);
      bp.connect(waterGain);
      waterGain.connect(panner);
      water.start();

      const earthOsc = this.ctx.createOscillator();
      earthOsc.type = 'sine';
      earthOsc.frequency.value = 98.0; // G2 grounding
      const earthGain = this.ctx.createGain();
      earthGain.gain.value = 0.28;
      earthOsc.connect(earthGain);
      earthGain.connect(panner);
      earthOsc.start();

      this.sources.push({
        id: 'station_0',
        panner,
        gain,
        cleanup: () => {
          water.stop();
          earthOsc.stop();
        },
      });
    }

    // 3. Station 1 — Choshen Mishpat (crystal harmonic shimmer emitter)
    {
      const s = STATIONS[1];
      const panner = this.createPanner(s.pos.x, 3, s.pos.z, 6, 48);
      const gain = this.ctx.createGain();
      gain.gain.value = 0.15;
      panner.connect(gain);
      gain.connect(this.masterGain);

      const crystalPad = this.ctx.createOscillator();
      crystalPad.type = 'sine';
      crystalPad.frequency.value = 293.66; // D4
      const cpGain = this.ctx.createGain();
      cpGain.gain.value = 0.08;
      crystalPad.connect(cpGain);
      cpGain.connect(panner);
      crystalPad.start();

      this.sources.push({
        id: 'station_1',
        panner,
        gain,
        cleanup: () => {
          crystalPad.stop();
        },
      });

      const chimeScale = [587.33, 659.25, 783.99, 880.0, 1046.5];
      this.shimmerInterval = window.setInterval(() => {
        if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
        const freq = chimeScale[Math.floor(Math.random() * chimeScale.length)];
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        env.gain.setValueAtTime(0.001, now);
        env.gain.linearRampToValueAtTime(this.integrationBoost ? 0.14 : 0.08, now + 0.08);
        env.gain.exponentialRampToValueAtTime(0.0008, now + 1.8);
        osc.connect(env);
        env.connect(panner);
        osc.start(now);
        osc.stop(now + 1.9);
      }, 2100);
    }

    // 4. Station 2 — Balance Bridge & Ma'amadot (open mountain wind + rhythmic pulse)
    {
      const s = STATIONS[2];
      const panner = this.createPanner(s.pos.x, 3, s.pos.z, 6, 48);
      const gain = this.ctx.createGain();
      gain.gain.value = 0.14;
      panner.connect(gain);
      gain.connect(this.masterGain);

      const wind = this.ctx.createBufferSource();
      wind.buffer = noiseBuf;
      wind.loop = true;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 340;
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 0.18;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 140;
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);
      wind.connect(lp);
      lp.connect(panner);
      wind.start();
      lfo.start();

      this.sources.push({
        id: 'station_2',
        panner,
        gain,
        cleanup: () => {
          wind.stop();
          lfo.stop();
        },
      });
    }

    // 5. Station 3 — Menorah & Incense (warm flame shimmer + harmonic pad)
    {
      const s = STATIONS[3];
      const panner = this.createPanner(s.pos.x, 3, s.pos.z, 6, 48);
      const gain = this.ctx.createGain();
      gain.gain.value = 0.13;
      panner.connect(gain);
      gain.connect(this.masterGain);

      const fire = this.ctx.createBufferSource();
      fire.buffer = noiseBuf;
      fire.loop = true;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 1150;
      hp.Q.value = 1.6;
      const fireGain = this.ctx.createGain();
      fireGain.gain.value = 0.25;
      fire.connect(hp);
      hp.connect(fireGain);
      fireGain.connect(panner);
      fire.start();

      const chordA = this.ctx.createOscillator();
      chordA.type = 'sine';
      chordA.frequency.value = 220.0; // A3
      const chordB = this.ctx.createOscillator();
      chordB.type = 'sine';
      chordB.frequency.value = 329.63; // E4
      const cGain = this.ctx.createGain();
      cGain.gain.value = 0.14;
      chordA.connect(cGain);
      chordB.connect(cGain);
      cGain.connect(panner);
      chordA.start();
      chordB.start();

      this.sources.push({
        id: 'station_3',
        panner,
        gain,
        cleanup: () => {
          fire.stop();
          chordA.stop();
          chordB.stop();
        },
      });
    }
  }

  public playChime(freq = 523.25, duration = 0.42, gainLevel = 0.14): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2, now);
      const ovGain = this.ctx.createGain();
      ovGain.gain.value = 0.16;

      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(gainLevel, now + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(env);
      overtone.connect(ovGain);
      ovGain.connect(env);
      env.connect(this.masterGain);
      osc.start(now);
      overtone.start(now);
      osc.stop(now + duration + 0.05);
      overtone.stop(now + duration + 0.05);
    } catch {
      // ignore
    }
  }

  public playSuccess(): void {
    this.playChime(523.25, 0.35, 0.14);
    window.setTimeout(() => this.playChime(659.25, 0.45, 0.13), 110);
    window.setTimeout(() => this.playChime(783.99, 0.65, 0.15), 220);
  }

  public playError(): void {
    this.playChime(210, 0.28, 0.12);
    window.setTimeout(() => this.playChime(175, 0.34, 0.11), 90);
  }

  public playSplash(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    try {
      const bufSize = Math.floor(this.ctx.sampleRate * 0.38);
      const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufSize, 1.4);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 720;
      const g = this.ctx.createGain();
      g.gain.value = 0.22;
      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      src.start();
    } catch {
      // ignore
    }
  }

  public playIntegrationChord(): void {
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];
    notes.forEach((f, i) => {
      window.setTimeout(() => this.playChime(f, 1.8, 0.11), i * 110);
    });
  }

  public dispose(): void {
    if (this.shimmerInterval !== null) {
      window.clearInterval(this.shimmerInterval);
      this.shimmerInterval = null;
    }
    this.sources.forEach((s) => {
      try {
        s.cleanup();
      } catch {
        // ignore
      }
    });
    this.sources = [];
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.masterGain = null;
    this.unlocked = false;
  }
}
