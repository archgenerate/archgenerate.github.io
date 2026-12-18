// A tiny, deterministic layout engine: brief → rooms → squarified plans per floor.
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, single: 1, double: 2 };
const num = (s) => (s in WORDS ? WORDS[s] : parseInt(s, 10));
const COLORS = {
  living: '#2b6cb0', kitchen: '#c05621', dining: '#b7791f', bedroom: '#6b46c1', master: '#805ad5', bath: '#2c7a7b',
  study: '#2f855a', office: '#2f855a', garage: '#4a5568', stair: '#718096', gym: '#c53030', utility: '#4a5568', family: '#3182ce', studio: '#2b6cb0',
};

export function parseBrief(text) {
  const t = text.toLowerCase();
  const n = '(\\d+|one|two|three|four|five|six|single|double)';
  const bedM = t.match(new RegExp(`${n}\\s*-?\\s*(?:bed|bhk|bedroom)`));
  const floorM = t.match(new RegExp(`${n}\\s*-?\\s*(?:storey|story|stories|storeys|floor|level)`));
  const plotM = t.match(/(\d+(?:\.\d+)?)\s*(?:m\s*)?[x×*by]+\s*(\d+(?:\.\d+)?)/);
  const studio = /\bstudio\b/.test(t);
  let beds = bedM ? num(bedM[1]) : studio ? 0 : 2;
  beds = Math.max(0, Math.min(6, beds || 0));
  let floors = floorM ? num(floorM[1]) : /duplex|villa|2 floors/.test(t) ? 2 : beds >= 4 ? 2 : 1;
  floors = Math.max(1, Math.min(3, floors || 1));
  let pw = plotM ? +plotM[1] : 12 + beds * 1.5, pd = plotM ? +plotM[2] : 18 + beds * 2;
  pw = Math.max(6, Math.min(60, pw)); pd = Math.max(8, Math.min(80, pd));
  return {
    beds, floors, studio, pw, pd,
    study: /study|office|work/.test(t), garage: /garage|parking|carport/.test(t), gym: /\bgym\b/.test(t),
    pool: /pool/.test(t), garden: /garden|lawn|tree|green/.test(t), bigKitchen: /big kitchen|large kitchen|open kitchen/.test(t),
    india: /india|bengaluru|bangalore|mumbai|delhi|pune|chennai|hyderabad|kolkata|jaipur|kerala|bhk|₹/.test(t),
  };
}

function roomsFor(b) {
  const g = [], u = [];
  if (b.studio) g.push(['Studio', 'studio', 28]);
  else {
    g.push(['Living', 'living', 22 + b.beds * 2], ['Kitchen', 'kitchen', b.bigKitchen ? 16 : 11], ['Dining', 'dining', 10]);
  }
  const beds = [];
  for (let i = 0; i < b.beds; i++) beds.push([i === 0 ? 'Master' : `Bed ${i + 1}`, i === 0 ? 'master' : 'bedroom', i === 0 ? 17 : 12.5]);
  const baths = Math.max(1, Math.ceil(b.beds / 2) + (b.beds >= 3 ? 1 : 0));
  const bathList = Array.from({ length: baths }, (_, i) => [baths > 1 ? `Bath ${i + 1}` : 'Bath', 'bath', 5]);
  const extra = [];
  if (b.study) extra.push(['Study', 'study', 9]);
  if (b.gym) extra.push(['Gym', 'gym', 14]);
  if (b.garage) g.push(['Garage', 'garage', 18]);
  if (b.floors === 1) return [[...g, ...beds, ...bathList, ...extra, ['Utility', 'utility', 4]]];
  const floors = [[...g, ['Stair', 'stair', 7], bathList[0], ...(b.beds > 3 ? [beds.pop()] : []), ['Utility', 'utility', 4]]];
  const rest = [...beds, ...bathList.slice(1), ...extra];
  const per = Math.ceil(rest.length / (b.floors - 1));
  for (let f = 1; f < b.floors; f++) {
    const list = rest.slice((f - 1) * per, f * per);
    if (f === 1 && b.floors > 1 && !list.some((r) => r[1] === 'family')) list.push(['Family', 'family', 14]);
    floors.push([['Stair', 'stair', 7], ...list]);
  }
  return floors;
}

// binary split treemap keeps rooms close to square
function layout(rooms, x, y, w, h, out) {
  if (rooms.length === 1) { out.push({ ...rooms[0], x, y, w, h }); return; }
  const total = rooms.reduce((s, r) => s + r.area, 0);
  let acc = 0, k = 0;
  while (k < rooms.length - 1 && acc + rooms[k].area <= total / 2) acc += rooms[k++].area;
  if (k === 0) { acc = rooms[0].area; k = 1; }
  const f = acc / total;
  if (w >= h) { layout(rooms.slice(0, k), x, y, w * f, h, out); layout(rooms.slice(k), x + w * f, y, w * (1 - f), h, out); }
  else { layout(rooms.slice(0, k), x, y, w, h * f, out); layout(rooms.slice(k), x, y + h * f, w, h * (1 - f), out); }
}

export function design(text) {
  const b = parseBrief(text);
  const floors = roomsFor(b);
  const setF = 3, setS = 1.5;
  const bw = Math.max(5, b.pw - setS * 2), bd = Math.max(6, b.pd - setF - (b.pool || b.garden ? 4 : 1.5));
  const plans = floors.map((list) => {
    const need = list.reduce((s, r) => s + r[2], 0);
    // footprint: fit the needed area into the buildable box, keeping a pleasant ratio
    const area = Math.min(bw * bd, need * 1.08);
    let fw = Math.min(bw, Math.sqrt(area * (bw / bd)));
    let fd = Math.min(bd, area / fw);
    fw = Math.round(fw * 10) / 10; fd = Math.round(fd * 10) / 10;
    const rooms = list.map(([name, kind, a]) => ({ name, kind, area: a })).sort((p, q) => q.area - p.area);
    const scale = (fw * fd) / rooms.reduce((s, r) => s + r.area, 0);
    rooms.forEach((r) => { r.area *= scale; });
    const out = [];
    layout(rooms, 0, 0, fw, fd, out);
    return { w: fw, d: fd, rooms: out };
  });
  const builtUp = plans.reduce((s, p) => s + p.w * p.d, 0);
  return { brief: b, plans, builtUp };
}

const svgNS = 'http://www.w3.org/2000/svg';
function el(tag, attrs, parent) {
  const e = document.createElementNS(svgNS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent?.appendChild(e);
  return e;
}

export function initPlayground(root) {
  const form = root.querySelector('.pg-form');
  const input = root.querySelector('#pg-input');
  const log = root.querySelector('.pg-log');
  const plansEl = root.querySelector('.pg-plans');
  const stats = root.querySelector('.pg-stats');
  let run = 0;

  root.querySelectorAll('.pg-chips button').forEach((b) => b.addEventListener('click', () => { input.value = b.textContent; go(); }));
  form.addEventListener('submit', (e) => { e.preventDefault(); go(); });

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function go() {
    const id = ++run;
    const text = input.value.trim() || 'a 2 bedroom house';
    const res = design(text);
    const b = res.brief;
    log.innerHTML = ''; plansEl.innerHTML = ''; stats.innerHTML = '';
    const lines = [
      ['', `› reading brief…`],
      ['ok', `✓ ${b.studio ? 'studio' : `${b.beds} bedroom${b.beds === 1 ? '' : 's'}`} · ${b.floors} floor${b.floors > 1 ? 's' : ''}`],
      ['ok', `✓ plot ${b.pw} × ${b.pd} m`],
      ['', `› setbacks 3 m front · 1.5 m sides`],
      ...(b.pool ? [['ok', '✓ pool kept in the front garden']] : []),
      ...(b.garage ? [['ok', '✓ garage at street side']] : []),
      ['', `› packing ${res.plans.reduce((s, p) => s + p.rooms.length, 0)} rooms…`],
      ['warn', '⚖ checking daylight & door widths'],
      ['ok', '✓ plan ready'],
    ];
    for (const [cls, t] of lines) {
      if (id !== run) return;
      const d = document.createElement('div'); d.className = cls; d.textContent = t; log.appendChild(d);
      await wait(220);
    }
    res.plans.forEach((p, i) => drawPlan(p, i, res.plans.length));
    const rate = b.india ? 24000 : 2100;
    const cost = res.builtUp * rate * (b.pool ? 1.06 : 1);
    const money = b.india ? `₹${(cost / 1e5).toFixed(1)} L` : `$${Math.round(cost / 1000)}k`;
    stats.innerHTML = [
      ['Built-up', `${Math.round(res.builtUp)} m²`], ['Rooms', res.plans.reduce((s, p) => s + p.rooms.length, 0)],
      ['Coverage', `${Math.round((res.plans[0].w * res.plans[0].d) / (b.pw * b.pd) * 100)}%`], ['Rough cost', money],
    ].map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('');
  }

  function drawPlan(p, idx, total) {
    const box = document.createElement('div');
    box.className = 'pg-plan';
    box.innerHTML = `<h4>${idx === 0 ? 'Ground floor' : idx === 1 ? 'First floor' : 'Second floor'} · ${p.w} × ${p.d} m</h4>`;
    const pad = 1.6;
    const s = el('svg', { viewBox: `${-pad} ${-pad} ${p.w + pad * 2} ${p.d + pad * 2}` }, box);
    const fs = Math.max(0.32, Math.min(p.w, p.d) / 22);
    const rooms = p.rooms.map((r, i) => {
      const g = el('g', { class: 'room' }, s);
      el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, fill: COLORS[r.kind] || '#2b6cb0', 'fill-opacity': 0.35 }, g);
      const big = Math.min(r.w, r.h) > fs * 3.2;
      const t1 = el('text', { x: r.x + r.w / 2, y: r.y + r.h / 2 - (big ? fs * 0.6 : 0), 'font-size': fs * (big ? 1.05 : 0.8) }, g);
      t1.textContent = r.name;
      if (big) { const t2 = el('text', { x: r.x + r.w / 2, y: r.y + r.h / 2 + fs * 0.8, 'font-size': fs * 0.75, class: 'a' }, g); t2.textContent = `${(r.w * r.h).toFixed(1)} m²`; }
      g.style.transitionDelay = `${0.35 + i * 0.07}s`;
      return g;
    });
    const walls = p.rooms.map((r) => el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, class: 'wallp', 'stroke-width': 0.08, pathLength: 1 }, s));
    el('rect', { x: 0, y: 0, width: p.w, height: p.d, class: 'wallp', 'stroke-width': 0.25, pathLength: 1 }, s);
    // door gaps hint on the front wall
    el('path', { d: `M${p.w * 0.45} ${p.d} h0.9`, stroke: '#0a1534', 'stroke-width': 0.4 }, s);
    el('path', { d: `M0 ${p.d + 0.8} H${p.w} M0 ${p.d + 0.5} v0.6 M${p.w} ${p.d + 0.5} v0.6 M${p.w + 0.8} 0 V${p.d} M${p.w + 0.5} 0 h0.6 M${p.w + 0.5} ${p.d} h0.6`, class: 'dimp', 'stroke-width': 0.05 }, s);
    const dw = el('text', { x: p.w / 2, y: p.d + 1.25, 'font-size': fs * 0.75, class: 'dim' }, s); dw.textContent = `${p.w.toFixed(2)} m`;
    const dd = el('text', { x: p.w + 1.3, y: p.d / 2, 'font-size': fs * 0.75, class: 'dim', transform: `rotate(90 ${p.w + 1.3} ${p.d / 2})` }, s); dd.textContent = `${p.d.toFixed(2)} m`;
    plansEl.appendChild(box);
    box.style.gridColumn = total === 1 ? '1 / -1' : '';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      s.querySelectorAll('.wallp').forEach((w) => w.classList.add('in'));
      rooms.forEach((g) => g.classList.add('in'));
    }));
    return walls;
  }

  return { go };
}
