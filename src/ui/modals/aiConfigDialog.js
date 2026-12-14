import { loadAiConfig, saveAiConfig, newProvider } from '../../lib/ai/aiConfig.js';
import { askAgent } from '../../lib/ai/agentClient.js';

/**
 * AI → Providers & API keys… dialog. Edit providers, keys, models and the
 * active provider/model. Stored in localStorage (not opencode.json).
 * @param {object} opts
 * @param {(cfg: object) => void} opts.onConfig
 */
export function openAiConfigDialog({ onConfig }) {
  const cfg = loadAiConfig();
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const root = document.createElement('div');
  root.className = 'modal-card ai-modal';
  overlay.appendChild(root);

  function persist() {
    saveAiConfig(cfg);
    onConfig?.(loadAiConfig());
  }

  function render() {
    const providerRows = cfg.providers.map((p) => `
      <div class="ai-provider ${cfg.selectedProvider === p.id ? 'active' : ''}" data-pid="${p.id}">
        <div class="ai-provider-head">
          <span class="ai-provider-name">${escapeHtml(p.name)}</span>
          <span class="ai-provider-url">${escapeHtml(p.baseUrl)}</span>
        </div>
        <div class="ai-provider-meta">
          <span>key: ${p.apiKey ? '••••' + p.apiKey.slice(-4) : 'none'}</span>
          <span>models: ${(p.models || []).length || 'none detected'}</span>
        </div>
        <div class="ai-provider-actions">
          <button class="btn btn-ghost btn-sm" data-act="use">Use</button>
          <button class="btn btn-ghost btn-sm" data-act="edit">Edit</button>
          <button class="btn btn-ghost btn-sm" data-act="detect">Detect models</button>
          <button class="btn btn-ghost btn-sm" data-act="test">Test</button>
          <button class="btn btn-ghost btn-sm danger" data-act="remove">Remove</button>
        </div>
        <div class="ai-provider-status" data-status=""></div>
      </div>`).join('');

    root.innerHTML = `
      <div class="modal-head">
        <span class="modal-title">AI — Providers & API keys</span>
        <button class="modal-close" aria-label="Close">✕</button>
      </div>
      <div class="ai-body">
        ${cfg.providers.length ? `<div class="ai-providers">${providerRows}</div>` : '<p class="ai-empty">No providers yet — add a provider below.</p>'}
        <div class="ai-add">
          <button class="btn btn-secondary" data-act="add">Add custom provider…</button>
        </div>
        <div class="ai-current">
          <div class="settings-group-title">Active model</div>
          <label class="field"><span>Provider</span>
            <select data-sel="provider">
              <option value="">(use server default)</option>
              ${cfg.providers.map((p) => `<option value="${p.id}" ${cfg.selectedProvider === p.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}
            </select>
          </label>
          <label class="field"><span>Model</span>
            <input type="text" data-sel="model" placeholder="e.g. gpt-4o-mini" value="${escapeHtml(cfg.model || '')}">
          </label>
          <label class="field"><span>Instructions (optional)</span>
            <textarea data-sel="instructions" rows="2" placeholder="Notes that always accompany your requests…">${escapeHtml(cfg.instructions || '')}</textarea>
          </label>
        </div>
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        <button class="btn btn-secondary" data-cancel="1">Close</button>
        <button class="btn btn-primary" data-save="1">Save</button>
      </div>
    `;

    root.querySelector('.modal-close').addEventListener('click', close);
    root.querySelector('[data-cancel]').addEventListener('click', close);
    root.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    root.querySelector('[data-save]').addEventListener('click', () => {
      cfg.selectedProvider = root.querySelector('[data-sel="provider"]').value || null;
      cfg.model = root.querySelector('[data-sel="model"]').value.trim() || null;
      cfg.instructions = root.querySelector('[data-sel="instructions"]').value;
      persist();
      close();
    });

    root.querySelector('[data-act="add"]').addEventListener('click', () => {
      const p = newProvider();
      p.name = 'Provider ' + (cfg.providers.length + 1);
      cfg.providers.push(p);
      cfg.selectedProvider = p.id;
      editProvider(p, () => { persist(); render(); });
    });

    root.querySelectorAll('[data-act]').forEach((btn) => {
      if (btn.dataset.act === 'add') return;
      btn.addEventListener('click', () => {
        const card = btn.closest('.ai-provider');
        const p = cfg.providers.find((x) => x.id === card.dataset.pid);
        if (!p) return;
        const act = btn.dataset.act;
        if (act === 'use') { cfg.selectedProvider = p.id; persist(); render(); }
        else if (act === 'edit') editProvider(p, () => { persist(); render(); });
        else if (act === 'remove') { cfg.providers = cfg.providers.filter((x) => x.id !== p.id); if (cfg.selectedProvider === p.id) cfg.selectedProvider = null; persist(); render(); }
        else if (act === 'detect') detectModels(p, card, () => { persist(); render(); });
        else if (act === 'test') testProvider(p, card);
      });
    });
  }

  function editProvider(p, done) {
    const sub = document.createElement('div');
    sub.className = 'modal-card ai-edit';
    sub.innerHTML = `
      <div class="modal-head"><span class="modal-title">Edit provider</span><button class="modal-close">✕</button></div>
      <div class="ai-edit-body">
        <label class="field"><span>Name</span><input data-f="name" value="${escapeHtml(p.name)}"></label>
        <label class="field"><span>Base URL (OpenAI-compatible)</span><input data-f="baseUrl" value="${escapeHtml(p.baseUrl)}"></label>
        <label class="field"><span>API key</span><input type="password" data-f="apiKey" placeholder="${p.apiKey ? '•••• saved — leave blank to keep' : 'sk-…'}" value=""></label>
        <label class="field"><span>Models (comma-separated, optional)</span><input data-f="models" value="${escapeHtml((p.models || []).join(', '))}"></label>
      </div>
      <div class="modal-foot"><span style="flex:1"></span><button class="btn btn-primary" data-save="1">Save provider</button></div>
    `;
    document.body.appendChild(sub);
    sub.querySelector('.modal-close').addEventListener('click', () => sub.remove());
    sub.querySelector('[data-save]').addEventListener('click', () => {
      p.name = sub.querySelector('[data-f="name"]').value.trim() || p.name;
      p.baseUrl = sub.querySelector('[data-f="baseUrl"]').value.trim() || p.baseUrl;
      const k = sub.querySelector('[data-f="apiKey"]').value.trim();
      if (k) p.apiKey = k;
      const ml = sub.querySelector('[data-f="models"]').value.split(',').map((s) => s.trim()).filter(Boolean);
      if (ml.length) p.models = ml;
      sub.remove();
      done();
    });
  }

  async function detectModels(p, card, done) {
    const statusEl = card.querySelector('[data-status]');
    statusEl.textContent = 'Detecting from ' + p.baseUrl + '/models …';
    try {
      const res = await fetch(p.baseUrl.replace(/\/+$/, '') + '/models', {
        headers: p.apiKey ? { Authorization: 'Bearer ' + p.apiKey } : {},
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const models = (data.data || []).map((m) => m.id).filter(Boolean);
      p.models = models;
      statusEl.textContent = `Found ${models.length} models.`;
      done();
    } catch (e) {
      statusEl.textContent = 'Detection blocked by CORS in the browser (try adding models manually). ' + (e.message || '');
    }
  }

  async function testProvider(p, card) {
    const statusEl = card.querySelector('[data-status]');
    if (!p.apiKey) { statusEl.textContent = 'Set an API key first.'; return; }
    statusEl.textContent = 'Testing connection…';
    try {
      await askAgent({
        messages: [{ role: 'user', content: 'Reply with exactly: OK' }],
        storyboard: '',
        provider: { baseUrl: p.baseUrl, apiKey: p.apiKey, model: (p.models || [])[0] || '' },
      });
      statusEl.textContent = '✓ connection OK';
    } catch (e) {
      statusEl.textContent = '✗ ' + e.message;
    }
  }

  function close() { overlay.remove(); }
  render();
  document.body.appendChild(overlay);
  return overlay;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
