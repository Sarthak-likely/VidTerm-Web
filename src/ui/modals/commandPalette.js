import { ACTION } from '../actions.js';

/**
 * Command palette (Ctrl+P): search every action and run it.
 * @param {object} opts
 * @param {(id: string) => void} opts.run
 * @param {string[]} [opts.ids]  subset to include (default: all)
 */
export function openCommandPalette({ run, ids }) {
  const overlay = document.createElement('div');
  overlay.className = 'palette-overlay';
  const idsSet = ids ? new Set(ids) : null;
  const items = Object.keys(ACTION.all).filter((id) => !idsSet || idsSet.has(id));

  let filtered = items;

  overlay.innerHTML = `
    <div class="palette">
      <div class="palette-input-row">
        <span class="palette-prompt">⌘</span>
        <input class="palette-input" placeholder="Type a command…" autocomplete="off" />
      </div>
      <ul class="palette-list"></ul>
      <div class="palette-foot">↑↓ navigate · Enter run · Esc close</div>
    </div>
  `;

  const inputEl = overlay.querySelector('.palette-input');
  const listEl = overlay.querySelector('.palette-list');
  let selected = 0;

  function render() {
    listEl.innerHTML = '';
    filtered.forEach((id, i) => {
      const li = document.createElement('li');
      li.className = 'palette-item' + (i === selected ? ' selected' : '');
      const label = ACTION.label(id);
      const keys = ACTION.keys(id);
      li.innerHTML = `<span class="palette-label">${label}</span>` + (keys ? `<span class="palette-keys">${keys}</span>` : '');
      li.addEventListener('mousemove', () => { selected = i; render(); });
      li.addEventListener('click', () => choose(id));
      listEl.appendChild(li);
    });
    const sel = listEl.children[selected];
    if (sel) sel.scrollIntoView({ block: 'nearest' });
  }

  function choose(id) { overlay.remove(); run(id); }

  function input(ev) {
    const q = inputEl.value.trim().toLowerCase();
    filtered = items.filter((id) => (ACTION.label(id) + ' ' + id).toLowerCase().includes(q));
    selected = 0;
    render();
  }

  inputEl.addEventListener('input', input);
  inputEl.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowDown') { ev.preventDefault(); selected = Math.min(selected + 1, filtered.length - 1); render(); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); selected = Math.max(selected - 1, 0); render(); }
    else if (ev.key === 'Enter') { ev.preventDefault(); if (filtered[selected]) choose(filtered[selected]); }
    else if (ev.key === 'Escape') { overlay.remove(); }
  });
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) overlay.remove(); });

  render();
  document.body.appendChild(overlay);
  inputEl.focus();
  return overlay;
}
