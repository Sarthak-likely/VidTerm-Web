import { TEMPLATES } from '../../lib/film/templates.js';

/**
 * "New" modal: choose a blank storyboard or a starter template.
 * @param {object} opts
 * @param {(film: string, name: string) => void} opts.onSelect
 */
export function openTemplatesModal({ onSelect }) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-card templates-modal">
      <div class="modal-head">
        <span class="modal-title">Start a storyboard</span>
        <button class="modal-close" aria-label="Close">✕</button>
      </div>
      <div class="templates-grid">
        <button class="template-card template-blank" data-blank="1">
          <span class="template-name">Blank storyboard</span>
          <span class="template-blurb">Start from an empty canvas and write your own.</span>
        </button>
        ${TEMPLATES.map((t) => `
          <button class="template-card" data-id="${escapeAttr(t.id)}">
            <span class="template-cat">${escapeHtml(t.category)}</span>
            <span class="template-name">${escapeHtml(t.name)}</span>
            <span class="template-blurb">${escapeHtml(t.blurb)}</span>
          </button>`).join('')}
      </div>
    </div>
  `;

  const close = () => overlay.remove();
  overlay.querySelector('.modal-close').addEventListener('click', close);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });

  overlay.querySelectorAll('.template-card').forEach((card) => {
    card.addEventListener('click', () => {
      if (card.dataset.blank) {
        onSelect('', 'untitled.film');
      } else {
        const t = TEMPLATES.find((x) => x.id === card.dataset.id);
        if (t) onSelect(t.film, t.name.replace(/\s+/g, '-').toLowerCase() + '.film');
      }
      close();
    });
  });

  document.body.appendChild(overlay);
  return overlay;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function escapeAttr(s) {
  return escapeHtml(s);
}
