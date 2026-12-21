// Персонажи игры: векторные портреты (по плечи) в SVG.
// Без чёрных обводок: все контуры — тёмные оттенки цветов персонажа.
// У каждого персонажа 4 слоя лица: neutral / joy / sad / star (радость со звёздами вместо глаз).
// Видимость слоёв и анимации переключает CSS по атрибуту data-emo у <svg class="pav">.

// ---------- Геометрия ----------

function starPts(cx, cy, ro, ri = ro * 0.45, rot = -90) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? ri : ro;
    const a = ((rot + i * 36) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function glint(x, y, r) {
  const q = (r * 0.22).toFixed(1);
  return `M ${x} ${y - r} Q ${x + q} ${y - q} ${x + r} ${y} Q ${x + q} ${y + q} ${x} ${y + r} Q ${x - q} ${y + q} ${x - r} ${y} Q ${x - q} ${y - q} ${x} ${y - r} Z`;
}

function tearPath(x, y, s = 1) {
  const f = (v) => Math.round(v * 10) / 10;
  return `M ${f(x)} ${f(y)} C ${f(x - 2.6 * s)} ${f(y + 3.4 * s)} ${f(x - 2.8 * s)} ${f(y + 5.8 * s)} ${f(x)} ${f(y + 5.8 * s)} C ${f(x + 2.8 * s)} ${f(y + 5.8 * s)} ${f(x + 2.6 * s)} ${f(y + 3.4 * s)} ${f(x)} ${f(y)} Z`;
}

// ---------- Общее лицо: 4 эмоциональных слоя ----------

function faceLayers(o = {}) {
  const cx = o.cx ?? 60;
  const eyeY = o.eyeY ?? 58;
  const dx = o.dx ?? 11;
  const r = o.r ?? 4.8;
  const iris = o.iris || '#3b2b33';
  const pupil = o.pupil || '#2a2030';
  const line = o.line || '#8a5a4a';
  const brow = o.brow || line;
  const eyeWhite = o.eyeWhite || '#ffffff';
  const mouthLine = o.mouthLine || line;
  const mouthY = o.mouthY ?? 80;
  const mouthW = o.mouthW ?? 7;
  const mouthFill = o.mouthFill || '#7c2d3a';
  const tongue = o.tongue || '#ff8fa3';
  const tear = o.tear || '#8fd8ff';
  const tearLine = o.tearLine || '#4aa6d8';
  const cheeks = o.cheeks || '#ff9aa8';
  const cheeksY = o.cheeksY ?? eyeY + r + 3;
  const starFill = o.starFill || '#ffd23f';
  const withMouth = o.mouth !== false;
  const lx = cx - dx;
  const rx = cx + dx;

  const eyeN = (x) => `<ellipse cx="${x}" cy="${eyeY}" rx="${(r * 1.12).toFixed(1)}" ry="${(r * 1.26).toFixed(1)}" fill="${eyeWhite}" stroke="${line}" stroke-width="1.4"/>
    <circle cx="${x}" cy="${eyeY + r * 0.08}" r="${(r * 0.72).toFixed(1)}" fill="${iris}"/>
    <circle cx="${x}" cy="${eyeY + r * 0.14}" r="${(r * 0.38).toFixed(1)}" fill="${pupil}"/>
    <circle cx="${(x - r * 0.26).toFixed(1)}" cy="${(eyeY - r * 0.3).toFixed(1)}" r="${(r * 0.22).toFixed(1)}" fill="#ffffff"/>`;

  const cheekDots = `<ellipse cx="${(lx - r - 2.5).toFixed(1)}" cy="${cheeksY}" rx="${(r * 1.5).toFixed(1)}" ry="${(r * 0.95).toFixed(1)}" fill="${cheeks}" opacity=".62"/>
    <ellipse cx="${(rx + r + 2.5).toFixed(1)}" cy="${cheeksY}" rx="${(r * 1.5).toFixed(1)}" ry="${(r * 0.95).toFixed(1)}" fill="${cheeks}" opacity=".62"/>`;

  const sparkles = (scale = 1) => `<polygon class="spark" points="${starPts(cx - 28, eyeY - 25, 5.4 * scale, 1.9 * scale)}" fill="#fff3a8" stroke="#ffcf4d" stroke-width="1"/>
    <polygon class="spark" style="animation-delay:.3s" points="${starPts(cx + 29, eyeY - 21, 4.4 * scale, 1.6 * scale)}" fill="#fff3a8" stroke="#ffcf4d" stroke-width="1"/>`;

  const openSmile = (w, spread = 1) => {
    const x1 = (cx - w * 1.3 * spread).toFixed(1);
    const x2 = (cx + w * 1.3 * spread).toFixed(1);
    return `<path d="M ${x1} ${mouthY - 1.5} Q ${cx} ${mouthY + 3} ${x2} ${mouthY - 1.5} Q ${cx} ${mouthY + w * 1.5 + 2} ${x1} ${mouthY - 1.5} Z" fill="${mouthFill}" stroke="${mouthLine}" stroke-width="1.6" stroke-linejoin="round"/>
      <ellipse cx="${cx}" cy="${(mouthY + w * 0.86).toFixed(1)}" rx="${(w * 0.52).toFixed(1)}" ry="${(w * 0.32).toFixed(1)}" fill="${tongue}" opacity=".92"/>`;
  };

  const mouthN = withMouth
    ? `<path d="M ${(cx - mouthW).toFixed(1)} ${mouthY} Q ${cx} ${(mouthY + mouthW * 0.62).toFixed(1)} ${(cx + mouthW).toFixed(1)} ${mouthY}" fill="none" stroke="${mouthLine}" stroke-width="2.6" stroke-linecap="round"/>`
    : '';
  const mouthJ = withMouth ? openSmile(mouthW) : '';
  const mouthS = withMouth
    ? `<path d="M ${(cx - mouthW * 1.15).toFixed(1)} ${(mouthY + 3.4).toFixed(1)} Q ${cx} ${(mouthY - mouthW * 0.42).toFixed(1)} ${(cx + mouthW * 1.15).toFixed(1)} ${(mouthY + 3.4).toFixed(1)}" fill="none" stroke="${mouthLine}" stroke-width="2.8" stroke-linecap="round"/>`
    : '';
  const mouthSt = withMouth ? openSmile(mouthW, 1.15) : '';

  const starR = Math.min(r * 1.9, 12.2); // у больших глаз (сова) звёзды чуть меньше, чтобы не сливались
  const starEyes = `<g class="spark-star" fill="${starFill}" stroke="#e08a00" stroke-width="1.3" stroke-linejoin="round">
      <polygon class="spark" points="${starPts(lx, eyeY, starR, starR * 0.42)}"/>
      <polygon class="spark" style="animation-delay:.2s" points="${starPts(rx, eyeY, starR, starR * 0.42)}"/>
    </g>`;

  return `
  <g class="e-layer e-n">
    ${eyeN(lx)}${eyeN(rx)}
    ${mouthN}
  </g>
  <g class="e-layer e-j">
    <path d="M ${(lx - r * 1.25).toFixed(1)} ${(eyeY + 1.6).toFixed(1)} Q ${lx} ${(eyeY - r * 1.65).toFixed(1)} ${(lx + r * 1.25).toFixed(1)} ${(eyeY + 1.6).toFixed(1)}" fill="none" stroke="${line}" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M ${(rx - r * 1.25).toFixed(1)} ${(eyeY + 1.6).toFixed(1)} Q ${rx} ${(eyeY - r * 1.65).toFixed(1)} ${(rx + r * 1.25).toFixed(1)} ${(eyeY + 1.6).toFixed(1)}" fill="none" stroke="${line}" stroke-width="3.2" stroke-linecap="round"/>
    ${mouthJ}
    ${cheekDots}
    ${sparkles(1)}
  </g>
  <g class="e-layer e-s">
    <path d="M ${(lx - r * 1.35).toFixed(1)} ${(eyeY - r * 1.7).toFixed(1)} L ${(lx + r * 0.9).toFixed(1)} ${(eyeY - r * 2.4).toFixed(1)}" fill="none" stroke="${brow}" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M ${(rx + r * 1.35).toFixed(1)} ${(eyeY - r * 1.7).toFixed(1)} L ${(rx - r * 0.9).toFixed(1)} ${(eyeY - r * 2.4).toFixed(1)}" fill="none" stroke="${brow}" stroke-width="2.6" stroke-linecap="round"/>
    <ellipse cx="${lx}" cy="${eyeY + r * 0.25}" rx="${(r * 1.1).toFixed(1)}" ry="${(r * 1.05).toFixed(1)}" fill="${eyeWhite}" stroke="${line}" stroke-width="1.4"/>
    <circle cx="${lx}" cy="${(eyeY + r * 0.42).toFixed(1)}" r="${(r * 0.62).toFixed(1)}" fill="${iris}"/>
    <circle cx="${lx}" cy="${(eyeY + r * 0.48).toFixed(1)}" r="${(r * 0.34).toFixed(1)}" fill="${pupil}"/>
    <ellipse cx="${rx}" cy="${eyeY + r * 0.25}" rx="${(r * 1.1).toFixed(1)}" ry="${(r * 1.05).toFixed(1)}" fill="${eyeWhite}" stroke="${line}" stroke-width="1.4"/>
    <circle cx="${rx}" cy="${(eyeY + r * 0.42).toFixed(1)}" r="${(r * 0.62).toFixed(1)}" fill="${iris}"/>
    <circle cx="${rx}" cy="${(eyeY + r * 0.48).toFixed(1)}" r="${(r * 0.34).toFixed(1)}" fill="${pupil}"/>
    <path class="tear" d="${tearPath(lx, eyeY + r * 1.15 + 1.5, 1)}" fill="${tear}" stroke="${tearLine}" stroke-width="1"/>
    <path class="tear" style="animation-delay:.45s" d="${tearPath(rx, eyeY + r * 1.15 + 1.5, 1)}" fill="${tear}" stroke="${tearLine}" stroke-width="1"/>
    ${mouthS}
  </g>
  <g class="e-layer e-st">
    ${starEyes}
    ${mouthSt}
    ${cheekDots}
    ${sparkles(1.25)}
  </g>`;
}

// ---------- Персонажи ----------

const CHARACTERS = [
  // 1. Санта Клаус
  {
    id: 'santa',
    name: 'Санта Клаус',
    e: '🎅',
    bg: ['#9fe8ea', '#2b8fa3'],
    defs: (k) => `<linearGradient id="${k}-hat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a66"/><stop offset="1" stop-color="#d6293a"/></linearGradient>`,
    draw: ({ k, F }) => `
      <path d="M13 120 C13 102 33 94 60 94 C87 94 107 102 107 120 Z" fill="#d92b3a" stroke="#9b1c2a" stroke-width="2"/>
      <path d="M20 120 C22 110 28 104 34 101 L38 120 Z" fill="#b32130" opacity=".5"/>
      <path d="M28 101 C40 110 80 110 92 101 L96 109 C82 119 38 119 24 109 Z" fill="#f6f9ff" stroke="#b3c6e0" stroke-width="1.8" stroke-linejoin="round"/>
      <circle cx="60" cy="113.5" r="3.2" fill="#ffd166" stroke="#c28a1a" stroke-width="1.4"/>
      <circle cx="35" cy="60" r="5.5" fill="#ffd3b0" stroke="#c98a6a" stroke-width="1.8"/>
      <circle cx="85" cy="60" r="5.5" fill="#ffd3b0" stroke="#c98a6a" stroke-width="1.8"/>
      <ellipse cx="60" cy="57" rx="25" ry="25" fill="#ffd3b0" stroke="#c98a6a" stroke-width="2"/>
      <path d="M35 56 C32 79 45 98 60 101 C75 98 88 79 85 56 C80 66 40 66 35 56 Z" fill="#f7faff" stroke="#b3c6e0" stroke-width="2" stroke-linejoin="round"/>
      <path d="M47 85 Q52 92 49 97 M60 89 Q60 95 60 99 M73 85 Q68 92 71 97" fill="none" stroke="#cfdcf0" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M60 70 C53 65 43 67 39 76 C46 80 55 78 60 73 Z" fill="#ffffff" stroke="#b3c6e0" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="M60 70 C67 65 77 67 81 76 C74 80 65 78 60 73 Z" fill="#ffffff" stroke="#b3c6e0" stroke-width="1.7" stroke-linejoin="round"/>
      <ellipse cx="60" cy="65.5" rx="5.6" ry="4.6" fill="#ff9d8a" stroke="#d96a5f" stroke-width="1.6"/>
      <ellipse cx="58.2" cy="64.1" rx="1.6" ry="1.1" fill="#ffd0c4"/>
      ${F({ eyeY: 56, dx: 10.5, r: 4.2, iris: '#3f6fb5', line: '#b06a55', mouthY: 81, mouthW: 4.2, mouthFill: '#9c3340', cheeks: '#ff9d8a', cheeksY: 64 })}
      <path d="M34 42 C34 23 54 10 76 14 C89 16 95 26 90 35 C85 29 72 30 61 34 C51 38 41 39 34 42 Z" fill="url(#${k}-hat)" stroke="#9b1c2a" stroke-width="2" stroke-linejoin="round"/>
      <path d="M44 34 C52 25 64 20 76 20" fill="none" stroke="#ff8d8d" stroke-width="2.4" stroke-linecap="round" opacity=".7"/>
      <circle cx="91" cy="35" r="7" fill="#f7faff" stroke="#b3c6e0" stroke-width="2"/>
      <rect x="30" y="37.5" width="60" height="10" rx="5" fill="#f7faff" stroke="#b3c6e0" stroke-width="2"/>
      <path d="M38 40.5 Q46 43.5 54 40.5 M66 40.5 Q74 43.5 82 40.5" fill="none" stroke="#d5e1f2" stroke-width="1.5" stroke-linecap="round"/>
    `,
  },

  // 2. Снегурочка в синем
  {
    id: 'snowgirl',
    name: 'Снегурочка',
    e: '❄️',
    bg: ['#c9b8ff', '#5342b8'],
    draw: ({ F }) => `
      <path d="M34 56 C22 64 18 88 26 104 C36 98 42 84 40 62 Z" fill="#f6d97c" stroke="#c49a2e" stroke-width="2" stroke-linejoin="round"/>
      <path d="M86 56 C98 64 102 88 94 104 C84 98 78 84 80 62 Z" fill="#f6d97c" stroke="#c49a2e" stroke-width="2" stroke-linejoin="round"/>
      <path d="M15 120 C15 102 35 94 60 94 C85 94 105 102 105 120 Z" fill="#2f5fd0" stroke="#1e3f9a" stroke-width="2"/>
      <path d="M20 120 C22 111 27 105 33 102 L37 120 Z" fill="#244bb0" opacity=".55"/>
      <path d="M26 100 C40 111 80 111 94 100 L98 109 C82 119 38 119 22 109 Z" fill="#f5f8ff" stroke="#b3c6e0" stroke-width="1.8" stroke-linejoin="round"/>
      <circle cx="60" cy="113.5" r="3.4" fill="#ffd166" stroke="#c28a1a" stroke-width="1.4"/>
      <g fill="#f6d97c" stroke="#c49a2e" stroke-width="1.8">
        <ellipse cx="35" cy="88" rx="6" ry="5" transform="rotate(-25 35 88)"/>
        <ellipse cx="32" cy="96" rx="5.6" ry="4.8" transform="rotate(25 32 96)"/>
        <ellipse cx="31" cy="104" rx="5.2" ry="4.6" transform="rotate(-25 31 104)"/>
        <ellipse cx="30" cy="112" rx="4.8" ry="4.4" transform="rotate(25 30 112)"/>
      </g>
      <path d="M25 107 L31 108" stroke="#7fd3ff" stroke-width="3" stroke-linecap="round"/>
      <ellipse cx="60" cy="58" rx="23" ry="24" fill="#ffe0c9" stroke="#cf967a" stroke-width="2"/>
      <path d="M37 54 C35 35 49 27 60 27 C71 27 85 35 83 54 C80 43 72 38 64 40 C62 44 61 47 60 51 C56 42 45 43 37 54 Z" fill="#f6d97c" stroke="#c49a2e" stroke-width="2" stroke-linejoin="round"/>
      <path d="M36 43 C35 23 48 12 60 12 C72 12 85 23 84 43 C76 34 44 34 36 43 Z" fill="#3b6fe0" stroke="#1e3f9a" stroke-width="2" stroke-linejoin="round"/>
      <path d="M44 34 C48 24 54 19 60 18" fill="none" stroke="#8fb6ff" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>
      <g stroke="#eaf2ff" stroke-width="1.5" stroke-linecap="round"><path d="M60 19 v12 M54.5 22 l11 6 M65.5 22 l-11 6"/></g>
      <circle cx="60" cy="25" r="2.2" fill="#ffffff"/>
      <g fill="#f3f7ff" stroke="#9fb4de" stroke-width="1">
        <circle cx="39" cy="42" r="2.4"/><circle cx="37" cy="49" r="2"/><circle cx="81" cy="42" r="2.4"/><circle cx="83" cy="49" r="2"/>
        <circle cx="47" cy="35" r="1.8"/><circle cx="73" cy="35" r="1.8"/>
      </g>
      <g fill="#7fd3ff" stroke="#2a7fb8" stroke-width="1.2"><circle cx="36" cy="65" r="2.6"/><circle cx="84" cy="65" r="2.6"/></g>
      ${F({ eyeY: 59, dx: 10, r: 5.2, iris: '#3d7bd9', line: '#c07a6a', mouthY: 76, mouthW: 5, mouthFill: '#b83f5e', tongue: '#ff9ab2', cheeks: '#ff9db0' })}
    `,
  },

  // 3. Гринч
  {
    id: 'grinch',
    name: 'Гринч',
    e: '💚',
    bg: ['#ffd08a', '#d9772b'],
    draw: ({ F }) => `
      <path d="M14 120 C14 102 34 94 60 94 C86 94 106 102 106 120 Z" fill="#6fbb45" stroke="#3f8a2e" stroke-width="2"/>
      <path d="M42 108 Q48 115 54 107 Q60 117 66 107 Q72 115 78 108" fill="none" stroke="#3f8a2e" stroke-width="2" stroke-linecap="round" opacity=".7"/>
      <path d="M36 46 C22 40 16 46 14 52 C22 54 30 54 38 52 Z" fill="#7ec850" stroke="#3f8a2e" stroke-width="2" stroke-linejoin="round"/>
      <path d="M84 46 C98 40 104 46 106 52 C98 54 90 54 82 52 Z" fill="#7ec850" stroke="#3f8a2e" stroke-width="2" stroke-linejoin="round"/>
      <path d="M34 52 C30 38 40 30 44 34 C46 25 55 25 59 30 C63 24 72 26 73 34 C79 29 88 37 85 48 C90 60 88 80 79 87 C72 94 48 94 41 87 C32 80 30 62 34 52 Z" fill="#7ec850" stroke="#3f8a2e" stroke-width="2" stroke-linejoin="round"/>
      <path d="M57 30 C55 21 63 17 66 23 C70 18 76 22 72 31" fill="#7ec850" stroke="#3f8a2e" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M37 70 Q31 74 34 80 M83 70 Q89 74 86 80" fill="none" stroke="#3f8a2e" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>
      <path d="M32 91 C44 100 76 100 88 91 L93 100 C79 111 41 111 27 100 Z" fill="#e63946" stroke="#9b1c2a" stroke-width="2" stroke-linejoin="round"/>
      <path d="M84 101 C94 104 95 114 90 120 L78 120 C84 114 82 106 78 100 Z" fill="#e63946" stroke="#9b1c2a" stroke-width="2" stroke-linejoin="round"/>
      <path d="M40 96 L44 106 M56 99 L57 109 M72 96 L70 106" stroke="#fff1e0" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>
      <ellipse cx="60" cy="66" rx="3.6" ry="2.6" fill="#5aa53a" stroke="#3f8a2e" stroke-width="1.4"/>
      ${F({ eyeY: 57, dx: 11.5, r: 6, iris: '#f4c02e', pupil: '#2f5a2a', line: '#2f6b25', eyeWhite: '#fffbe8', brow: '#2f6b25', mouthY: 77, mouthW: 12, mouthFill: '#5a1f2c', tongue: '#ff8fa3', cheeks: '#ffb8a8', cheeksY: 67 })}
    `,
  },

  // 4. Олень с гирляндой на рогах
  {
    id: 'deer',
    name: 'Олень с гирляндой',
    e: '🦌',
    bg: ['#a9d6ff', '#2f6cc4'],
    draw: ({ F }) => {
      const antler = `<path d="M46 38 C40 28 32 20 24 6 M36 22 C28 22 20 20 14 14 M32 16 C36 10 36 6 35 2" fill="none" stroke="#a97f43" stroke-width="7.5" stroke-linecap="round"/>
        <path d="M46 38 C40 28 32 20 24 6 M36 22 C28 22 20 20 14 14 M32 16 C36 10 36 6 35 2" fill="none" stroke="#f0d9a8" stroke-width="4" stroke-linecap="round"/>`;
      const bulbs = `<g stroke-width="1.2">
          <circle cx="41" cy="30" r="3.4" fill="#ffd23f" stroke="#c28a1a"/><circle cx="35" cy="21" r="3.4" fill="#ff5c6c" stroke="#a31f2c"/>
          <circle cx="28" cy="13" r="3.2" fill="#5fe0ff" stroke="#1f8fb8"/><circle cx="20" cy="17" r="3.2" fill="#7cf29a" stroke="#248a45"/>
        </g>
        <g fill="#ffffff" opacity=".8"><circle cx="40" cy="28.9" r="1"/><circle cx="34" cy="19.9" r="1"/><circle cx="27" cy="11.9" r=".9"/><circle cx="19" cy="15.9" r=".9"/></g>`;
      return `
      ${antler}
      <g transform="translate(120 0) scale(-1 1)">${antler}</g>
      <path d="M46 34 Q36 25 29 13 Q23 17 16 15" fill="none" stroke="#2e7d4f" stroke-width="1.8" stroke-linecap="round"/>
      ${bulbs}
      <g transform="translate(120 0) scale(-1 1)">${bulbs}</g>
      <path d="M20 120 C20 102 36 94 60 94 C84 94 100 102 100 120 Z" fill="#a86a40" stroke="#6f4224" stroke-width="2"/>
      <path d="M46 99 C48 109 72 109 74 99 L68 120 L52 120 Z" fill="#e8c39a" opacity=".5"/>
      <ellipse cx="32" cy="48" rx="11" ry="6.5" transform="rotate(-28 32 48)" fill="#b9784a" stroke="#7a4a2a" stroke-width="2"/>
      <ellipse cx="32" cy="48" rx="6.5" ry="3.2" transform="rotate(-28 32 48)" fill="#e8b78e"/>
      <ellipse cx="88" cy="48" rx="11" ry="6.5" transform="rotate(28 88 48)" fill="#b9784a" stroke="#7a4a2a" stroke-width="2"/>
      <ellipse cx="88" cy="48" rx="6.5" ry="3.2" transform="rotate(28 88 48)" fill="#e8b78e"/>
      <ellipse cx="60" cy="62" rx="23" ry="25" fill="#b9784a" stroke="#7a4a2a" stroke-width="2"/>
      <path d="M44 40 C48 34 54 33 58 36 C54 38 50 40 46 44 Z" fill="#d09a6a" opacity=".7"/>
      <ellipse cx="60" cy="78" rx="15" ry="11.5" fill="#f3d3b3" stroke="#c79a72" stroke-width="2"/>
      <ellipse cx="60" cy="71.5" rx="6.2" ry="5" fill="#ff5d5d" stroke="#b93131" stroke-width="1.8"/>
      <ellipse cx="58" cy="69.9" rx="1.9" ry="1.2" fill="#ffb3b3"/>
      ${F({ eyeY: 56, dx: 12, r: 4.6, iris: '#5a3a22', line: '#6f4224', brow: '#6f4224', mouthY: 86, mouthW: 5.3, mouthFill: '#7a2d33', tongue: '#ff9ab2', cheeks: '#ff9d8a', cheeksY: 68 })}
      `;
    },
  },

  // 5. Снеговик с железным ведром на голове
  {
    id: 'snowman',
    name: 'Снеговик с ведром',
    e: '⛄',
    bg: ['#7fa8ee', '#27448f'],
    defs: (k) => `<linearGradient id="${k}-iron" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c9d3e2"/><stop offset=".55" stop-color="#8e9bb0"/><stop offset="1" stop-color="#69758c"/></linearGradient>`,
    draw: ({ k, F }) => `
      <path d="M16 120 C16 101 36 94 60 94 C84 94 104 101 104 120 Z" fill="#f7fbff" stroke="#a9c3e6" stroke-width="2"/>
      <path d="M84 98 C96 102 103 110 104 120 L84 120 C89 112 88 104 84 98 Z" fill="#dbe9fb"/>
      <circle cx="60" cy="58" r="28" fill="#f7fbff" stroke="#a9c3e6" stroke-width="2"/>
      <path d="M77 36 C92 48 91 76 72 85 C86 73 87 50 77 36 Z" fill="#dbe9fb"/>
      <path d="M31 90 C44 100 76 100 89 90 L93 100 C79 111 41 111 27 100 Z" fill="#e63946" stroke="#9b1c2a" stroke-width="2" stroke-linejoin="round"/>
      <path d="M40 96 L44 107 M54 99 L55 110 M68 98 L67 109" stroke="#7ef29a" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M84 100 C94 104 95 113 90 120 L78 120 C84 113 82 105 78 100 Z" fill="#e63946" stroke="#9b1c2a" stroke-width="2" stroke-linejoin="round"/>
      <path d="M86 108 L90 109 M85 114 L88 115" stroke="#7ef29a" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M57 64 L82 70 L58.5 72 Z" fill="#ff9a3d" stroke="#c9661f" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M62 66.2 L64 66.6 M68 67.6 L70 68 M74 69 L76 69.4" stroke="#ffc98a" stroke-width="1.2" stroke-linecap="round"/>
      ${F({ eyeY: 54, dx: 11, r: 4.2, iris: '#3a4a6e', pupil: '#263352', eyeWhite: '#eef5ff', line: '#3a4a6e', brow: '#3a4a6e', mouthY: 80, mouthW: 6.5, mouthFill: '#33405e', tongue: '#7fb0ff', cheeks: '#ffb1b1', cheeksY: 65 })}
      <g transform="rotate(-7 60 34)">
        <path d="M40 16 L80 16 L92 40 L28 40 Z" fill="url(#${k}-iron)" stroke="#4c5870" stroke-width="2" stroke-linejoin="round"/>
        <path d="M50 19 L44 37" stroke="#e3eaf5" stroke-width="3" stroke-linecap="round" opacity=".65"/>
        <path d="M62 20 L60 36 M72 24 L70 30" stroke="#5f6c84" stroke-width="1.4" stroke-linecap="round" opacity=".7"/>
        <rect x="25" y="36" width="70" height="7" rx="3.5" fill="#748097" stroke="#4c5870" stroke-width="1.8"/>
        <path d="M44 37 C42 24 78 24 76 37" fill="none" stroke="#4c5870" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="60" cy="25.5" r="2" fill="#4c5870"/>
      </g>
      <path d="M30 46 L32 54 L34.5 46 Z" fill="#dff3ff" stroke="#7fb3dd" stroke-width="1.1" stroke-linejoin="round"/>
    `,
  },

  // 6. ТочноНеЭльза
  {
    id: 'elsa',
    name: 'ТочноНеЭльза',
    e: '👑',
    bg: ['#b9e6ff', '#4b7fe0'],
    draw: ({ F }) => `
      <path d="M34 54 C21 64 17 88 25 104 C37 98 43 84 41 62 Z" fill="#f4f1e4" stroke="#b7ac8a" stroke-width="2" stroke-linejoin="round"/>
      <path d="M86 54 C99 64 103 88 95 104 C83 98 77 84 79 62 Z" fill="#f4f1e4" stroke="#b7ac8a" stroke-width="2" stroke-linejoin="round"/>
      <path d="M15 120 C15 102 35 94 60 94 C85 94 105 102 105 120 Z" fill="#6cc8f5" stroke="#3a8fc4" stroke-width="2"/>
      <path d="M38 99 C46 107 74 107 82 99 L87 105 C76 116 44 116 33 105 Z" fill="#e8f8ff" stroke="#8fc6e6" stroke-width="1.7" stroke-linejoin="round"/>
      <g fill="#ffffff" opacity=".85"><path d="${glint(27, 109, 2.4)}"/><path d="${glint(94, 108, 2.8)}"/><path d="${glint(72, 113, 2)}"/></g>
      <rect x="53" y="78" width="14" height="18" rx="6" fill="#f7dccb" stroke="#d19d84" stroke-width="1.6"/>
      <g fill="#f4f1e4" stroke="#b7ac8a" stroke-width="1.8">
        <ellipse cx="86" cy="82" rx="5.6" ry="4.6" transform="rotate(20 86 82)"/>
        <ellipse cx="88" cy="90" rx="5.4" ry="4.6" transform="rotate(-20 88 90)"/>
        <ellipse cx="87" cy="98" rx="5.2" ry="4.4" transform="rotate(20 87 98)"/>
        <ellipse cx="89" cy="106" rx="5" ry="4.2" transform="rotate(-20 89 106)"/>
        <ellipse cx="88" cy="114" rx="4.6" ry="4" transform="rotate(20 88 114)"/>
      </g>
      <path d="M84 110 L93 111" stroke="#4b9fe0" stroke-width="3" stroke-linecap="round"/>
      <ellipse cx="60" cy="58" rx="23" ry="24" fill="#ffe4d2" stroke="#d19d84" stroke-width="2"/>
      <path d="M35 54 C32 31 48 22 60 22 C72 22 88 31 85 54 C81 42 72 35 60 35 C48 35 39 42 35 54 Z" fill="#f4f1e4" stroke="#b7ac8a" stroke-width="2" stroke-linejoin="round"/>
      <path d="M42 40 C48 33 56 32 62 34 C55 36 48 40 45 46 Z" fill="#ffffff" opacity=".7"/>
      <path d="M47 28 L51 17 L55.5 25 L60 13 L64.5 25 L69 17 L73 28 Z" fill="#c9efff" stroke="#4a9fd8" stroke-width="1.7" stroke-linejoin="round"/>
      <circle cx="60" cy="13" r="2" fill="#ffffff" stroke="#4a9fd8" stroke-width="1"/>
      <g stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" opacity=".9" fill="none">
        <path d="M20 26 v10 M15.5 28.5 l9 5 M24.5 28.5 l-9 5"/><path d="M103 74 v8 M99.5 76 l7 4 M106.5 76 l-7 4"/>
      </g>
      ${F({ eyeY: 59, dx: 10.5, r: 5.5, iris: '#4d8fe0', line: '#c07a6a', mouthY: 76, mouthW: 5.2, mouthFill: '#b83f5e', tongue: '#ff9ab2', cheeks: '#ff9fba' })}
    `,
  },

  // 7. Бурый медведь
  {
    id: 'brownbear',
    name: 'Бурый медведь',
    e: '🐻',
    bg: ['#ffe0a3', '#d18f3f'],
    draw: ({ F }) => `
      <path d="M13 120 C13 102 33 94 60 94 C87 94 107 102 107 120 Z" fill="#a86b3c" stroke="#6f4322" stroke-width="2"/>
      <ellipse cx="60" cy="118" rx="24" ry="14" fill="#c9905c" opacity=".85"/>
      <circle cx="33" cy="36" r="10.5" fill="#a86b3c" stroke="#6f4322" stroke-width="2"/>
      <circle cx="33" cy="37" r="5.6" fill="#e2b98f"/>
      <circle cx="87" cy="36" r="10.5" fill="#a86b3c" stroke="#6f4322" stroke-width="2"/>
      <circle cx="87" cy="37" r="5.6" fill="#e2b98f"/>
      <ellipse cx="60" cy="62" rx="27" ry="25" fill="#a86b3c" stroke="#6f4322" stroke-width="2"/>
      <path d="M40 44 C44 38 50 36 55 37 C50 40 46 43 43 48 Z" fill="#c9905c" opacity=".6"/>
      <ellipse cx="60" cy="76" rx="15.5" ry="12" fill="#f0cfa8" stroke="#b78a5e" stroke-width="2"/>
      <ellipse cx="60" cy="69.5" rx="6.8" ry="4.8" fill="#5a3a28" stroke="#3f271a" stroke-width="1.5"/>
      <ellipse cx="57.8" cy="68" rx="2" ry="1.2" fill="#a97a5c" opacity=".8"/>
      ${F({ eyeY: 55, dx: 12, r: 4.4, iris: '#4a2e20', pupil: '#2e1c12', line: '#6f4322', brow: '#6f4322', mouthY: 83, mouthW: 6, mouthFill: '#5a2f26', tongue: '#ff9a9a', cheeks: '#ff9d8a', cheeksY: 68 })}
    `,
  },

  // 8. Полярный медведь
  {
    id: 'polarbear',
    name: 'Полярный медведь',
    e: '🐻‍❄️',
    bg: ['#8fd3e8', '#1f5b7a'],
    draw: ({ F }) => `
      <path d="M13 120 C13 102 33 94 60 94 C87 94 107 102 107 120 Z" fill="#f4f8fb" stroke="#9fb6cc" stroke-width="2"/>
      <path d="M86 99 C97 103 103 111 104 120 L86 120 C90 112 90 105 86 99 Z" fill="#d6e4f0"/>
      <path d="M31 91 C44 100 76 100 89 91 L93 100 C79 111 41 111 27 100 Z" fill="#e63946" stroke="#9b1c2a" stroke-width="2" stroke-linejoin="round"/>
      <path d="M40 97 L44 107 M56 100 L57 110 M72 98 L71 108" stroke="#fff1e0" stroke-width="2.4" stroke-linecap="round" opacity=".9"/>
      <path d="M84 100 C94 104 95 113 90 120 L78 120 C84 113 82 105 78 100 Z" fill="#e63946" stroke="#9b1c2a" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="33" cy="36" r="9.5" fill="#f4f8fb" stroke="#9fb6cc" stroke-width="2"/><circle cx="33" cy="37" r="5" fill="#d6e4f0"/>
      <circle cx="87" cy="36" r="9.5" fill="#f4f8fb" stroke="#9fb6cc" stroke-width="2"/><circle cx="87" cy="37" r="5" fill="#d6e4f0"/>
      <ellipse cx="60" cy="62" rx="27" ry="25" fill="#f4f8fb" stroke="#9fb6cc" stroke-width="2"/>
      <path d="M76 42 C88 50 90 72 74 84 C85 72 86 54 76 42 Z" fill="#d6e4f0"/>
      <ellipse cx="60" cy="76" rx="15" ry="12" fill="#ffffff" stroke="#a9bfd4" stroke-width="2"/>
      <ellipse cx="60" cy="69.5" rx="6.5" ry="4.6" fill="#33496a" stroke="#22344f" stroke-width="1.5"/>
      <ellipse cx="57.9" cy="68.1" rx="1.9" ry="1.1" fill="#8fa9c9" opacity=".9"/>
      ${F({ eyeY: 55, dx: 12, r: 4.4, iris: '#3a5f8a', pupil: '#22344f', line: '#7f9bb8', brow: '#7f9bb8', mouthY: 83, mouthW: 6, mouthFill: '#3a4f6b', tongue: '#ff9ab2', cheeks: '#ffb1b1', cheeksY: 67 })}
    `,
  },

  // 9. Сансан Дэртейл (Санс)
  {
    id: 'sans',
    name: 'Сансан Дэртейл',
    e: '💀',
    bg: ['#5a7dd6', '#17224f'],
    defs: (k) => `<filter id="${k}-glowc" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`,
    draw: ({ k }) => `
      <path d="M29 62 C26 32 46 20 60 20 C74 20 94 32 91 62 C87 45 75 36 60 36 C45 36 33 45 29 62 Z" fill="#2f5cc0" stroke="#1c3a80" stroke-width="2" stroke-linejoin="round"/>
      <path d="M13 120 C13 102 33 94 60 94 C87 94 107 102 107 120 Z" fill="#3b6fd8" stroke="#1f4290" stroke-width="2"/>
      <path d="M30 96 C38 106 82 106 90 96 L96 104 C84 116 36 116 24 104 Z" fill="#c7d2e8" stroke="#7f93bd" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M60 104 L60 120" stroke="#1f4290" stroke-width="2"/>
      <path d="M52 104 L50 117 M68 104 L70 117" stroke="#f6f8ff" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M35 58 C35 35 46 26 60 26 C74 26 85 35 85 58 C85 72 80 84 60 88 C40 84 35 72 35 58 Z" fill="#f6f8ff" stroke="#9fb0d6" stroke-width="2" stroke-linejoin="round"/>
      <path d="M76 38 C84 46 86 62 80 76 C84 62 82 48 76 38 Z" fill="#dde5f7"/>
      <ellipse cx="47.5" cy="57" rx="7" ry="8" fill="#1c2a52"/>
      <ellipse cx="72.5" cy="57" rx="7" ry="8" fill="#1c2a52"/>
      <path d="M60 62 L56 68 L60 66 L64 68 Z" fill="#1c2a52" stroke="#1c2a52" stroke-width="1.5" stroke-linejoin="round"/>
      <g class="e-layer e-n">
        <g fill="#ffffff" filter="url(#${k}-glowc)"><circle cx="47.5" cy="57" r="2.7"/><circle cx="72.5" cy="57" r="2.7"/></g>
        <path d="M43 74 Q60 83 77 74" fill="none" stroke="#31437a" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M50 76.6 v3.2 M57 78.6 v3.2 M64 78.6 v3.2 M71 76.6 v3.2" stroke="#31437a" stroke-width="1.6" stroke-linecap="round"/>
      </g>
      <g class="e-layer e-j">
        <g fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" filter="url(#${k}-glowc)"><path d="M43 59 Q47.5 52 52 59"/><path d="M68 59 Q72.5 52 77 59"/></g>
        <path d="M42 73 Q60 75 78 73 Q76 88 60 89 Q44 88 42 73 Z" fill="#1c2a52" stroke="#1c2a52" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M44 75 Q60 77 76 75 L75 79 Q60 81 45 79 Z" fill="#f6f8ff"/>
        <g fill="#f6f8ff"><rect x="50" y="75.5" width="3" height="4" rx="1"/><rect x="58.5" y="76" width="3" height="4" rx="1"/><rect x="67" y="75.5" width="3" height="4" rx="1"/></g>
        <path d="M53 85 Q60 90 67 85" fill="none" stroke="#ff8fa3" stroke-width="2.4" stroke-linecap="round"/>
      </g>
      <g class="e-layer e-s">
        <path d="M41 48 L52 51 M79 48 L68 51" stroke="#9fb0d6" stroke-width="2.4" stroke-linecap="round"/>
        <g fill="#cfe9ff"><circle cx="47.5" cy="60" r="2.3"/><circle cx="72.5" cy="60" r="2.3"/></g>
        <g fill="none" stroke="#7fd8ff" stroke-width="2.6" stroke-linecap="round" opacity=".9"><path class="tear" d="M47.5 63 v9"/><path class="tear" style="animation-delay:.4s" d="M72.5 63 v9"/></g>
        <path d="M46 80 Q53 76 60 80 Q67 84 74 80" fill="none" stroke="#31437a" stroke-width="2.6" stroke-linecap="round"/>
      </g>
      <g class="e-layer e-st">
        <g filter="url(#${k}-glowc)" fill="url(#${k}-star)" stroke="#e08a00" stroke-width="1.2" stroke-linejoin="round">
          <polygon class="spark" points="${starPts(47.5, 57, 7.6, 3.2)}"/>
          <polygon class="spark" style="animation-delay:.25s" points="${starPts(72.5, 57, 7.6, 3.2)}"/>
        </g>
        <path d="M41 73 Q60 75 79 73 Q77 89 60 90 Q43 89 41 73 Z" fill="#1c2a52" stroke="#1c2a52" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M43 75 Q60 77 77 75 L76 79 Q60 81 44 79 Z" fill="#f6f8ff"/>
        <g fill="#f6f8ff"><rect x="50" y="75.5" width="3" height="4.2" rx="1"/><rect x="58.5" y="76" width="3" height="4.2" rx="1"/><rect x="67" y="75.5" width="3" height="4.2" rx="1"/></g>
        <polygon class="spark" style="animation-delay:.1s" fill="#fff3a8" points="${starPts(25, 38, 5, 1.8)}"/>
        <polygon class="spark" style="animation-delay:.3s" fill="#fff3a8" points="${starPts(97, 46, 6, 2.1)}"/>
      </g>
    `,
  },

  // 10. Украшенная ёлка с красной звездой и лицом
  {
    id: 'tree',
    name: 'Ёлка с красной звездой',
    e: '🎄',
    bg: ['#d9c8ff', '#7c5fd6'],
    defs: (k) => `<filter id="${k}-glowr" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`,
    draw: ({ k, F }) => `
      <path d="M60 64 L108 121 L12 121 Z" fill="#2f9e58" stroke="#1c6f3d" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M60 38 L93 80 C84 88 36 88 27 80 Z" fill="#3fb56b" stroke="#1c6f3d" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M60 18 L82 50 C74 56 46 56 38 50 Z" fill="#4fc77a" stroke="#1c6f3d" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M60 18 L68 28 C64 31 56 31 52 28 Z" fill="#ffffff" opacity=".5"/>
      <g stroke-width="1.4">
        <circle cx="38" cy="66" r="4.2" fill="#ff5c6c" stroke="#a31f2c"/><circle cx="36.8" cy="64.6" r="1.2" fill="#ffc2c2"/>
        <circle cx="82" cy="66" r="4.2" fill="#5fb8ff" stroke="#1f6fb8"/><circle cx="80.8" cy="64.6" r="1.2" fill="#d6eeff"/>
        <circle cx="47" cy="98" r="4.4" fill="#ffd166" stroke="#c28a1a"/><circle cx="45.7" cy="96.5" r="1.3" fill="#fff2c2"/>
        <circle cx="73" cy="98" r="4.4" fill="#ff5c6c" stroke="#a31f2c"/><circle cx="71.7" cy="96.5" r="1.3" fill="#ffc2c2"/>
        <circle cx="60" cy="112" r="4.4" fill="#5fb8ff" stroke="#1f6fb8"/><circle cx="58.7" cy="110.5" r="1.3" fill="#d6eeff"/>
        <circle cx="33" cy="106" r="3.6" fill="#ffd166" stroke="#c28a1a"/>
        <circle cx="87" cy="106" r="3.6" fill="#b687ff" stroke="#6a3fc4"/>
      </g>
      <path d="M42 46 Q60 53 78 46" fill="none" stroke="#ffd166" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="0.5 5.2"/>
      <path d="M32 74 Q60 84 88 74" fill="none" stroke="#ffd166" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="0.5 5.2"/>
      <g filter="url(#${k}-glowr)">
        <polygon points="${starPts(60, 12, 11, 4.8)}" fill="#ff4d4d" stroke="#b32a2a" stroke-width="1.8" stroke-linejoin="round"/>
        <polygon points="${starPts(60, 12, 6.2, 2.7)}" fill="#ff8a7a" opacity=".8"/>
        <circle cx="57.6" cy="10" r="1.4" fill="#ffd6cc"/>
      </g>
      ${F({ eyeY: 61, dx: 11, r: 4.8, iris: '#2a3f6e', pupil: '#1b2a4d', line: '#14512e', brow: '#14512e', mouthY: 75, mouthW: 6.5, mouthFill: '#7c1f2f', tongue: '#ff8fa3', cheeks: '#ffb1a1', cheeksY: 71 })}
    `,
  },

  // 11. Фредди Фростбер — ледяной медведь с цилиндром, сосульками и светящимися глазами
  {
    id: 'freddie',
    name: 'Фредди Фростбер',
    e: '🧊',
    bg: ['#6fc7ff', '#123a7a'],
    defs: (k) => `
      <linearGradient id="${k}-ice" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#e8fbff"/><stop offset=".55" stop-color="#a8e0fa"/><stop offset="1" stop-color="#6bb8e6"/></linearGradient>
      <linearGradient id="${k}-hat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9efff"/><stop offset="1" stop-color="#5fa8dc"/></linearGradient>
      <filter id="${k}-glowc" x="-90%" y="-90%" width="280%" height="280%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`,
    draw: ({ k }) => `
      <path d="M12 120 C12 102 32 94 60 94 C88 94 108 102 108 120 Z" fill="url(#${k}-ice)" stroke="#3f8fc4" stroke-width="2"/>
      <path d="M34 100 L40 112 L44 100 Z M82 100 L78 112 L88 102 Z" fill="#ffffff" opacity=".3"/>
      <g fill="#3f8fc4" stroke="#235f92" stroke-width="1.8" stroke-linejoin="round">
        <path d="M60 106 L44 99 L44 113 Z"/><path d="M60 106 L76 99 L76 113 Z"/>
      </g>
      <circle cx="60" cy="106" r="4.2" fill="#6bb8e6" stroke="#235f92" stroke-width="1.6"/>
      <circle cx="31" cy="42" r="10.5" fill="url(#${k}-ice)" stroke="#3f8fc4" stroke-width="2"/>
      <circle cx="31" cy="43" r="5.4" fill="#6bb8e6"/>
      <circle cx="89" cy="42" r="10.5" fill="url(#${k}-ice)" stroke="#3f8fc4" stroke-width="2"/>
      <circle cx="89" cy="43" r="5.4" fill="#6bb8e6"/>
      <ellipse cx="60" cy="62" rx="27" ry="25" fill="url(#${k}-ice)" stroke="#3f8fc4" stroke-width="2"/>
      <path d="M82 48 L88 46 L86 56 L80 55 Z M43 72 L49 69 L51 76 Z" fill="#ffffff" opacity=".38"/>
      <ellipse cx="60" cy="77" rx="17" ry="11.5" fill="#eefaff" stroke="#6fb3dd" stroke-width="2"/>
      <ellipse cx="60" cy="70.5" rx="7" ry="5" fill="#2f5f96" stroke="#1f4472" stroke-width="1.6"/>
      <ellipse cx="57.8" cy="69" rx="2" ry="1.2" fill="#8fc4ee"/>
      <g class="e-layer e-n">
        <path d="M41 48 Q47 45 53 48 M79 48 Q73 45 67 48" fill="none" stroke="#3f8fc4" stroke-width="2.6" stroke-linecap="round"/>
        <g fill="#5fe6ff" filter="url(#${k}-glowc)"><circle cx="47.5" cy="58" r="3.4"/><circle cx="72.5" cy="58" r="3.4"/></g>
        <g fill="#ffffff"><circle cx="47.5" cy="58" r="1.3"/><circle cx="72.5" cy="58" r="1.3"/></g>
        <path d="M51 82 Q60 88 69 82" fill="none" stroke="#3f8fc4" stroke-width="2.6" stroke-linecap="round"/>
      </g>
      <g class="e-layer e-j">
        <path d="M41 45 Q47 41 53 44 M79 45 Q73 41 67 44" fill="none" stroke="#3f8fc4" stroke-width="2.6" stroke-linecap="round"/>
        <g fill="none" stroke="#7ff0ff" stroke-width="3.2" stroke-linecap="round" filter="url(#${k}-glowc)"><path d="M42.5 60 Q47.5 53 52.5 60"/><path d="M67.5 60 Q72.5 53 77.5 60"/></g>
        <path d="M48 80 Q60 83 72 80 Q70 91 60 92 Q50 91 48 80 Z" fill="#2f5f96" stroke="#1f4472" stroke-width="1.6" stroke-linejoin="round"/>
        <ellipse cx="60" cy="88" rx="5" ry="2.6" fill="#8fe6ff"/>
        <circle cx="40" cy="70" r="4" fill="#ffb1d1" opacity=".55"/><circle cx="80" cy="70" r="4" fill="#ffb1d1" opacity=".55"/>
      </g>
      <g class="e-layer e-s">
        <path d="M40 45 L52 49 M80 45 L68 49" stroke="#3f8fc4" stroke-width="2.6" stroke-linecap="round"/>
        <g fill="#5fe6ff" opacity=".8"><circle cx="47.5" cy="60" r="2.6"/><circle cx="72.5" cy="60" r="2.6"/></g>
        <g fill="#a8ecff" stroke="#5fb8e6" stroke-width=".8"><path class="tear" d="M47.5 64 l-2.6 6 a2.6 2.6 0 0 0 5.2 0 Z"/><path class="tear" style="animation-delay:.4s" d="M72.5 64 l-2.6 6 a2.6 2.6 0 0 0 5.2 0 Z"/></g>
        <path d="M52 86 Q60 80 68 86" fill="none" stroke="#3f8fc4" stroke-width="2.6" stroke-linecap="round"/>
      </g>
      <g class="e-layer e-st">
        <path d="M41 44 Q47 40 53 43 M79 44 Q73 40 67 43" fill="none" stroke="#3f8fc4" stroke-width="2.6" stroke-linecap="round"/>
        <g filter="url(#${k}-glowc)" fill="url(#${k}-star)" stroke="#e08a00" stroke-width="1.1" stroke-linejoin="round">
          <polygon class="spark" points="${starPts(47.5, 58, 8, 3.4)}"/><polygon class="spark" style="animation-delay:.25s" points="${starPts(72.5, 58, 8, 3.4)}"/>
        </g>
        <path d="M48 80 Q60 83 72 80 Q70 91 60 92 Q50 91 48 80 Z" fill="#2f5f96" stroke="#1f4472" stroke-width="1.6" stroke-linejoin="round"/>
        <ellipse cx="60" cy="88" rx="5" ry="2.6" fill="#8fe6ff"/>
        <circle cx="40" cy="70" r="4" fill="#ffb1d1" opacity=".55"/><circle cx="80" cy="70" r="4" fill="#ffb1d1" opacity=".55"/>
        <polygon class="spark" style="animation-delay:.1s" fill="#fff3a8" points="${starPts(25, 34, 5.5, 2)}"/>
        <polygon class="spark" style="animation-delay:.35s" fill="#fff3a8" points="${starPts(98, 40, 5, 1.8)}"/>
      </g>
      <g fill="#e8fbff" stroke="#6fb3dd" stroke-width="1.1" stroke-linejoin="round">
        <path d="M37 83 L39 92 L41 84 Z"/><path d="M43 86 L45 93 L47 87 Z"/><path d="M73 87 L75 94 L77 86 Z"/><path d="M79 84 L81 92 L83 83 Z"/>
      </g>
      <ellipse cx="60" cy="31" rx="31" ry="7" fill="#5fa8dc" stroke="#2f77b0" stroke-width="2"/>
      <path d="M39 31 L41.5 8 C42 3 78 3 78.5 8 L81 31 Z" fill="url(#${k}-hat)" stroke="#2f77b0" stroke-width="2" stroke-linejoin="round"/>
      <path d="M41.8 22 L78.2 22 L78.7 27.5 L41.3 27.5 Z" fill="#e8f8ff" opacity=".85"/>
      <path d="M47 10 L45 22 M54 6 L53 20" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity=".6"/>
      <g fill="#e8fbff" stroke="#6fb3dd" stroke-width="1.2" stroke-linejoin="round">
        <path d="M33 36 L35 45 L37 36 Z"/><path d="M41 37 L43 42 L45 37 Z"/><path d="M53 37.5 L55 48 L57 37.5 Z"/><path d="M61 37.5 L63 50 L65 37.5 Z"/><path d="M75 37 L77 42 L79 37 Z"/><path d="M83 36 L85 45 L87 36 Z"/>
      </g>
    `,
  },

  // 12. Полярная сова с красным бантом
  {
    id: 'owl',
    name: 'Полярная сова',
    e: '🦉',
    bg: ['#8f9cf0', '#2c3277'],
    draw: ({ F }) => `
      <path d="M15 120 C15 103 32 95 60 95 C88 95 105 103 105 120 Z" fill="#e9f0fb" stroke="#9fb0d4" stroke-width="2"/>
      <path d="M18 120 C16 108 21 99 30 96 C27 105 27 113 30 120 Z" fill="#d3dff3" stroke="#9fb0d4" stroke-width="1.8"/>
      <path d="M102 120 C104 108 99 99 90 96 C93 105 93 113 90 120 Z" fill="#d3dff3" stroke="#9fb0d4" stroke-width="1.8"/>
      <path d="M44 108 q5 5 10 0 q5 5 10 0 q5 5 10 0 M40 114 q5 5 10 0 q5 5 10 0 q5 5 10 0" fill="none" stroke="#b8c7e6" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M33 38 L27 13 L47 29 Z" fill="#eef3fc" stroke="#9fb0d4" stroke-width="2" stroke-linejoin="round"/>
      <path d="M87 38 L93 13 L73 29 Z" fill="#eef3fc" stroke="#9fb0d4" stroke-width="2" stroke-linejoin="round"/>
      <path d="M35 30 L33 20 L40 27 Z M85 30 L87 20 L80 27 Z" fill="#c7d4ec"/>
      <path d="M28 60 C28 34 44 25 60 25 C76 25 92 34 92 60 C92 82 78 94 60 94 C42 94 28 82 28 60 Z" fill="#f4f7ff" stroke="#9fb0d4" stroke-width="2"/>
      <path d="M79 38 C90 48 92 70 80 86 C88 72 89 52 79 38 Z" fill="#dbe5f6"/>
      <circle cx="46" cy="60" r="16" fill="#ffffff" stroke="#c7d4ec" stroke-width="1.6"/>
      <circle cx="74" cy="60" r="16" fill="#ffffff" stroke="#c7d4ec" stroke-width="1.6"/>
      <g stroke="#9b1c2a" stroke-width="2" stroke-linejoin="round">
        <path d="M60 24 C50 10 38 14 39 24 C40 33 52 32 60 27 Z" fill="#e63946"/>
        <path d="M60 24 C70 10 82 14 81 24 C80 33 68 32 60 27 Z" fill="#e63946"/>
        <path d="M50 20 C46 19 44 21 45 24" fill="none" stroke="#ff8d8d" stroke-width="2" stroke-linecap="round"/>
        <path d="M70 20 C74 19 76 21 75 24" fill="none" stroke="#ff8d8d" stroke-width="2" stroke-linecap="round"/>
      </g>
      <circle cx="60" cy="25.5" r="5.6" fill="#ff5c6c" stroke="#9b1c2a" stroke-width="2"/>
      <circle cx="58.4" cy="24" r="1.5" fill="#ffc2c2"/>
      <path d="M60 63 L68 71 L60 81 L52 71 Z" fill="#ffb03a" stroke="#c97a1a" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M60 65 L60 79" stroke="#ffd48a" stroke-width="1.8" stroke-linecap="round" opacity=".8"/>
      ${F({ eyeY: 60, dx: 13.5, r: 8.6, iris: '#ffd23f', pupil: '#3a3450', line: '#c9953e', eyeWhite: '#fffdf2', mouth: false, cheeks: '#ffb1c1', cheeksY: 73, brow: '#8fa3cc', cheeksSize: 1 })}
    `,
  },
];

// ---------- Сборка SVG ----------

const SNOW_DOTS = `<g fill="#ffffff" opacity=".22"><circle cx="16" cy="20" r="1.6"/><circle cx="102" cy="14" r="2"/><circle cx="24" cy="84" r="1.8"/><circle cx="100" cy="82" r="1.4"/><circle cx="14" cy="52" r="1.2"/><circle cx="108" cy="48" r="1.2"/><circle cx="88" cy="28" r="1.1"/><circle cx="34" cy="12" r="1.3"/></g>`;

const BASE_DEFS = (k) => `
  <linearGradient id="${k}-bg" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="BG0"/><stop offset="1" stop-color="BG1"/></linearGradient>
  <clipPath id="${k}-clip"><circle cx="60" cy="60" r="60"/></clipPath>
  <linearGradient id="${k}-star" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3a0"/><stop offset="1" stop-color="#ffb020"/></linearGradient>`;

const EMO_VALUES = ['neutral', 'joy', 'sad', 'star'];

function rawSvg(ch, emo) {
  const k = 'pav-' + ch.id;
  const defs = BASE_DEFS(k).replace('BG0', ch.bg[0]).replace('BG1', ch.bg[1]) + (ch.defs ? ch.defs(k) : '');
  const F = (o) => faceLayers({ starFill: `url(#${k}-star)`, ...o });
  return `<svg class="pav" data-emo="${emo}" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
    <defs>${defs}</defs>
    <g clip-path="url(#${k}-clip)">
      <rect width="120" height="120" fill="url(#${k}-bg)"/>
      ${SNOW_DOTS}
      ${ch.draw({ k, F }).replace(/\s{2,}/g, ' ').trim()}
    </g>
  </svg>`;
}

const BY_ID = new Map(CHARACTERS.map((c) => [c.id, c]));
const BY_EMOJI = new Map(CHARACTERS.map((c) => [c.e, c]));

export const AVATARS = CHARACTERS.map((c) => ({ id: c.id, name: c.name, e: c.e }));
export const DEFAULT_AVATAR = CHARACTERS[0].id;
export const EMOTIONS = [
  { id: 'joy', label: 'Радость', icon: '😊' },
  { id: 'sad', label: 'Грусть', icon: '😢' },
  { id: 'star', label: 'Звезда (1 место)', icon: '🤩' },
];

// Понимает id персонажа, старое эмодзи или пустое значение → всегда вернёт id.
export function resolveAvatar(avatar) {
  const a = String(avatar ?? '');
  if (BY_ID.has(a)) return a;
  if (BY_EMOJI.has(a)) return BY_EMOJI.get(a).id;
  return DEFAULT_AVATAR;
}

export function avatarName(avatar) {
  return BY_ID.get(resolveAvatar(avatar)).name;
}

// Готовая разметка аватарки: <span class="ava ..."><svg class="pav" data-emo="..."></span>
export function avatarHtml(avatar, emo = 'neutral', extra = '') {
  const id = resolveAvatar(avatar);
  const e = EMO_VALUES.includes(emo) ? emo : 'neutral';
  const cls = ('ava ' + extra).trim();
  return `<span class="${cls}"><span class="pav-box" role="img" aria-label="${BY_ID.get(id).name}">${rawSvg(BY_ID.get(id), e)}</span></span>`;
}

// Эмоции для финального рейтинга (список уже отсортирован: 0 — первое место).
// Верхняя половина радуется (первое место — со звёздами), нижняя грустит.
// Если игроков нечётное число, негативных реакций меньше: 5 → 3 радости и 2 грусти.
export function rankEmotions(n) {
  const total = Math.max(0, Number(n) || 0);
  const joyCount = Math.ceil(total / 2);
  const out = [];
  for (let i = 0; i < total; i++) out.push(i === 0 ? 'star' : i < joyCount ? 'joy' : 'sad');
  return out;
}

// Список персонажей с именами (для сетки выбора).
export const AVATAR_LIST = CHARACTERS.map((c) => ({ id: c.id, name: c.name }));
