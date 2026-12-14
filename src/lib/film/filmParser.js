/**
 * Port of dependencies/vidterminal/vidterminal_core/film_dsl.py
 * Compiles the line-oriented `.film` storyboard language to a JSON-like spec.
 *
 * The original tracks source locations for precise error messages. We keep the
 * same grammar and error messages, but report `source:line: message` directly.
 */

const NUM = /[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/;
const GLOBAL = new Set(['canvas', 'fps', 'export', 'lang', 'font', 'music', 'music-fx', 'captions', 'subtitle']);

function numeric(text) {
  if (!NUM.test(text)) throw new Error(`expected a number, got ${JSON.stringify(text)}`);
  return Number(text);
}

function seconds(text) {
  if (text.endsWith('ms')) return numeric(text.slice(0, -2)) / 1000;
  if (text.endsWith('s')) return numeric(text.slice(0, -1));
  return numeric(text);
}

function integer(text) {
  if (!/^[0-9]{1,9}$/.test(text)) throw new Error(`expected a positive integer, got ${JSON.stringify(text)}`);
  return Number(text);
}

function boolean_(text) {
  if (text !== 'true' && text !== 'false') throw new Error('expected true or false');
  return text === 'true';
}

function argsIn(args, lo, hi, syntax) {
  if (!(lo <= args.length && args.length <= hi)) throw new Error(`usage: ${syntax}`);
}

function options(args, types) {
  const result = {};
  for (const arg of args) {
    const eq = arg.indexOf('=');
    const name = eq === -1 ? arg : arg.slice(0, eq);
    const value = eq === -1 ? '' : arg.slice(eq + 1);
    if (eq === -1 || !/^[a-z][a-z0-9_]*$/.test(name)) {
      throw new Error(`expected key=value, got ${JSON.stringify(arg)}`);
    }
    if (types && !(name in types)) {
      throw new Error(`unknown option ${JSON.stringify(name)}; try ${Object.keys(types).join(', ')}`);
    }
    if (name in result) throw new Error(`duplicate option ${JSON.stringify(name)}`);
    if (!types) {
      result[name] = (name === 'start' || name === 'duration') ? seconds(value)
        : NUM.test(value) ? numeric(value) : value;
    } else {
      result[name] = types[name](value);
    }
  }
  return result;
}

function effect(args, command) {
  if (!args.length) throw new Error(`usage: ${command} NAME [PARAM=VALUE ...]`);
  return { name: args[0], params: options(args.slice(1)) };
}

class Film {
  constructor(source) {
    this.source = source;
    this.spec = { scenes: [] };
    this.scene = null;
    this.prefix = '';
    this.line = 1;
  }

  msg(raw) {
    return `${this.source}:${this.line}: ${raw.message || raw}`;
  }

  globalCommand(cmd, args) {
    if (this.scene !== null) throw new Error(`${cmd} must appear before the first scene`);
    const spec = this.spec;
    const put = (key, value) => {
      if (key in spec) throw new Error(`${key} is already set`);
      spec[key] = value;
    };
    if (cmd === 'canvas') {
      argsIn(args, 1, 1, 'canvas WIDTHxHEIGHT');
      const m = /^([0-9]{1,4})x([0-9]{1,4})$/.exec(args[0]);
      if (!m) throw new Error('usage: canvas WIDTHxHEIGHT');
      put('width', Number(m[1]));
      put('height', Number(m[2]));
    } else if (cmd === 'fps' || cmd === 'export' || cmd === 'lang' || cmd === 'font') {
      argsIn(args, 1, 1, `${cmd} VALUE`);
      if (cmd === 'fps') put('fps', integer(args[0]));
      else put(cmd === 'export' ? 'export_size' : cmd, args[0]);
    } else if (cmd === 'music') {
      argsIn(args, 1, 2, 'music PATH [volume=0.18]');
      const audio = (spec.audio ??= {});
      if (audio.music !== undefined) throw new Error('music is already set');
      audio.music = args[0];
      for (const [k, v] of Object.entries(options(args.slice(1), { volume: numeric }))) {
        if (k in audio) throw new Error(`${k} is already set`);
        audio[k] = v;
      }
    } else if (cmd === 'music-fx') {
      (spec.audio ??= {}).effects ??= [];
      spec.audio.effects.push(effect(args, cmd));
    } else if (cmd === 'subtitle') {
      argsIn(args, 1, 1, 'subtitle PATH.srt');
      (spec.captions ??= {}).file = args[0];
    } else if (cmd === 'captions') {
      if (!args.length) throw new Error('usage: captions MODE [auto=true lang=eng size=22 margin=18]');
      const settings = (spec.captions ??= {});
      const mode = args[0] === 'auto' ? 'soft' : args[0];
      if (settings.mode !== undefined) throw new Error('mode is already set');
      settings.mode = mode;
      const opts = options(args.slice(1), {
        auto: boolean_, lang: String, size: integer, margin: integer,
      });
      if (args[0] === 'auto') opts.auto = true;
      for (const [k, v] of Object.entries(opts)) {
        if (k in settings) throw new Error(`${k} is already set`);
        settings[k] = v;
      }
    }
  }

  command(cmd, args) {
    if (GLOBAL.has(cmd)) {
      this.globalCommand(cmd, args);
      return;
    }

    if (cmd === 'scene') {
      if (args.length > 3) throw new Error('usage: scene ["Title"] [DURATION] [show_title=false]');
      this.prefix = `scenes[${this.spec.scenes.length}]`;
      this.scene = {};
      this.spec.scenes.push(this.scene);
      let showTitle = null;
      const pos = [];
      for (const a of args) {
        if (a.startsWith('show_title=') || a.startsWith('title=')) {
          const val = a.slice(a.indexOf('=') + 1);
          if (!['true', 'false', 'hidden', 'visible', 'on', 'off', '0', '1'].includes(val)) {
            throw new Error('show_title must be true or false');
          }
          showTitle = ['true', 'visible', 'on', '1'].includes(val);
        } else {
          pos.push(a);
        }
      }
      if (pos.length > 2) throw new Error('usage: scene ["Title"] [DURATION] [show_title=false]');
      if (pos.length === 2) {
        this.scene.title = pos[0];
        this.scene.duration = seconds(pos[1]);
      } else if (pos.length === 1) {
        let ok = false;
        try {
          this.scene.duration = seconds(pos[0]);
          ok = true;
        } catch {
          /* not a duration → a title */
        }
        if (!ok) this.scene.title = pos[0];
      }
      if (this.scene.title === '') delete this.scene.title;
      if (showTitle === false) this.scene.show_title = false;
      else if (showTitle === true) this.scene.show_title = true;
      return;
    }

    const sceneCmds = new Set([
      'duration', 'bg', 'gradient', 'image', 'video', 'text', 'say', 'effect', 'voice-fx',
      'transition', 'caption', 'overlay', 'overlay-video', 'overlay-fx', 'sound', 'sound-fx', 'chapter',
    ]);
    if (!sceneCmds.has(cmd)) throw new Error(`unknown command ${JSON.stringify(cmd)}`);
    if (this.scene === null) throw new Error(`${cmd} needs a scene first`);

    const scene = this.scene;
    const put = (key, value) => {
      if (key in scene) throw new Error(`${key} is already set`);
      scene[key] = value;
    };
    const add = (key, value) => {
      (scene[key] ??= []).push(value);
    };

    if (cmd === 'video') {
      argsIn(args, 1, 6, 'video PATH [in=TIME out=TIME speed=1 audio=false volume=1]');
      put('bg', {
        type: 'video', path: args[0],
        ...options(args.slice(1), { in: seconds, out: seconds, speed: numeric, audio: boolean_, volume: numeric }),
      });
    } else if (cmd === 'bg' || cmd === 'gradient' || cmd === 'image') {
      if (cmd === 'gradient') {
        argsIn(args, 2, 2, 'gradient FROM TO');
        put('bg', { type: 'gradient', from: args[0], to: args[1] });
      } else if (cmd === 'image') {
        argsIn(args, 1, 1, 'image PATH');
        put('bg', { type: 'image', path: args[0] });
      } else {
        argsIn(args, 1, 1, 'bg COLOR');
        put('bg', args[0]);
      }
    } else if (cmd === 'duration') {
      argsIn(args, 1, 1, 'duration SECONDS');
      put('duration', seconds(args[0]));
    } else if (cmd === 'text') {
      if (!args.length) throw new Error('usage: text "Content" [size=48 color=#ffffff x=0.1 y=0.2 bold=true]');
      add('texts', {
        text: args[0],
        ...options(args.slice(1), {
          size: integer, color: String, x: numeric, y: numeric, bold: boolean_,
          start: seconds, end: seconds, box: String,
        }),
      });
    } else if (cmd === 'say') {
      if (!args.length) throw new Error('usage: say "Narration" [lang=en voice=F2 ...]');
      put('narration', {
        text: args[0],
        ...options(args.slice(1), {
          lang: String, voice: String, speed: numeric, volume: numeric,
          pad_before: seconds, pad_after: seconds,
        }),
      });
    } else if (cmd === 'effect') {
      add('effects', effect(args, cmd));
    } else if (cmd === 'voice-fx') {
      if (!scene.narration) throw new Error('voice-fx needs a say command first');
      (scene.narration.effects ??= []).push(effect(args, cmd));
    } else if (cmd === 'caption') {
      argsIn(args, 3, 3, 'caption START END "Text"');
      add('captions', { start: seconds(args[0]), end: seconds(args[1]), text: args[2] });
    } else if (cmd === 'chapter') {
      argsIn(args, 1, 1, 'chapter "Name"');
      put('chapter', args[0]);
    } else if (cmd === 'overlay' || cmd === 'overlay-video' || cmd === 'sound') {
      if (!args.length) throw new Error(`usage: ${cmd} PATH [KEY=VALUE ...]`);
      const item = { path: args[0] };
      const key = cmd === 'sound' ? 'sounds' : 'overlays';
      const layerTypes = key === 'overlays'
        ? { x: numeric, y: numeric, x_to: numeric, y_to: numeric, width: numeric, opacity: numeric, start: seconds, end: seconds }
        : { at: seconds, in: seconds, out: seconds, volume: numeric };
      if (cmd === 'overlay-video') item.type = 'video';
      add(key, { ...item, ...options(args.slice(1), layerTypes) });
    } else if (cmd === 'sound-fx' || cmd === 'overlay-fx') {
      const key = cmd === 'sound-fx' ? 'sounds' : 'overlays';
      if (!scene[key] || !scene[key].length) {
        throw new Error(`${cmd} needs a ${cmd === 'sound-fx' ? 'sound' : 'overlay'} command first`);
      }
      const last = scene[key][scene[key].length - 1];
      (last.effects ??= []).push(effect(args, cmd));
    } else {
      // transition
      argsIn(args, 1, 2, 'transition NAME [DURATION]');
      const value = { type: args[0] };
      if (args.length === 2) {
        if (args[0] === 'cut') throw new Error('a cut has no overlap duration');
        value.duration = seconds(args[1]);
      }
      put('transition', value);
    }
  }
}

/**
 * A small `shlex.split` equivalent: understands single/double quotes and
 * backslash escapes, and splits on whitespace.
 */
function shlexSplit(text) {
  const tokens = [];
  let cur = '';
  let quote = null; // null | "' | "
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (escaped) {
      cur += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\' && quote !== "'") {
      escaped = true;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (cur) {
        tokens.push(cur);
        cur = '';
      }
      continue;
    }
    cur += ch;
  }
  if (quote) throw new Error('no closing quotation');
  if (escaped) cur += '\\';
  if (cur) tokens.push(cur);
  return tokens;
}

export function parseFilm(text, source = '<film>') {
  const film = new Film(source);
  if (typeof text !== 'string' || text.length > 2_000_000) {
    throw new Error(`${source}: expected a storyboard of up to 2 million characters`);
  }
  const lines = text.replace(/^\uFEFF/, '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#')) continue;
    film.line = i + 1;
    try {
      const parts = shlexSplit(line);
      const cmd = parts.shift();
      film.command(cmd, parts);
    } catch (err) {
      throw new Error(film.msg(err));
    }
  }
  return film.spec;
}
