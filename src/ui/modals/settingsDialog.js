import { THEMES } from '../../lib/data/settings.js';

/**
 * Settings dialog (F12). Collects editor prefs.
 * @param {object} opts
 * @param {object} opts.prefs
 * @param {(prefs: object) => void} opts.onSave
 */
export function openSettingsDialog({ prefs, onSave }) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  const themeOptions = THEMES.map((t) => `<option value="${t}" ${prefs.theme === t ? 'selected' : ''}>${t}</option>`).join('');

  overlay.innerHTML = `
    <div class="modal-card settings-modal">
      <div class="modal-head">
        <span class="modal-title">Settings</span>
        <button class="modal-close" aria-label="Close">✕</button>
      </div>
      <div class="settings-body">
        <div class="settings-section">
          <div class="settings-group-title">Project defaults</div>
          <label class="field"><span>Canvas width</span><input type="number" name="width" min="64" max="3840" step="2" value="${prefs.width}"></label>
          <label class="field"><span>Canvas height</span><input type="number" name="height" min="64" max="3840" step="2" value="${prefs.height}"></label>
          <label class="field"><span>FPS</span><input type="number" name="fps" min="1" max="60" value="${prefs.fps}"></label>
        </div>
        <div class="settings-section">
          <div class="settings-group-title">Appearance</div>
          <label class="field"><span>Theme</span><select name="theme">${themeOptions}</select></label>
          <label class="toggle"><input type="checkbox" name="lineNumbers" ${prefs.lineNumbers ? 'checked' : ''}><span>Line numbers</span></label>
          <label class="toggle"><input type="checkbox" name="wrap" ${prefs.wrap ? 'checked' : ''}><span>Word wrap</span></label>
          <label class="toggle"><input type="checkbox" name="syntax" ${prefs.syntax ? 'checked' : ''}><span>Syntax colours</span></label>
          <label class="toggle"><input type="checkbox" name="timeline" ${prefs.timeline ? 'checked' : ''}><span>Timeline strip</span></label>
          <label class="toggle"><input type="checkbox" name="statusBar" ${prefs.statusBar ? 'checked' : ''}><span>Status bar</span></label>
          <label class="toggle"><input type="checkbox" name="animations" ${prefs.animations ? 'checked' : ''}><span>Animations</span></label>
          <label class="toggle"><input type="checkbox" name="sounds" ${prefs.sounds ? 'checked' : ''}><span>Sounds</span></label>
        </div>
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        <button class="btn btn-secondary" data-cancel="1">Cancel</button>
        <button class="btn btn-primary" data-save="1">Save</button>
      </div>
    </div>
  `;

  const close = () => overlay.remove();
  overlay.querySelector('.modal-close').addEventListener('click', close);
  overlay.querySelector('[data-cancel]').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelector('[data-save]').addEventListener('click', () => {
    const sel = (s) => overlay.querySelector(`[name="${s}"]`);
    const next = {
      ...prefs,
      width: Math.round(Number(sel('width').value) || prefs.width),
      height: Math.round(Number(sel('height').value) || prefs.height),
      fps: Math.round(Number(sel('fps').value) || prefs.fps),
      theme: sel('theme').value,
      lineNumbers: sel('lineNumbers').checked,
      wrap: sel('wrap').checked,
      syntax: sel('syntax').checked,
      timeline: sel('timeline').checked,
      statusBar: sel('statusBar').checked,
      animations: sel('animations').checked,
      sounds: sel('sounds').checked,
    };
    close();
    onSave(next);
  });

  document.body.appendChild(overlay);
  return overlay;
}
