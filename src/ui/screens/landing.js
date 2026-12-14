import { parseFilm } from '../../lib/film/filmParser.js';
import { validateSpec } from '../../lib/film/validation.js';
import { Renderer } from '../../render/renderer.js';
import { DEMO_FILM } from '../../lib/film/demoFilm.js';

/**
 * Marketing landing page. Purely visual — funnels to auth via `onLaunch`.
 * @param {object} opts
 * @param {() => void} opts.onLaunch
 */
export function landingPage({ onLaunch }) {
  const root = document.createElement('div');
  root.className = 'landing';

  root.innerHTML = `
    <div class="lp-bg" aria-hidden="true">
      <div class="lp-orb lp-orb-a"></div>
      <div class="lp-orb lp-orb-b"></div>
      <div class="lp-orb lp-orb-c"></div>
      <div class="lp-grid-bg"></div>
    </div>

    <header class="lp-nav">
      <a class="lp-brand" data-go="launch">
        <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <span class="brand-name">VidTerm</span>
      </a>
      <nav class="lp-links">
        <a href="#features">Features</a>
        <a href="#templates">Templates</a>
        <a href="#ai">AI</a>
        <a href="#steps">How it works</a>
      </nav>
      <button class="btn btn-primary btn-sm lp-cta" data-go="launch">Open the app →</button>
    </header>

    <main>
      <!-- HERO -->
      <section class="lp-hero">
        <div class="lp-hero-inner">
          <div class="lp-badge">
            <span class="lp-badge-dot"></span>
            True-colour storyboard editor · renders in your browser
          </div>
          <h1 class="lp-title">
            Write it once.<br/>
            <span class="lp-grad">Watch it render.</span>
          </h1>
          <p class="lp-sub">
            VidTerm turns plain-text <code>.film</code> storyboards into rendered video —
            with live validation, templates, tutorials, and an AI agent that writes for you.
          </p>
          <div class="lp-hero-cta">
            <button class="btn btn-primary lp-cta-big" data-go="launch">
              Get started — it's free
              <span class="btn-arrow">→</span>
            </button>
            <a class="btn btn-secondary" href="#features">See how it works</a>
          </div>
          <p class="lp-microcopy">No credit card · try as a guest · sign in to save across devices</p>
        </div>

        <div class="lp-hero-demo">
          <div class="lp-terminal">
            <div class="lp-terminal-bar">
              <div class="traffic" aria-hidden="true"><span></span><span></span><span></span></div>
              <span class="lp-terminal-title">~/vidterm — storyboard.film</span>
              <span class="lp-terminal-meta">1280×720 · 30 fps</span>
            </div>
            <div class="lp-stage">
              <canvas class="lp-canvas" id="heroCanvas"></canvas>
            </div>
            <div class="lp-terminal-foot">
              <span class="lp-foot-ok">✓ storyboard valid · 3 scenes</span>
              <span class="lp-foot-render">▶ render</span>
            </div>
          </div>
          <div class="lp-float lp-float-a">✓ valid</div>
          <div class="lp-float lp-float-b">▶ mp4</div>
        </div>
      </section>

      <!-- STRIP -->
      <section class="lp-strip">
        <div class="lp-strip-inner">
          <span>All in your browser</span>
          <span class="lp-strip-sep">·</span>
          <span>Templates & tutorials</span>
          <span class="lp-strip-sep">·</span>
          <span>AI agent</span>
          <span class="lp-strip-sep">·</span>
          <span>Supabase storage</span>
          <span class="lp-strip-sep">·</span>
          <span>Render to video</span>
        </div>
      </section>

      <!-- FEATURES -->
      <section class="lp-section" id="features">
        <div class="lp-section-head reveal">
          <span class="lp-eyebrow">Why VidTerm</span>
          <h2>Everything a storyboard needs.<br/>Nothing it doesn't.</h2>
          <p>Compose in plain text — get a polished video. No timeline, no fuss.</p>
        </div>
        <div class="lp-grid">
          ${FEATURES.map((f) => `
            <article class="lp-card reveal">
              <div class="lp-card-icon">${f.icon}</div>
              <h3>${f.title}</h3>
              <p>${f.text}</p>
            </article>`).join('')}
        </div>
      </section>

      <!-- TEMPLATE CARDS -->
      <section class="lp-section lp-section-alt" id="templates">
        <div class="lp-section-head reveal">
          <span class="lp-eyebrow">Start fast</span>
          <h2>Ready-made templates</h2>
          <p>Intros, promos, explainers, end cards — preview and render instantly.</p>
        </div>
        <div class="lp-templates">
          ${TEMPLATE_CARDS.map((t) => `
            <button class="lp-template reveal" data-go="launch" style="--t0:${t.g0};--t1:${t.g1}">
              <span class="lp-template-name">${t.name}</span>
              <span class="lp-template-sub">${t.sub}</span>
            </button>`).join('')}
        </div>
      </section>

      <!-- AI -->
      <section class="lp-section" id="ai">
        <div class="lp-ai reveal">
          <div class="lp-ai-text">
            <span class="lp-eyebrow">AI agent</span>
            <h2>Describe it. It writes it.</h2>
            <p>
              The agent generates, fixes, and improves storyboards. Bring your own
              API key or use the app's configured model — all routed securely through
              a server-side edge function.
            </p>
            <button class="btn btn-primary" data-go="launch">Try the agent →</button>
          </div>
          <div class="lp-ai-mock">
            <div class="lp-chat lp-chat-user">Make a short intro for a cooking channel</div>
            <div class="lp-chat lp-chat-ai">
              <div class="lp-ai-line">Here's a 3-scene intro…</div>
              <div class="lp-ai-code">canvas 1920x1080 · scene "Welcome" · gradient …</div>
              <div class="lp-ai-apply">Apply to editor</div>
            </div>
          </div>
        </div>
      </section>

      <!-- STEPS -->
      <section class="lp-section lp-section-alt" id="steps">
        <div class="lp-section-head reveal">
          <span class="lp-eyebrow">The workflow</span>
          <h2>One idea → one video.</h2>
        </div>
        <div class="lp-steps">
          ${STEPS.map((s) => `
            <article class="lp-step reveal">
              <div class="lp-step-num">${s.n}</div>
              <h3>${s.title}</h3>
              <p>${s.text}</p>
            </article>`).join('')}
        </div>
      </section>

      <!-- CTA -->
      <section class="lp-final">
        <div class="lp-final-card reveal">
          <h2>Your story is waiting.</h2>
          <p>Open the editor, pick a template, and make something worth watching.</p>
          <button class="btn btn-primary lp-cta-big" data-go="launch">Open VidTerm →</button>
        </div>
      </section>
    </main>

    <footer class="lp-footer">
      <div class="lp-footer-inner">
        <div class="lp-footer-brand">
          <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
          <span>VidTerm</span>
        </div>
        <p>Storyboards to video, in your browser.</p>
        <div class="lp-footer-links">
          <button data-go="launch">Open app</button>
          <a href="#features">Features</a>
          <a href="#templates">Templates</a>
        </div>
      </div>
      <div class="lp-legal">© 2026 VidTerm · Built from plain-text storyboards.</div>
    </footer>
  `;

  // ---- CTA routing ----
  root.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (go) onLaunch();
  });

  // ---- live hero demo ----
  startHeroDemo(root.querySelector('#heroCanvas'));

  // ---- scroll reveal ----
  revealOnScroll(root);

  return root;
}

const FEATURES = [
  { icon: iconEditor(), title: 'True-colour editing', text: 'Plain-text .film with live validation, scene outline, and a growing timeline.' },
  { icon: iconPlay(), title: 'Render to video', text: 'A canvas renderer encodes your scenes to video right in the browser — no FFmpeg install.' },
  { icon: iconTemplates(), title: 'Templates & tutorials', text: 'Seven guided lessons and ready-made templates to get you from zero to rendered fast.' },
  { icon: iconAI(), title: 'AI agent', text: 'Chat with an agent that writes, fixes, and improves your storyboards for you.' },
  { icon: iconCloud(), title: 'Cloud storage', text: 'Sign in with Supabase to keep your storyboards safe across devices — or continue as a guest.' },
  { icon: iconThemes(), title: 'Themes & focus', text: 'Midnight, Daylight, Nebula, and Ember. A calm, terminal-inspired editor.' },
];

const TEMPLATE_CARDS = [
  { name: 'YouTube Intro', sub: '3-scene opener + outro', g0: '#0f2027', g1: '#2c5364' },
  { name: 'Product Promo', sub: 'Announce & pitch', g0: '#0B1026', g1: '#4F47C7' },
  { name: 'Explainer', sub: 'Problem → solution', g0: '#10131f', g1: '#2b3a67' },
  { name: 'Social Teaser', sub: 'Square · an announcement', g0: '#10002b', g1: '#5a189a' },
  { name: 'End Card', sub: 'Subscribe prompts', g0: '#10131f', g1: '#2b3a67' },
  { name: 'Event', sub: 'Invite + CTA', g0: '#0b1026', g1: '#4f47c7' },
];

const STEPS = [
  { n: '01', title: 'Write', text: 'Describe scenes in plain text: gradients, titles, effects, transitions.' },
  { n: '02', title: 'Check', text: 'Live validation and the outline catch issues while the idea is warm.' },
  { n: '03', title: 'Render', text: 'Export a video with one click. Start from a template or a tutorial.' },
];

async function startHeroDemo(canvas) {
  if (!canvas) return;
  let plan;
  try {
    const spec = parseFilm(DEMO_FILM, 'demo.film');
    plan = validateSpec(spec).plan;
  } catch {
    return;
  }
  const renderer = new Renderer(canvas, plan);
  try { await renderer.prepare(); } catch { /* ignore media issues */ }
  const total = renderer.totalFrames / renderer.fps;
  const step = 1 / renderer.fps;
  let t = 0;
  let last = 0;
  const loop = (now) => {
    const dt = (now - last) / 1000;
    last = now;
    t += dt;
    if (t > total) t = 0;
    renderer.drawFrame(t);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

function revealOnScroll(root) {
  const els = root.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) { els.forEach((el) => el.classList.add('in-view')); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add('in-view'); io.unobserve(entry.target); }
    });
  }, { threshold: 0.12 });
  els.forEach((el) => io.observe(el));
}

// ---- small inline icons ----
function iconEditor() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h10M4 18h16"/></svg>'; }
function iconPlay() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>'; }
function iconTemplates() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>'; }
function iconAI() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.6L20 12l-6.1 3.4L12 21l-1.9-5.6L4 12l6.1-3.4z"/></svg>'; }
function iconCloud() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19a4.5 4.5 0 1 0-.4-9A6 6 0 0 0 5.6 12 4 4 0 0 0 7 19.5h10.5z"/></svg>'; }
function iconThemes() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a9 9 0 1 0 9 9c0-1.2-.5-2.3-1.3-3a1.6 1.6 0 0 0-2.4.2 3 3 0 0 1-5-2.4A3 3 0 0 1 15 5.3c1.1-.5 1.8-1.6 1.8-2.8A9 9 0 0 0 12 3z"/></svg>'; }
