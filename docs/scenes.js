// The looks. Three are 1920x1080 SVG backdrops; Deep Sleep is 3D and lives in dream.js.
export const THEMES = { toytown: 'Toy Town', disco: 'North Pole Disco', candy: 'Candy Kitchen', dream: 'Deep Sleep' };
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const r = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5; return x - Math.floor(x); }; // stable "random"
const K = 'stroke="#2b1650" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"';
const svg = (inner) => `<svg class="scene-svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMax slice">${inner}</svg>`;
const falling = (n, cls, make) => `<div class="fall ${cls}">${many(n, (i) => `<i style="left:${r(i, 1) * 100}%;--s:${0.5 + r(i, 2)};--dx:${(r(i, 5) - 0.5) * 240}px;animation-duration:${8 + r(i, 3) * 10}s;animation-delay:${-r(i, 4) * 18}s;${make?.(i) || ''}"></i>`)}</div>`;

const house = (x, y, s, wall, roof) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="92" y="-150" width="28" height="60" fill="#c9543f" ${K}/><g class="puffs" fill="#fff"><circle cx="106" cy="-165" r="13"/><circle cx="106" cy="-165" r="17"/><circle cx="106" cy="-165" r="11"/></g><rect y="-80" width="140" height="100" fill="${wall}" ${K}/><path d="M-20-76L70-160l90 84z" fill="${roof}" ${K}/><path d="M-20-76L70-160l90 84q-14 20-28 0-14 22-30 0-16 20-32 0-16 22-32 0-16 20-32 0-14 18-28 0z" fill="#fff" ${K} transform="translate(0 -4) scale(1 .55) translate(0 -58)"/><rect class="lit" x="18" y="-56" width="34" height="32" rx="4" fill="#ffe14d" ${K}/><path d="M86 20v-52a20 20 0 0 1 40 0v52z" fill="#8f4fd0" ${K}/><circle cx="116" cy="-8" r="4" fill="#ffd02e"/></g>`;
const tree = (x, y, s, a, b) => `<g transform="translate(${x} ${y}) scale(${s})"><g class="sway" style="animation-delay:${-x / 300}s"><rect x="-11" y="-14" width="22" height="34" fill="#a8683c" ${K}/><path d="M-70-10L0-110 70-10zM-54-70L0-158 54-70zM-38-124L0-198l38 74z" fill="${a}" ${K}/><path d="M-30-36q30 18 58-6M-24-92q22 14 44-6" fill="none" stroke="${b}" stroke-width="8" stroke-linecap="round"/><path d="M0-226l7 16 17 2-13 11 4 17-15-9-15 9 4-17-13-11 17-2z" fill="#ffd02e" ${K} stroke-width="4"/></g></g>`;

function toytown() {
  const wagon = (x, c, load) => `<g transform="translate(${x} 0)"><path d="M-26-14h30" ${K}/>${load}<path d="M0-52h118l-10 44H10z" fill="${c}" ${K}/>${[28, 90].map((w) => `<g transform="translate(${w} 0)"><g class="wheel"><circle r="17" fill="#ffd02e" ${K}/><path d="M-12 0h24M0-12v24" stroke="#2b1650" stroke-width="4"/></g></g>`).join('')}</g>`;
  const gift = (x, c, w = 40) => `<rect x="${x}" y="${-52 - w}" width="${w}" height="${w}" fill="${c}" ${K}/><path d="M${x + w / 2}-52v${-w}" stroke="#fff" stroke-width="8"/>`;
  const balloon = (x, y, a, b, d) => `<g transform="translate(${x} ${y})"><g class="drift" style="animation-delay:${d}s"><path d="M-34 70l12 44M34 70l-12 44" ${K} stroke-width="4"/><path d="M0-90c60 0 84 40 84 78 0 44-44 70-60 86h-48C-40 58-84 32-84-12c0-38 24-78 84-78z" fill="${a}" ${K}/><path d="M0-90c26 10 36 40 36 78 0 40-14 70-20 86h-32c-6-16-20-46-20-86 0-38 10-68 36-78z" fill="${b}" ${K}/><rect x="-26" y="112" width="52" height="36" rx="8" fill="#c98a4b" ${K}/></g></g>`;
  return svg(`<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#38b6ff"/><stop offset=".55" stop-color="#a5e6ff"/><stop offset="1" stop-color="#ffe9c9"/></linearGradient></defs><rect width="1920" height="1080" fill="url(#sky)"/>
<g transform="translate(1640 190)"><g class="spin slow">${many(14, (i) => `<path d="M-20-110L0-172l20 62z" fill="#ffd02e" transform="rotate(${i * 360 / 14})"/>`)}</g><circle r="96" fill="#ffe14d" ${K}/><g fill="#2b1650"><circle cx="-28" cy="-10" r="9"/><circle cx="28" cy="-10" r="9"/></g><path d="M-30 18q30 34 60 0" fill="none" ${K} stroke-width="8"/><g fill="#ff8a5c" opacity=".7"><circle cx="-54" cy="16" r="13"/><circle cx="54" cy="16" r="13"/></g></g>
${[[-200, 130, 1, 70], [-500, 300, .7, 95], [-900, 210, .85, 120]].map(([x, y, s, d], i) => `<g class="cloud" style="animation-duration:${d}s;animation-delay:${-i * 37 - 12}s"><path transform="translate(${x} ${y}) scale(${s})" d="M30 90a45 45 0 0 1 10-88 70 70 0 0 1 130-10 55 55 0 0 1 60 98z" fill="#fff"/></g>`).join('')}
${balloon(210, 300, '#ff6f61', '#ffd02e', 0)}${balloon(1330, 330, '#b893ff', '#ff8fcf', -3)}
<path d="M0 760Q320 600 700 740T1400 690t520 60v330H0z" fill="#8fdcf5"/><path d="M0 760Q320 600 700 740T1400 690t520 60" fill="none" stroke="#fff" stroke-width="14"/>
${tree(120, 760, .8, '#2fb573', '#fff')}${tree(560, 742, .7, '#35c48b', '#ffd02e')}${tree(1500, 742, .8, '#2fb573', '#ff8fcf')}${house(300, 720, 1, '#ff9d6b', '#e8465a')}${house(1130, 740, 1.05, '#ffd76b', '#3f8fe0')}${house(1680, 772, 1.1, '#ff9fd0', '#27a56b')}
<path d="M0 880Q480 770 960 850T1920 820v260H0z" fill="#e9f8ff"/>
<g class="train"><g transform="translate(0 852)">${wagon(0, '#5bd66b', gift(14, '#ff6f61') + gift(62, '#ffd02e', 34))}${wagon(144, '#ff8fcf', gift(30, '#4fb3ff', 54))}${wagon(288, '#4fb3ff', gift(12, '#b893ff', 36) + gift(58, '#5bd66b', 46))}<g transform="translate(436 0)"><path d="M-28-14h30" ${K}/><rect x="0" y="-112" width="60" height="100" rx="6" fill="#ff3b4e" ${K}/><rect class="lit" x="14" y="-96" width="32" height="30" rx="4" fill="#ffe9a0" ${K}/><path d="M-10-112h80" ${K} stroke-width="14"/><rect x="60" y="-70" width="100" height="58" rx="20" fill="#ff3b4e" ${K}/><path d="M112-70v-34h-8v-14h36v14h-8v34z" fill="#3a2566" ${K}/><g class="puffs big" fill="#fff"><circle cx="122" cy="-130" r="18"/><circle cx="122" cy="-130" r="24"/><circle cx="122" cy="-130" r="14"/></g><circle cx="156" cy="-42" r="10" fill="#ffe14d" ${K}/>${[24, 78, 130].map((w) => `<g transform="translate(${w} -2)"><g class="wheel"><circle r="21" fill="#ffd02e" ${K}/><path d="M-15 0h30M0-15v30" stroke="#2b1650" stroke-width="4"/></g></g>`).join('')}</g></g></g>
<path d="M0 960Q400 860 900 930T1920 890v190H0z" fill="#fff"/><path d="M0 1010q300-50 700-20t1220-30" fill="none" stroke="#d9f1ff" stroke-width="16" stroke-linecap="round"/>`) + falling(46, 'snow');
}

function disco() {
  const beam = (a, c, d) => `<path class="beam" style="--a:${a}deg;animation-delay:${d}s" d="M960 150L640 1300h640z" fill="${c}"/>`;
  const speaker = (x, f) => `<g transform="translate(${x} 960) scale(${f} 1)"><g class="thump"><rect x="-90" y="-330" width="180" height="330" rx="18" fill="#4b2a94" ${K}/><circle cy="-240" r="46" fill="#ff4fb8" ${K}/><circle cy="-240" r="18" fill="#2b1650"/><circle cy="-102" r="74" fill="#2fd6c8" ${K}/><circle cy="-102" r="32" fill="#2b1650"/><path d="M-40-128q14-26 40-28" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round" opacity=".7"/></g></g>`;
  const dancer = (x, d) => `<g transform="translate(${x} 900)"><g class="dance" style="animation-delay:${d}s"><path d="M-54-90l-52-44M54-90l52-44" ${K} stroke-width="10"/><circle cy="-46" r="60" fill="#fff" ${K}/><circle cy="-134" r="44" fill="#fff" ${K}/><path d="M-34-146h28l4 14h4l4-14h28" fill="#ff4fb8" ${K}/><path d="M0-128l30 8-30 8z" fill="#ff9d2e" ${K} stroke-width="4"/><path d="M-22-108q18 16 34 2" fill="none" ${K} stroke-width="5"/><path d="M-34-172h68M-24-174v-34h48v34" fill="#ffd02e" ${K}/></g></g>`;
  const floor = ['#ff4fb8', '#ffd02e', '#2fd6c8', '#7a5cff', '#ff7a45'];
  return svg(`<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#1c0d4f"/><stop offset=".6" stop-color="#5b1f9e"/><stop offset="1" stop-color="#d63fa4"/></linearGradient><radialGradient id="ball" cx=".35" cy=".3"><stop stop-color="#fff"/><stop offset=".5" stop-color="#b8c6ff"/><stop offset="1" stop-color="#6f5fd6"/></radialGradient></defs><rect width="1920" height="1080" fill="url(#sky)"/>
${many(60, (i) => `<circle class="twinkle" style="animation-delay:${-r(i, 7) * 4}s" cx="${r(i, 1) * 1920}" cy="${r(i, 2) * 620}" r="${2 + r(i, 3) * 5}" fill="#fff"/>`)}
<g class="aurora"><path d="M-100 420Q300 160 700 380T1500 300t600 80v-160Q1700 60 1300 200T500 160t-600 80z" fill="#2fe6b8" opacity=".35"/><path d="M-100 520Q400 300 860 460T1700 380t400 60V300Q1700 200 1300 330T400 300t-500 60z" fill="#6fa8ff" opacity=".32"/></g>
<g opacity=".28">${beam(-52, '#ff4fb8', 0)}${beam(-20, '#ffd02e', -2)}${beam(20, '#2fd6c8', -4)}${beam(52, '#8fa8ff', -6)}</g>
<path d="M0 780L180 560l130 130 190-240 260 300 200-170 240 190 210-260 180 200 330-210v600H0z" fill="#3a1a80"/><path d="M430 540l70-90 80 92-40 24-34-26-34 28zM1340 600l70-90 62 70-38 26-30-22z" fill="#fff"/>
<g transform="translate(0 930)">${many(3, (y) => many(16, (x) => `<path class="tile" style="animation-delay:${-((x * 7 + y * 3) % 5) * .5}s" d="M${x * 120 + (x - 8) * y * 14} ${y * 50}h${120 + y * 14}l${(x - 7) * 14} 50h${-(134 + y * 14)}z" fill="${floor[(x + y * 2) % 5]}"/>`))}</g>
${speaker(120, 1)}${speaker(1800, -1)}${dancer(330, 0)}${dancer(1590, -.35)}
<path d="M960 0v70" ${K}/><g transform="translate(960 150)"><circle r="86" fill="url(#ball)" ${K}/><g fill="none" stroke="#2b1650" stroke-width="2.500" opacity=".5"><path d="M-80-32h160M-86 0h172M-80 32h160M-62-60h124M-62 60h124"/><ellipse class="turn" rx="30" ry="86"/><ellipse class="turn" style="animation-delay:-1s" rx="62" ry="86"/><path d="M0-86V86"/></g><g fill="#fff"><path class="twinkle" d="M-40-46l6 14 14 6-14 6-6 14-6-14-14-6 14-6z"/><path class="twinkle" style="animation-delay:-1s" d="M36 14l6 14 14 6-14 6-6 14-6-14-14-6 14-6z"/></g></g>`) + falling(34, 'glitter', (i) => `background:${floor[i % 5]}`);
}

function candy() {
  const lolly = (x, y, s, a, b, d) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0v330" stroke="#2b1650" stroke-width="26" stroke-linecap="round"/><path d="M0 0v330" stroke="#fff" stroke-width="14" stroke-linecap="round"/><g class="spin" style="animation-delay:${d}s"><circle r="100" fill="${a}" ${K}/>${many(6, (i) => `<path d="M0 0Q60-20 50-87A100 100 0 0 1 87-50Q50 0 0 0z" fill="${b}" transform="rotate(${i * 60})"/>`)}<circle r="100" fill="none" ${K}/></g><path d="M-62-50q16-28 44-32" stroke="#fff" stroke-width="12" fill="none" stroke-linecap="round" opacity=".8"/></g>`;
  const ginger = (i) => `<g transform="translate(${i * 330} 0)"><g class="march" style="animation-delay:${-i * .3}s"><path d="M0-190a46 46 0 0 1 34 78h42a21 21 0 0 1 0 42H40l28 58a22 22 0 0 1-40 18L0-44l-28 50a22 22 0 0 1-40-18l28-58h-36a21 21 0 0 1 0-42h42a46 46 0 0 1 34-78z" fill="#d98a45" ${K}/><g fill="#2b1650"><circle cx="-15" cy="-150" r="6"/><circle cx="15" cy="-150" r="6"/></g><path d="M-18-132q18 18 36 0" fill="none" ${K} stroke-width="5"/><path d="M-66-104v26M66-104v26M-56-4l24 12M56-4L32 8" stroke="#fff" stroke-width="7" stroke-linecap="round"/><circle cy="-92" r="8" fill="#ff4f7b"/><circle cy="-66" r="8" fill="#3fd0a0"/></g></g>`;
  const cane = (x, f) => `<g transform="translate(${x} 1000) scale(${f} 1)"><g class="sway"><path d="M0 40v-420a70 70 0 0 1 140 0v40" fill="none" stroke="#2b1650" stroke-width="62" stroke-linecap="round"/><path d="M0 40v-420a70 70 0 0 1 140 0v40" fill="none" stroke="#fff" stroke-width="50" stroke-linecap="round"/><path d="M0 40v-420a70 70 0 0 1 140 0v40" fill="none" stroke="#ff3b5c" stroke-width="50" stroke-dasharray="34 34"/></g></g>`;
  return svg(`<rect width="1920" height="1080" fill="#ff9ccb"/><g transform="translate(960 560)"><g class="spin slow">${many(12, (i) => `<path d="M0 0Q500-200 1300-340L1300 340Q500 160 0 0z" fill="#ffb9dc" transform="rotate(${i * 30}) scale(1 .5)"/>`)}</g></g>
<path d="M0 0h1920v90q-30 90-80 0-40-30-70 20-30 130-90 10-40-50-90 0-40 70-90-10-50-40-110 20-40 100-90 0-50-60-110-10-40 60-90 0-60-50-120 10-30 80-80-10-60-40-120 10-40 130-100 0-50-50-110 0-30 60-80-10-60-40-120 20-40 90-90-10-50-40-110 0-40 110-100 0-40-40-90-30z" fill="#7a3b22" ${K}/><path d="M60 40h300M520 34h160M900 40h420M1500 36h220" stroke="#b56a45" stroke-width="14" stroke-linecap="round"/>
${lolly(250, 560, 1.25, '#ff5f8f', '#fff', 0)}${lolly(1690, 520, 1.35, '#35c9b5', '#fff3a8', -4)}${lolly(90, 740, .8, '#ffc62e', '#ff7a45', -2)}${lolly(1850, 760, .8, '#a46bff', '#ffd3f0', -6)}
${cane(430, -1)}${cane(1490, 1)}
<path d="M0 880q160-80 320 0t320 0 320 0 320 0 320 0 320 0v200H0z" fill="#8ff0d0" ${K}/><g class="parade" transform="translate(0 0)"><g class="parade-in" >${`<g transform="translate(0 960)">${many(14, ginger)}</g>`}</g></g>
<path d="M0 985q120-50 240 0t240 0 240 0 240 0 240 0 240 0 240 0 240 0v100H0z" fill="#fff6e0" ${K}/>${many(40, (i) => `<rect x="${r(i, 1) * 1900}" y="${1020 + r(i, 2) * 50}" width="26" height="9" rx="5" fill="${['#ff4f7b', '#35c9b5', '#ffc62e', '#a46bff'][i % 4]}" transform="rotate(${r(i, 3) * 180} ${r(i, 1) * 1900} ${1020 + r(i, 2) * 50})"/>`)}`) + falling(40, 'sprinkles', (i) => `background:${['#ff4f7b', '#35c9b5', '#ffc62e', '#a46bff', '#fff'][i % 5]}`);
}
const BUILD = { toytown, disco, candy, dream: () => '' };
let live = null, wanted = 0, place = 'lobby', cast = []; // `live` is the 3D scene, while it's showing
export const dream = {
  kick: (k) => live?.kick(k), mood: (m) => live?.mood(m),
  go(name, players) { document.body.dataset.place = place = name; cast = players; live?.go(name); live?.players(players); },
};
export function setScene(el, theme) {
  if (document.body.dataset.theme === theme) return;
  document.body.dataset.theme = theme;
  document.title = theme === 'dream' ? 'Mayhem' : 'Merry Mayhem';
  live?.stop(); live = null;
  el.innerHTML = BUILD[theme]();
  const mine = ++wanted;
  if (theme !== 'dream') return;
  // Without working 3D the still pictures in the CSS stay up instead.
  const giveUp = () => { live?.stop(); live = null; };
  Promise.all([import('./dream.js'), document.fonts.load('800 40px Baloo').catch(() => {})]).then(([m]) => {
    if (mine !== wanted) return;
    live = m.startDream(el, { onGiveUp: giveUp, keep: new URLSearchParams(location.search).has('keep3d') });
    live.players(cast); live.go(place);
  }).catch((e) => { console.warn('No 3D here, using a picture', e); el.innerHTML = ''; });
}
