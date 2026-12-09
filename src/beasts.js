// Linh thú vẽ tay bằng SVG cho 5 sân đấu. Mỗi lần gọi tạo id gradient riêng để không đụng nhau.
let seq = 0;
const mirror = (half) => `<g>${half}</g><g transform="matrix(-1 0 0 1 200 0)">${half}</g>`;

function tiger(P) {
  const ink = '#1d2430';
  const half = `
    <path d="M100 36 C84 36 70 41 60 48 L46 26 C40 24 36 28 36 34 C36 46 38 58 43 68 C33 82 29 100 33 118 C37 136 50 150 66 158 C78 165 90 169 100 169" fill="url(#${P}fur)" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M47 33 C45 42 46 52 50 60 L58 50 Z" fill="#e9a3b0"/>
    <path d="M72 50 C78 56 84 62 86 72 C80 66 72 62 64 60 Z M84 42 C88 50 92 54 94 60 C88 57 84 53 80 46 Z" fill="${ink}"/>
    <path d="M33 100 C46 98 56 102 62 110 C54 108 44 108 34 112 Z M36 122 C48 118 58 122 62 128 C54 128 46 130 40 136 Z M44 80 C52 82 58 86 60 92 C54 90 48 88 42 90 Z M52 146 C58 140 66 140 72 144 C66 146 60 148 56 152 Z" fill="${ink}"/>
    <path d="M62 84 C70 76 82 75 90 80 C82 80 72 83 64 90 Z" fill="${ink}"/>
    <path class="eye" d="M64 95 C70 87 82 87 89 95 C82 101 70 101 64 95 Z"/>
    <ellipse cx="77" cy="95" rx="2.2" ry="6" fill="#0b1220"/>
    <path d="M100 116 C90 116 80 122 78 132 C76 142 86 149 100 147 Z" fill="#fff"/>
    <circle cx="86" cy="128" r="1.7" fill="${ink}"/><circle cx="84" cy="135" r="1.7" fill="${ink}"/><circle cx="91" cy="133" r="1.7" fill="${ink}"/>
    <path d="M100 138 C96 146 90 148 85 146" stroke="${ink}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <path d="M90 146 L93 157 L97 147 Z" fill="#fff" stroke="${ink}" stroke-width="1.2"/>`;
  return `<defs><radialGradient id="${P}fur" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#ffffff"/><stop offset="0.7" stop-color="#e6f3ee"/><stop offset="1" stop-color="#a9d6c4"/></radialGradient></defs>
    <g class="b-body">${mirror(half)}
    <path d="M92 56 H108 M90 64 H110 M93 72 H107 M100 56 V72" stroke="${ink}" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M90 112 C90 107 110 107 110 112 C110 118 104 122 100 124 C96 122 90 118 90 112 Z" fill="#e58a9c" stroke="${ink}" stroke-width="2"/></g>`;
}

function dragon(P) {
  const ink = '#3a0d06';
  return `<defs><linearGradient id="${P}fire" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#7a1a12"/><stop offset="0.5" stop-color="#e5484d"/><stop offset="1" stop-color="#ffb347"/></linearGradient></defs>
    <g class="b-body">
    <path d="M26 176 C30 140 70 150 86 132 C104 112 78 92 96 74 C108 62 124 66 128 74" stroke="${ink}" stroke-width="24" fill="none" stroke-linecap="round"/>
    <path d="M26 176 C30 140 70 150 86 132 C104 112 78 92 96 74 C108 62 124 66 128 74" stroke="url(#${P}fire)" stroke-width="19" fill="none" stroke-linecap="round"/>
    <path d="M26 176 C30 140 70 150 86 132 C104 112 78 92 96 74 C108 62 124 66 128 74" stroke="#ffd08a" stroke-width="5" fill="none" stroke-dasharray="5 7" opacity="0.75"/>
    <path d="M34 150 L26 136 L44 146 Z M58 146 L58 130 L70 144 Z M84 128 L92 114 L96 130 Z M88 98 L76 90 L92 90 Z M100 72 L96 58 L108 68 Z" fill="#ffb347" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M80 140 C72 150 74 158 82 160 M82 160 L77 167 M82 160 L87 167 M82 160 L82 168" stroke="#ff8a3d" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M120 64 C108 58 102 66 94 60 C100 74 110 74 118 78 Z M124 82 C114 86 110 94 102 92 C110 100 120 96 126 90 Z" fill="#ff6a2b" stroke="${ink}" stroke-width="1.5"/>
    <path d="M118 70 C124 54 142 46 158 50 L184 56 C190 58 190 66 184 68 L166 70 C172 74 174 80 170 84 L152 80 C140 86 124 84 118 70 Z" fill="url(#${P}fire)" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M150 74 L182 64" stroke="${ink}" stroke-width="2"/>
    <path d="M160 71 L162 76 L164 70 M168 69 L170 74 L172 68" stroke="#fff" stroke-width="1.6" fill="none"/>
    <path d="M132 54 L112 28 L140 50 Z M144 50 L140 22 L155 48 Z" fill="#ffe7b0" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round"/>
    <path class="eye" d="M145 59 C149 54 156 54 159 59 C155 62 149 62 145 59 Z"/>
    <circle cx="153" cy="58.5" r="1.6" fill="#0b0b0b"/>
    <path class="b-whisk" d="M180 67 C198 74 194 92 176 96" stroke="#ffcf4a" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    </g>
    <g class="b-flame"><path d="M188 58 C194 56 200 48 197 40 C204 48 203 60 194 64 Z" fill="#ffcf4a"/><path d="M190 62 C198 62 204 58 206 52 C206 62 200 68 192 66 Z" fill="#ff8a3d"/></g>
    <g class="b-flame tail"><path d="M24 178 C10 182 4 172 9 162 C13 169 18 170 22 166 Z" fill="#ffcf4a"/></g>`;
}

function kraken(P) {
  const ink = '#06243b';
  const tent = (d, w) => `<path d="${d}" stroke="${ink}" stroke-width="${w + 4}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="url(#${P}sea)" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
  const half = `
    <g class="b-tent">
      ${tent('M84 110 C66 130 34 126 30 152 C28 168 44 172 50 162 C54 154 46 150 42 156', 10)}
      ${tent('M90 116 C82 142 58 150 60 176 C62 188 74 188 76 180', 9)}
      ${tent('M97 118 C96 146 86 164 94 188', 8)}
      <circle cx="40" cy="138" r="2.2" fill="#bdf3ff"/><circle cx="33" cy="150" r="2.2" fill="#bdf3ff"/><circle cx="66" cy="160" r="2" fill="#bdf3ff"/><circle cx="74" cy="146" r="2" fill="#bdf3ff"/><circle cx="91" cy="160" r="1.8" fill="#bdf3ff"/>
    </g>
    <path d="M72 54 C56 46 48 30 50 16 C62 26 74 32 84 38 Z" fill="url(#${P}sea)" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>`;
  const face = `
    <circle cx="80" cy="58" r="4" fill="#0e5e8a"/><circle cx="74" cy="72" r="2.6" fill="#0e5e8a"/>
    <circle cx="85" cy="86" r="10.5" fill="#e9fbff" stroke="${ink}" stroke-width="2"/>
    <circle class="eye" cx="87" cy="88" r="5.4"/><circle cx="89" cy="85.5" r="1.8" fill="#fff"/>`;
  return `<defs><linearGradient id="${P}sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fe3ff"/><stop offset="0.55" stop-color="#2b8fd0"/><stop offset="1" stop-color="#16407a"/></linearGradient></defs>
    <g class="b-body">${mirror(half)}
    <path d="M100 22 C124 22 136 46 136 74 C136 98 122 116 100 116 C78 116 64 98 64 74 C64 46 76 22 100 22 Z" fill="url(#${P}sea)" stroke="${ink}" stroke-width="2.6"/>
    <path d="M100 30 C112 30 120 44 122 58" stroke="#c9f6ff" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.6"/>
    ${mirror(face)}
    <path d="M91 103 C96 108 104 108 109 103" stroke="${ink}" stroke-width="2.6" fill="none" stroke-linecap="round"/></g>`;
}

function eagle(P) {
  const ink = '#3b2405';
  const half = `
    <g class="b-wing">
      <path d="M98 92 C82 70 52 56 12 58 C24 66 30 70 34 74 C22 76 14 80 8 88 C24 88 34 90 40 93 C28 98 22 104 18 112 C36 108 50 108 60 110 C50 116 46 122 44 130 C60 122 76 118 92 116 Z" fill="url(#${P}gold)" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M34 74 C54 76 74 84 92 98 M40 93 C58 94 76 100 92 106 M60 110 C72 110 84 110 94 112" stroke="#7a5310" stroke-width="1.6" fill="none" opacity="0.75"/>
    </g>
    <path d="M96 150 C92 162 86 172 80 184 C90 182 96 176 100 170 Z" fill="url(#${P}gold)" stroke="${ink}" stroke-width="2"/>
    <path d="M92 160 L88 172 L96 166 Z" fill="#7a5310"/>`;
  const eyes = '<circle class="eye" cx="93" cy="63" r="3.4"/><circle cx="93.6" cy="62.4" r="1.4" fill="#0b0b0b"/>';
  return `<defs><linearGradient id="${P}gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b0"/><stop offset="0.45" stop-color="#f2c14e"/><stop offset="1" stop-color="#a86b12"/></linearGradient>
    <linearGradient id="${P}brown" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a6a2a"/><stop offset="1" stop-color="#4d300b"/></linearGradient></defs>
    <g class="b-body">${mirror(half)}
    <path d="M100 80 C112 80 118 96 118 114 C118 134 110 150 100 162 C90 150 82 134 82 114 C82 96 88 80 100 80 Z" fill="url(#${P}brown)" stroke="${ink}" stroke-width="2"/>
    <path d="M90 104 L100 112 L110 104 M88 118 L100 126 L112 118 M90 132 L100 140 L110 132" stroke="#e8b85a" stroke-width="2" fill="none" stroke-linejoin="round"/>
    <path d="M92 48 L100 32 L108 48 Z" fill="url(#${P}gold)" stroke="${ink}" stroke-width="1.6"/>
    <path d="M100 46 C112 46 118 56 118 66 C118 76 110 84 100 84 C90 84 82 76 82 66 C82 56 88 46 100 46 Z" fill="#fff7e6" stroke="${ink}" stroke-width="2"/>
    ${mirror(eyes)}
    <path d="M94 68 C96 64 104 64 106 68 L100 85 Z" fill="#f2a516" stroke="#5a3a07" stroke-width="1.6" stroke-linejoin="round"/></g>`;
}


function reindeer(P) {
  const ink = '#2b160a';
  const half = `
    <path d="M78 44 C70 30 70 16 76 6 M74 24 C64 22 58 16 56 8 M72 34 C60 36 50 32 44 24 M75 14 C82 12 86 6 86 0" stroke="#7a4f2a" stroke-width="6" fill="none" stroke-linecap="round"/>
    <path d="M78 44 C70 30 70 16 76 6 M74 24 C64 22 58 16 56 8 M72 34 C60 36 50 32 44 24 M75 14 C82 12 86 6 86 0" stroke="#c99a62" stroke-width="2.6" fill="none" stroke-linecap="round"/>
    <path d="M70 62 C54 58 40 62 32 72 C44 78 58 78 70 72 Z" fill="url(#${P}fur)" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M66 66 C56 64 46 66 40 71 C50 74 58 74 66 71 Z" fill="#e8b3a4"/>
    <path class="eye" d="M74 86 C78 80 88 80 91 86 C88 91 78 91 74 86 Z"/>
    <circle cx="84" cy="85" r="3" fill="#120a05"/><circle cx="85.4" cy="83.6" r="1" fill="#fff"/>
    <ellipse cx="74" cy="104" rx="7" ry="4.5" fill="#ff8f9a" opacity="0.45"/>`;
  return `<defs><radialGradient id="${P}fur" cx="50%" cy="40%" r="65%"><stop offset="0" stop-color="#c48a52"/><stop offset="1" stop-color="#7a4a24"/></radialGradient>
    <linearGradient id="${P}scarf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2383f"/><stop offset="1" stop-color="#9c1a22"/></linearGradient></defs>
    <g class="b-body">${mirror(half)}
    <path d="M100 50 C122 50 134 66 132 90 C130 112 120 128 112 136 L88 136 C80 128 70 112 68 90 C66 66 78 50 100 50 Z" fill="url(#${P}fur)" stroke="${ink}" stroke-width="2.6"/>
    <path d="M100 58 C108 58 112 64 112 70 C106 66 94 66 88 70 C88 64 92 58 100 58 Z" fill="#e6c29a" opacity="0.8"/>
    <path d="M84 112 C84 102 116 102 116 112 C116 126 108 134 100 134 C92 134 84 126 84 112 Z" fill="#e9caa0" stroke="${ink}" stroke-width="2"/>
    <ellipse cx="100" cy="110" rx="11" ry="8.5" fill="#d6262f" stroke="${ink}" stroke-width="2"/>
    <ellipse cx="96" cy="107" rx="3.4" ry="2.2" fill="#fff" opacity="0.7"/>
    <path d="M94 124 C97 128 103 128 106 124" stroke="${ink}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    <path d="M70 136 C84 146 116 146 130 136 L134 150 C116 160 84 160 66 150 Z" fill="url(#${P}scarf)" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M74 142 L78 152 M86 146 L88 156 M98 147 V157 M110 146 L108 156 M122 142 L118 152" stroke="#fff" stroke-width="2.4" opacity="0.85"/>
    <path d="M118 152 C124 164 122 178 116 190 L130 188 C134 176 132 162 126 150 Z" fill="url(#${P}scarf)" stroke="${ink}" stroke-width="2"/>
    </g>
    <g class="b-bell"><path d="M100 156 V162" stroke="${ink}" stroke-width="2"/><path d="M90 178 C90 168 94 162 100 162 C106 162 110 168 110 178 Z" fill="#ffd76a" stroke="#8a5a0a" stroke-width="2"/><circle cx="100" cy="180" r="3" fill="#8a5a0a"/></g>`;
}

const DRAW = { forest: tiger, volcano: dragon, ocean: kraken, sky: eagle, noel: reindeer };

export function beastSVG(arena, cls = '') {
  const P = `bz${++seq}`;
  const fn = DRAW[arena] || tiger;
  return `<svg class="beast-svg ${cls}" data-b="${arena}" viewBox="0 0 210 200" aria-hidden="true">${fn(P)}</svg>`;
}
