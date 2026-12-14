import { LESSONS } from '../../lib/film/lessons.js';

/**
 * Guided-tutorial modal (faithful to the desktop's 7 lessons).
 * @param {object} opts
 * @param {(script: string) => void} opts.onLoad
 * @param {number} [opts.start]
 */
export function openTutorialModal({ onLoad, start = 0 }) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  let idx = Math.max(0, Math.min(LESSONS.length - 1, start));

  function render() {
    const l = LESSONS[idx];
    overlay.innerHTML = `
      <div class="modal-card tutorial-modal">
        <div class="modal-head">
          <span class="modal-title">Lesson ${idx + 1}/${LESSONS.length} — ${escapeHtml(l.title)}</span>
          <button class="modal-close" aria-label="Close">✕</button>
        </div>
        <div class="tutorial-dots">
          ${LESSONS.map((_, i) => `<span class="tut-dot ${i === idx ? 'active' : ''}"></span>`).join('')}
        </div>
        <div class="tutorial-body">
          <p class="tutorial-intro">${escapeHtml(l.intro).replace(/\n/g, '<br/>')}</p>
          <pre class="tutorial-script">${escapeHtml(l.script)}</pre>
        </div>
        <div class="modal-foot tutorial-foot">
          <button class="btn btn-ghost" data-nav="-1">‹ Prev</button>
          <button class="btn btn-ghost" data-nav="1">Next ›</button>
          <span style="flex:1"></span>
          <button class="btn btn-primary" data-load="1">Load this lesson</button>
        </div>
      </div>
    `;

    overlay.querySelector('.modal-close').addEventListener('click', close);
    overlay.querySelector('[data-load]').addEventListener('click', () => onLoad(LESSONS[idx].script));
    overlay.querySelectorAll('[data-nav]').forEach((b) => {
      b.addEventListener('click', () => {
        idx = (idx + Number(b.dataset.nav) + LESSONS.length) % LESSONS.length;
        render();
      });
    });
  }

  const close = () => overlay.remove();
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  render();
  document.body.appendChild(overlay);
  return overlay;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
