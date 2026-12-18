import { initPlayground } from './playground.js';
import { initAgent } from './agent.js';
import { initFx } from './fx.js';
import { initGame } from './game.js';
import { initCar } from './car.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const body = document.body;

/* ---------------- loader → title sequence ---------------- */
const pctEl = $('#loader-pct');
let pct = 0, ready = false;
const pctTimer = setInterval(() => {
  pct = Math.min(ready ? 100 : 92, pct + (ready ? 9 : Math.random() * 7));
  pctEl.textContent = Math.floor(pct);
  if (pct >= 100) { clearInterval(pctTimer); finishLoading(); }
}, 60);

let storyApi = null;
const storyEl = $('#story');
async function boot() {
  try {
    const { createStory } = await import('./story.js');
    storyApi = createStory({
      canvas: $('#scene'), labelsEl: $('.labels'), reduced,
      hud: {
        chapterNum: $('.hud-chapter b'), rail: $$('.hud-rail li'), geo: $('.hud-geo'), chat: $('.hud-chat'), json: $('.hud-chat .json'),
        stats: $('.hud-stats'), time: $('.hud-time'), timeLabel: $('.time-label'), timeSun: $('.time-sun'), act: $('.act'),
        chapters: $$('.chapter'), stat: Object.fromEntries($$('[data-stat]').map((e) => [e.dataset.stat, e])),
      },
    });
    if (!storyApi) throw new Error('no webgl');
    heroApi = createStory({ canvas: $('#hero-scene'), reduced, fixed: 6.88 });
    $('#hero-scene').classList.add('live');
    $$('.hud-geo,.hud-stats,.hud-time').forEach((e) => e.classList.add('glass'));
  } catch (e) {
    console.warn('3D story unavailable:', e);
    $('.scene-fallback').hidden = false;
    $$('.chapter').forEach((c) => c.classList.add('active'));
    $$('.hud,.act').forEach((h) => { h.style.display = 'none'; });
  }
  await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 2500))]);
  ready = true;
}
boot();

function finishLoading() {
  $('#loader').classList.add('done');
  const intro = $('.intro');
  if (reduced || sessionStorage.getItem('ag-intro')) { intro.remove(); body.classList.remove('loading'); body.classList.add('ready'); return; }
  sessionStorage.setItem('ag-intro', '1');
  body.classList.add('cine');
  const spans = $$('span', intro);
  const timers = [];
  const end = () => {
    timers.forEach(clearTimeout);
    intro.classList.add('gone');
    body.classList.remove('loading');
    setTimeout(() => body.classList.add('ready'), 250);
    setTimeout(() => { body.classList.remove('cine'); intro.remove(); }, 1500);
  };
  spans.forEach((s, i) => timers.push(setTimeout(() => s.classList.add('in'), 700 + i * 850)));
  timers.push(setTimeout(() => $('small', intro).classList.add('in'), 3000));
  timers.push(setTimeout(end, 5200));
  $('.skip', intro).addEventListener('click', end, { once: true });
}

/* ---------------- cursor + magnetic buttons ---------------- */
if (!coarse) {
  const cur = $('.cursor'), dot = $('.cursor-dot'), ring = $('.cursor-ring');
  let mx = innerWidth / 2, my = innerHeight / 2, rx = mx, ry = my;
  addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; dot.style.transform = `translate(${mx}px,${my}px) translate(-50%,-50%)`; }, { passive: true });
  (function ringLoop() { rx += (mx - rx) * 0.18; ry += (my - ry) * 0.18; ring.style.transform = `translate(${rx}px,${ry}px) translate(-50%,-50%)`; requestAnimationFrame(ringLoop); })();
  document.addEventListener('pointerover', (e) => cur.classList.toggle('hover', !!e.target.closest('a,button,input,.compare,.cap')));
  $$('.magnetic').forEach((b) => {
    b.addEventListener('pointermove', (e) => {
      const r = b.getBoundingClientRect();
      b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.25}px, ${(e.clientY - r.top - r.height / 2) * 0.35}px)`;
    });
    b.addEventListener('pointerleave', () => { b.style.transform = ''; });
  });
}

/* ---------------- hero: live render + scroll fade ---------------- */
const hero = $('#hero');
const hc = $('.hero-content');
let heroApi = null;
function heroScroll() {
  const k = Math.min(1, scrollY / (innerHeight * 0.75));
  hc.style.opacity = (1 - k).toFixed(3);
  hc.style.transform = `translateY(calc(-55% + ${(scrollY * 0.3).toFixed(1)}px))`;
  hc.style.filter = `blur(${(k * 6).toFixed(1)}px)`;
  heroApi?.setScroll(scrollY / innerHeight);
}
addEventListener('scroll', () => requestAnimationFrame(heroScroll), { passive: true });
const clock = $('.hero-clock');
let secs = 18 * 3600 + 42 * 60;
setInterval(() => { secs++; const h = Math.floor(secs / 3600) % 24, m = Math.floor(secs / 60) % 60, s = secs % 60; clock.textContent = `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; }, 1000);

/* ---------------- scroll: progress, nav, story, letterbox ---------------- */
const bar = $('.scroll-bar span'), nav = $('.nav');
let ticking = false;
function onScroll() {
  ticking = false;
  const max = document.documentElement.scrollHeight - innerHeight;
  bar.style.transform = `scaleX(${(scrollY / max).toFixed(4)})`;
  nav.classList.toggle('scrolled', scrollY > 40);
  const r = storyEl.getBoundingClientRect();
  if (storyApi) storyApi.setTarget(-r.top / innerHeight);
  if (!$('.intro')) body.classList.toggle('cine', r.top <= 2 && r.bottom >= innerHeight - 2);
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
addEventListener('resize', onScroll);

/* ---------------- reveal + scramble ---------------- */
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/+×';
function scramble(el) {
  const final = el.dataset.text;
  let f = 0;
  const id = setInterval(() => {
    el.textContent = final.split('').map((ch, i) => (ch === ' ' || i < f / 2 ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join('');
    if (++f / 2 > final.length) { clearInterval(id); el.textContent = final; }
  }, 28);
}
const rio = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  e.target.classList.add('in');
  $$('.scramble', e.target).forEach(scramble);
  if (e.target.classList.contains('scramble')) scramble(e.target);
  rio.unobserve(e.target);
}), { threshold: 0.15 });

/* ---------------- capabilities ---------------- */
const CAPS = [
  ['Chat-first design', 'Describe a whole home, or say “make that door wider”. Every AI edit undoes in one step.', 'M4 5h16v10H8l-4 4z M8 9h8 M8 12h5'],
  ['Sketch to plan', 'Photograph a hand sketch. Gemini vision returns a measured, editable plan.', 'M4 20l4-1 11-11-3-3L5 16z M14 6l3 3'],
  ['Live 3D', 'Built from the same plan. Roofs, colours, floors, camera and time of day.', 'M12 3l8 4.5v9L12 21l-8-4.5v-9z M12 12l8-4.5 M12 12v9 M12 12L4 7.5'],
  ['Rules & permits', 'Setbacks, FAR, height, fire and permits for your city, with sources, then a compliance check.', 'M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z M9 12l2 2 4-4'],
  ['Google Maps plot', 'Search, or paste a Maps link, plus code or coordinates, and draw your plot.', 'M12 21s-6-5.5-6-11a6 6 0 1112 0c0 5.5-6 11-6 11z M12 10m-2 0a2 2 0 104 0 2 2 0 10-4 0'],
  ['CAD drawings', 'Layered plans, elevations A-201 and sections A-301. DXF for AutoCAD, PDF sheet set.', 'M4 4h16v16H4z M4 9h16 M9 9v11 M13 14h4'],
  ['Structure & build guide', 'Columns, beams, footings and a step-by-step construction guide.', 'M3 21h18 M5 21V9 M19 21V9 M3 9h18 M12 9V3 M8 9l4-6 4 6'],
  ['Interiors & simulation', 'Furniture, materials, daylight and sun path, room by room.', 'M4 14h16v4H4z M6 14V9a2 2 0 012-2h8a2 2 0 012 2v5 M6 18v2 M18 18v2'],
  ['Cost estimate', 'A full bill of quantities with AI local rates in 8 currencies. Edit any rate.', 'M5 3h14v18H5z M8 7h8 M8 11h2 M12 11h2 M16 11h0 M8 15h2 M12 15h2 M8 18h6'],
  ['Design review', 'Offline checks for room size, daylight, doors and stairs, with one-click fixes.', 'M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z M12 8v5 M12 16v.5'],
  ['Versions', 'Save, compare what changed, and restore any version.', 'M6 3v12 M18 9v12 M6 15a3 3 0 100 6 3 3 0 000-6z M18 3a3 3 0 100 6 3 3 0 000-6z M6 12c0-3 12-3 12-3'],
  ['Photoreal views', 'Street corner, aerial, garden and interiors, in any light and season, faithful to your design.', 'M4 7h4l2-3h4l2 3h4v12H4z M12 13m-4 0a4 4 0 108 0 4 4 0 10-8 0'],
];
const capGrid = $('.cap-grid');
capGrid.innerHTML = CAPS.map(([t, p, d], i) => `<article class="cap"><span class="tag">${String(i + 1).padStart(2, '0')}</span><div class="cap-ico"><svg viewBox="0 0 24 24"><path d="${d}"/></svg></div><h3>${t}</h3><p>${p}</p></article>`).join('');
const capIo = new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) { setTimeout(() => e.target.classList.add('in'), (+e.target.dataset.i % 4) * 110); capIo.unobserve(e.target); }
}), { threshold: 0.1 });
$$('.cap').forEach((c, i) => {
  c.dataset.i = i;
  capIo.observe(c);
  c.addEventListener('pointermove', (e) => {
    const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    c.style.setProperty('--mx', `${x * 100}%`); c.style.setProperty('--my', `${y * 100}%`);
    c.style.transform = `rotateX(${(0.5 - y) * 14}deg) rotateY(${(x - 0.5) * 16}deg) translateZ(10px)`;
  });
  c.addEventListener('pointerleave', () => { c.style.transform = ''; });
});
$$('.reveal, .eyebrow.scramble').forEach((e) => rio.observe(e));

/* ---------------- drawing ↔ photo compare ---------------- */
const TIMESETS = {
  morning: { top: '#7fb2e8', bot: '#ffe1bd', sun: [330, 300, '#fff1c9', 90], glow: 0, wall: '#f4efe7', wallSh: '#d8d0c3', wood: '#9a6440', ground: '#78a24f', far: '#a9b8d6', shade: 0.12 },
  noon: { top: '#3d7fd4', bot: '#d4e8f7', sun: [820, 110, '#ffffff', 70], glow: 0, wall: '#f7f4ef', wallSh: '#ddd6ca', wood: '#a06a44', ground: '#6f9c45', far: '#9fb4d4', shade: 0.18 },
  golden: { top: '#47579a', bot: '#ffae66', sun: [1330, 560, '#ffc070', 120], glow: 0.35, wall: '#f6dcc0', wallSh: '#c9a487', wood: '#a3613a', ground: '#6f8a3c', far: '#8a6f8f', shade: 0.25 },
  dusk: { top: '#1d1b4d', bot: '#e0697e', sun: [1460, 700, '#ff8a6a', 140], glow: 0.85, wall: '#b8a7b8', wallSh: '#7d6f86', wood: '#6b4434', ground: '#3d4a33', far: '#4b3a63', shade: 0.35 },
  night: { top: '#02040d', bot: '#14234a', sun: [300, 140, '#e8eeff', 40], glow: 1, wall: '#3d4560', wallSh: '#262c42', wood: '#3a2a26', ground: '#1a2420', far: '#1a2240', shade: 0.45, night: true },
};
// one elevation, two renderings. 60 px per metre, ground at y=640.
const G = { gx1: 440, gx2: 1160, gy: 640, g1: 448, slabT: 430, ux2: 1070, uy: 250, rx1: 416, rx2: 1094, ry: 231 };
const WIN = [[494, 484, 252, 150], [998, 508, 120, 72], [464, 286, 276, 108], [824, 286, 192, 108]];
function drawingSVG() {
  const L = (d, w = 2, c = '#e6f6ff') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
  let s = `<svg viewBox="0 0 1600 800" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs><pattern id="bpg" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="rgba(94,241,255,.12)"/></pattern></defs>
  <rect width="1600" height="800" fill="#0b1a3e"/><rect width="1600" height="800" fill="url(#bpg)"/>`;
  s += L(`M200 ${G.gy}H1400`, 3);
  s += L(`M${G.gx1} ${G.gy}V${G.g1}H${G.gx2}V${G.gy}`, 3);
  s += L(`M${G.gx1 - 12} ${G.slabT}H${G.gx2 + 12}V${G.g1}H${G.gx1 - 12}Z`, 2.5);
  s += L(`M${G.gx1} ${G.slabT}V${G.uy}H${G.ux2}V${G.slabT}`, 3);
  s += L(`M${G.rx1} ${G.ry}H${G.rx2}V${G.uy}H${G.rx1}Z`, 2.5);
  for (const [x, y, w, h] of WIN) s += L(`M${x} ${y}h${w}v${h}h${-w}Z M${x + w / 2} ${y}v${h}`, 1.6);
  s += L(`M884 640V508h60v132`, 1.6);
  s += L(`M${G.ux2} 370H${G.gx2}`, 1.2, '#9fdcff');
  for (let i = 0; i < 4; i++) s += L(`M${470 + i * 100} 231l18 -22h70l-18 22`, 1.2, '#9fdcff');
  for (let x = G.ux2 + 20; x < G.gx2; x += 15) s += L(`M${x} 430V445`, 0.6, '#9fdcff');
  s += L(`M${G.gx1} 700H${G.gx2} M${G.gx1} 690v20 M${G.gx2} 690v20`, 1.4, '#ffb547');
  s += `<text x="800" y="728" fill="#ffb547" font-family="JetBrains Mono" font-size="20" text-anchor="middle">12.00 m</text>`;
  s += L(`M1240 640V250 M1230 640h20 M1230 445h20 M1230 250h20`, 1.4, '#ffb547');
  [['±0.00 GL', 640], ['+3.50 FFL', 445], ['+6.50 TOS', 250]].forEach(([t, y]) => { s += `<text x="1262" y="${y + 6}" fill="#ffb547" font-family="JetBrains Mono" font-size="18">${t}</text>`; });
  s += `<g font-family="JetBrains Mono" fill="#e6f6ff"><rect x="60" y="680" width="330" height="90" fill="none" stroke="#e6f6ff" stroke-width="1.5"/><text x="80" y="716" font-size="22">A-201 SOUTH ELEVATION</text><text x="80" y="750" font-size="16" fill="#9fdcff">SCALE 1:100 · ARCHGENERATE</text></g>`;
  for (const x of [250, 330, 1330, 1410]) s += L(`M${x} 640V560 M${x} 520m-42 0a42 42 0 1084 0a42 42 0 10-84 0`, 1.4, '#9fdcff');
  return s + '</svg>';
}
function photoSVG(k) {
  const T = TIMESETS[k];
  const [sx, sy, sc, sr] = T.sun;
  const glowOp = T.glow;
  const winFill = (i) => (glowOp > 0.5 ? 'url(#wglow)' : `url(#wsky${i % 2})`);
  let s = `<svg viewBox="0 0 1600 800" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.top}"/><stop offset=".85" stop-color="${T.bot}"/></linearGradient>
    <radialGradient id="sunG"><stop offset="0" stop-color="${sc}"/><stop offset=".25" stop-color="${sc}" stop-opacity=".9"/><stop offset="1" stop-color="${sc}" stop-opacity="0"/></radialGradient>
    <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.wall}"/><stop offset="1" stop-color="${T.wallSh}"/></linearGradient>
    <linearGradient id="wood" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${T.wood}"/><stop offset="1" stop-color="#3b2418"/></linearGradient>
    <linearGradient id="wsky0" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${T.bot}" stop-opacity=".9"/><stop offset=".5" stop-color="#1e2f4e"/><stop offset="1" stop-color="#0d1627"/></linearGradient>
    <linearGradient id="wsky1" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.top}"/><stop offset=".6" stop-color="#22324f"/><stop offset="1" stop-color="#101a2c"/></linearGradient>
    <linearGradient id="wglow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe0a3"/><stop offset="1" stop-color="#ff9a4a"/></linearGradient>
    <linearGradient id="lawn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.ground}"/><stop offset="1" stop-color="#0b120c"/></linearGradient>
    <linearGradient id="pool" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.night ? '#1ad0ff' : '#7fd8ef'}"/><stop offset="1" stop-color="${T.night ? '#0a5a8a' : '#2a8fb8'}"/></linearGradient>
    <filter id="soft"><feGaussianBlur stdDeviation="14"/></filter>
    <filter id="glw" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="16" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <rect width="1600" height="800" fill="url(#sky)"/>`;
  if (T.night) for (let i = 0; i < 120; i++) s += `<circle cx="${(i * 137.5) % 1600}" cy="${(i * 71) % 420}" r="${(i % 3) * 0.6 + 0.5}" fill="#fff" opacity="${0.3 + (i % 5) / 8}"/>`;
  s += `<circle cx="${sx}" cy="${sy}" r="${sr * 3}" fill="url(#sunG)" opacity=".85"/><circle cx="${sx}" cy="${sy}" r="${sr / 2.6}" fill="${sc}"/>`;
  s += `<path d="M0 560 L180 470 L330 520 L520 430 L700 520 L900 450 L1100 530 L1300 460 L1600 540 V660 H0Z" fill="${T.far}" opacity=".7"/>`;
  s += `<rect y="630" width="1600" height="170" fill="url(#lawn)"/>`;
  // shadow & house
  s += `<ellipse cx="800" cy="646" rx="440" ry="16" fill="#000" opacity="${T.shade}" filter="url(#soft)"/>`;
  s += `<rect x="${G.gx1}" y="${G.g1}" width="${G.gx2 - G.gx1}" height="${G.gy - G.g1}" fill="url(#wall)"/>`;
  s += `<rect x="${G.gx1}" y="${G.g1}" width="${G.gx2 - G.gx1}" height="28" fill="#000" opacity="${T.shade + 0.1}"/>`;
  s += `<rect x="${G.gx1}" y="${G.uy}" width="${G.ux2 - G.gx1}" height="${G.slabT - G.uy}" fill="url(#wood)"/>`;
  for (let x = G.gx1 + 14; x < G.ux2; x += 14) s += `<path d="M${x} ${G.uy}V${G.slabT}" stroke="#000" stroke-opacity=".12"/>`;
  s += `<rect x="${G.gx1 - 12}" y="${G.slabT}" width="${G.gx2 - G.gx1 + 24}" height="18" fill="#2b2e36"/>`;
  s += `<rect x="${G.rx1}" y="${G.ry}" width="${G.rx2 - G.rx1}" height="${G.uy - G.ry}" fill="#24262d"/>`;
  s += `<rect x="${G.rx1}" y="${G.uy}" width="${G.rx2 - G.rx1}" height="14" fill="#000" opacity="${T.shade}"/>`;
  for (let i = 0; i < 4; i++) s += `<path d="M${470 + i * 100} 231l18 -22h70l-18 22z" fill="#1b2a52" stroke="#5a7ab8" stroke-width="1"/>`;
  WIN.forEach(([x, y, w, h], i) => {
    s += `<rect x="${x - 5}" y="${y - 5}" width="${w + 10}" height="${h + 10}" fill="#1d1f26"/>`;
    s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${winFill(i)}" ${glowOp > 0.5 ? 'filter="url(#glw)"' : ''}/>`;
    if (glowOp > 0.3 && glowOp <= 0.5) s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#wglow)" opacity="${glowOp}"/>`;
    s += `<path d="M${x + w / 2} ${y}v${h}" stroke="#1d1f26" stroke-width="5"/>`;
    if (glowOp < 0.5) s += `<path d="M${x + 10} ${y + h - 10} L${x + w * 0.45} ${y + 10}" stroke="#fff" stroke-opacity=".25" stroke-width="10"/>`;
  });
  s += `<rect x="884" y="508" width="60" height="132" fill="#3b2417"/><circle cx="934" cy="578" r="3" fill="#d4b483"/>`;
  s += `<rect x="${G.ux2}" y="370" width="${G.gx2 - G.ux2}" height="60" fill="#bfe6ff" opacity=".22" stroke="#e6f6ff" stroke-opacity=".5"/>`;
  if (glowOp > 0.5) s += `<ellipse cx="620" cy="660" rx="170" ry="18" fill="#ffb35c" opacity="${glowOp * 0.35}" filter="url(#soft)"/>`;
  // pool & path & trees
  s += `<path d="M300 700 H1180 L1230 760 H250Z" fill="url(#pool)" opacity=".95"/>`;
  s += `<path d="M300 700 H1180" stroke="#f1ede6" stroke-width="6"/>`;
  if (glowOp > 0.5) s += `<path d="M300 700 H1180 L1230 760 H250Z" fill="#20d4ff" opacity=".25" filter="url(#soft)"/>`;
  const tree = (x, y, r, c) => `<rect x="${x - 6}" y="${y - r * 0.4}" width="12" height="${r * 1.6}" fill="#3a2618"/><circle cx="${x}" cy="${y - r}" r="${r}" fill="${c}"/><circle cx="${x - r * 0.6}" cy="${y - r * 0.5}" r="${r * 0.7}" fill="${c}"/><circle cx="${x + r * 0.6}" cy="${y - r * 0.6}" r="${r * 0.72}" fill="${c}"/>`;
  const leaf = T.night ? '#0f1a14' : T.glow > 0.5 ? '#26331f' : '#3f6e2f';
  const leaf2 = T.night ? '#132018' : T.glow > 0.5 ? '#2e3d24' : '#4e8237';
  s += tree(270, 630, 80, leaf) + tree(160, 640, 60, leaf2) + tree(1330, 630, 90, leaf2) + tree(1460, 640, 64, leaf);
  for (let i = 0; i < 9; i++) s += `<circle cx="${470 + i * 70}" cy="${636 - (i % 2) * 4}" r="${16 + (i % 3) * 4}" fill="${leaf2}"/>`;
  if (glowOp > 0.5) for (const x of [380, 1210]) s += `<circle cx="${x}" cy="616" r="6" fill="#ffe0a3" filter="url(#glw)"/><rect x="${x - 2}" y="620" width="4" height="22" fill="#222"/>`;
  s += `<rect width="1600" height="800" fill="${T.top}" opacity="${T.night ? 0.12 : 0.04}"/>`;
  return s + '</svg>';
}
const cmp = $('.compare');
$('.compare-draw', cmp).innerHTML = drawingSVG();
const photo = $('.compare-photo', cmp);
function setTime(k) {
  const div = document.createElement('div');
  div.style.cssText = 'position:absolute;inset:0;opacity:0;transition:opacity 1.2s';
  div.innerHTML = photoSVG(k);
  photo.appendChild(div);
  requestAnimationFrame(() => requestAnimationFrame(() => { div.style.opacity = 1; }));
  setTimeout(() => { while (photo.children.length > 1) photo.firstChild.remove(); }, 1300);
}
setTime('golden');
$$('.time-chips button').forEach((b) => b.addEventListener('click', () => {
  $$('.time-chips button').forEach((x) => x.classList.toggle('on', x === b));
  setTime(b.dataset.time);
}));
function setPos(p) { p = Math.max(0, Math.min(100, p)); cmp.style.setProperty('--pos', `${p}%`); cmp.setAttribute('aria-valuenow', Math.round(p)); }
let dragging = false;
const posFrom = (e) => { const r = cmp.getBoundingClientRect(); setPos((e.clientX - r.left) / r.width * 100); };
cmp.addEventListener('pointerdown', (e) => { dragging = true; cmp.setPointerCapture(e.pointerId); posFrom(e); });
cmp.addEventListener('pointermove', (e) => { if (dragging || e.pointerType === 'mouse') posFrom(e); });
cmp.addEventListener('pointerup', () => { dragging = false; });
cmp.addEventListener('keydown', (e) => {
  const v = parseFloat(cmp.style.getPropertyValue('--pos')) || 50;
  if (e.key === 'ArrowLeft') setPos(v - 5); if (e.key === 'ArrowRight') setPos(v + 5);
});
function sweepCompare() {
  const t0 = performance.now();
  (function f(t) { const k = Math.min(1, (t - t0) / 2600); setPos(50 + Math.sin(k * Math.PI * 2) * 40); if (k < 1) requestAnimationFrame(f); })(t0);
}

/* ---------------- terminal ---------------- */
const TERM = [
  ['c', '# 1. get the code'],
  ['p', 'git clone https://github.com/Subhagatoadak/ArchGenerate'],
  ['p', 'cd ArchGenerate'],
  ['c', '# 2. add your Gemini API key'],
  ['p', 'cp backend/.env.example backend/.env   # set GEMINI_API_KEY'],
  ['c', '# 3. build and run'],
  ['p', 'docker compose up -d --build'],
  ['ok', '✔ backend healthy   ✔ frontend started'],
  ['c', '# 4. open your studio → http://localhost:8080'],
];
const term = $('.term-body');
let termDone = false;
new IntersectionObserver(async ([e], o) => {
  if (!e.isIntersecting) return;
  o.disconnect();
  let html = '';
  for (const [k, line] of TERM) {
    const pre = k === 'p' ? '<span class="p">$ </span>' : '';
    for (let i = 0; i <= line.length; i += k === 'p' ? 2 : 6) {
      term.innerHTML = `${html}${pre}<span class="${k}">${esc(line.slice(0, i))}</span><span class="caret"></span>`;
      await new Promise((r) => setTimeout(r, reduced ? 0 : 14));
    }
    html += `${pre}<span class="${k}">${esc(line)}</span>\n`;
  }
  term.innerHTML = html + '<span class="p">$ </span><span class="caret"></span>';
  termDone = true;
}, { threshold: 0.4 }).observe(term);
function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
$('.copy').addEventListener('click', async (e) => {
  const txt = TERM.filter(([k]) => k === 'p').map(([, l]) => l).join('\n');
  try { await navigator.clipboard.writeText(txt); e.target.textContent = 'Copied ✓'; } catch { e.target.textContent = 'Select & copy'; }
  setTimeout(() => { e.target.textContent = 'Copy'; }, 1800);
});

/* ---------------- GitHub stars ---------------- */
fetch('https://api.github.com/repos/Subhagatoadak/ArchGenerate').then((r) => (r.ok ? r.json() : null)).then((j) => {
  if (j && typeof j.stargazers_count === 'number' && j.stargazers_count > 0) {
    const s = $('.star-count'); s.hidden = false; $('b', s).textContent = j.stargazers_count;
  }
}).catch(() => {});

/* ---------------- playground + agent ---------------- */
const playground = initPlayground($('#playground'));
const pgIo = new IntersectionObserver(([e], o) => { if (e.isIntersecting) { o.disconnect(); playground.go(); } }, { threshold: 0.3 });
pgIo.observe($('.pg'));

const car = initCar({ agentRoot: $('#agent') });
initAgent({
  root: $('#agent'), storyEl, car, story: () => storyApi,
  steps: [
    { target: '#hero', offset: 0, text: "Hi, I'm Arc, your AI architect guide. In the next minute you'll watch a home get designed and built from a single sentence." },
    { c: 0.72, text: 'Act one: the land. Drop a pin, paste a Google Maps link or a plus code, and ArchGenerate traces your plot.' },
    { c: 1.85, text: 'Act two: the word. You describe the home in plain language. Gemini answers with a structured design, and every field is validated.' },
    { c: 2.85, text: 'Act three: the plan draws itself, in real metres, fitted inside your setbacks.' },
    { c: 3.8, text: 'Act four: the walls rise. The 3D model comes from the same plan, so every edit shows up in both.' },
    { c: 5.12, text: 'Act five: a second floor, glass, a roof, even solar panels. Elevations and sections come for free.' },
    { c: 5.8, text: 'Act six: the garden grows. A lawn, trees, a pool and lights along the path.' },
    { c: 7.45, hold: 1200, text: 'And act seven: the light, from morning to night. Next, you can ask for photoreal views of exactly this house.' },
    { target: '#capabilities', text: 'Twelve tools in one studio, all working on the same live design.' },
    { target: '#genai', text: 'Under the hood, one model reads, researches, reasons and draws, and the app checks its work before it touches your drawing.' },
    { target: '#playground', spot: '.pg-form', action: () => setTimeout(() => playground.go(), 900), text: 'Your turn. This playground lays out a house right in your browser, no key needed. Type anything.' },
    { target: '#photos', spot: '.compare', action: () => setTimeout(sweepCompare, 900), text: 'From drawing to photograph. Drag the slider, then try the night light.' },
    { target: '#start', text: "And it's yours to run: four commands and a free Gemini API key." },
    { target: '#cta', offset: 0, text: 'Thanks for touring with me! Star the repo on GitHub, then go build something you can live in.' },
  ],
});

initFx({ reduced, coarse });
window.game = initGame({ storyApi: () => storyApi });
onScroll();
