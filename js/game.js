// Game layer: XP, levels, achievements, toasts, a trophy cabinet and a finale.
const KEY = 'ag-game-v1';
const ACH = [
  ['arrive', 'Groundbreaking', 'Arrive on site.', 10, '◈'],
  ['surveyor', 'Surveyor', 'Watch the plot get traced.', 20, '⌖'],
  ['brief', 'The Brief', 'See words become structured data.', 20, '❝'],
  ['draftsman', 'Draftsman', 'Watch the plan draw itself.', 30, '⌗'],
  ['topping', 'Topping Out', 'Raise the walls and the roof.', 40, '⌂'],
  ['landscaper', 'Landscaper', 'Grow the garden.', 30, '✿'],
  ['nightfall', 'Nightfall', 'Stay until the lights come on.', 50, '☾'],
  ['toolsmith', 'Toolsmith', 'Inspect all 12 tools.', 60, '⚒', 12],
  ['engineer', 'Under the Hood', 'Discover what the AI really does.', 20, '⚙'],
  ['designer', 'First Commission', 'Generate your own plan.', 50, '✎'],
  ['bigthink', 'Think Big', 'Design 5+ bedrooms or 3 floors.', 40, '▲'],
  ['photographer', 'Photographer', 'Change the light on the photo.', 30, '◐'],
  ['nightowl', 'Night Owl', 'Shoot the house at night.', 20, '✦'],
  ['reveal', 'Before & After', 'Drag the drawing into a photo.', 20, '⇿'],
  ['curious', 'Curious Mind', 'Ask Arc a question.', 30, '?'],
  ['guided', 'Grand Tour', 'Finish the tour with Arc.', 100, '★'],
  ['builder', 'Ready to Build', 'Copy the install commands.', 40, '$'],
  ['stargazer', 'Stargazer', 'Open the project on GitHub.', 50, '☆'],
  ['shapeshifter', 'Shapeshifter', 'Double-click Arc to transform.', 40, '⟲'],
  ['roadbuilder', 'Road Builder', 'Drive Arc to 5 places.', 40, '⛐'],
];
const LEVELS = [[0, 'Visitor'], [60, 'Surveyor'], [160, 'Draftsman'], [300, 'Designer'], [480, 'Architect'], [700, 'Master Architect']];
const TOTAL = ACH.reduce((s, a) => s + a[3], 0);

export function initGame({ storyApi }) {
  let state = { got: {}, prog: {}, sound: false };
  try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* fresh */ }
  const save = () => localStorage.setItem(KEY, JSON.stringify(state));
  const xp = () => ACH.reduce((s, a) => s + (state.got[a[0]] ? a[3] : 0), 0);
  const levelOf = (x) => { let i = 0; while (i < LEVELS.length - 1 && x >= LEVELS[i + 1][0]) i++; return i; };

  // ---------- HUD ----------
  const hud = document.createElement('button');
  hud.className = 'xp';
  hud.type = 'button';
  hud.setAttribute('aria-label', 'Your architect level and achievements');
  hud.innerHTML = `<svg viewBox="0 0 44 44" class="xp-ring"><circle cx="22" cy="22" r="19"/><circle cx="22" cy="22" r="19" class="xp-arc" pathLength="1"/></svg>
    <span class="xp-lvl">1</span><span class="xp-txt"><small>LEVEL</small><b class="xp-name">Visitor</b><i class="xp-num">0 XP</i></span>`;
  const navGh = document.querySelector('.nav .gh-link');
  if (navGh) navGh.before(hud); else document.body.appendChild(hud);
  const toasts = document.createElement('div'); toasts.className = 'toasts'; toasts.setAttribute('aria-live', 'polite'); document.body.appendChild(toasts);
  const flash = document.createElement('div'); flash.className = 'lvl-flash'; flash.setAttribute('aria-hidden', 'true'); document.body.appendChild(flash);

  const cab = document.createElement('div');
  cab.className = 'cabinet'; cab.hidden = true;
  cab.innerHTML = `<div class="cab-card" role="dialog" aria-modal="true" aria-label="Achievements">
    <header><div><small>TROPHY CABINET</small><h3>Your <em>practice</em></h3></div><button type="button" class="cab-x" aria-label="Close">✕</button></header>
    <div class="cab-level"><b class="cab-name"></b><span class="cab-xp"></span><div class="cab-bar"><i></i></div><small class="cab-next"></small></div>
    <div class="cab-grid"></div>
    <footer><label><input type="checkbox" class="cab-sound"> Sound</label><button type="button" class="cab-reset">Reset progress</button></footer>
  </div>`;
  document.body.appendChild(cab);

  function render() {
    const x = xp(), li = levelOf(x), [floor, name] = LEVELS[li], next = LEVELS[li + 1];
    const frac = next ? (x - floor) / (next[0] - floor) : 1;
    hud.querySelector('.xp-arc').style.strokeDashoffset = (1 - frac).toFixed(3);
    hud.querySelector('.xp-lvl').textContent = li + 1;
    hud.querySelector('.xp-name').textContent = name;
    hud.querySelector('.xp-num').textContent = `${x} XP`;
    cab.querySelector('.cab-name').textContent = `Level ${li + 1} · ${name}`;
    cab.querySelector('.cab-xp').textContent = `${x} / ${TOTAL} XP`;
    cab.querySelector('.cab-bar i').style.width = `${(x / TOTAL) * 100}%`;
    cab.querySelector('.cab-next').textContent = next ? `${next[0] - x} XP to ${next[1]}` : 'Highest rank reached';
    cab.querySelector('.cab-grid').innerHTML = ACH.map(([id, t, d, v, ic, need]) => {
      const got = state.got[id];
      const p = need ? ` · ${Math.min(need, (state.prog[id] || []).length)}/${need}` : '';
      return `<div class="ach ${got ? 'got' : ''}"><span class="seal">${got ? ic : '·'}</span><div><b>${got ? t : t}</b><small>${d}${got ? '' : p}</small></div><i>+${v}</i></div>`;
    }).join('');
    cab.querySelector('.cab-sound').checked = !!state.sound;
  }

  // ---------- sound ----------
  let ac = null;
  function chime(level) {
    if (!state.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const notes = level ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 987.77];
      notes.forEach((f, i) => {
        const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.09;
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 1);
      });
    } catch { /* no audio */ }
  }

  // ---------- unlock ----------
  const queue = [];
  let showing = false;
  function unlock(id) {
    if (state.got[id]) return;
    const a = ACH.find((x) => x[0] === id);
    if (!a) return;
    const before = levelOf(xp());
    state.got[id] = Date.now();
    save();
    const after = levelOf(xp());
    queue.push({ a, level: after > before ? LEVELS[after] : null, li: after });
    render();
    hud.classList.remove('bump'); void hud.offsetWidth; hud.classList.add('bump');
    pump();
    if (ACH.every(([k]) => state.got[k])) setTimeout(finale, 2600);
  }
  function pump() {
    if (showing || !queue.length) return;
    showing = true;
    const { a: [, t, d, v, ic], level, li } = queue.shift();
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span class="seal">${ic}</span><div><small>ACHIEVEMENT UNLOCKED</small><b>${t}</b><i>${d}</i></div><em>+${v} XP</em>`;
    toasts.appendChild(el);
    chime(false);
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => { el.classList.remove('in'); el.classList.add('out'); }, 3200);
    setTimeout(() => {
      el.remove();
      if (level) {
        flash.innerHTML = `<small>LEVEL ${li + 1}</small><b>${level[1]}</b><i></i>`;
        flash.classList.add('on'); chime(true);
        setTimeout(() => { flash.classList.remove('on'); showing = false; pump(); }, 2600);
      } else { showing = false; pump(); }
    }, 3700);
  }

  function finale() {
    const cv = document.createElement('canvas');
    cv.className = 'confetti';
    document.body.appendChild(cv);
    const c = cv.getContext('2d');
    cv.width = innerWidth; cv.height = innerHeight;
    const cols = ['#d9b77e', '#f3efe7', '#5ef1ff', '#ffb547'];
    const ps = Array.from({ length: 220 }, () => ({
      x: innerWidth / 2, y: innerHeight * 0.45, vx: (Math.random() - 0.5) * 18, vy: -Math.random() * 16 - 4,
      r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.3, w: 4 + Math.random() * 10, h: 1 + Math.random() * 3, col: cols[(Math.random() * 4) | 0],
    }));
    let f = 0;
    (function tick() {
      c.clearRect(0, 0, cv.width, cv.height);
      for (const p of ps) {
        p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.fillStyle = p.col; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); c.restore();
      }
      if (++f < 260) requestAnimationFrame(tick); else cv.remove();
    })();
    flash.innerHTML = `<small>ALL ${ACH.length} ACHIEVEMENTS</small><b>Master Architect</b><i></i>`;
    flash.classList.add('on');
    setTimeout(() => flash.classList.remove('on'), 3800);
  }

  // ---------- triggers ----------
  const arrive = setInterval(() => { if (document.body.classList.contains('ready')) { clearInterval(arrive); setTimeout(() => unlock('arrive'), 1800); } }, 300);
  const marks = [['surveyor', 0.9], ['brief', 2.0], ['draftsman', 2.85], ['topping', 5.1], ['landscaper', 5.75], ['nightfall', 7.3]];
  setInterval(() => {
    const s = storyApi();
    if (!s) return;
    const c = s.current;
    marks.forEach(([id, at]) => { if (c >= at) unlock(id); });
  }, 400);

  document.querySelectorAll('.cap').forEach((card, i) => card.addEventListener('pointerenter', () => {
    const seen = new Set(state.prog.toolsmith || []);
    seen.add(i);
    state.prog.toolsmith = [...seen];
    save();
    if (seen.size >= 12) unlock('toolsmith'); else render();
  }));
  const gio = new IntersectionObserver(([e]) => { if (e.isIntersecting) unlock('engineer'); }, { threshold: 0.4 });
  const genai = document.querySelector('.pipeline'); if (genai) gio.observe(genai);

  const pgInput = document.querySelector('#pg-input');
  const onGenerate = () => setTimeout(() => {
    unlock('designer');
    const v = pgInput.value.toLowerCase();
    const beds = +(v.match(/(\d+)\s*-?\s*(?:bed|bhk)/)?.[1] || 0), floors = +(v.match(/(\d+)\s*-?\s*(?:storey|story|floor)/)?.[1] || 0);
    if (beds >= 5 || floors >= 3 || /five bed|three (storey|floor)/.test(v)) unlock('bigthink');
  }, 50);
  document.querySelector('.pg-form')?.addEventListener('submit', onGenerate);
  document.querySelectorAll('.pg-chips button').forEach((b) => b.addEventListener('click', onGenerate));

  document.querySelectorAll('.time-chips button').forEach((b) => b.addEventListener('click', () => {
    unlock('photographer'); if (b.dataset.time === 'night') unlock('nightowl');
  }));
  const cmp = document.querySelector('.compare');
  let drags = 0;
  cmp?.addEventListener('pointermove', () => { if (++drags > 25) unlock('reveal'); });
  document.querySelector('.agent-ask')?.addEventListener('submit', () => unlock('curious'));
  addEventListener('tour:done', () => unlock('guided'));
  addEventListener('arc:transform', () => unlock('shapeshifter'));
  addEventListener('arc:roads', () => unlock('roadbuilder'));
  document.querySelector('.copy')?.addEventListener('click', () => unlock('builder'));
  document.querySelectorAll('a[href*="github.com"]').forEach((a) => a.addEventListener('click', () => unlock('stargazer')));

  // ---------- cabinet ----------
  const open = () => { render(); cab.hidden = false; requestAnimationFrame(() => cab.classList.add('on')); };
  const close = () => { cab.classList.remove('on'); setTimeout(() => { cab.hidden = true; }, 400); };
  hud.addEventListener('click', open);
  cab.addEventListener('click', (e) => { if (e.target === cab) close(); });
  cab.querySelector('.cab-x').addEventListener('click', close);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !cab.hidden) close(); });
  cab.querySelector('.cab-sound').addEventListener('change', (e) => { state.sound = e.target.checked; save(); chime(false); });
  cab.querySelector('.cab-reset').addEventListener('click', () => { state = { got: {}, prog: {}, sound: state.sound }; save(); render(); });

  render();
  return { unlock, open, get xp() { return xp(); } };
}
