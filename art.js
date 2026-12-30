/* Jeux à deux — drawings. Everything is original line-and-flat-colour SVG, built from a few parts:
   tile characters (profile emblems and illustrations), energy drops (Chakras pieces), full characters and doodles.
   Character heads (.head.k0…) and energies (.g0…) are injected as CSS backgrounds; characters are returned as inline SVG strings. No game logic here. */
const Art = (() => {
  const INK = '#15131F';
  const T = [['#3A78E0', '#2456B0'], ['#FFA41C', '#DB7A00'], ['#F2452F', '#BB2A1B'], ['#34313F', '#211F2B'], ['#54D8DC', '#2BA9B4']];
  const G = [['#A65BDB', '#7C37AE'], ['#3C4FC4', '#283796'], ['#3DB9EE', '#1E8FC2'], ['#35B95C', '#218741'], ['#FFD02B', '#DDA300'], ['#FF8E24', '#D66A06'], ['#EA3D33', '#B32219'], ['#34313F', '#211F2B']];
  // The five tile characters. Name and line appear on the profile card.
  const CAST = [
    { name: 'Cyklo', line: 'T’a à l’œil', col: 'bleu' },
    { name: 'Piou', line: 'Debout avant tout le monde', col: 'orange' },
    { name: 'Croc', line: 'A encore faim', col: 'rouge' },
    { name: 'Minuit', line: 'Ne dort jamais', col: 'noir' },
    { name: 'Dodo', line: 'Encore cinq minutes', col: 'cyan' },
  ];
  const S = (w, extra = '') => `stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}`;

  /* ---------- Pieces (small, few details) ---------- */
  const HEAD = [
    `<circle cx="20" cy="19" r="10" fill="#fff" ${S(2.6)}/><circle cx="21.5" cy="20" r="5" fill="${INK}"/><circle cx="23.4" cy="17.8" r="1.7" fill="#fff"/>`,
    `<g fill="#fff" ${S(2.4)}><circle cx="13" cy="15.5" r="6"/><circle cx="27" cy="15.5" r="6"/></g><circle cx="14.4" cy="16.4" r="2.6" fill="${INK}"/><circle cx="25.6" cy="16.4" r="2.6" fill="${INK}"/><path d="M12.5 26.5Q20 19.5 27.5 26.5Q20 34 12.5 26.5Z" fill="#FFE588" ${S(2.4)}/>`,
    `<path d="M8 19H32V23.5A9.5 9.5 0 0 1 22.500 33H17.500A9.500 9.500 0 0 1 8 23.500Z" fill="#5E0D14" ${S(2.4)}/><path d="M9.500 19.800L13 26L16.600 19.800L20 26L23.400 19.800L27 26L30.500 19.800Z" fill="#fff"/><path d="M9 10.500L16 13M31 10.500L24 13" fill="none" ${S(3)}/>`,
    `<path d="M7 14.500Q17 13.500 18 22.500Q9 25.500 7 14.500ZM33 14.500Q23 13.500 22 22.500Q31 25.500 33 14.500Z" fill="#FFE03A"/><path d="M12.800 16.200V21.600M27.200 16.200V21.600" ${S(2.6)}/><path d="M17.500 29H22.500L20 32.500Z" fill="#fff"/>`,
    `<path d="M7.500 16.500Q12 22.500 16.500 16.500M23.500 16.500Q28 22.500 32.500 16.500" fill="none" ${S(3)}/><circle cx="9.500" cy="25.500" r="3.200" fill="#FF8FA8"/><circle cx="30.500" cy="25.500" r="3.200" fill="#FF8FA8"/><path d="M16.500 26Q20 30.500 23.500 26" fill="none" ${S(2.6)}/>`,
  ];
  const slab = (c) => `<rect x="1.500" y="1.500" width="37" height="37" rx="8.500" fill="${c[0]}"/><path d="M2 30H38A8 8 0 0 1 30 38.500H10A8 8 0 0 1 2 30Z" fill="${c[1]}"/>`;
  const tileSVG = (k) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">${slab(T[k])}<rect x="1.500" y="1.500" width="37" height="37" rx="8.500" fill="none" ${S(3)}/>${HEAD[k]}</svg>`;
  const DROP = 'M20 2.500C21.500 10 37.500 16 37.500 29.500C37.500 39 30 45 20 45C10 45 2.500 39 2.500 29.500C2.500 16 18.500 10 20 2.500Z';
  const dropSVG = (c) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 47"><path d="${DROP}" fill="${G[c][0]}"/><path d="M3.500 33.500Q20 42 36.500 33.500C35 40.500 28.500 44.500 20 44.500C11.500 44.500 5 40.500 3.500 33.500Z" fill="${G[c][1]}"/><path d="${DROP}" fill="none" ${S(3)}/></svg>`;
  const EYES = {
    open: `<circle cx="13.500" cy="27" r="4.600" fill="#fff"/><circle cx="26.500" cy="27" r="4.600" fill="#fff"/><circle cx="14.300" cy="27.500" r="2.500" fill="${INK}"/><circle cx="25.700" cy="27.500" r="2.500" fill="${INK}"/>`,
    cross: '<path d="M8 22.500L18 26.500Q16.500 32 12.500 31.500Q8.500 30.500 8 22.500ZM32 22.500L22 26.500Q23.500 32 27.500 31.500Q31.500 30.500 32 22.500Z" fill="#fff"/>',
    calm: '<path d="M8.500 27Q13 32 17.500 27M22.500 27Q27 32 31.500 27" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
  };
  const eyesSVG = (k) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 47">${EYES[k]}</svg>`;
  const uri = (s) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;

  /* ---------- Characters ---------- */
  const limb = (d, c, w = 9) => `<path d="${d}" fill="none" ${S(w + 8)}/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const boot = (x, y, c, f = 1) => `<path transform="translate(${x} ${y}) scale(${f} 1)" d="M-9 -12H7V-3Q20 -3 21 9H-9Z" fill="${c}" ${S(4.500)}/>`;
  const hand = (x, y, c) => `<circle cx="${x}" cy="${y}" r="9" fill="${c}" ${S(4.500)}/>`;
  const lids = (inner) => `<g class="blink">${inner}</g>`;
  // Accessories on top of the head, then the face, in the slab's own coordinates (front face: 44,54 → 144,148).
  const TOP = [
    `<path d="M100 50Q98 34 108 26" fill="none" ${S(5)}/><circle cx="110" cy="21" r="9" fill="#FFD02B" ${S(4.500)}/>`,
    `<path d="M84 52Q74 34 82 22Q90 30 93 38Q94 22 106 14Q110 28 108 38Q116 28 126 28Q124 44 116 52Z" fill="#F2452F" ${S(4.500)}/>`,
    `<path d="M66 52Q54 42 56 24Q72 28 80 50ZM134 50Q142 28 158 24Q158 42 146 54Z" fill="#FFE9C9" ${S(4.500)}/>`,
    `<path d="M58 56L58 18L88 48ZM116 48L148 18L148 56Z" fill="${T[3][0]}" ${S(4.500)}/><path d="M66 44V34L75 44ZM131 44L141 34V44Z" fill="#FF8FA8"/>`,
    `<path d="M62 54Q70 16 120 16Q152 18 160 48Q146 38 134 40Q140 46 140 54Z" fill="#8B5BD6" ${S(4.500)}/><path d="M88 27Q81 36 80 46M116 21Q111 34 111 46" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><rect x="54" y="46" width="96" height="14" rx="7" fill="#fff" ${S(4.500)}/><circle cx="162" cy="54" r="9" fill="#fff" ${S(4.500)}/>`,
  ];
  const FACE = [
    `${lids(`<circle cx="94" cy="94" r="29" fill="#fff" ${S(4.500)}/><circle cx="98" cy="97" r="15" fill="#FFD02B"/><circle cx="99" cy="98" r="10" fill="${INK}"/><circle cx="104" cy="92" r="3.600" fill="#fff"/>`)}<path d="M80 134Q94 142 108 133" fill="none" ${S(4.500)}/>`,
    `${lids(`<g fill="#fff" ${S(4.500)}><circle cx="75" cy="88" r="16"/><circle cx="113" cy="88" r="16"/></g><circle cx="79" cy="91" r="7" fill="${INK}"/><circle cx="109" cy="91" r="7" fill="${INK}"/><circle cx="81.500" cy="88" r="2.400" fill="#fff"/><circle cx="111.500" cy="88" r="2.400" fill="#fff"/>`)}<path d="M70 117Q94 100 118 117Q94 142 70 117Z" fill="#FFE588" ${S(4.500)}/><path d="M72 117.500Q94 124 116 117.500" fill="none" ${S(3.500)}/>`,
    `<path d="M60 98H128V112A26 26 0 0 1 102 138H86A26 26 0 0 1 60 112Z" fill="#5E0D14" ${S(4.500)}/><path d="M80 134Q94 118 110 134Q102 137 94 137Q86 137 80 134Z" fill="#FF8FA8"/><path d="M62 100L70 113L78 100L86 113L94 100L102 113L110 100L118 113L126 100Z" fill="#fff"/><path d="M60 98H128" ${S(4.500)}/>${lids(`<circle cx="76" cy="82" r="7" fill="#fff" ${S(4)}/><circle cx="112" cy="82" r="7" fill="#fff" ${S(4)}/><circle cx="78" cy="83" r="2.600" fill="${INK}"/><circle cx="110" cy="83" r="2.600" fill="${INK}"/>`)}<path d="M64 68L84 74M124 68L104 74" ${S(5)}/>`,
    `${lids(`<path d="M58 82Q88 80 88 106Q62 112 58 82ZM130 82Q100 80 100 106Q126 112 130 82Z" fill="#FFE03A"/><path d="M75 87V103M113 87V103" ${S(6)}/>`)}<path d="M80 122Q94 130 108 122" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M98 126.500L104 124.500L103 133Z" fill="#fff"/>`,
    `<path d="M62 92Q74 106 86 92M102 92Q114 106 126 92" fill="none" ${S(5)}/><circle cx="62" cy="114" r="8" fill="#FF8FA8"/><circle cx="126" cy="114" r="8" fill="#FF8FA8"/><path d="M84 116Q94 122 104 116Q104 132 94 132Q84 132 84 116Z" fill="#5E0D14" ${S(4)}/>`,
  ];
  const LIMB = ['#FFD02B', '#FFE588', '#FFE9C9', '#FFE03A', '#fff'];
  const BOOT = ['#F2452F', '#F2452F', '#3A78E0', '#F2452F', '#8B5BD6'];
  const CROWN = `<path d="M70 56L63 28L84 39L100 20L116 39L137 28L130 56Z" fill="#FFD02B" ${S(4.500)}/><circle cx="100" cy="45" r="4.500" fill="#F2452F"/>`;
  // pose: stand | wave | win | sad. Returns the inside of a 200 × 210 drawing.
  function body(k, pose = 'stand') {
    const L = LIMB[k], B = BOOT[k], C = T[k];
    const up = pose === 'win' ? -8 : 0;
    const legs = pose === 'win'
      ? `${limb('M76 144L58 162', L)}${limb('M120 144L140 160', L)}<g transform="rotate(28 54 170)">${boot(54, 172, B, -1)}</g><g transform="rotate(-28 146 168)">${boot(146, 170, B)}</g>`
      : `${limb('M76 146V178', L)}${limb('M118 146V178', L)}${boot(76, 190, B, -1)}${boot(118, 190, B)}`;
    const arms = {
      stand: [limb('M46 110Q22 116 26 136', L) + hand(27, 140, L), limb('M154 108Q178 114 174 134', L) + hand(173, 138, L)],
      wave: [limb('M46 110Q22 116 26 136', L) + hand(27, 140, L), limb('M154 108Q190 104 188 76', L) + hand(188, 70, L)],
      win: [limb('M46 104Q20 92 20 66', L) + hand(20, 60, L), limb('M154 102Q180 92 180 66', L) + hand(180, 60, L)],
      sad: [limb('M46 112Q30 126 32 150', L) + hand(32, 154, L), limb('M154 110Q170 124 168 148', L) + hand(168, 152, L)],
    }[pose];
    const tear = pose === 'sad' ? `<path d="M134 108Q146 122 134 126Q122 122 134 108Z" fill="#9BE4FF" ${S(3.500)}/>` : '';
    return `<ellipse cx="100" cy="200" rx="${pose === 'win' ? 44 : 66}" ry="4.500" fill="${INK}"/><g transform="translate(0 ${up})">${arms[1]}${legs}${pose === 'win' ? '' : TOP[k]}
      <rect x="56" y="46" width="100" height="94" rx="19" fill="${C[1]}" ${S(4.500)}/><rect x="44" y="54" width="100" height="94" rx="19" fill="${C[0]}" ${S(4.500)}/><path d="M56 78V74Q56 66 64 66H70" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".75"/>
      ${pose === 'win' ? CROWN : ''}${FACE[k]}${tear}${arms[0]}</g>`;
  }

  /* ---------- Doodles: one colour, line only ---------- */
  const D = {
    star: (x, y, r = 9) => `<path d="M${x} ${y - r}Q${x + r * .2} ${y - r * .2} ${x + r} ${y}Q${x + r * .2} ${y + r * .2} ${x} ${y + r}Q${x - r * .2} ${y + r * .2} ${x - r} ${y}Q${x - r * .2} ${y - r * .2} ${x} ${y - r}Z"/>`,
    plus: (x, y, r = 5) => `<path d="M${x - r} ${y}H${x + r}M${x} ${y - r}V${y + r}"/>`,
    cloud: (x, y, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M4 16Q-4 14 0 7Q4 2 10 5Q14 -5 24 0Q30 4 28 9Q38 8 38 16Z"/>`,
    rays: (x, y, a = 0) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 0L-3 -15L6 -14ZM10 6L19 -6L24 2ZM12 17L27 15L26 23Z"/></g>`,
    moon: (x, y, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M14 0A14 14 0 1 0 24 20A12 12 0 0 1 14 0Z"/>`,
    zig: (x, y, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 0L16 -4L6 9L24 5L12 19L28 16"/>`,
    spiral: (x, y, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 0Q5 -5 8 1Q9 9 0 9Q-10 8 -9 -2Q-6 -13 6 -11Q18 -7 16 5"/>`,
    grid: (x, y, a = 0) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 0H24V24H0ZM12 0V24M0 12H24"/><path d="M3 9L9 3M15 21L21 15"/></g>`,
    trowel: (x, y, a = 0) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 0L20 -7L20 11ZM20 2H28Q32 2 32 -4H46V2H36"/></g>`,
    lotus: (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0Q-9 -10 0 -22Q9 -10 0 0ZM0 0Q-14 -2 -15 -15Q-6 -14 -3 -7M0 0Q14 -2 15 -15Q6 -14 3 -7M0 0Q-16 6 -24 -5Q-19 -9 -14 -8M0 0Q16 6 24 -5Q19 -9 14 -8"/></g>`,
    zz: (x, y) => `<path d="M${x} ${y}H${x + 13}L${x} ${y + 14}H${x + 13}M${x + 19} ${y - 14}H${x + 28}L${x + 19} ${y - 4}H${x + 28}"/>`,
  };
  const doodle = (parts, w = 3.200) => `<g class="doo" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${parts.join('')}</g>`;
  const wrap = (vb, inner, cls = '') => `<svg class="art ${cls}" viewBox="${vb}" aria-hidden="true" focusable="false">${inner}</svg>`;
  const piece = (k, x, y, s, a = 0) => `<g transform="translate(${x} ${y}) rotate(${a} ${s / 2} ${s / 2}) scale(${s / 40})">${slab(T[k])}<rect x="1.500" y="1.500" width="37" height="37" rx="8.500" fill="none" ${S(3)}/>${HEAD[k]}</g>`;
  const drop = (c, x, y, s, eyes = '') => `<g transform="translate(${x} ${y}) scale(${s / 40})"><path d="${DROP}" fill="${G[c][0]}" ${S(4.500)}/>${eyes}</g>`;

  const EXTRA = [
    [D.rays(12, 58, -60), D.star(182, 88, 9), D.plus(16, 96), D.spiral(176, 28, .9), D.zig(8, 160, .8), D.cloud(32, 14, .8)],
    [D.rays(12, 58, -60), D.star(182, 84, 9), D.cloud(146, 10, .9), D.plus(18, 92), D.star(36, 24, 7), D.zig(8, 160, .8)],
    [D.zig(10, 40, 1), D.star(182, 82, 9), D.plus(26, 84), D.rays(174, 40, 10), D.cloud(4, 160, .8), D.plus(178, 164)],
    [D.moon(166, 34, 1), D.star(26, 40, 9), D.plus(14, 78), D.star(182, 90, 7), D.plus(40, 14), D.cloud(2, 158, .8)],
    [D.zz(14, 52), D.star(182, 90, 8), D.moon(172, 14, .8), D.cloud(2, 156, .8), D.plus(20, 92), D.plus(46, 18)],
  ];
  const mascot = (k, pose = 'stand') => wrap('0 0 200 210', doodle(EXTRA[k]) + body(k, pose), pose);
  const plain = (k, pose = 'stand') => wrap('0 0 200 210', body(k, pose), pose);
  // Dashed outline of a character nobody has taken yet.
  const ghost = () => wrap('0 0 200 210', `<g fill="none" stroke="currentColor" stroke-width="5" stroke-dasharray="11 10" stroke-linecap="round" stroke-linejoin="round"><rect x="46" y="50" width="106" height="98" rx="19"/><path d="M78 150V186H60M120 150V186H138M44 108Q22 116 26 140M154 108Q176 116 172 140"/></g><path d="M84 86Q84 72 99 72Q114 72 114 86Q114 96 99 102V110" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round"/><circle cx="99" cy="127" r="6" fill="currentColor"/>`);

  // Game cards
  const faience = () => wrap('0 0 200 262', `${doodle([D.grid(8, 92, -12), D.rays(12, 172, -60), D.trowel(142, 60, -28), D.star(172, 116, 9), D.cloud(6, 28, 1), D.plus(20, 134), D.star(160, 18, 7), D.plus(186, 150), D.zig(168, 206, .8)])}
    ${piece(3, 82, 2, 44, 9)}${piece(4, 70, 42, 46, -7)}${piece(2, 78, 84, 48, 5)}<g transform="translate(18 94) scale(.8)">${body(1, 'stand').replace(TOP[1], '')}</g>`);
  const chakras = () => {
    const dots = [0, 1, 2, 3, 4, 5, 6].map((i) => { const a = (198 + i * 24) * Math.PI / 180; return drop(i, 100 + 86 * Math.cos(a) - 9, 128 + 100 * Math.sin(a) - 11, 18); }).join('');
    const C = '#B99AF2', Cs = '#9270D6';
    return wrap('0 0 200 262', `${doodle([D.moon(8, 34, 1), D.star(176, 60, 9), D.plus(24, 120), D.cloud(150, 24, 1), D.star(18, 156, 7), D.spiral(182, 148, .8), D.plus(180, 112), D.plus(14, 236), D.lotus(180, 252, .7)])}${dots}
      <ellipse cx="100" cy="255" rx="42" ry="4.500" fill="${INK}"/>
      <g class="float">
      <path d="M100 62C106 92 152 106 152 158C152 194 130 210 100 210C70 210 48 194 48 158C48 106 94 92 100 62Z" fill="${C}"/><path d="M50 172Q100 200 150 172C146 198 128 209 100 209C72 209 54 198 50 172Z" fill="${Cs}"/><path d="M100 62C106 92 152 106 152 158C152 194 130 210 100 210C70 210 48 194 48 158C48 106 94 92 100 62Z" fill="none" ${S(4.500)}/>
      ${limb('M132 198Q176 198 164 218Q152 232 92 226', C, 13)}${limb('M68 198Q24 198 36 218Q48 232 108 226', C, 13)}
      ${limb('M54 164Q26 176 34 194', C)}${limb('M146 164Q174 176 166 194', C)}${hand(36, 199, C)}${hand(164, 199, C)}
      <path d="M80 122Q100 100 120 122Q100 142 80 122Z" fill="#fff" ${S(4.500)}/>${lids(`<circle cx="100" cy="121" r="7.500" fill="${INK}"/><circle cx="103" cy="118" r="2.400" fill="#fff"/>`)}
      <path d="M68 156Q77 166 86 156M114 156Q123 166 132 156" fill="none" ${S(5)}/><circle cx="66" cy="173" r="7" fill="#FF8FA8"/><circle cx="134" cy="173" r="7" fill="#FF8FA8"/><path d="M90 172Q100 182 110 172" fill="none" ${S(4.500)}/></g>`);
  };
  // Small line drawings for card corners
  const mark = (name) => wrap('0 0 48 40', doodle({
    faience: [D.grid(12, 8, -10)], chakras: [D.lotus(24, 32, 1)], ticket: ['<path d="M5 12H43V18A4 4 0 0 0 43 26V32H5V26A4 4 0 0 0 5 18ZM30 13V17M30 20V24M30 27V31"/>'],
  }[name], 2.600), 'mark');

  /* ---------- Pieces as CSS ---------- */
  const css = [
    ...T.map((_, k) => `.head.k${k}{background-image:${uri(tileSVG(k))}}`),
    ...G.map((_, c) => `.g${c}{--drop:${uri(dropSVG(c))}}`),
    `.gem{--eyes:${uri(eyesSVG('open'))}}.gem.g7{--eyes:${uri(eyesSVG('cross'))}}.gem.g7.calm{--eyes:${uri(eyesSVG('calm'))}}.signs .gem:not(.g7){--eyes:none}`,
  ].join('\n');
  const st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);

  const icon = () => wrap('0 0 200 200', `<rect width="200" height="200" fill="#0B67A8"/><g color="#DFF23C">${doodle([D.star(34, 40, 13), D.plus(168, 168, 8), D.plus(24, 162, 7)], 5)}</g>${drop(0, 104, 14, 72, EYES.open)}${piece(1, 34, 66, 104, -6)}`);

  return { icon, CAST, mascot, plain, ghost, faience, chakras, mark };
})();
