/**
 * In-browser renderer: draws each frame of a validated storyboard plan onto a
 * <canvas>, then encodes the sequence to a WebM video via MediaRecorder.
 *
 * This is the browser-native counterpart to Vidterminal's FFmpeg pipeline. It
 * implements the core scene model (solid/gradient/image/video backgrounds, text,
 * overlays, a subset of effects, and cut/fade/dissolve transitions) with the
 * same normalized plan produced by validation.js.
 */

const EFFECT_FILTERS = {
  grayscale: () => 'grayscale(1)',
  sepia: () => 'sepia(1)',
  negative: () => 'invert(1)',
  'flip-h': () => '',
  'flip-v': () => '',
  blur: (p) => `blur(${p.sigma ?? 3}px)`,
  brighten: (p) => `brightness(${1 + (p.amount ?? 0.08)})`,
  darken: (p) => `brightness(${1 - (p.amount ?? 0.08)})`,
  'pixelate': () => '',
};

export class Renderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} plan  normalized output of validateSpec()
   */
  constructor(canvas, plan) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.plan = plan;
    this.fps = plan.fps;
    this.width = plan.width;
    this.height = plan.height;
    // Scene start times (in frames) based on duration - outgoing overlap.
    this.starts = [0];
    for (let i = 0; i < plan.scenes.length - 1; i++) {
      const s = plan.scenes[i];
      const d = s.duration || 3 * this.fps;
      this.starts.push(this.starts[i] + d - s.overlap);
    }
    this.totalFrames = this.starts[plan.scenes.length - 1] + (plan.scenes[plan.scenes.length - 1].duration || 3 * this.fps);
    this.assets = new Map(); // key -> {url, kind, element}
    this.prepared = false;
  }

  async prepare() {
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    for (const scene of this.plan.scenes) {
      await this.#loadBg(scene.bg);
      for (const ov of scene.overlays) await this.#loadMedia(ov.path, ov.url, ov.kind);
      for (const snd of scene.sounds) await this.#loadMedia(snd.path, snd.url, 'audio');
    }
    this.prepared = true;
  }

  async #loadBg(bg) {
    if (!bg) return;
    if (bg[0] === 'image') await this.#loadMedia(bg[1], bg[2], 'image');
    else if (bg[0] === 'video') await this.#loadMedia(bg[1], bg[2], 'video', bg[3]);
  }

  #loadMedia(path, url, kind, trim) {
    if (!url) return Promise.resolve();
    const existing = this.assets.get(path);
    if (existing) return existing.ready;
    let el;
    if (kind === 'video') {
      el = document.createElement('video');
      el.muted = true;
      el.playsInline = true;
      el.crossOrigin = 'anonymous';
      el.src = url;
      if (trim) el.currentTime = trim[0];
      const ready = new Promise((resolve) => {
        const done = () => {
          if (kind === 'video') {
            try { el.currentTime = trim ? trim[0] : 0; } catch { /* ignore */ }
          }
          resolve();
        };
        if (el.readyState >= 2) done();
        else {
          el.addEventListener('loadeddata', done, { once: true });
          el.addEventListener('error', done, { once: true });
        }
      });
      this.assets.set(path, { url, kind, element: el, ready });
      return ready;
    }
    el = new Image();
    el.crossOrigin = 'anonymous';
    el.src = url;
    const ready = new Promise((resolve) => {
      const done = () => resolve();
      if (el.complete) done();
      else {
        el.addEventListener('load', done, { once: true });
        el.addEventListener('error', done, { once: true });
      }
    });
    this.assets.set(path, { url, kind, element: el, ready });
    return ready;
  }

  /** Draw the frame for global time t (seconds). */
  drawFrame(t) {
    const ctx = this.ctx;
    const frame = Math.floor(t * this.fps + 1e-6);
    const scenes = this.plan.scenes;

    // Find the active scene (the latest whose span contains this frame).
    let active = scenes.length - 1;
    for (let i = 0; i < scenes.length; i++) {
      const start = this.starts[i];
      const dur = scenes[i].duration || 3 * this.fps;
      if (frame >= start && frame < start + dur) active = i;
    }
    const s = this.starts[active];
    const dur = scenes[active].duration || 3 * this.fps;
    const localFrame = frame - s;
    const localT = localFrame / this.fps;

    // Incoming transition from the previous scene.
    const incomingOvlap = active > 0 ? scenes[active - 1].overlap : 0;
    let transition = null;
    let progress = 0;
    if (active > 0 && incomingOvlap > 0 && localFrame < incomingOvlap) {
      const prev = this.plan.scenes[active - 1];
      transition = { prev, type: prev.transition || 'fade' };
      progress = incomingOvlap > 0 ? Math.min(1, localFrame / incomingOvlap) : 1;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    const { filter, drawAlpha } = this.#sceneEffects(scenes[active], localT, localFrame, dur);
    ctx.save();
    ctx.globalAlpha = drawAlpha;
    if (filter) ctx.filter = filter;
    this.#drawScene(scenes[active], localT, localFrame, ctx);
    ctx.restore();

    // Blend the outgoing (previous) scene over the new one during transitions.
    if (transition) {
      const prevPrev = frames(transition.prev.duration || 3 * this.fps);
      const prevT = (localFrame + prevPrev - incomingOvlap) / this.fps;
      ctx.save();
      const a = transition.type === 'fade' || transition.type === 'dissolve' ? 1 - progress : 0.5;
      ctx.globalAlpha = Math.max(0, a);
      ctx.filter = 'none';
      this.#drawScene(transition.prev, Math.max(0, prevT), localFrame - incomingOvlap + prevPrev, ctx);
      // Fade through black/white where requested.
      if (transition.type === 'fadeblack' || transition.type === 'fadewhite') {
        ctx.globalAlpha = 1;
        const col = transition.type === 'fadeblack' ? '#000' : '#fff';
        ctx.fillStyle = col;
        ctx.fillRect(0, 0, this.width, this.height);
        ctx.globalAlpha = (1 - progress) * 0.85;
        ctx.drawImage(this.canvas, 0, 0);
      }
      ctx.restore();
    }

    // Soft captions (burn-in) at the bottom.
    this.#drawCaptions(ctx, this.plan, active, localT);
  }

  #sceneEffects(scene, localT, localFrame, durFrames) {
    let filter = '';
    let drawAlpha = 1;
    for (const ef of scene.effects) {
      const fn = EFFECT_FILTERS[ef.name];
      if (ef.name === 'fade-in') {
        const d = (ef.params.duration ?? 0.5) * this.fps;
        drawAlpha *= Math.min(1, localFrame / Math.max(1, d));
      } else if (ef.name === 'fade-out') {
        const d = (ef.params.duration ?? 0.5) * this.fps;
        drawAlpha *= Math.min(1, Math.max(0, (durFrames - localFrame) / Math.max(1, d)));
      } else if (fn) {
        filter += (filter ? ' ' : '') + fn(ef.params);
      }
    }
    return { filter, drawAlpha };
  }

  #drawScene(scene, localT, localFrame, ctx) {
    this.#drawBackground(ctx, scene.bg, localT);
    for (const ov of scene.overlays) this.#drawOverlay(ctx, ov, localFrame);
    for (const text of scene.texts) this.#drawText(ctx, text, localFrame);
  }

  #drawBackground(ctx, bg, localT) {
    const { width: W, height: H } = this;
    if (!bg) {
      ctx.fillStyle = '#101827';
      ctx.fillRect(0, 0, W, H);
      return;
    }
    if (bg[0] === 'solid') {
      ctx.fillStyle = bg[1];
      ctx.fillRect(0, 0, W, H);
    } else if (bg[0] === 'gradient') {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, bg[1]);
      g.addColorStop(1, bg[2]);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    } else if (bg[0] === 'image') {
      this.#blitAsset(ctx, bg[1], bg[2], 'contain');
    } else if (bg[0] === 'video') {
      const asset = this.assets.get(bg[1]);
      const el = asset ? asset.element : null;
      if (el && el.readyState >= 2) {
        const [trimIn] = bg[3];
        try {
          const want = trimIn + localT * bg[4];
          if (Math.abs(el.currentTime - want) > 0.08) el.currentTime = want;
        } catch { /* seeking not supported */ }
        this.#blitEl(ctx, el, 'contain');
      } else {
        ctx.fillStyle = '#101827';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(139,123,255,0.5)';
        ctx.font = `${Math.round(H * 0.04)}px JetBrains Mono, monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(`media missing: ${bg[1]}`, W / 2, H / 2);
      }
    }
  }

  #blitAsset(ctx, path, url, mode) {
    if (!url) { this.#placeholder(ctx, path); return; }
    const asset = this.assets.get(path);
    const el = asset ? asset.element : null;
    if (!el || (el.complete !== undefined && !el.complete)) { this.#placeholder(ctx, path); return; }
    this.#blitEl(ctx, el, mode);
  }

  #blitEl(ctx, el, mode) {
    const { width: W, height: H } = this;
    const iw = el.videoWidth || el.naturalWidth || W;
    const ih = el.videoHeight || el.naturalHeight || H;
    const src = iw / ih;
    const dst = W / H;
    let dw, dh, dx, dy;
    if (mode === 'cover') {
      if (src > dst) { dh = H; dw = H * src; } else { dw = W; dh = W / src; }
      dx = (W - dw) / 2; dy = (H - dh) / 2;
    } else {
      if (src < dst) { dh = H; dw = H * src; } else { dw = W; dh = W / src; }
      dx = (W - dw) / 2; dy = (H - dh) / 2;
    }
    ctx.drawImage(el, dx, dy, dw, dh);
  }

  #placeholder(ctx, path) {
    const { width: W, height: H } = this;
    ctx.fillStyle = '#1a2236';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#2a3450';
    ctx.strokeRect(0, 0, W, H);
    ctx.fillStyle = '#8a97b8';
    ctx.font = `${Math.round(H * 0.035)}px JetBrains Mono, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(path || 'missing media', W / 2, H / 2);
  }

  #drawOverlay(ctx, ov, localFrame) {
    const { width: W, height: H } = this;
    const [start, end] = ov.window;
    if (end !== null && (localFrame / this.fps) > end) return;
    const w = ov.width * W;
    // aspect from the asset (fallback 16:9)
    const asset = this.assets.get(ov.path);
    let ar = 16 / 9;
    if (asset && asset.element) {
      const el = asset.element;
      const iw = el.videoWidth || el.naturalWidth;
      const ih = el.videoHeight || el.naturalHeight;
      if (iw && ih) ar = iw / ih;
    }
    const h = w / ar;
    let x = ov.x * W - w / 2;
    let y = ov.y * H - h / 2;
    // animation
    if (ov.x_to !== undefined || ov.y_to !== undefined) {
      const span = (end - start) || 1;
      const p = Math.min(1, Math.max(0, (localFrame / this.fps - start) / span));
      const x0 = ov.x * W - w / 2;
      const x1 = ov.x_to * W - w / 2;
      const y0 = ov.y * H - h / 2;
      const y1 = ov.y_to * H - h / 2;
      x = x0 + (x1 - x0) * p;
      y = y0 + (y1 - y0) * p;
    }
    if (ov.kind === 'video' && asset && asset.element) {
      try {
        const want = (ov.trimIn ?? 0) + localFrame / this.fps;
        if (Math.abs(asset.element.currentTime - want) > 0.08) asset.element.currentTime = want;
      } catch { /* ignore */ }
    }
    this.#drawOverlayRect(ctx, ov, x, y, w, h);
  }

  #drawOverlayRect(ctx, ov, x, y, w, h) {
    const asset = this.assets.get(ov.path);
    const el = asset ? asset.element : null;
    if (!el) return;
    ctx.save();
    ctx.globalAlpha = ov.opacity;
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const iw = el.videoWidth || el.naturalWidth || w;
    const ih = el.videoHeight || el.naturalHeight || h;
    const src = iw / ih;
    const dst = w / h;
    let dw, dh, dx, dy;
    if (src > dst) { dh = h; dw = h * src; } else { dw = w; dh = w / src; }
    dx = x + (w - dw) / 2; dy = y + (h - dh) / 2;
    ctx.drawImage(el, dx, dy, dw, dh);
    ctx.restore();
  }

  #drawText(ctx, text, localFrame) {
    const { width: W, height: H } = this;
    const [start, end] = text.window;
    const t = localFrame / this.fps;
    if (end !== null && t > end) return;
    const size = (text.size * W) / this.plan.width;
    ctx.save();
    ctx.font = `${text.bold ? '700' : '400'} ${size}px Inter, system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    const x = text.x !== null ? text.x * W : W / 2;
    const y = text.y !== null ? text.y * H : H / 2;
    ctx.textAlign = text.x !== null ? 'center' : 'center';
    const metrics = ctx.measureText(text.text);
    const padX = size * 0.5;
    const padY = size * 0.35;
    if (text.box) {
      ctx.fillStyle = text.box;
      ctx.save();
      ctx.globalAlpha = 0.55;
      const bw = metrics.width + padX * 2;
      const bh = size + padY * 2;
      const bx = x - bw / 2;
      const by = y - bh / 2;
      this.#roundRect(ctx, bx, by, bw, bh, size * 0.3);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = text.color;
    ctx.fillText(text.text, x, y);
    ctx.restore();
  }

  #roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  #drawCaptions(ctx, plan, activeIndex, localT) {
    const cap = plan.captions;
    if (!cap || cap.mode === 'off') return;
    const scene = plan.scenes[activeIndex];
    const active = scene.captions.find(([s, e]) => localT >= s && localT <= e);
    if (!active) return;
    const { width: W, height: H } = this;
    const size = (cap.size * W) / plan.width * 1.2;
    ctx.save();
    ctx.font = `${size}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const y = H - cap.margin;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const m = ctx.measureText(active[2]);
    this.#roundRect(ctx, W / 2 - m.width / 2 - size, y - size - size * 0.2, m.width + size * 2, size + size * 0.4, size * 0.3);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(active[2], W / 2, y);
    ctx.restore();
  }

  /**
   * Render the whole storyboard to a video blob.
   * @returns {Promise<{blob: Blob, url: string}>}
   */
  async renderVideo({ onProgress = () => {}, signal } = {}) {
    if (!this.prepared) await this.prepare();
    const stream = this.canvas.captureStream(this.fps);
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
    const chunks = [];
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const done = new Promise((resolve) => { recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' })); });

    recorder.start(200);
    const totalSeconds = this.totalFrames / this.fps;
    const step = 1 / this.fps;
    for (let t = 0; t <= totalSeconds + step; t += step) {
      if (signal && signal.aborted) break;
      this.drawFrame(Math.min(t, totalSeconds));
      onProgress(Math.min(1, t / totalSeconds));
      await new Promise((r) => setTimeout(r, 0));
    }
    recorder.stop();
    const blob = await done;
    return { blob, url: URL.createObjectURL(blob) };
  }
}
