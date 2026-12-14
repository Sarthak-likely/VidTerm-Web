import { askAgent, extractFilmBlocks, AgentNotConfiguredError } from '../../lib/ai/agentClient.js';
import { parseFilm } from '../../lib/film/filmParser.js';
import { validateSpec } from '../../lib/film/validation.js';

const QUICK_PROMPTS = {
  intro: 'Create a short intro storyboard (2–3 scenes) for a creator channel. Return a complete .film file.',
  improve: 'Review my storyboard and return an improved, complete .film file with concrete changes.',
  fix: 'My storyboard has problems. Return a corrected, complete .film file that fixes all errors.',
  explain: 'Explain my current storyboard scene by scene and suggest a couple of ways to make it stronger.',
};

export class AgentPanel {
  /**
   * @param {object} opts
   * @param {() => string} opts.getStoryboard
   * @param {(film: string) => void} opts.onApply
   * @param {() => object|null} [opts.getProvider]  returns provider override or null
   * @param {() => string} [opts.getInstructions]
   */
  constructor({ getStoryboard, onApply, getProvider = () => null, getInstructions = () => '' }) {
    this.getStoryboard = getStoryboard;
    this.onApply = onApply;
    this.getProvider = getProvider;
    this.getInstructions = getInstructions;
    this.messages = [];
    this.proposal = null;
    this.busy = false;
    this.el = null;
  }

  toggle() {
    if (!this.el) this.#build();
    this.el.classList.toggle('open');
    if (this.el.classList.contains('open')) this.#focusInput();
  }

  reset() {
    this.messages = [];
    this.proposal = null;
    if (this.msgsEl) { this.msgsEl.innerHTML = ''; this.#welcome(); }
    this.#renderProposal();
  }

  #build() {
    this.el = document.createElement('div');
    this.el.className = 'agent-panel';
    this.el.innerHTML = `
      <div class="agent-head">
        <span class="agent-title">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3l1.9 5.6L20 12l-6.1 3.4L12 21l-1.9-5.6L4 12l6.1-3.4z"/></svg>
          AI Agent
        </span>
        <button class="agent-close" aria-label="Close">✕</button>
      </div>
      <div class="agent-quick">
        <button data-q="intro">Make an intro</button>
        <button data-q="improve">Improve</button>
        <button data-q="fix">Fix errors</button>
        <button data-q="explain">Explain</button>
      </div>
      <div class="agent-msgs" id="agentMsgs"></div>
      <div class="agent-proposal hidden" id="agentProposal"></div>
      <form class="agent-input" id="agentForm">
        <input type="text" id="agentInput" placeholder="Ask the agent…" autocomplete="off" />
        <button type="submit" class="btn btn-primary btn-sm">Send</button>
      </form>
    `;
    document.body.appendChild(this.el);

    this.msgsEl = this.el.querySelector('#agentMsgs');
    this.proposalEl = this.el.querySelector('#agentProposal');
    this.inputEl = this.el.querySelector('#agentInput');
    this.formEl = this.el.querySelector('#agentForm');

    this.el.querySelector('.agent-close').addEventListener('click', () => this.el.classList.remove('open'));
    this.el.querySelectorAll('.agent-quick button').forEach((b) => {
      b.addEventListener('click', () => this.#send(QUICK_PROMPTS[b.dataset.q]));
    });
    this.formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.inputEl.value.trim();
      if (!text || this.busy) return;
      this.inputEl.value = '';
      this.#send(text);
    });
    this.el.addEventListener('click', (e) => {
      if (e.target.closest('[data-apply]')) {
        if (this.proposal && !this.proposal.errors.length) this.onApply(this.proposal.film);
      }
    });

    this.#welcome();
  }

  #welcome() {
    this.#addMessage('assistant', 'Hi! I can help you write and polish storyboards. Try "Make an intro", "Fix errors", or just describe the video you want.');
  }

  #focusInput() {
    setTimeout(() => this.inputEl && this.inputEl.focus(), 60);
  }

  #addMessage(role, content) {
    this.messages.push({ role, content });
    const div = document.createElement('div');
    div.className = `msg ${role}`;
    div.textContent = content;
    this.msgsEl.appendChild(div);
    this.msgsEl.scrollTop = this.msgsEl.scrollHeight;
  }

  async #send(text) {
    if (this.busy) return;
    this.#addMessage('user', text);
    this.busy = true;
    this.formEl.querySelector('button').disabled = true;
    try {
      const storyboard = this.getStoryboard();
      const instructions = this.getInstructions().trim();
      const messages = this.messages.map((m) => ({ ...m }));
      if (instructions) {
        const first = messages.find((m) => m.role === 'user');
        if (first) first.content = `[Instructions]\n${instructions}\n\n${first.content}`;
      }
      const provider = this.getProvider();
      const { reply } = await askAgent({ messages, storyboard, provider });
      this.#addMessage('assistant', reply);
      this.#handleProposal(reply);
    } catch (err) {
      if (err instanceof AgentNotConfiguredError) {
        this.#addMessage('assistant', 'The AI agent isn\'t configured yet. The app owner needs to set a model API key: `supabase secrets set AI_API_KEY=sk-...`, then deploy `supabase functions deploy agent`.');
      } else {
        this.#addMessage('assistant', `Sorry, something went wrong: ${err.message}`);
      }
      this.#renderProposal();
    } finally {
      this.busy = false;
      this.formEl.querySelector('button').disabled = false;
      this.#focusInput();
    }
  }

  #handleProposal(reply) {
    const blocks = extractFilmBlocks(reply);
    if (!blocks.length) {
      this.proposal = null;
      this.#renderProposal();
      return;
    }
    const film = blocks[0];
    let errors = [];
    try {
      const spec = parseFilm(film, 'proposal.film');
      const { errors: e } = validateSpec(spec);
      errors = e.map((x) => x.message);
    } catch (err) {
      errors = [err.message];
    }
    this.proposal = { film, errors };
    this.#renderProposal();
  }

  #renderProposal() {
    if (!this.proposal) {
      this.proposalEl.classList.add('hidden');
      this.proposalEl.innerHTML = '';
      return;
    }
    const { film, errors } = this.proposal;
    const lines = film.split('\n');
    const preview = lines.length > 14 ? lines.slice(0, 14).join('\n') + '\n…' : film;
    this.proposalEl.innerHTML = `
      <div class="proposal-head">
        <span class="proposal-title">Proposed storyboard</span>
        <span class="proposal-status ${errors.length ? 'err' : 'ok'}">${errors.length ? `${errors.length} error${errors.length === 1 ? '' : 's'}` : '✓ valid'}</span>
      </div>
      <pre class="proposal-code">${escapeHtml(preview)}</pre>
      ${errors.length ? `<div class="proposal-errors">${errors.slice(0, 4).map((e) => `<div>${escapeHtml(e)}</div>`).join('')}</div>` : ''}
      <button class="btn btn-primary btn-sm" data-apply ${errors.length ? 'disabled' : ''}>Apply to editor</button>
    `;
    this.proposalEl.classList.remove('hidden');
    this.proposalEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
