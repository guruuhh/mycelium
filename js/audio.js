(function (global) {
  "use strict";

  const STORAGE_AUDIO_KEY = "mycelium_collimator_audio_v1";

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.enabled = true;
      this.volume = 0.7;
      this.musicRunning = false;
      this.droneOscs = [];
      this.shimmerTimer = null;
      this.lastSporeSfxTime = 0;

      this._loadPrefs();
    }

    _loadPrefs() {
      try {
        const raw = localStorage.getItem(STORAGE_AUDIO_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (typeof parsed.enabled === "boolean") this.enabled = parsed.enabled;
          if (typeof parsed.volume === "number") this.volume = Math.max(0, Math.min(1, parsed.volume));
        }
      } catch (_) {
        // Ignore storage errors
      }
    }

    _savePrefs() {
      try {
        localStorage.setItem(
          STORAGE_AUDIO_KEY,
          JSON.stringify({ enabled: this.enabled, volume: this.volume })
        );
      } catch (_) {
        // Ignore storage errors
      }
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.gain.value = 0.34;
      this.sfxGain.gain.value = 0.65;
      this._applyVolume();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      if (this.enabled) {
        this.startAmbient();
      }
    }

    _applyVolume() {
      if (!this.masterGain || !this.ctx) return;
      const target = this.enabled ? this.volume : 0;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    }

    setEnabled(val) {
      this.enabled = Boolean(val);
      this._savePrefs();
      if (this.enabled) {
        this.init();
        this.startAmbient();
      }
      this._applyVolume();
    }

    toggleMute() {
      this.setEnabled(!this.enabled);
      return this.enabled;
    }

    setVolume(val) {
      this.volume = Math.max(0, Math.min(1, val));
      this._savePrefs();
      this._applyVolume();
    }

    startAmbient() {
      if (!this.ctx || this.musicRunning) return;
      this.musicRunning = true;

      const now = this.ctx.currentTime;
      const freqs = [65.41, 98.0, 146.83, 196.0]; // C2, G2, D3, G3 underground ambient fifths

      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 420;
      filter.Q.value = 1.4;
      filter.connect(this.musicGain);

      // Slow filter LFO for breathing fungal cavern pad
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.value = 0.09;
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start(now);
      this.droneOscs.push(lfo);

      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = idx % 2 === 0 ? "sine" : "triangle";
        osc.frequency.value = f;
        osc.detune.value = (idx - 1.5) * 5;
        g.gain.value = idx === 0 ? 0.24 : 0.12;
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        this.droneOscs.push(osc);
      });

      // Gentle pentatonic bioluminescent droplets
      const scale = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
      this.shimmerTimer = setInterval(() => {
        if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
        const note = scale[Math.floor(Math.random() * scale.length)];
        this._playTone(note, 0.9, "sine", 0.045, this.musicGain, 0.08);
      }, 2400);
    }

    _playTone(freq, duration, type, peakGain, dest, attack = 0.015, slideTo = null) {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peakGain, now + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(dest || this.sfxGain);

      osc.start(now);
      osc.stop(now + duration + 0.03);
    }

    playClick() {
      this.init();
      this._playTone(520, 0.09, "triangle", 0.14, this.sfxGain, 0.005, 680);
    }

    playBeamLock(count) {
      this.init();
      const chord = [440, 554.37, 659.25, 880];
      const freq = chord[Math.min(Math.max(count - 1, 0), chord.length - 1)];
      this._playTone(freq, 0.28, "sine", 0.18, this.sfxGain, 0.01);
      this._playTone(freq * 1.5, 0.22, "triangle", 0.08, this.sfxGain, 0.02);
    }

    playSporeHit() {
      const nowMs = performance.now();
      if (nowMs - this.lastSporeSfxTime < 450) return;
      this.lastSporeSfxTime = nowMs;
      this._playTone(150, 0.16, "sawtooth", 0.06, this.sfxGain, 0.008, 82);
    }

    playVictory() {
      this.init();
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((n, idx) => {
        setTimeout(() => {
          this._playTone(n, 0.55, "sine", 0.18, this.sfxGain, 0.02);
          this._playTone(n * 0.5, 0.55, "triangle", 0.09, this.sfxGain, 0.02);
        }, idx * 95);
      });
    }

    playGameOver() {
      this.init();
      const notes = [349.23, 311.13, 261.63, 196.0];
      notes.forEach((n, idx) => {
        setTimeout(() => {
          this._playTone(n, 0.42, "triangle", 0.15, this.sfxGain, 0.02);
        }, idx * 130);
      });
    }
  }

  global.MyceliumAudio = new AudioEngine();
})(window);
