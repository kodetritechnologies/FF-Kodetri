/* ==========================================================================
   SYNTHESIZED TACTILE SOUND ENGINE (Web Audio API — zero external assets)
   ========================================================================== */
window.CrunchAudio = (function () {
  let ctx = null;
  let enabled = false;

  function ensureCtx() {
    if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function noiseBurst(duration, lowFreq, highFreq, gainPeak) {
    if (!enabled) return;
    const ac = ensureCtx();
    if (!ac) return;

    const sampleCount = Math.floor(ac.sampleRate * duration);
    const buffer = ac.createBuffer(1, sampleCount, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.pow(1 - i / sampleCount, 1.8);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const src = ac.createBufferSource();
    src.buffer = buffer;

    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(lowFreq, ac.currentTime);
    filter.frequency.exponentialRampToValueAtTime(highFreq, ac.currentTime + duration);
    filter.Q.value = 1.4;

    const gain = ac.createGain();
    gain.gain.setValueAtTime(gainPeak, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start();
  }

  function tone(freqStart, freqEnd, duration, type, peak) {
    if (!enabled) return;
    const ac = ensureCtx();
    if (!ac) return;

    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freqStart, ac.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, ac.currentTime + duration);

    gain.gain.setValueAtTime(peak, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + duration);
  }

  return {
    isEnabled() {
      return enabled;
    },
    toggle() {
      enabled = !enabled;
      if (enabled) {
        ensureCtx();
        tone(420, 680, 0.12, 'triangle', 0.08);
      }
      return enabled;
    },
    playCrunch() {
      noiseBurst(0.11, 1400, 3200, 0.16);
      setTimeout(() => noiseBurst(0.08, 1900, 4200, 0.12), 40);
    },
    playPop() {
      tone(280, 560, 0.09, 'sine', 0.1);
    },
    playTick() {
      tone(760, 420, 0.035, 'triangle', 0.045);
    },
    playClink() {
      tone(1320, 980, 0.14, 'sine', 0.06);
      noiseBurst(0.04, 2400, 4800, 0.04);
    }
  };
})();
