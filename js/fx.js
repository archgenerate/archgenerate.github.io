// Themed motion layer: drafting cursor, compass clicks, word reveals, blueprint dividers,
// parallax outline words, wireframe cubes, self-drawing icons and typed code.
export function initFx({ reduced, coarse }) {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* headings rise word by word */
  $$('.section-head h2, .cta h2').forEach((h) => {
    let i = 0;
    const wrap = (inner) => { const w = document.createElement('span'); w.className = 'w'; w.style.setProperty('--i', i++); w.appendChild(inner); return w; };
    [...h.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((t) => {
          if (!t) return;
          if (/^\s+$/.test(t)) frag.append(' ');
          else { const s = document.createElement('span'); s.textContent = t; frag.append(wrap(s)); }
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1 && n.tagName === 'EM') {
        const ph = document.createComment('');
        n.replaceWith(ph); ph.replaceWith(wrap(n));
      }
    });
  });

  /* blueprint dividers + giant outline words + wireframe cubes */
  const SECTIONS = { capabilities: 'DESIGN', genai: 'INTELLIGENCE', playground: 'PLAYGROUND', photos: 'PHOTOREAL', start: 'BUILD' };
  const words = [];
  Object.entries(SECTIONS).forEach(([id, word], i) => {
    const sec = document.getElementById(id);
    if (!sec) return;
    const div = document.createElement('div');
    div.className = 'bp-divider';
    div.innerHTML = `<i class="ln"></i><span><b>SECTION 0${i + 2}</b><em>${sec.querySelector('.eyebrow')?.dataset.text || word}</em></span><i class="ln"></i>`;
    sec.before(div);
    const bw = document.createElement('div');
    bw.className = 'bg-word'; bw.setAttribute('aria-hidden', 'true'); bw.textContent = word;
    sec.prepend(bw);
    words.push([sec, bw, i % 2 ? 1 : -1]);
    for (let k = 0; k < 3; k++) {
      const c = document.createElement('div');
      c.className = 'wire'; c.setAttribute('aria-hidden', 'true');
      const size = 50 + ((i * 3 + k) * 37) % 90;
      c.style.cssText = `--s:${size}px;left:${[6, 86, 72][k] + (i % 2) * 4}%;top:${[18, 34, 78][(k + i) % 3]}%;--d:${22 + k * 9}s;--dir:${k % 2 ? 'reverse' : 'normal'}`;
      c.dataset.depth = (0.08 + k * 0.06).toFixed(2);
      c.innerHTML = `<div class="cube">${'<i></i>'.repeat(6)}</div>`;
      sec.prepend(c);
    }
  });
  const dio = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); dio.unobserve(e.target); } }), { threshold: 0.6 });
  $$('.bp-divider').forEach((d) => dio.observe(d));

  const wires = $$('.wire');
  function onScroll() {
    for (const [sec, bw, dir] of words) {
      const r = sec.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) continue;
      const p = (innerHeight - r.top) / (innerHeight + r.height);
      bw.style.transform = `translateX(${(dir * (p - 0.5) * 40).toFixed(2)}%)`;
    }
    for (const w of wires) {
      const r = w.parentElement.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) continue;
      w.style.translate = `0 ${(-(innerHeight / 2 - (r.top + r.height / 2)) * +w.dataset.depth).toFixed(1)}px`;
    }
  }
  if (!reduced) { addEventListener('scroll', () => requestAnimationFrame(onScroll), { passive: true }); onScroll(); }

  /* icons draw themselves, code types itself */
  $$('.cap-ico path').forEach((p) => p.setAttribute('pathLength', '1'));
  const typeIo = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    typeIo.unobserve(e.target);
    const code = e.target.querySelector('code');
    if (!code) return;
    const full = code.textContent;
    let n = 0;
    code.textContent = '';
    code.classList.add('typing');
    const id = setInterval(() => {
      n += 2; code.textContent = full.slice(0, n);
      if (n >= full.length) { clearInterval(id); code.classList.remove('typing'); }
    }, reduced ? 0 : 24);
  }), { threshold: 0.6 });
  $$('.ability').forEach((a) => typeIo.observe(a));

  /* smooth anchor jumps */
  $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
    const t = document.querySelector(a.getAttribute('href'));
    if (!t) return;
    e.preventDefault();
    scrollTo({ top: t.getBoundingClientRect().top + scrollY - (a.getAttribute('href') === '#story' ? 0 : 60), behavior: reduced ? 'auto' : 'smooth' });
  }));

  if (coarse) return;

  /* drafting crosshair with live coordinates */
  const hx = document.createElement('div'); hx.className = 'xhair h';
  const vx = document.createElement('div'); vx.className = 'xhair v';
  const lab = document.createElement('div'); lab.className = 'xcoord';
  document.body.append(hx, vx, lab);
  addEventListener('pointermove', (e) => {
    hx.style.transform = `translateY(${e.clientY}px)`;
    vx.style.transform = `translateX(${e.clientX}px)`;
    lab.style.transform = `translate(${e.clientX + 18}px, ${e.clientY + 16}px)`;
    lab.textContent = `X ${String(Math.round(e.clientX)).padStart(4, '0')} · Y ${String(Math.round(e.clientY + scrollY)).padStart(5, '0')}`;
  }, { passive: true });

  /* compass ring on click */
  addEventListener('pointerdown', (e) => {
    if (e.target.closest('input,.compare')) return;
    const r = document.createElement('div');
    r.className = 'click-ring';
    r.style.left = `${e.clientX}px`; r.style.top = `${e.clientY}px`;
    r.innerHTML = `<span>r = ${(0.6 + Math.random() * 1.8).toFixed(2)} m</span>`;
    document.body.appendChild(r);
    setTimeout(() => r.remove(), 1100);
  });
}
