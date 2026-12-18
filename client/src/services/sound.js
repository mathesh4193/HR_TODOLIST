// Mobile + Desktop real-time notification sound engine (Web Audio API + HTML5 WAV fallback + Haptics)

let audioCtx = null;
let unlocked = false;
let standardAudioEl = null;
let urgentAudioEl = null;
let listenersAttached = false;

/**
 * Generates an in-memory 16-bit PCM WAV data URI for a multi-tone notification chime.
 * Works completely offline and provides reliable playback on iOS Safari & Android Chrome.
 */
function buildChimeWavDataUri(notes) {
  const sampleRate = 22050;
  const totalDuration = notes.reduce((max, n) => Math.max(max, n.start + n.dur), 0.35) + 0.05;
  const numSamples = Math.floor(sampleRate * totalDuration);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    let sample = 0;

    for (const n of notes) {
      if (t >= n.start && t <= n.start + n.dur) {
        const localT = t - n.start;
        const attack = Math.min(1, localT / 0.015);
        const decay = Math.exp(-localT * 9.5);
        const env = attack * decay;
        sample += Math.sin(2 * Math.PI * n.freq * localT) * env * 0.42;
        sample += Math.sin(2 * Math.PI * n.freq * 2 * localT) * env * 0.1; // soft harmonic overtone
      }
    }

    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, Math.floor(clamped * 32767), true);
  }

  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${window.btoa(binary)}`;
}

function ensureAudioElements() {
  if (typeof window === 'undefined') return;

  if (!standardAudioEl) {
    const uri = buildChimeWavDataUri([
      { freq: 659.25, start: 0, dur: 0.22 }, // E5
      { freq: 987.77, start: 0.11, dur: 0.28 }, // B5
    ]);
    standardAudioEl = new Audio(uri);
    standardAudioEl.preload = 'auto';
    standardAudioEl.playsInline = true;
    standardAudioEl.volume = 0.85;
  }

  if (!urgentAudioEl) {
    const uri = buildChimeWavDataUri([
      { freq: 783.99, start: 0, dur: 0.18 }, // G5
      { freq: 1046.5, start: 0.11, dur: 0.22 }, // C6
      { freq: 783.99, start: 0.28, dur: 0.18 }, // G5
      { freq: 1174.66, start: 0.39, dur: 0.3 }, // D6
    ]);
    urgentAudioEl = new Audio(uri);
    urgentAudioEl.preload = 'auto';
    urgentAudioEl.playsInline = true;
    urgentAudioEl.volume = 0.95;
  }
}

function unlockOnGesture() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      if (!audioCtx) audioCtx = new AudioContextClass();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      // Play a 1-sample silent buffer to unlock iOS Safari Web Audio
      const silentBuf = audioCtx.createBuffer(1, 1, 22050);
      const src = audioCtx.createBufferSource();
      src.buffer = silentBuf;
      src.connect(audioCtx.destination);
      src.start(0);
    }

    ensureAudioElements();
    // Prime HTML5 audio elements silently on first mobile tap
    [standardAudioEl, urgentAudioEl].forEach((el) => {
      if (!el) return;
      const prevVol = el.volume;
      el.volume = 0;
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          el.pause();
          el.currentTime = 0;
          el.volume = prevVol;
        }).catch(() => {
          el.volume = prevVol;
        });
      }
    });

    unlocked = true;
  } catch {
    // Ignore restricted autoplay errors gracefully
  }
}

export function initMobileAudioUnlock() {
  if (typeof window === 'undefined' || listenersAttached) return;
  listenersAttached = true;

  const events = ['touchstart', 'pointerdown', 'click', 'keydown'];
  const handler = () => {
    unlockOnGesture();
    if (unlocked) {
      events.forEach((ev) => window.removeEventListener(ev, handler, true));
    }
  };

  events.forEach((ev) => window.addEventListener(ev, handler, { capture: true, passive: true }));
}

export function isAudioUnlocked() {
  return unlocked;
}

export function triggerMobileHaptics(type = 'default') {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const isUrgent =
        type === 'reminder_due' || type === 'deadline_approaching' || type === 'task_overdue';
      navigator.vibrate(isUrgent ? [180, 70, 180] : [110]);
    }
  } catch {
    // Not supported on this browser/device
  }
}

export function playNotificationSound(type = 'default') {
  const isUrgent =
    type === 'reminder_due' || type === 'deadline_approaching' || type === 'task_overdue';

  // Trigger mobile haptics alongside the chime
  triggerMobileHaptics(type);

  // Try HTML5 unlocked audio first on mobile for crisp consistent volume, fall back to Web Audio
  try {
    ensureAudioElements();
    const targetEl = isUrgent ? urgentAudioEl : standardAudioEl;
    if (targetEl) {
      targetEl.currentTime = 0;
      const playPromise = targetEl.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.catch(() => {
          playViaWebAudio(isUrgent);
        });
        return;
      }
    }
  } catch {
    // Fallback below
  }

  playViaWebAudio(isUrgent);
}

function playViaWebAudio(isUrgent) {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    if (!audioCtx) audioCtx = new AudioContextClass();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    const now = audioCtx.currentTime;
    const notes = isUrgent
      ? [
          { freq: 783.99, offset: 0 },
          { freq: 1046.5, offset: 0.11 },
          { freq: 783.99, offset: 0.27 },
          { freq: 1174.66, offset: 0.38 },
        ]
      : [
          { freq: 659.25, offset: 0 },
          { freq: 987.77, offset: 0.11 },
        ];

    notes.forEach(({ freq, offset }) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);

      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.14, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.28);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.3);
    });
  } catch {
    // Ignore autoplay restrictions gracefully
  }
}
