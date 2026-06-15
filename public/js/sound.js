'use strict';
/*
 * sound.js — krótkie sygnały dźwiękowe generowane przez Web Audio API.
 * Bez żadnych plików audio — dźwięk syntezowany w przeglądarce.
 */
(function () {
  let ctx = null;
  let enabled = true;

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, durationMs, type, gainPeak) {
    if (!enabled) return;
    const ac = ensureCtx();
    if (!ac) return;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    const now = ac.currentTime;
    const peak = gainPeak == null ? 0.08 : gainPeak;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
    osc.connect(gain).connect(ac.destination);
    osc.start(now);
    osc.stop(now + durationMs / 1000 + 0.02);
  }

  const Sound = {
    correct() { tone(660, 90, 'triangle'); setTimeout(() => tone(990, 130, 'triangle'), 80); },
    wrong()   { tone(180, 220, 'sawtooth', 0.06); },
    tick()    { tone(880, 40, 'square', 0.03); },
    finish()  { tone(523, 120, 'triangle'); setTimeout(() => tone(659, 120, 'triangle'), 110); setTimeout(() => tone(784, 200, 'triangle'), 220); },
    click()   { tone(420, 35, 'sine', 0.04); },
    setEnabled(v) { enabled = !!v; },
    isEnabled() { return enabled; }
  };

  window.Sound = Sound;
})();
