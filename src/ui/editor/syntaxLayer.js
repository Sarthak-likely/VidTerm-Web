/**
 * syntaxLayer.js — a lightweight syntax-highlighting overlay for the `.film`
 * editor.
 *
 * The editor is a plain `<textarea>`; we cannot colour text inside it. Instead
 * we render a transparent `<pre>` underlay behind the textarea, positioned with
 * identical font metrics and padding, and keep it in sync with the editor's
 * scroll position. The textarea's own text is made transparent while the layer
 * is enabled so the highlighted tokens show through (the caret and selection
 * stay visible).
 *
 * This module owns only the DOM for the layer; analysis is delegated to the
 * injected `tokenize` function (from lib/film/languageServer.js).
 */

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

export function createSyntaxLayer({ editor, tokenize }) {
  if (!editor || typeof tokenize !== 'function') throw new Error('createSyntaxLayer: editor and tokenize are required');

  const container = editor.parentElement;
  if (!container) throw new Error('createSyntaxLayer: editor has no parent container');

  const syntax = document.createElement('div');
  syntax.className = 'vt-syntax';
  syntax.setAttribute('aria-hidden', 'true');

  const inner = document.createElement('pre');
  inner.className = 'vt-syntax-inner';
  syntax.appendChild(inner);

  // Place the underlay directly below the textarea.
  container.insertBefore(syntax, editor);

  let enabled = true;

  function render(source) {
    const text = typeof source === 'string' ? source : '';
    const toks = tokenize(text);
    let html = '';
    let pos = 0;
    for (const t of toks) {
      if (t.from > pos) html += escapeHtml(text.slice(pos, t.from));
      html += `<span class="tok-${t.type}">${escapeHtml(text.slice(t.from, t.to))}</span>`;
      pos = t.to;
    }
    if (pos < text.length) html += escapeHtml(text.slice(pos));
    inner.textContent = ''; // clear any previous DOM
    inner.innerHTML = html || '\u200b';
  }

  function sync() {
    inner.style.transform = `translate(${-editor.scrollLeft}px, ${-editor.scrollTop}px)`;
  }

  function setEnabled(on) {
    enabled = !!on;
    editor.classList.toggle('vt-editor-highlight', enabled);
    syntax.classList.toggle('hidden', !enabled);
    if (enabled) sync();
  }

  function setWrap(on) {
    inner.classList.toggle('wrap', !!on);
    if (enabled) sync();
  }

  editor.addEventListener('scroll', sync);

  return {
    el: syntax,
    render,
    sync,
    setEnabled,
    setWrap,
    isEnabled: () => enabled,
  };
}
