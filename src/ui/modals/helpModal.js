const KEYBOARD_HELP = `# Keyboard
**Files** Ctrl+N new · Ctrl+O open · Ctrl+S save
**Edit** Ctrl+Z/Y undo/redo · Ctrl+X/C/V cut/copy/paste · Ctrl+A select all
**Lines** Ctrl+D duplicate · Ctrl+K cut line · Ctrl+/ comment · move up/down from Edit
**Select** Ctrl+Space starts a mark, arrows extend it · Esc clears
**Indent** Tab / Shift+Tab (works on whole selections)
**Find** Ctrl+F find bar · F3 next · Ctrl+B previous · Ctrl+R replace
**Go** Ctrl+G line · Ctrl+T scene · Ctrl+] / Ctrl+\\ next/previous scene
**Commands** Ctrl+P palette · Ctrl+W word wrap · Insert overwrite

# Storyboards
F2 check now and jump to the problem · F4 insert media · F5 render · F6 templates & tutorials
F7 effects & transitions · F8 scenes panel · F9 render log · F11 AI agent · F12 settings

# AI agent
F11 opens the agent panel: describe what you want and it edits and checks storyboards.
Models and providers are configured under AI → Providers & API keys… (stored locally, not opencode.json).
AI → Detect models… queries a provider's /models endpoint and remembers the result.
AI → Agent diagnosis reports the provider, model, key, system prompt and a live connection test.
In the panel: Enter send · Esc back to the editor · Ctrl+L new chat.

# Mouse
Click places the caret · drag selects · double-click a word · triple-click a line
Click scenes, media, timeline and status items.

# Tips
Pasting keeps your indentation. Settings live in the Settings dialog (F12).
The browser renderer is fast for preview; export uses MediaRecorder/WebCodecs.`;

const FILM_GUIDE = `# The .film language (browser subset)
canvas WIDTHxHEIGHT       # project size, e.g. 1280x720
fps NUMBER                # frames per second, e.g. 30
scene "Title" DURATION    # starts a scene; DURATION like 3s or 1500ms
  duration SECONDS        # scene duration if not set inline
  gradient FROM TO         # vertical gradient background (#rrggbb)
  bg #COLOR               # solid background
  image PATH               # image background
  video PATH [in=T out=T speed=N]
  text "..." [size=N color=#HEX x=0.5 y=0.5 bold=true box=#HEX start=S end=E]
  effect NAME [PARAM=VALUE]  # fade-in, fade-out, grayscale, sepia, negative, blur, brighten, darken
  transition NAME [DURATION] # cut, fade, dissolve, fade-black, fade-white, wipe-left, slide-right, …
  say "narrated text"       # narration (audio synthesis optional)
  caption START END "text"  # a timed caption

Coordinates are 0..1 fractions of the canvas; default text is centred.
Colour literals like #39376A render in place. Lines starting with # are comments.`;

export function openHelpModal(kind = 'help') {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  const isAbout = kind === 'about';

  overlay.innerHTML = `
    <div class="modal-card help-modal">
      <div class="modal-head">
        <span class="modal-title">${isAbout ? 'About VidTerm' : kind === 'guide' ? '.film language guide' : 'Keyboard & mouse'}</span>
        <button class="modal-close" aria-label="Close">✕</button>
      </div>
      <div class="help-body">
        ${
          isAbout
            ? `<div class="about-logo"><pre>█ █ █ █▀▄ ▀█▀ █▀▀ █▀█ █▄█
▀▄▀ █ █▄▀  █  ██▄ █▀▄ █ █</pre></div>
               <p class="about-tag">VidTerm · storyboards to video, in your browser</p>
               <p class="about-line">A web port of the VidTerm terminal editor for <code>.film</code> storyboards. Sign in (or continue as a guest), pick a template or tutorial, and render to video — all in the browser.</p>
               <p class="about-line">Storage and auth: Supabase. Video: canvas renderer + MediaRecorder/WebCodecs. AI: an OpenAI-compatible agent routed through a Supabase edge function.</p>`
            : `<pre class="help-pre">${escapeHtml(isAbout ? '' : kind === 'guide' ? FILM_GUIDE : KEYBOARD_HELP)}</pre>`
        }
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        <button class="btn btn-secondary" data-close="1">Close</button>
      </div>
    </div>
  `;

  const close = () => overlay.remove();
  overlay.querySelector('.modal-close').addEventListener('click', close);
  overlay.querySelector('[data-close]').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

  document.body.appendChild(overlay);
  return overlay;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
