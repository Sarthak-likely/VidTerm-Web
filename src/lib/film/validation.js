/**
 * Port of the validation logic in dependencies/vidterminal/vidterminal.py
 * (validate(), check_overlap, check_layer_times, color, ...).
 *
 * Unlike the Python version which throws on the first error, this collects all
 * structural errors so the UI can show every problem at once. It returns a
 * normalized plan (the same shape the Python renderer uses) plus error lists.
 *
 * File-existence checks are relaxed in the browser: media references that are
 * not present in the caller-provided asset map are reported as warnings rather
 * than errors, so a pure text/gradient storyboard still renders.
 */

export const TRANSITIONS = {
  cut: null,
  fade: 'fade',
  dissolve: 'dissolve',
  'fade-black': 'fadeblack',
  'fade-white': 'fadewhite',
  radial: 'radial',
  'zoom-in': 'zoomin',
  pixelize: 'pixelize',
  'horizontal-blur': 'hblur',
  diagonal: 'diagtl',
  'wipe-left': 'wipeleft', 'wipe-right': 'wiperight', 'wipe-up': 'wipeup', 'wipe-down': 'wipedown',
  'slide-left': 'slideleft', 'slide-right': 'slideright', 'slide-up': 'slideup', 'slide-down': 'slidedown',
  circleopen: 'circleopen', circleclose: 'circleclose', smoothleft: 'smoothleft', smoothright: 'smoothright',
};

const EXPORT_SIZES = { '720p': [1280, 720], '1080p': [1920, 1080], '1440p': [2560, 1440], '2160p': [3840, 2160] };
const EXPORT_MODES = ['auto', 'native', ...Object.keys(EXPORT_SIZES)];

function frames(secondsValue, fps) {
  return Math.max(1, Math.floor(secondsValue * fps + 0.5));
}

/**
 * Expand/normalize a hex color to '#rrggbb', or throw.
 */
export function parseColor(value) {
  if (typeof value !== 'string') throw new Error('expected a hex color such as #223344');
  const m = /^(?:#|0x)?([a-fA-F0-9]{3}|[a-fA-F0-9]{6})$/.exec(value.trim());
  if (!m) throw new Error('expected a hex color such as #223344');
  let digits = m[1];
  if (digits.length === 3) digits = [...digits].map((c) => c + c).join('');
  return '#' + digits.toLowerCase();
}

function asColor(value, where, c) {
  try {
    return parseColor(value);
  } catch (e) {
    c.error(`${where}: ${e.message}`);
    return '#101827';
  }
}

function num(value, where, lo, hi, c, integerOnly = false) {
  const ok = integerOnly ? typeof value === 'number' && Number.isInteger(value) : typeof value === 'number';
  if (!ok || !(value >= lo && value <= hi)) {
    c.error(`${where}: expected ${integerOnly ? 'an integer' : 'a number'} between ${lo} and ${hi}`);
    return lo;
  }
  return value;
}

function choice(value, where, options, c) {
  if (typeof value !== 'string' || !options.includes(value)) {
    c.error(`${where}: expected one of ${options.join(', ')}`);
    return options[0];
  }
  return value;
}

export function validateSpec(spec, { assets = null, fpsOverride = null } = {}) {
  const errors = [];
  const warnings = [];
  const c = {
    error: (message) => errors.push({ message }),
    warn: (message) => warnings.push({ message }),
  };

  const w = num(spec.width ?? 1280, 'width', 64, 3840, c, true);
  const h = num(spec.height ?? 720, 'height', 64, 3840, c, true);
  if (w % 2 || h % 2) c.error('width/height: H.264 requires even dimensions');
  const mode = choice(spec.export_size ?? 'auto', 'export_size', EXPORT_MODES, c);
  const hd = EXPORT_SIZES['720p'];
  let outputSize;
  if (mode === 'auto' && w <= hd[0] && h <= hd[1]) outputSize = [...hd];
  else if (mode === 'native') outputSize = [w, h];
  else if (EXPORT_SIZES[mode]) outputSize = [...EXPORT_SIZES[mode]];
  else outputSize = [w, h];
  const fps = num(fpsOverride ?? spec.fps ?? 30, 'fps', 1, 60, c, true);
  const lang = typeof spec.lang === 'string' && spec.lang ? spec.lang : 'en';

  const rawScenes = Array.isArray(spec.scenes) ? spec.scenes : [];
  if (!rawScenes.length) c.error('scenes: add at least one scene');
  if (rawScenes.length > 64) c.error('scenes: expected a list of up to 64 items');

  const scenes = [];
  rawScenes.forEach((raw, i) => {
    const p = `scenes[${i}]`;
    if (!raw || typeof raw !== 'object') {
      c.error(`${p}: expected an object`);
      return;
    }
    const scene = {};
    let duration = raw.duration;
    if (duration !== undefined) duration = frames(num(duration, `${p}.duration`, 0.001, 600, c), fps);

    // ---- background ----
    let bgRaw = raw.bg ?? {};
    if (typeof bgRaw === 'string') bgRaw = { color: bgRaw };
    const kind = choice(bgRaw.type ?? 'solid', `${p}.bg.type`, ['solid', 'gradient', 'image', 'video'], c);
    let bg;
    if (kind === 'solid') {
      bg = ['solid', asColor(bgRaw.color ?? '#101827', `${p}.bg.color`, c)];
    } else if (kind === 'gradient') {
      bg = ['gradient',
        asColor(bgRaw.from ?? '#10131f', `${p}.bg.from`, c),
        asColor(bgRaw.to ?? '#2b3a67', `${p}.bg.to`, c)];
    } else {
      const path = typeof bgRaw.path === 'string' ? bgRaw.path : '';
      const asset = assets ? assets[path] : null;
      if (!path) c.error(`${p}.bg.path: expected a file path`);
      else if (assets && !asset) c.warn(`${p}.bg.path: media "${path}" not found in the project — using placeholder`);
      if (kind === 'image') {
        bg = ['image', path, asset ? asset.url : null];
      } else {
        const in_ = num(bgRaw.in ?? 0, `${p}.bg.in`, 0, 86400, c);
        const out_ = num(bgRaw.out ?? in_ + 1, `${p}.bg.out`, 0.001, 86400, c);
        if (out_ !== undefined && out_ <= in_) c.error(`${p}.bg.out: must be after in`);
        const speed = num(bgRaw.speed ?? 1, `${p}.bg.speed`, 0.25, 4, c);
        const audioEnabled = bgRaw.audio ?? false;
        if (typeof audioEnabled !== 'boolean') c.error(`${p}.bg.audio: expected true or false`);
        const gain = num(bgRaw.volume ?? 1, `${p}.bg.volume`, 0, 4, c);
        bg = ['video', path, asset ? asset.url : null, [in_, out_], speed, audioEnabled, gain];
      }
      // A video background with no explicit duration derives its length from the clip.
      if (kind === 'video' && duration === undefined && raw.narration === undefined) {
        if (bg[3][1] !== undefined) duration = frames((bg[3][1] - bg[3][0]) / bg[4], fps);
      }
    }

    // ---- texts ----
    let entries = Array.isArray(raw.texts) ? raw.texts : [];
    // A scene title is treated as *metadata* (used for outline/navigation labels)
    // rather than something that is force-rendered center-screen. It is only
    // drawn when the author explicitly opts in with `show_title=true`; by
    // default untitled/empty scenes avoid an automatic centered title (matching
    // the "untitled scenes avoid automatic centered titles" convention).
    const hasTitle = 'title' in raw && raw.title !== undefined;
    const showTitle = raw.show_title ?? false;
    if (typeof showTitle !== 'boolean') c.error(`${p}.show_title: expected true or false`);
    const titleVisible = hasTitle && showTitle;
    if (titleVisible) entries = [{ text: raw.title }, ...entries];
    const texts = [];
    entries.forEach((title, j) => {
      const t = titleVisible && j === 0 ? `${p}.title` : `${p}.texts[${j - (titleVisible ? 1 : 0)}]`;
      if (!title || typeof title !== 'object') { c.error(`${t}: expected an object`); return; }
      let start = title.start ?? 0;
      let end = title.end;
      start = num(start, `${t}.start`, 0, 600, c);
      if (end !== undefined) {
        end = num(end, `${t}.end`, 0.001, 600, c);
        if (end <= start) c.error(`${t}.end: must be after start`);
      }
      const box = title.box !== undefined ? asColor(title.box, `${t}.box`, c) : null;
      const bold = title.bold ?? false;
      if (typeof bold !== 'boolean') c.error(`${t}.bold: expected true or false`);
      const size = num(title.size ?? Math.max(16, Math.floor(h / 14)), `${t}.size`, 1, 1024, c, true);
      texts.push({
        text: typeof title.text === 'string' ? title.text : '',
        size,
        color: asColor(title.color ?? '#fff', `${t}.color`, c),
        x: title.x !== undefined ? num(title.x, `${t}.x`, 0, 1, c) : null,
        y: title.y !== undefined ? num(title.y, `${t}.y`, 0, 1, c) : null,
        bold,
        window: [start, end],
        box,
      });
    });

    // ---- narration (no audio synthesis in-browser yet) ----
    let narr = raw.narration;
    if (typeof narr === 'string') narr = { text: narr };
    if (narr) {
      narr = {
        text: typeof narr.text === 'string' ? narr.text : '',
        lang: typeof narr.lang === 'string' ? narr.lang : lang,
        voice: typeof narr.voice === 'string' ? narr.voice : 'F2',
        speed: num(narr.speed ?? 1.05, `${p}.narration.speed`, 0.7, 2, c),
        pad_before: num(narr.pad_before ?? 0.35, `${p}.narration.pad_before`, 0, 30, c),
        pad_after: num(narr.pad_after ?? 0.5, `${p}.narration.pad_after`, 0, 30, c),
        volume: num(narr.volume ?? 1, `${p}.narration.volume`, 0, 4, c),
        effects: [],
      };
      if (!narr.text) c.error(`${p}.narration.text: expected nonempty text`);
    }

    // ---- transition ----
    let tr = raw.transition ?? 'cut';
    if (typeof tr === 'string') tr = { type: tr };
    const trName = choice(tr.type ?? 'cut', `${p}.transition.type`, Object.keys(TRANSITIONS), c);
    const overlap = trName === 'cut' ? 0 : frames(num(tr.duration ?? 0.5, `${p}.transition.duration`, 0.001, 10, c), fps);
    if (overlap && i === rawScenes.length - 1) c.error(`${p}.transition: the last scene has no next scene`);

    // ---- layers (overlays / sounds / captions) ----
    const overlays = (Array.isArray(raw.overlays) ? raw.overlays : []).map((layer, j) => {
      const lp = `${p}.overlays[${j}]`;
      let start = num(layer.start ?? 0, `${lp}.start`, 0, 600, c);
      const end = layer.end !== undefined ? num(layer.end, `${lp}.end`, 0.001, 600, c) : null;
      if (end !== null && end <= start) c.error(`${lp}.end: must be after start`);
      const motion = {};
      for (const k of ['x_to', 'y_to']) if (layer[k] !== undefined) motion[k] = num(layer[k], `${lp}.${k}`, 0, 1, c);
      if (Object.keys(motion).length && end === null) c.error(`${lp}.end: required for animated position`);
      const path = typeof layer.path === 'string' ? layer.path : '';
      const asset = assets ? assets[path] : null;
      if (!path) c.error(`${lp}.path: expected a file path`);
      else if (assets && !asset) c.warn(`${lp}.path: media "${path}" not found in the project — using placeholder`);
      return {
        path, url: asset ? asset.url : null,
        kind: layer.type === 'video' ? 'video' : 'image',
        window: [start, end],
        x: num(layer.x ?? 0.65, `${lp}.x`, 0, 1, c),
        y: num(layer.y ?? 0.05, `${lp}.y`, 0, 1, c),
        width: num(layer.width ?? 0.3, `${lp}.width`, 0.01, 1, c),
        opacity: num(layer.opacity ?? 1, `${lp}.opacity`, 0, 1, c),
        ...motion,
        effects: [],
      };
    });
    const sounds = (Array.isArray(raw.sounds) ? raw.sounds : []).map((snd, j) => {
      const lp = `${p}.sounds[${j}]`;
      const startIn = num(snd.in ?? 0, `${lp}.in`, 0, 86400, c);
      const outIn = snd.out !== undefined ? num(snd.out, `${lp}.out`, 0.001, 86400, c) : null;
      const path = typeof snd.path === 'string' ? snd.path : '';
      const asset = assets ? assets[path] : null;
      if (!path) c.error(`${lp}.path: expected a file path`);
      else if (assets && !asset) c.warn(`${lp}.path: media "${path}" not found — sound will be silent`);
      return {
        path, url: asset ? asset.url : null,
        trim: [startIn, outIn],
        at: num(snd.at ?? 0, `${lp}.at`, 0, 600, c),
        volume: num(snd.volume ?? 1, `${lp}.volume`, 0, 4, c),
        effects: [],
      };
    });
    const captions = (Array.isArray(raw.captions) ? raw.captions : []).map((cap, j) => {
      const lp = `${p}.captions[${j}]`;
      const start = num(cap.start, `${lp}.start`, 0, 600, c);
      const end = num(cap.end, `${lp}.end`, 0.001, 600, c);
      if (end <= start) c.error(`${lp}.end: must be after start`);
      return [start, end, typeof cap.text === 'string' ? cap.text : ''];
    });

    // ---- scene-level effects (subset understood by the canvas renderer) ----
    const effectsRaw = Array.isArray(raw.effects) ? raw.effects : [];
    const effects = effectsRaw.map((ef, j) => ({ name: ef.name, params: ef.params ?? {}, at: j }));

    const builtScene = {
      duration,
      bg,
      texts,
      narration: narr,
      overlays,
      sounds,
      captions,
      chapter: typeof raw.chapter === 'string' ? raw.chapter : null,
      effects,
      transition: TRANSITIONS[trName],
      overlap,
      // Keep the title as a label for outline/navigation even when it is not
      // rendered (titleVisible false => not auto-drawn center-screen).
      title: hasTitle ? raw.title : undefined,
    };
    scenes.push(builtScene);
  });

  // ---- cross-scene overlap / layer-time checks ----
  scenes.forEach((scene, i) => {
    const length = scene.duration || frames(3, fps);
    const incoming = i ? scenes[i - 1].overlap : 0;
    if (incoming + scene.overlap >= length) {
      c.error(`scenes[${i}].transition: incoming and outgoing overlaps must leave at least one scene frame`);
    }
    const lenSeconds = length / fps;
    scene.captions.forEach((cap, j) => {
      if (cap[0] >= lenSeconds) c.error(`scenes[${i}].captions[${j}].start: caption starts after the scene`);
    });
    scene.sounds.forEach((snd, j) => {
      if (snd.at >= lenSeconds) c.error(`scenes[${i}].sounds[${j}].at: sound starts after the scene`);
    });
    scene.overlays.forEach((ov, j) => {
      if (ov.window[0] >= lenSeconds) c.error(`scenes[${i}].overlays[${j}].start: overlay starts after the scene`);
    });
    if (scene.duration !== null && scene.narration) {
      if (scene.narration.pad_before >= scene.duration / fps) {
        c.error(`scenes[${i}].narration.pad_before: must be shorter than the scene`);
      }
    }
  });

  // ---- captions settings ----
  let captions = { mode: 'soft', auto: false, lang: 'und', size: 22, margin: 18 };
  if (spec.captions !== undefined && spec.captions !== null) {
    const cw = spec.captions;
    captions.mode = choice(typeof cw === 'string' ? cw : (cw.mode ?? 'soft'), 'captions.mode', ['off', 'soft', 'burn', 'both'], c);
    captions.auto = cw.auto === true;
    captions.lang = typeof cw.lang === 'string' ? cw.lang : 'und';
    captions.size = num(cw.size ?? 22, 'captions.size', 8, 72, c, true);
    captions.margin = num(cw.margin ?? 18, 'captions.margin', 0, 100, c, true);
  }

  const plan = {
    width: w,
    height: h,
    fps,
    scenes,
    output_size: outputSize,
    captions,
    music: null,
    volume: 0.18,
    effects: [],
    font: null,
    lang,
  };

  return { plan, errors, warnings };
}
