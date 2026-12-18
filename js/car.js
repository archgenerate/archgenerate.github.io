// Arc's alternate form: robot ⇄ sports car. In car mode it drives to points and paves the road ahead of itself.
const CAR = `<svg viewBox="0 0 140 70" aria-hidden="true">
  <defs>
    <linearGradient id="carBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7e6"/><stop offset=".5" stop-color="#e8cf9f"/><stop offset="1" stop-color="#a8803f"/></linearGradient>
    <linearGradient id="carBeam" x1="0" x2="1"><stop offset="0" stop-color="#c8f5ff" stop-opacity=".55"/><stop offset="1" stop-color="#c8f5ff" stop-opacity="0"/></linearGradient>
    <radialGradient id="carShadow"><stop offset="0" stop-color="#000" stop-opacity=".65"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  </defs>
  <g class="c-beam"><path d="M131 20 L240 -6 L240 36 Z" fill="url(#carBeam)"/><path d="M131 50 L240 34 L240 76 Z" fill="url(#carBeam)"/></g>
  <ellipse cx="70" cy="37" rx="70" ry="32" fill="url(#carShadow)"/>
  <g class="c-wheels" fill="#0c0d10"><rect x="26" y="4" width="20" height="10" rx="3"/><rect x="26" y="56" width="20" height="10" rx="3"/><rect x="94" y="4" width="20" height="10" rx="3"/><rect x="94" y="56" width="20" height="10" rx="3"/></g>
  <path class="c-body" d="M14 20 Q16 9 36 9 H104 Q128 11 134 28 V42 Q128 59 104 61 H36 Q16 61 14 50 Z" fill="url(#carBody)" stroke="#6b4e22" stroke-width="1"/>
  <path class="c-stripe" d="M40 32 H133 V38 H40Z" fill="#14110c" opacity=".85"/>
  <path class="c-glass" d="M60 16 Q55 35 60 54 L83 50 Q88 35 83 20 Z" fill="#0b1220"/>
  <path class="c-glass" d="M38 20 L54 18 Q50 35 54 52 L38 50 Q35 35 38 20Z" fill="#0b1220" opacity=".9"/>
  <g class="c-eyes" fill="#5ef1ff"><ellipse cx="74" cy="29" rx="2.2" ry="3"/><ellipse cx="74" cy="41" rx="2.2" ry="3"/></g>
  <path d="M90 22 Q99 35 90 48" stroke="#fff" stroke-opacity=".55" fill="none"/>
  <rect class="c-spoiler" x="5" y="11" width="8" height="48" rx="2" fill="#14110c"/>
  <g class="c-lights"><rect x="128" y="16" width="5" height="9" rx="2" fill="#e8fbff"/><rect x="128" y="45" width="5" height="9" rx="2" fill="#e8fbff"/><rect x="14" y="18" width="3" height="8" fill="#ff3d5a"/><rect x="14" y="44" width="3" height="8" fill="#ff3d5a"/></g>
  <g class="c-flame" fill="#ffb547"><ellipse cx="1" cy="28" rx="7" ry="2.6"/><ellipse cx="1" cy="42" rx="7" ry="2.6"/></g>
</svg>`;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function initCar({ agentRoot }) {
  const avatar = agentRoot.querySelector('.agent-avatar');
  const car = document.createElement('div');
  car.className = 'arc-car';
  car.innerHTML = CAR;
  car.title = 'Double-click to turn Arc back into a robot';
  const road = document.createElement('canvas');
  road.className = 'arc-road';
  road.setAttribute('aria-hidden', 'true');
  const burst = document.createElement('div');
  burst.className = 'arc-burst';
  document.body.append(road, car, burst);
  const ctx = road.getContext('2d');
  let dpr = 1;
  function size() { dpr = Math.min(devicePixelRatio, 2); road.width = innerWidth * dpr; road.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
  size(); addEventListener('resize', size);

  let mode = 'robot', morphing = false, pos = { x: 0, y: 0 }, heading = Math.PI, driveId = 0, drives = 0;
  const place = (x, y, a) => { car.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) rotate(${a.toFixed(4)}rad)`; };
  const dock = () => { const r = avatar.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };

  function sparks(x, y) {
    burst.style.left = `${x}px`; burst.style.top = `${y}px`;
    burst.innerHTML = Array.from({ length: 18 }, (_, i) => `<i style="--r:${i * 20}deg;--l:${40 + (i % 3) * 26}px"></i>`).join('');
    burst.classList.remove('go'); void burst.offsetWidth; burst.classList.add('go');
  }

  async function transform() {
    if (mode === 'car' || morphing) return;
    morphing = true;
    pos = dock();
    agentRoot.classList.add('morphing');
    await wait(650);
    sparks(pos.x, pos.y);
    heading = Math.PI;
    place(pos.x, pos.y, heading);
    agentRoot.classList.add('car-mode');
    car.classList.add('on', 'assemble');
    await wait(750);
    car.classList.remove('assemble');
    agentRoot.classList.remove('morphing');
    mode = 'car'; morphing = false;
    dispatchEvent(new Event('arc:transform'));
    await driveTo(innerWidth * 0.62, innerHeight * 0.58);
  }

  async function revert() {
    if (mode !== 'car' || morphing) return;
    morphing = true;
    const d = dock();
    await driveTo(d.x, d.y);
    sparks(d.x, d.y);
    car.classList.add('disassemble');
    await wait(500);
    car.classList.remove('on', 'disassemble');
    agentRoot.classList.remove('car-mode');
    agentRoot.classList.add('unmorph');
    await wait(700);
    agentRoot.classList.remove('unmorph');
    mode = 'robot'; morphing = false;
  }

  function drawRoad(pts, upto, dashOff) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const n = Math.max(1, Math.floor(upto * (pts.length - 1)));
    const path = () => { ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i <= n; i++) ctx.lineTo(pts[i].x, pts[i].y); };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.setLineDash([]);
    path(); ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 52; ctx.stroke();
    path(); ctx.strokeStyle = 'rgba(243,239,231,.5)'; ctx.lineWidth = 44; ctx.stroke();
    path(); ctx.strokeStyle = '#121318'; ctx.lineWidth = 40; ctx.stroke();
    path(); ctx.setLineDash([16, 14]); ctx.lineDashOffset = -dashOff; ctx.strokeStyle = '#d9b77e'; ctx.lineWidth = 2.5; ctx.stroke();
    const h = pts[n];
    const g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, 34);
    g.addColorStop(0, 'rgba(255,214,140,.9)'); g.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.setLineDash([]); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(h.x, h.y, 34, 0, 6.283); ctx.fill();
  }

  function driveTo(tx, ty) {
    const id = ++driveId;
    tx = Math.max(60, Math.min(innerWidth - 60, tx)); ty = Math.max(70, Math.min(innerHeight - 60, ty));
    const p0 = { ...pos };
    const d = Math.hypot(tx - p0.x, ty - p0.y);
    if (d < 12) return Promise.resolve();
    const hx = Math.cos(heading), hy = Math.sin(heading), ux = (tx - p0.x) / d, uy = (ty - p0.y) / d;
    const c1 = { x: p0.x + hx * d * 0.4, y: p0.y + hy * d * 0.4 }, c2 = { x: tx - ux * d * 0.3, y: ty - uy * d * 0.3 };
    const B = (t) => { const m = 1 - t; return { x: m * m * m * p0.x + 3 * m * m * t * c1.x + 3 * m * t * t * c2.x + t * t * t * tx, y: m * m * m * p0.y + 3 * m * m * t * c1.y + 3 * m * t * t * c2.y + t * t * t * ty }; };
    const D = (t) => { const m = 1 - t; return { x: 3 * m * m * (c1.x - p0.x) + 6 * m * t * (c2.x - c1.x) + 3 * t * t * (tx - c2.x), y: 3 * m * m * (c1.y - p0.y) + 6 * m * t * (c2.y - c1.y) + 3 * t * t * (ty - c2.y) }; };
    const N = 120, pts = Array.from({ length: N + 1 }, (_, i) => B(i / N));
    const dur = Math.max(900, d / 0.75);
    road.style.transition = 'none'; road.classList.remove('fade'); road.style.opacity = 1; void road.offsetWidth; road.style.transition = '';
    car.classList.add('moving');
    return new Promise((res) => {
      const t0 = performance.now();
      (function frame(now) {
        if (id !== driveId) return res();
        const k = Math.min(1, (now - t0) / dur), t = ease(k), p = B(t), dv = D(Math.min(0.999, Math.max(0.001, t)));
        const a = Math.atan2(dv.y, dv.x);
        place(p.x, p.y, a);
        pos = p; heading = a;
        drawRoad(pts, Math.min(1, t + 0.16), now * 0.12);
        if (k < 1) requestAnimationFrame(frame);
        else {
          car.classList.remove('moving');
          road.classList.add('fade');
          if (++drives === 5) dispatchEvent(new Event('arc:roads'));
          res();
        }
      })(t0);
    });
  }

  function driveToEl(sel) {
    if (mode !== 'car') return;
    const el = sel && document.querySelector(sel);
    if (el) {
      const r = el.getBoundingClientRect();
      const y = Math.min(innerHeight - 90, Math.max(110, r.bottom + 40));
      driveTo(Math.min(innerWidth - 120, r.left + Math.min(r.width, innerWidth) * 0.5), y);
    } else {
      driveTo(innerWidth * (pos.x > innerWidth / 2 ? 0.3 : 0.68), innerHeight * (0.45 + Math.random() * 0.2));
    }
  }

  avatar.addEventListener('dblclick', (e) => { e.preventDefault(); transform(); });
  car.addEventListener('dblclick', (e) => { e.preventDefault(); e.stopPropagation(); revert(); });
  document.addEventListener('click', (e) => {
    if (mode !== 'car' || morphing) return;
    if (e.target.closest('a,button,input,label,.compare,.cab-card,.agent,.arc-car,.cap,.pg,.terminal')) return;
    driveTo(e.clientX, e.clientY);
  });
  addEventListener('scroll', () => { if (mode === 'car') road.classList.add('fade'); }, { passive: true });

  return { transform, revert, driveTo, driveToEl, get active() { return mode === 'car'; } };
}
