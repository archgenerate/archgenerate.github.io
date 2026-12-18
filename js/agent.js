// Arc: the guide. Narrated tour, quick answers, optional voice, eyes that follow you.
const REPO = 'https://github.com/Subhagatoadak/ArchGenerate';

const ANSWERS = [
  [/cost|price|budget|boq|estimate|rate|money|₹|\$/, 'The cost estimator builds a full bill of quantities from your design, and Gemini suggests construction rates for your city. Eight currencies, and you can edit every rate.'],
  [/photo|image|render|realistic|picture/, 'The Photos studio sends Gemini your 3D views, the elevation drawing and a written spec of the house, so the photos match your design: street corner, aerial, garden, every room, any light and season.'],
  [/3d|model|walk|glb|blender/, 'The 3D model is built from the same plan, so every edit shows up instantly. Change roofs, colours, floors and time of day, and export a .glb or a one-file 3D viewer.'],
  [/cad|dxf|autocad|drawing|elevation|section|pdf|sheet/, 'You get layered CAD drawings: plans, elevations and sections. Download DXF for AutoCAD or a PDF sheet set with a title block.'],
  [/rule|code|permit|law|setback|far|fsi|zoning|regulation/, 'Tell me where you\'ll build. Gemini uses Google Search to find setbacks, FAR, height limits and permits, with sources, then checks your plan and offers a one-click fix for each issue.'],
  [/map|plot|location|google|pin|land|site/, 'Search the map, or paste a Google Maps link, a plus code or coordinates. Your plot appears and the design is fitted inside it.'],
  [/sketch|draw by hand|photo of/, 'Snap a photo of a hand sketch and Gemini\'s vision turns it into a measured plan you can keep editing.'],
  [/voice|speak|talk/, 'You can speak your brief instead of typing in Chrome or Edge. And I can read this tour aloud: tap the speaker.'],
  [/review|check|mistake|fix|daylight|door/, 'Design review runs offline checks for room sizes, daylight, door widths, stairs and overlaps, with one-click fixes.'],
  [/version|undo|history|compare|diff/, 'Save versions, see exactly what changed between two of them, and restore any one. Every AI edit can be undone in one step.'],
  [/install|run|docker|setup|start|local|self.?host/, 'Clone the repo, add your Gemini API key to backend/.env, and run docker compose up. It opens on localhost:8080.'],
  [/free|open|source|github|license|repo/, 'The source is on GitHub. You bring your own Gemini API key, so you only pay Google for what you use.'],
  [/gemini|ai|genai|llm|model|how/, 'Gemini reads your words, sketches and map links and answers with structured JSON. The app validates every field before it touches the drawing, then builds plans, 3D, CAD, cost and photos from that one design.'],
  [/struct|beam|column|build guide|construct/, 'There is a structural layout with columns, beams and footings, and a step-by-step build guide for your design.'],
  [/hi|hello|hey|who/, 'I\'m Arc, ArchGenerate\'s guide. Ask me about plans, 3D, cost, photos, CAD or building rules, or take the tour.'],
];

export function initAgent({ root, story, storyEl, steps, car }) {
  const text = root.querySelector('.agent-text');
  const avatar = root.querySelector('.agent-avatar');
  const eyes = root.querySelector('.bot-eyes');
  const askForm = root.querySelector('.agent-ask');
  const askInput = askForm.querySelector('input');
  const voiceBtn = root.querySelector('[data-voice]');
  const bar = root.querySelector('.tour-progress span');
  let voice = false, typing = 0, step = -1, touring = false, timer = 0, spot = null;

  // eyes follow the pointer
  window.addEventListener('pointermove', (e) => {
    const r = avatar.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height * 0.4);
    const d = Math.hypot(dx, dy) || 1, m = Math.min(4, d / 60);
    eyes.style.transform = `translate(${(dx / d * m).toFixed(2)}px, ${(dy / d * m).toFixed(2)}px)`;
  }, { passive: true });

  let idle = 0;
  const scheduleCollapse = () => {
    clearTimeout(idle);
    idle = setTimeout(() => { if (!touring && askForm.hidden && !root.matches(':hover')) root.classList.add('collapsed'); }, 9000);
  };
  function say(msg, { done } = {}) {
    const id = ++typing;
    root.classList.remove('collapsed');
    scheduleCollapse();
    root.classList.add('talking');
    text.textContent = '';
    let i = 0;
    const tick = () => {
      if (id !== typing) return;
      i = Math.min(msg.length, i + 2);
      text.textContent = msg.slice(0, i);
      if (i < msg.length) setTimeout(tick, 18);
      else { root.classList.remove('talking'); done?.(); }
    };
    tick();
    if (voice && 'speechSynthesis' in window) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(msg.replace(/[✦›→]/g, ''));
      u.rate = 1.02; u.pitch = 1.05;
      const v = speechSynthesis.getVoices().find((x) => /en[-_](US|GB)/.test(x.lang) && /Google|Samantha|Daniel|Natural/.test(x.name));
      if (v) u.voice = v;
      u.onstart = () => root.classList.add('talking');
      u.onend = () => root.classList.remove('talking');
      speechSynthesis.speak(u);
    }
  }

  const goTo = (s) => {
    if (s.c !== undefined) {
      const top = storyEl.getBoundingClientRect().top + scrollY;
      window.scrollTo({ top: top + s.c * innerHeight, behavior: 'smooth' });
    } else {
      const t = document.querySelector(s.target);
      if (t) window.scrollTo({ top: t.getBoundingClientRect().top + scrollY - (s.offset ?? 80), behavior: 'smooth' });
    }
    if (car?.active) setTimeout(() => car.driveToEl(s.spot || (s.target && s.target !== '#hero' ? `${s.target} h2` : null)), 1100);
    spot?.classList.remove('spotlight');
    spot = s.spot ? document.querySelector(s.spot) : null;
    spot?.classList.add('spotlight');
  };

  function next() {
    clearTimeout(timer);
    step++;
    if (step >= steps.length) return stop(true);
    const s = steps[step];
    bar.style.width = `${((step + 1) / steps.length) * 100}%`;
    goTo(s);
    s.action?.();
    say(s.text, {
      done: () => {
        if (!touring) return;
        const read = Math.max(3600, s.text.length * 55) + (s.hold || 0);
        const waitVoice = () => (voice && speechSynthesis.speaking ? (timer = setTimeout(waitVoice, 300)) : (timer = setTimeout(next, 900)));
        timer = setTimeout(waitVoice, read);
      },
    });
  }
  async function start() {
    if (car && !car.active) { root.classList.add('opened'); say('Hold on. Switching to drive mode…'); await car.transform(); }
    touring = true; step = -1;
    root.classList.add('touring', 'opened'); root.classList.remove('collapsed');
    askForm.hidden = true;
    next();
  }
  function stop(finished) {
    touring = false; clearTimeout(timer);
    root.classList.remove('touring');
    spot?.classList.remove('spotlight');
    if ('speechSynthesis' in window && !finished) speechSynthesis.cancel();
    if (finished) dispatchEvent(new Event('tour:done'));
    say(finished ? `That's the tour! Ask me anything, or grab the code on GitHub.` : 'Tour paused. Ask me anything, or press Start tour to replay.');
  }

  document.querySelectorAll('[data-tour-start]').forEach((b) => b.addEventListener('click', start));
  root.querySelector('[data-tour-next]').addEventListener('click', next);
  root.querySelector('[data-tour-stop]').addEventListener('click', () => stop(false));
  root.querySelector('[data-agent-ask]').addEventListener('click', () => { askForm.hidden = false; askInput.focus(); say('Ask me about plans, 3D, cost, photos, CAD drawings, building rules or how to run it.'); });
  askForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = askInput.value.trim().toLowerCase();
    if (!q) return;
    askInput.value = '';
    const hit = ANSWERS.find(([re]) => re.test(q));
    say(hit ? hit[1] : 'Good question! The full app can answer that by chat. Try asking me about cost, 3D, photos, CAD or building rules.');
  });
  voiceBtn.addEventListener('click', () => {
    voice = !voice;
    voiceBtn.textContent = voice ? '🔊' : '🔇';
    voiceBtn.setAttribute('aria-pressed', voice);
    if (!voice && 'speechSynthesis' in window) speechSynthesis.cancel();
    if (voice) say(text.textContent);
  });
  avatar.addEventListener('click', () => {
    root.classList.add('opened');
    root.classList.toggle('collapsed');
  });
  // a user scrolling with the wheel or touch takes over from the tour
  ['wheel', 'touchmove'].forEach((ev) => window.addEventListener(ev, () => { if (touring) stop(false); }, { passive: true }));

  // greet per section when not touring
  const lines = {
    hero: 'Tip: double-click me to transform. Then click anywhere and I\'ll pave a road to it.',
    story: 'Keep scrolling. You\'re watching a house get designed, then built, from one sentence.',
    capabilities: 'Hover the cards. Every tool works on the same live design.',
    genai: 'This is the part I love: one model reads, researches, reasons and draws, and the app checks its work.',
    _x: '',
    playground: 'Go on, type a house. Try "4 bedroom villa with a pool on 18 x 28".',
    photos: 'Drag the slider, then try Night. Same house, real light.',
    start: 'Four commands and you have your own studio. Copy them with one click.',
  };
  const seen = new Set();
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting || touring || seen.has(e.target.id)) return;
    seen.add(e.target.id);
    say(lines[e.target.id]);
  }), { rootMargin: '-40% 0px -40% 0px' });
  Object.keys(lines).forEach((id) => { const n = document.getElementById(id); if (n) io.observe(n); });

  return { say, start, stop, repo: REPO };
}
