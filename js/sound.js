// Звуки игры: короткие синтезированные сигналы через WebAudio, без файлов.
// Громкость хранится в localStorage('ny_volume'), 0 — без звука.

let ctx = null;
let volume = clamp(Number(localStorage.getItem('ny_volume') ?? 0.6));

function clamp(v) {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.6;
}

export function getVolume() {
  return volume;
}

export function setVolume(v) {
  volume = clamp(Number(v));
  try { localStorage.setItem('ny_volume', String(volume)); } catch { /* ignore */ }
}

function audio() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

// Ноты: [частота, задержка (с), длительность (с), тип волны, громкость, конечная частота (скольжение)]
const SFX = {
  click: [[660, 0, 0.06, 'triangle', 0.12]],
  select: [[523, 0, 0.09, 'triangle', 0.16], [784, 0.07, 0.14, 'triangle', 0.16]],
  buzz: [[440, 0, 0.08, 'square', 0.08], [660, 0.07, 0.14, 'square', 0.08]],
  correct: [[523, 0, 0.12, 'triangle', 0.18], [659, 0.1, 0.12, 'triangle', 0.18], [784, 0.2, 0.14, 'triangle', 0.18], [1047, 0.32, 0.32, 'triangle', 0.2]],
  wrong: [[330, 0, 0.18, 'sawtooth', 0.08, 190], [220, 0.15, 0.3, 'sawtooth', 0.08, 110]],
  reveal: [[392, 0, 0.28, 'sine', 0.14], [523, 0.06, 0.3, 'sine', 0.14]],
  final: [[523, 0, 0.14, 'triangle', 0.18], [659, 0.12, 0.14, 'triangle', 0.18], [784, 0.24, 0.14, 'triangle', 0.18], [1047, 0.36, 0.45, 'triangle', 0.2], [784, 0.6, 0.12, 'triangle', 0.16], [1047, 0.7, 0.6, 'triangle', 0.2]],
};

export function play(name) {
  if (volume <= 0.01) return;
  const notes = SFX[name];
  const c = audio();
  if (!notes || !c) return;
  const t0 = c.currentTime + 0.01;
  for (const [freq, at, dur, type, gain, slideTo] of notes) {
    try {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0 + at);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + at + dur);
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * volume), t0 + at + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t0 + at);
      osc.stop(t0 + at + dur + 0.03);
    } catch { /* звук не критичен для игры */ }
  }
}
