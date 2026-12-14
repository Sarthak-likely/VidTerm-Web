import { supabase } from '../../lib/data/supabaseClient.js';
import { ensureBucket, listUserFilms, saveFilm, loadFilm, removeFilm } from '../../lib/data/storage.js';
import { parseFilm } from '../../lib/film/filmParser.js';
import { validateSpec } from '../../lib/film/validation.js';
import { loadPrefs, savePrefs, THEMES } from '../../lib/data/settings.js';
import { loadAiConfig, saveAiConfig } from '../../lib/ai/aiConfig.js';
import { A, MENUS, FKEYS, ACTION } from '../actions.js';
import { PreviewModal } from '../modals/preview.js';
import { openTemplatesModal } from '../modals/templatesModal.js';
import { AgentPanel } from '../panels/agentPanel.js';
import { openTutorialModal } from '../modals/tutorialModal.js';
import { openHelpModal } from '../modals/helpModal.js';
import { openSettingsDialog } from '../modals/settingsDialog.js';
import { openAiConfigDialog } from '../modals/aiConfigDialog.js';
import { openCommandPalette } from '../modals/commandPalette.js';
import { tokenize } from '../../lib/film/languageServer.js';
import { createSyntaxLayer } from '../editor/syntaxLayer.js';

const STARTER = `canvas 1280x720
fps 30

scene
  duration 4s
  gradient #101827 #39376A
  chapter "Hello"
  text "HELLO" size=24 y=0.13 color=#9DB2C9 bold=true
  text "Hello, VidTerm!" size=64 y=0.28 color=#FFFFFF bold=true
  text "Write your storyboard in plain text." size=30 y=0.72 color=#C3CDE4
`;

const BG_LABEL = { solid: 'solid', gradient: 'gradient', image: 'image', video: 'video' };

export function appScreen(user, { onSignOut, isGuest = false, onUpgrade } = {}) {
  // ---------------- state ----------------
  const prefs = loadPrefs();
  const aiCfg = loadAiConfig();
  const state = {
    source: STARTER,
    fileName: 'untitled.film',
    path: null,
    plan: { scenes: [], fps: 30, width: 1280, height: 720, captions: { mode: 'soft' } },
    errors: [],
    warnings: [],
    dirty: false,
    sceneLines: [],
  };
  const undoStack = [];
  const redoStack = [];

  applyTheme(prefs.theme);

  // ---------------- DOM ----------------
  const root = document.createElement('div');
  root.className = 'app';
  root.innerHTML = `
    <header class="vt-menubar">
      <div class="vt-menus" id="menus"></div>
      <div class="vt-menubar-right">
        <span class="vt-filechip" id="filechip">untitled.film</span>
        ${isGuest ? '<span class="guest-chip">guest</span>' : ''}
      </div>
    </header>
    ${isGuest ? `
      <div class="guest-banner">
        <span>You're in guest mode — edits are saved to this browser only.</span>
        <button class="btn btn-secondary btn-sm" data-act="upgrade">Create account / sign in</button>
      </div>` : ''}
    <div class="vt-main">
      <aside class="vt-side" id="side">
        <div class="vt-side-title">Storyboards</div>
        <ul class="file-list" id="fileList"></ul>
        <div class="vt-side-title" style="margin-top:14px">Scenes</div>
        <ul class="outline" id="outline"></ul>
      </aside>
      <section class="vt-editor-wrap">
        <div class="vt-gutter" id="gutter"></div>
        <div class="vt-editor-box">
          <textarea class="vt-editor" id="editor" spellcheck="false" placeholder="Write your .film storyboard here…"></textarea>
        </div>
        <div class="vt-findbar" id="findbar" hidden></div>
      </section>
    </div>
    <div class="vt-timeline" id="timeline"></div>
    <footer class="vt-statusbar" id="statusbar">
      <span class="vt-msg" id="msgStatus"></span>
      <span class="vt-pos" id="cursorPos"></span>
    </footer>
    <div class="vt-fkeys" id="fkeys"></div>
  `;

  const editor = root.querySelector('#editor');
  const gutterEl = root.querySelector('#gutter');
  const sideEl = root.querySelector('#side');
  const filesEl = root.querySelector('#fileList');
  const outlineEl = root.querySelector('#outline');
  const timelineEl = root.querySelector('#timeline');
  const msgStatus = root.querySelector('#msgStatus');
  const cursorPos = root.querySelector('#cursorPos');
  const filechip = root.querySelector('#filechip');
  const menusEl = root.querySelector('#menus');
  const fkeysEl = root.querySelector('#fkeys');
  const findbar = root.querySelector('#findbar');

  // Syntax highlighting underlay — driven by the custom .film language server.
  const syntaxLayer = createSyntaxLayer({ editor, tokenize });
  syntaxLayer.render(state.source);
  syntaxLayer.setEnabled(prefs.syntax);
  syntaxLayer.setWrap(prefs.wrap);

  const preview = new PreviewModal();
  const agent = new AgentPanel({
    getStoryboard: () => state.source,
    onApply: (film) => { setSource(film, false); },
    getProvider: () => {
      const p = aiCfg.providers.find((x) => x.id === aiCfg.selectedProvider);
      if (!p || !p.apiKey) return null;
      return { baseUrl: p.baseUrl, apiKey: p.apiKey, model: aiCfg.model || (p.models || [])[0] || '' };
    },
    getInstructions: () => aiCfg.instructions || '',
  });

  // ---------------- theme / prefs ----------------
  function applyTheme(name) {
    const key = (THEMES.includes(name) ? name : 'Midnight').toLowerCase();
    document.documentElement.dataset.theme = key;
  }
  function applyPrefs() {
    applyTheme(prefs.theme);
    editor.style.whiteSpace = prefs.wrap ? 'pre-wrap' : 'pre';
    editor.classList.toggle('wrap', prefs.wrap);
    syntaxLayer.setWrap(prefs.wrap);
    syntaxLayer.setEnabled(prefs.syntax);
    gutterEl.style.display = prefs.lineNumbers ? '' : 'none';
    sideEl.style.display = prefs.sidePanel ? '' : 'none';
    timelineEl.style.display = prefs.timeline ? '' : 'none';
    root.querySelector('#statusbar').style.display = prefs.statusBar ? '' : 'none';
    if (!prefs.statusBar) root.querySelector('#fkeys').style.display = '';
  }
  applyPrefs();

  // ---------------- editing helpers ----------------
  function snapshot() {
    undoStack.push(state.source);
    if (undoStack.length > 100) undoStack.shift();
    redoStack.length = 0;
  }
  function setSource(text, snap = true) {
    if (snap) snapshot();
    state.source = text;
    state.dirty = true;
    editor.value = text;
    syntaxLayer.render(text);
    filechip.textContent = state.fileName;
    updateGutter();
    scheduleValidate();
    updateStatus();
  }
  function currentLineRange() {
    const s = editor.selectionStart, e = editor.selectionEnd;
    const before = state.source.slice(0, s);
    const startLine = before.split('\n').length - 1;
    const selText = state.source.slice(s, e);
    return { s, e, startLine, selText };
  }
  function applyRangeTransform(fn) {
    snapshot();
    const { s, e } = currentLineRange();
    const [ns, ne, text] = fn(state.source, s, e);
    setSource(text, false);
    editor.focus();
    editor.setSelectionRange(ns, ne);
  }
  function lineStart(src, i) { return src.lastIndexOf('\n', i - 1) + 1; }
  function lineEnd(src, i) { const n = src.indexOf('\n', i); return n === -1 ? src.length : n; }

  function duplicateLine() {
    applyRangeTransform((src, s, e) => {
      if (s === e) {
        const ls = lineStart(src, s), le = lineEnd(src, s);
        const line = src.slice(ls, le);
        const insert = le + 1;
        const text = src.slice(0, insert) + line + (le < src.length ? '\n' : '') + src.slice(insert);
        return [insert, insert + line.length, text];
      }
      const text = src.slice(0, e) + src.slice(s, e) + src.slice(e);
      return [s, s + (e - s) * 2, text];
    });
  }
  function toggleComment() {
    applyRangeTransform((src, s, e) => {
      const ls = lineStart(src, s), le = lineEnd(src, e === s ? s : e - 1);
      let out = [];
      let p = ls;
      while (p <= le) {
        const end = lineEnd(src, p);
        let line = src.slice(p, end);
        if (line.startsWith('# ')) line = line.slice(2);
        else if (line.startsWith('#')) line = line.slice(1);
        else line = '# ' + line;
        out.push(line);
        p = end + 1;
      }
      const text = src.slice(0, ls) + out.join('\n') + src.slice(le + (le < src.length ? 1 : 0));
      return [ls, ls + out.join('\n').length, text];
    });
  }
  function indent(amount) {
    applyRangeTransform((src, s, e) => {
      const ls = lineStart(src, s), le = lineEnd(src, e === s ? s : e - 1);
      const pad = '  '.repeat(Math.abs(amount));
      let out = [];
      let p = ls;
      while (p <= le) {
        const end = lineEnd(src, p);
        const line = src.slice(p, end);
        out.push(amount > 0 ? pad + line : line.replace(/^ {0,2}/, ''));
        p = end + 1;
      }
      const text = src.slice(0, ls) + out.join('\n') + src.slice(le + (le < src.length ? 1 : 0));
      return [ls, ls + out.join('\n').length, text];
    });
  }
  function moveLine(dir) {
    applyRangeTransform((src, s, e) => {
      const first = lineStart(src, s);
      const last = lineEnd(src, e === s ? s : e - 1);
      const firstLine = lineStart(src, first);
      const section = src.slice(first, last);
      const sectionEnd = last + (last < src.length ? 1 : 0);
      if (dir < 0) {
        if (first === 0) return [s, e, src];
        const prevStart = lineStart(src, first - 1);
        const prev = src.slice(prevStart, first);
        const text = src.slice(0, prevStart) + section + prev + src.slice(sectionEnd);
        return [prevStart, prevStart + section.length, text];
      }
      const nextEnd = lineEnd(src, last + 1);
      const next = src.slice(sectionEnd, nextEnd + (nextEnd < src.length ? 1 : 0));
      if (!next) return [s, e, src];
      const text = src.slice(0, first) + next + section + src.slice(nextEnd + (nextEnd < src.length ? 1 : 0));
      return [first, first + section.length, text];
    });
  }

  async function copySelection() {
    const sel = state.source.slice(editor.selectionStart, editor.selectionEnd);
    try { await navigator.clipboard.writeText(sel); return sel; } catch { return null; }
  }
  async function cutSelection() {
    snapshot();
    const sel = await copySelection();
    if (sel === null) return;
    const { s, e } = currentLineRange();
    setSource(state.source.slice(0, s) + state.source.slice(e), false);
    editor.setSelectionRange(s, s);
  }
  async function pasteAtCursor() {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch { return; }
    if (!text) return;
    snapshot();
    const { s, e } = currentLineRange();
    const ns = s + text.length;
    setSource(state.source.slice(0, s) + text + state.source.slice(e), false);
    editor.setSelectionRange(ns, ns);
  }

  // ---------------- find / replace ----------------
  let findState = { q: '', from: 0, matches: [] };
  function findNext(q, backwards = false) {
    if (q == null) q = findState.q;
    if (!q) return;
    if (q !== findState.q) { findState.q = q; findState.matches = []; }
    const s = editor.selectionStart;
    const idx = backwards ? state.source.lastIndexOf(q, s - 1) : state.source.indexOf(q, findState.matches.length ? s + q.length : s);
    const pos = idx === -1 ? (backwards ? state.source.lastIndexOf(q) : state.source.indexOf(q)) : idx;
    if (pos !== -1) {
      editor.focus();
      editor.setSelectionRange(pos, pos + q.length);
      findState.from = pos;
    } else {
      toast(`No more "${q}"`, 'warn');
    }
  }
  function replaceOne(nextAll = false) {
    const q = findState.q;
    if (!q) return;
    const r = prompt('Replace with:');
    if (r == null) return;
    if (nextAll) {
      snapshot();
      setSource(state.source.split(q).join(r), false);
      toast(`Replaced all "${q}"`, 'ok');
      return;
    }
    const { s, e } = currentLineRange();
    if (state.source.slice(s, e) !== q) { findNext(q); return; }
    snapshot();
    const ns = s + r.length;
    setSource(state.source.slice(0, s) + r + state.source.slice(e), false);
    editor.setSelectionRange(ns, ns);
  }

  // ---------------- validation ----------------
  let validateTimer = null;
  function scheduleValidate() { clearTimeout(validateTimer); validateTimer = setTimeout(validate, 200); }
  function validate() {
    let spec;
    let parseError = null;
    try { spec = parseFilm(state.source, state.fileName); }
    catch (e) { parseError = e.message; spec = { width: prefs.width, height: prefs.height, fps: prefs.fps, scenes: [] }; }
    const { plan, errors, warnings } = validateSpec(spec, { assets: null, fpsOverride: prefs.fps });
    state.plan = plan;
    state.errors = parseError ? [parseError] : errors.map((x) => x.message);
    state.warnings = warnings.map((w) => w.message);
    state.sceneLines = [];
    state.source.split('\n').forEach((line, i) => { if (/^scene\b/.test(line.trim())) state.sceneLines.push(i); });
    renderOutline();
    renderTimeline();
    renderMessages();
    updatePrefsMeta();
  }
  function updatePrefsMeta() {
    // reflect canvas/fps from the file if set, else prefs
  }

  // ---------------- UI renderers ----------------
  function renderOutline() {
    const plan = state.plan;
    if (!plan.scenes.length) { outlineEl.innerHTML = '<li class="outline-empty">no scenes yet — add a <code>scene</code> block</li>'; return; }
    outlineEl.innerHTML = '';
    plan.scenes.forEach((scene, i) => {
      const li = document.createElement('li');
      li.className = 'outline-item';
      const dur = scene.duration ? (scene.duration / plan.fps).toFixed(1) : '-';
      const bgKind = scene.bg ? BG_LABEL[scene.bg[0]] || 'solid' : 'solid';
      const title = scene.title || `Scene ${i + 1}`;
      const line = state.sceneLines[i] != null ? state.sceneLines[i] + 1 : null;
      li.innerHTML = `
        <div class="outline-num">${String(i + 1).padStart(2, '0')}</div>
        <div class="outline-main">
          <div class="outline-title">${escapeHtml(title)}</div>
          <div class="outline-sub">${dur}s · ${bgKind}</div>
        </div>
        <div class="outline-trans">${scene.overlap ? (scene.transition || 'fade') : ''}</div>
      `;
      if (line) li.addEventListener('click', () => gotoLine(line - 1));
      outlineEl.appendChild(li);
    });
  }
  function renderTimeline() {
    const plan = state.plan;
    timelineEl.innerHTML = '';
    if (!plan.scenes.length) return;
    const total = plan.scenes.reduce((acc, s) => acc + (s.duration || 3 * plan.fps), 0) || 1;
    plan.scenes.forEach((scene, i) => {
      const dur = scene.duration || 3 * plan.fps;
      const colour = scene.bg ? (scene.bg[0] === 'gradient' ? scene.bg[1] : scene.bg[0] === 'solid' ? scene.bg[1] : '#2b3a67') : '#2b3a67';
      const bar = document.createElement('button');
      bar.className = 'tl-seg';
      bar.style.width = `${(dur / total) * 100}%`;
      bar.style.background = colour;
      bar.title = `Scene ${i + 1} · ${dur / plan.fps}s`;
      bar.addEventListener('click', () => { const l = state.sceneLines[i]; if (l != null) gotoLine(l); });
      timelineEl.appendChild(bar);
    });
  }
  function renderMessages() {
    if (state.errors.length) {
      msgStatus.textContent = '✗ ' + (state.errors.length === 1 ? state.errors[0] : `${state.errors.length} errors`);
      msgStatus.className = 'vt-msg error';
    } else if (state.warnings.length) {
      msgStatus.textContent = `⚠ ${state.warnings.length} warning${state.warnings.length === 1 ? '' : 's'}`;
      msgStatus.className = 'vt-msg warn';
    } else {
      msgStatus.textContent = '✓ storyboard valid';
      msgStatus.className = 'vt-msg ok';
    }
  }
  function updateStatus() {
    const s = editor.selectionStart;
    const until = state.source.slice(0, s);
    const line = until.split('\n').length;
    const col = s - until.lastIndexOf('\n') - 1;
    cursorPos.textContent = `Ln ${line}, Col ${col}  ·  ${state.fileName}${state.dirty ? ' ●' : ''}`;
  }
  let toastTimer = null;
  function toast(msg, kind = '') {
    msgStatus.textContent = msg;
    msgStatus.className = 'vt-msg ' + kind;
    if (kind === 'info' || kind === 'warn') {
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { if (!state.errors.length) { msgStatus.textContent = '✓ storyboard valid'; msgStatus.className = 'vt-msg ok'; } }, 3200);
    }
  }
  function gotoLine(line) {
    const target = Math.max(0, Math.min(line, state.source.split('\n').length - 1));
    let p = 0;
    for (let i = 0; i < target; i++) p = state.source.indexOf('\n', p) + 1;
    editor.focus();
    editor.setSelectionRange(p, p);
    updateStatus();
  }
  function updateGutter() {
    if (!prefs.lineNumbers) { gutterEl.innerHTML = ''; return; }
    const n = state.source.split('\n').length;
    let html = '';
    for (let i = 1; i <= n; i++) html += `<div>${i}</div>`;
    gutterEl.innerHTML = html;
  }

  // ---------------- editor events ----------------
  editor.value = state.source;
  updateGutter();
  let lastInputTs = 0;
  editor.addEventListener('beforeinput', () => {
    const now = Date.now();
    if (now - lastInputTs > 700) snapshot();
    lastInputTs = now;
  });
  editor.addEventListener('input', () => {
    state.source = editor.value;
    state.dirty = true;
    updateGutter();
    updateStatus();
    syntaxLayer.render(editor.value);
    scheduleValidate();
  });
  editor.addEventListener('scroll', () => { gutterEl.scrollTop = editor.scrollTop; });
  editor.addEventListener('selectionchange', updateStatus);
  editor.addEventListener('click', updateStatus);
  editor.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') { e.preventDefault(); indent(e.shiftKey ? -1 : 1); }
  });

  // ---------------- menus ----------------
  function renderMenus() {
    menusEl.innerHTML = '';
    MENUS.forEach((m) => {
      const btn = document.createElement('button');
      btn.className = 'vt-menu-btn';
      btn.textContent = m.title;
      btn.addEventListener('click', (e) => { e.stopPropagation(); openMenu(m, btn, e); });
      menusEl.appendChild(btn);
    });
  }
  function openMenu(menu, anchor, ev) {
    closeMenus();
    const dd = document.createElement('div');
    dd.className = 'vt-dropdown';
    menu.items.forEach((id) => {
      if (id === null) { const sep = document.createElement('div'); sep.className = 'vt-drop-sep'; dd.appendChild(sep); return; }
      const item = document.createElement('button');
      item.className = 'vt-item';
      const label = ACTION.label(id);
      const keys = ACTION.keys(id);
      const desc = ACTION.desc(id);
      item.innerHTML = `<span class="vt-item-label">${escapeHtml(label)}</span>` + (keys ? `<span class="vt-item-keys">${escapeHtml(keys)}</span>` : '');
      if (desc) item.title = desc;
      if (prefs && actionChecked(id)) item.innerHTML = '<span class="vt-check">✓</span>' + item.innerHTML;
      item.addEventListener('click', () => { closeMenus(); run(id); });
      dd.appendChild(item);
    });
    dd.style.left = '0px';
    anchor.appendChild(dd);
    anchor.classList.add('open');
    setTimeout(() => { document.addEventListener('click', closeMenus, { once: true }); }, 0);
  }
  function closeMenus() { document.querySelectorAll('.vt-menu-btn.open').forEach((b) => b.classList.remove('open')); document.querySelectorAll('.vt-dropdown').forEach((d) => d.remove()); }
  function actionChecked(id) {
    switch (id) {
      case A.LINENUM: return prefs.lineNumbers;
      case A.WRAP: return prefs.wrap;
      case A.SYNTAX: return prefs.syntax;
      case A.WHITESPACE: return prefs.whitespace;
      case A.SIDE: return prefs.sidePanel;
      case A.TIMELINE: return prefs.timeline;
      case A.STATUSBAR: return prefs.statusBar;
      case A.SOUNDS: return prefs.sounds;
      case A.ANIMS: return prefs.animations;
      case A.AGENT: return !!(agent.el && agent.el.classList.contains('open'));
      default: return false;
    }
  }
  function togglePref(id) {
    const map = {
      [A.LINENUM]: 'lineNumbers', [A.WRAP]: 'wrap', [A.SYNTAX]: 'syntax',
      [A.WHITESPACE]: 'whitespace', [A.SIDE]: 'sidePanel', [A.TIMELINE]: 'timeline',
      [A.STATUSBAR]: 'statusBar', [A.SOUNDS]: 'sounds', [A.ANIMS]: 'animations',
    };
    if (map[id]) { prefs[map[id]] = !prefs[map[id]]; savePrefs(prefs); applyPrefs(); toast(`${ACTION.label(id)} ${prefs[map[id]] ? 'on' : 'off'}`); }
  }

  // ---------------- F-keys ----------------
  function renderFkeys() {
    fkeysEl.innerHTML = '';
    FKEYS.forEach((fk, i) => {
      const btn = document.createElement('button');
      btn.className = 'vt-fkey';
      btn.innerHTML = `<span class="vt-fk-label">${fk.label || 'F' + i}</span>`;
      if (fk.action === 'menu') btn.addEventListener('click', () => { menusEl.firstChild && menusEl.firstChild.click(); });
      else if (fk.action) btn.addEventListener('click', () => run(fk.action));
      else btn.disabled = true;
      fkeysEl.appendChild(btn);
    });
  }

  // ---------------- storage ----------------
  async function currentUser() { const { data } = await supabase.auth.getUser(); return data.user || null; }
  async function doSave(asNew) {
    const user = await currentUser();
    if (!user) { toast('Sign in to save to your account', 'warn'); return; }
    if (!(await ensureBucket())) { toast('⚠ Supabase not configured (.env)', 'warn'); return; }
    try {
      const path = await saveFilm(user.id, state.fileName, state.source, { overwrite: !asNew });
      state.path = path; state.dirty = false;
      toast(`✓ saved ${state.fileName}`, 'ok');
      await refreshFiles();
    } catch (err) { toast('✗ ' + err.message, 'err'); }
  }
  async function refreshFiles() {
    const user = await currentUser();
    if (!user) { filesEl.innerHTML = ''; return; }
    try {
      const films = await listUserFilms(user.id);
      filesEl.innerHTML = '';
      if (!films.length) { filesEl.innerHTML = '<li class="file-empty">no saved storyboards</li>'; return; }
      films.forEach((f) => {
        const li = document.createElement('li');
        li.className = 'file-item';
        li.innerHTML = `<span class="file-item-name">${escapeHtml(f.name)}</span>`;
        li.addEventListener('click', () => openFile(f));
        const del = document.createElement('button');
        del.className = 'file-del'; del.textContent = '✕'; del.title = 'Delete';
        del.addEventListener('click', async (e) => {
          e.stopPropagation();
          if (!confirm(`Delete ${f.name}?`)) return;
          await removeFilm(f.path); refreshFiles();
        });
        li.appendChild(del);
        filesEl.appendChild(li);
      });
    } catch (err) { toast('✗ ' + err.message, 'err'); }
  }
  async function openFile(f) {
    try {
      const text = await loadFilm(f.path);
      state.fileName = f.name; state.path = f.path; state.dirty = false;
      setSource(text, false);
      toast(`Opened ${f.name}`, 'info');
    } catch (err) { toast('✗ ' + err.message, 'err'); }
  }
  function loadIntoEditor(text, name) {
    state.fileName = name; state.path = null; state.dirty = false;
    setSource(text, false);
  }

  // ---------------- actions ----------------
  function run(id) {
    switch (id) {
      case A.NEW:
        openTemplatesModal({ onSelect: (film, name) => loadIntoEditor(film || STARTER, name) });
        break;
      case A.WIZARD: openTemplatesModal({ onSelect: (film, name) => loadIntoEditor(film || STARTER, name) }); break;
      case A.OPEN: refreshFiles(); break;
      case A.RECENT: refreshFiles(); break;
      case A.SAVE: doSave(false); break;
      case A.SAVEAS: doSave(true); break;
      case A.REVERT:
        if (state.path) openFile({ name: state.fileName, path: state.path }); else toast('Nothing to revert', 'info');
        break;
      case A.QUIT: onSignOut(); break;
      case A.UNDO:
        if (undoStack.length) { redoStack.push(state.source); setSource(undoStack.pop(), false); editor.focus(); }
        break;
      case A.REDO:
        if (redoStack.length) { snapshot(); setSource(redoStack.pop(), false); editor.focus(); }
        break;
      case A.CUT: cutSelection(); break;
      case A.COPY: copySelection(); break;
      case A.PASTE: pasteAtCursor(); break;
      case A.SELALL: editor.focus(); editor.select(); updateStatus(); break;
      case A.MARK: toast('Selection mark: hold Shift + arrows to extend', 'info'); break;
      case A.DUP: duplicateLine(); break;
      case A.CUTLINE:
        snapshot();
        applyRangeTransform((src, s, e) => {
          const ls = lineStart(src, s), le = lineEnd(src, e === s ? s : e - 1);
          const text = src.slice(0, ls) + src.slice(le + (le < src.length ? 1 : 0));
          return [Math.max(0, ls - 1), Math.max(0, ls - 1), text];
        });
        break;
      case A.COMMENT: toggleComment(); break;
      case A.INDENT: indent(1); break;
      case A.OUTDENT: indent(-1); break;
      case A.MOVEUP: moveLine(-1); break;
      case A.MOVEDOWN: moveLine(1); break;
      case A.FIND: showFindbar(); break;
      case A.FINDNEXT: findNext(); break;
      case A.FINDPREV: findNext(undefined, true); break;
      case A.REPLACE: showFindbar(true); break;
      case A.GOTO:
        { const n = prompt('Go to line:'); if (n) gotoLine(Number(n) - 1); }
        break;
      case A.PALETTE: openCommandPalette({ run }); break;
      case A.NEXTSCENE: gotoScene(1); break;
      case A.PREVSCENE: gotoScene(-1); break;
      case A.GOTOSCENE: openScenePicker(); break;
      case A.JUMPERR: jumpToError(); break;
      case A.THEME:
        { const i = (THEMES.indexOf(prefs.theme) + 1) % THEMES.length; prefs.theme = THEMES[i]; savePrefs(prefs); applyTheme(prefs.theme); toast('Theme: ' + prefs.theme); }
        break;
      case A.SETTINGS: openSettingsDialog({ prefs, onSave: (next) => { Object.assign(prefs, next); savePrefs(prefs); applyPrefs(); toast('Settings saved'); } }); break;
      case A.INS_SCENE: insertSnippet('\nscene\n  duration 3s\n  gradient #101827 #39376A\n'); break;
      case A.INS_TEXT: insertSnippet('\n  text "Title" size=48\n'); break;
      case A.INS_COLOR: insertCOLour(); break;
      case A.INS_EFFECT: insertSnippet('\n  effect fade-in\n'); break;
      case A.INS_MEDIA: toast('Media: attach files via your project storage (F4 in desktop)', 'info'); break;
      case A.TEMPLATES: openTemplatesModal({ onSelect: (film, name) => loadIntoEditor(film || STARTER, name) }); break;
      case A.TUTORIAL: openTutorialModal({ onLoad: (s) => loadIntoEditor(s, 'lesson.film') }); break;
      case A.CHECK: run('jumperr'); break;
      case A.RENDER: renderVideo(); break;
      case A.QUICK: quickVideo(); break;
      case A.CANCEL: toast('Render is synchronous in the browser', 'info'); break;
      case A.LOG: toast('Render log: see the console', 'info'); break;
      case A.DOCTOR: toast('Browser Doctor: your browser supports canvas + MediaRecorder', 'info'); break;
      case A.HELP: openHelpModal('help'); break;
      case A.GUIDE: openHelpModal('guide'); break;
      case A.KEYTEST: toast('Key tester is a desktop feature', 'info'); break;
      case A.ABOUT: openHelpModal('about'); break;
      case A.AGENT: agent.toggle(); break;
      case A.AI_MODEL: modelPicker(); break;
      case A.AI_DETECT: openAiConfigDialog({ onConfig: (c) => Object.assign(aiCfg, c) }); break;
      case A.AI_PROVIDERS: openAiConfigDialog({ onConfig: (c) => Object.assign(aiCfg, c) }); break;
      case A.AI_CUSTOM: openAiConfigDialog({ onConfig: (c) => Object.assign(aiCfg, c) }); break;
      case A.AI_TEST: openAiConfigDialog({ onConfig: (c) => Object.assign(aiCfg, c) }); break;
      case A.AI_INSTR:
        { const v = prompt('Agent instructions (notes that always accompany your requests):', aiCfg.instructions || ''); if (v != null) { aiCfg.instructions = v; saveAiConfig(aiCfg); } }
        break;
      case A.AI_SYSTEM:
        { const v = prompt('System prompt (leave blank for default):', aiCfg.systemPrompt || ''); if (v != null) { aiCfg.systemPrompt = v; saveAiConfig(aiCfg); } }
        break;
      case A.AI_THINK:
        { const v = prompt('Thinking mode (low / medium / high / blank):', aiCfg.thinking || ''); aiCfg.thinking = v || null; saveAiConfig(aiCfg); }
        break;
      case A.AGENT_DIAG: agentDiagnosis(); break;
      case A.AI_CLEAR: agent.reset(); if (agent.el) agent.el.classList.add('open'); break;
      case A.AI_SEARCH: openAiConfigDialog({ onConfig: (c) => Object.assign(aiCfg, c) }); break;
      default: toast(`${ACTION.label(id)} is not available in the browser yet`, 'info');
    }
  }

  function insertSnippet(text) {
    snapshot();
    const s = editor.selectionStart;
    if (s === editor.selectionEnd && /^[ \t]*$/.test(editor.value.slice(state.source.lastIndexOf('\n', s - 1) + 1, s))) {
      // insert at end of current line
    }
    setSource(state.source.slice(0, s) + text + state.source.slice(editor.selectionEnd), false);
    editor.setSelectionRange(s + text.length, s + text.length);
    editor.focus();
  }
  function insertCOLour() {
    const hex = prompt('Background colour (hex, e.g. #101827):', '#101827');
    if (hex) insertSnippet(`\n  bg ${hex}\n`);
  }
  function modelPicker() {
    const p = aiCfg.providers.find((x) => x.id === aiCfg.selectedProvider);
    const models = (p ? p.models : []).filter(Boolean);
    if (!p) { openAiConfigDialog({ onConfig: (c) => Object.assign(aiCfg, c) }); return; }
    const current = aiCfg.model || models[0] || '';
    const q = prompt(`Model for "${p.name}":`, current);
    if (q != null) { aiCfg.model = q.trim() || null; saveAiConfig(aiCfg); toast(`Model: ${q.trim()}`); }
  }
  function agentDiagnosis() {
    const p = aiCfg.providers.find((x) => x.id === aiCfg.selectedProvider);
    const lines = [
      'AI Agent diagnosis',
      `  Provider:  ${p ? p.name : '(server default)'}`,
      `  Base URL:  ${p ? p.baseUrl : '(edge function env)'}`,
      `  API key:   ${p && p.apiKey ? 'set (' + p.apiKey.slice(-4) + ')' : p ? 'not set' : '(edge function env)'}`,
      `  Model:     ${aiCfg.model || 'auto'}`,
      `  Instructions: ${aiCfg.instructions ? 'set' : 'none'}`,
      `  Thinking:   ${aiCfg.thinking || 'default'}`,
    ];
    alert(lines.join('\n'));
  }
  function quickVideo() { openTemplatesModal({ onSelect: (film, name) => loadIntoEditor(film || STARTER, name) }); }
  function renderVideo() {
    if (!state.plan.scenes.length) { toast('add at least one scene before rendering', 'warn'); return; }
    preview.show(state.plan);
  }
  function gotoScene(dir) {
    const cur = editor.selectionStart;
    let curIdx = state.sceneLines.length - 1;
    for (let i = 0; i < state.sceneLines.length; i++) if (state.sceneLines[i] <= cur) curIdx = i;
    const target = (curIdx + dir + state.sceneLines.length) % state.sceneLines.length;
    if (state.sceneLines[target] != null) gotoLine(state.sceneLines[target]);
  }
  function openScenePicker() {
    if (!state.sceneLines.length) { toast('no scenes yet', 'warn'); return; }
    const names = state.plan.scenes.map((s, i) => `${i + 1}. ${s.title || 'Scene ' + (i + 1)}`);
    const q = prompt('Go to scene:\n' + names.map((n, i) => `${i + 1} — ${n}`).join('\n') + '\n\nEnter scene number:');
    const n = Number(q);
    if (q && !Number.isNaN(n) && state.sceneLines[n - 1] != null) gotoLine(state.sceneLines[n - 1]);
  }
  function jumpToError() {
    scheduleValidate();
    setTimeout(() => {
      if (!state.errors.length) { toast('✓ storyboard valid', 'ok'); return; }
      const m = /:(\d+):/.exec(state.errors[0]);
      if (m) gotoLine(Number(m[1]) - 1);
      toast('✗ ' + state.errors[0].split(':').pop().trim(), 'err');
    }, 350);
  }
  function showFindbar(replace) {
    findbar.hidden = false;
    findbar.innerHTML = `
      <input id="fq" placeholder="Find…" value="${escapeHtml(findState.q)}">
      <button data-act="prev">‹</button>
      <button data-act="next">›</button>
      ${replace ? `<input id="fr" placeholder="Replace with…"><button data-act="repl">Replace</button><button data-act="all">All</button>` : ''}
      <button data-act="close">✕</button>
    `;
    const q = findbar.querySelector('#fq');
    q.focus(); q.select();
    const act = (a) => findbar.querySelector(`[data-act="${a}"]`);
    q.addEventListener('input', () => { findState.q = q.value; findNext(q.value); });
    act('next').addEventListener('click', () => findNext());
    act('prev').addEventListener('click', () => findNext(undefined, true));
    act('close').addEventListener('click', () => { findbar.hidden = true; editor.focus(); });
    if (replace) {
      act('repl').addEventListener('click', () => replaceOne(false));
      act('all').addEventListener('click', () => replaceOne(true));
    }
  }

  // ---------------- global events ----------------
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    if (btn.dataset.act === 'upgrade') onUpgrade?.();
  });

  // Single global key handler (module-level) so re-mounts don't stack.
  installKeyHandler(run);

  renderMenus();
  renderFkeys();
  validate();
  refreshFiles();
  applyPrefs();

  return root;
}

function applyTheme(name) {
  const key = (THEMES.includes(name) ? name : 'Midnight').toLowerCase();
  document.documentElement.dataset.theme = key;
}

let _keyHandler = null;
function installKeyHandler(run) {
  if (_keyHandler) document.removeEventListener('keydown', _keyHandler);
  _keyHandler = (e) => {
    const mod = e.metaKey || e.ctrlKey;
    if (!mod) return;
    const k = e.key.toLowerCase();
    const map = {
      s: 'save', o: 'open', n: 'new', p: 'palette', f: 'find', r: 'replace',
      z: 'undo', y: 'redo', a: 'selall', d: 'dup', w: 'wrap', g: 'goto',
      e: 'insscene', b: 'findprev', l: 'redraw', k: 'cutline', t: 'gotoscene',
    };
    if (k === 'z' && e.shiftKey) { e.preventDefault(); run('redo'); return; }
    if (map[k]) { e.preventDefault(); run(map[k]); }
  };
  document.addEventListener('keydown', _keyHandler);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
