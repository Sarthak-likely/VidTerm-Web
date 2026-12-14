import { Renderer } from '../../render/renderer.js';

/**
 * Modal preview + render panel. Shows a live canvas preview of a plan and can
 * encode the whole storyboard to a WebM video via the canvas renderer.
 */
export class PreviewModal {
  constructor() {
    this.el = null;
    this.renderer = null;
    this.plan = null;
    this.signal = null;
  }

  show(plan) {
    if (!plan || !plan.scenes || !plan.scenes.length) return;
    this.plan = plan;
    if (!this.el) this.#build();
    this.renderer = new Renderer(this.el.querySelector('canvas'), plan);
    this.renderer.prepare().then(() => {
      const total = this.renderer.totalFrames / this.renderer.fps;
      const slider = this.el.querySelector('#pvSlider');
      slider.max = String(total);
      slider.step = '0.1';
      slider.value = String(Math.min(1, total / 2));
      this.el.querySelector('#pvTotal').textContent = formatTime(total);
      this.#draw(slider.value);
    });
    this.el.classList.add('open');
    this.el.querySelector('#pvOutput').classList.remove('visible');
    this.el.querySelector('#pvControls').classList.remove('hidden');
  }

  hide() {
    if (this.signal) this.signal.aborted = true;
    if (this.el) this.el.classList.remove('open');
  }

  #build() {
    this.el = document.createElement('div');
    this.el.className = 'preview-overlay';
    this.el.innerHTML = `
      <div class="preview-card">
        <div class="preview-head">
          <span class="preview-title">Preview / render</span>
          <button class="preview-close" id="pvClose" aria-label="Close">✕</button>
        </div>
        <div class="preview-body">
          <div class="preview-stage">
            <canvas id="pvCanvas"></canvas>
          </div>
          <div class="preview-controls" id="pvControls">
            <div class="pv-timeline">
              <input type="range" id="pvSlider" min="0" max="10" step="0.1" value="0" />
              <span class="pv-time" id="pvTime">0:00</span>
              <span class="pv-time" id="pvTotal">0:00</span>
            </div>
            <div class="pv-actions">
              <button class="btn btn-primary" id="pvRender">Render to video</button>
            </div>
            <div class="pv-progress hidden" id="pvProgress">
              <div class="progress-track"><div class="progress-fill" id="pvFill"></div></div>
              <span class="progress-pct" id="pvPct">0%</span>
            </div>
          </div>
          <div class="preview-output" id="pvOutput">
            <video id="pvVideo" controls playsinline></video>
            <a class="btn btn-secondary" id="pvDownload" download="vidterm.webm">Download video</a>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(this.el);

    this.el.querySelector('#pvClose').addEventListener('click', () => this.hide());
    this.el.querySelector('#pvSlider').addEventListener('input', (e) => this.#draw(e.target.value));
    this.el.querySelector('#pvRender').addEventListener('click', () => this.#render());
  }

  #draw(t) {
    const renderer = this.renderer;
    if (!renderer) return;
    renderer.drawFrame(Number(t));
    const sec = Math.max(0, Number(t));
    this.el.querySelector('#pvTime').textContent = formatTime(sec);
  }

  async #render() {
    const btn = this.el.querySelector('#pvRender');
    const prog = this.el.querySelector('#pvProgress');
    const fill = this.el.querySelector('#pvFill');
    const pct = this.el.querySelector('#pvPct');
    btn.disabled = true;
    prog.classList.remove('hidden');
    this.el.querySelector('#pvOutput').classList.remove('visible');
    const signal = { aborted: false };
    this.signal = signal;
    try {
      const { blob, url } = await this.renderer.renderVideo({
        signal,
        onProgress: (p) => {
          fill.style.width = `${Math.round(p * 100)}%`;
          pct.textContent = `${Math.round(p * 100)}%`;
        },
      });
      const video = this.el.querySelector('#pvVideo');
      video.src = url;
      const dl = this.el.querySelector('#pvDownload');
      dl.href = url;
      this.el.querySelector('#pvOutput').classList.add('visible');
    } catch (err) {
      console.error(err);
      pct.textContent = 'render failed';
    } finally {
      btn.disabled = false;
      this.signal = null;
    }
  }
}

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}
