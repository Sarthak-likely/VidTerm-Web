/**
 * languageServer.js — a custom, in-browser language server for the `.film`
 * storyboard grammar.
 *
 * The desktop VidTerm uses an external parser; in the browser we run everything
 * in-process. This module provides a small, LSP-shaped service for the `.film`
 * language:
 *
 *   - `tokenize(source)`        → classified tokens (drives syntax highlighting)
 *   - `diagnose(source, file)`  → line-scoped diagnostics (reuses the real parser)
 *   - `createFilmLanguageServer`→ stateful server object with an LSP-like API
 *
 * It is intentionally pure (no DOM) so the same analyzers could later be moved
 * behind a real JSON-RPC boundary (e.g. a web worker or an external LSP server)
 * without touching the UI.
 */

import { parseFilm } from './filmParser.js';
import { validateSpec } from './validation.js';

// ---------------------------------------------------------------------------
// Grammar vocabulary (mirrors the parser in filmParser.js / validation.js)
// ---------------------------------------------------------------------------

const GLOBAL_KEYWORDS = new Set([
  'canvas', 'fps', 'export', 'lang', 'font', 'music', 'music-fx',
  'captions', 'subtitle',
]);

const SCENE_KEYWORDS = new Set([
  'scene', 'duration', 'bg', 'gradient', 'image', 'video', 'text', 'say',
  'effect', 'voice-fx', 'transition', 'caption', 'overlay', 'overlay-video',
  'overlay-fx', 'sound', 'sound-fx', 'chapter',
]);

const KEYWORDS = new Set([...GLOBAL_KEYWORDS, ...SCENE_KEYWORDS]);

const OPTION_KEYS = new Set([
  'size', 'color', 'x', 'y', 'bold', 'start', 'end', 'box', 'lang', 'voice',
  'speed', 'volume', 'pad_before', 'pad_after', 'in', 'out', 'at', 'width',
  'height', 'opacity', 'x_to', 'y_to', 'auto', 'mode', 'margin', 'title',
  'show_title', 'audio',
]);

// ---------------------------------------------------------------------------
// Lexical patterns
// ---------------------------------------------------------------------------

const NUM_RE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const UNIT_RE = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)(ms|s)$/;
const COLOR_RE = /^#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?$/;
const DIM_RE = /^\d{1,4}x\d{1,4}$/;
const BOOL_RE = /^(true|false|on|off|hidden|visible|0|1)$/;
const IDENT_RE = /^[a-z][a-z0-9_]*$/;

// ---------------------------------------------------------------------------
// Tokenizer
// ---------------------------------------------------------------------------

const TOKEN_TYPES = {
  comment: 'comment',
  keyword: 'keyword', // a command word at the start of a statement
  string: 'string',
  number: 'number',
  unit: 'unit',       // numeric suffix (s / ms) folded into number tokens
  color: 'color',
  boolean: 'boolean',
  option: 'option',   // option key before `=`
  punctuation: 'punctuation', // '='
  ident: 'ident',     // anything else (paths, names, unrecognised words)
};

/** Split whitespace / quote handling mirrors `shlexSplit` in the parser. */
function readWord(text, start) {
  let i = start;
  let word = '';
  let quote = null;
  let escaped = false;
  while (i < text.length) {
    const c = text[i];
    if (escaped) { word += c; escaped = false; i += 1; continue; }
    if (c === '\\' && quote !== "'") { escaped = true; i += 1; continue; }
    if (quote) {
      if (c === quote) { word += c; quote = null; }
      else word += c;
      i += 1;
      continue;
    }
    if (c === '"' || c === "'") { quote = c; word += c; i += 1; continue; }
    if (/\s/.test(c)) break;
    word += c;
    i += 1;
  }
  return { word, end: i };
}

function classifyValueToken(value, from, to, tokens) {
  if (!value) return;
  let type;
  if (value[0] === '"' || value[0] === "'") type = TOKEN_TYPES.string;
  else if (COLOR_RE.test(value)) type = TOKEN_TYPES.color;
  else if (UNIT_RE.test(value) || NUM_RE.test(value)) type = TOKEN_TYPES.number;
  else if (BOOL_RE.test(value)) type = TOKEN_TYPES.boolean;
  else type = TOKEN_TYPES.ident;
  tokens.push({ type, from, to });
}

function classifyWord(word, from, to, isFirst, tokens) {
  const first = word[0];
  if (isFirst && KEYWORDS.has(word)) {
    tokens.push({ type: TOKEN_TYPES.keyword, from, to });
    return;
  }
  if (first === '"' || first === "'") {
    tokens.push({ type: TOKEN_TYPES.string, from, to });
    return;
  }
  if (COLOR_RE.test(word)) {
    tokens.push({ type: TOKEN_TYPES.color, from, to });
    return;
  }
  if (UNIT_RE.test(word) || NUM_RE.test(word) || DIM_RE.test(word)) {
    tokens.push({ type: TOKEN_TYPES.number, from, to });
    return;
  }
  // key=value
  const eq = word.indexOf('=');
  if (eq > 0) {
    const key = word.slice(0, eq);
    const val = word.slice(eq + 1);
    const keyType = OPTION_KEYS.has(key) ? TOKEN_TYPES.option : TOKEN_TYPES.ident;
    tokens.push({ type: keyType, from, to: from + eq });
    tokens.push({ type: TOKEN_TYPES.punctuation, from: from + eq, to: from + eq + 1 });
    if (val) classifyValueToken(val, from + eq + 1, to, tokens);
    else tokens.push({ type: TOKEN_TYPES.ident, from: from + eq + 1, to });
    return;
  }
  tokens.push({ type: TOKEN_TYPES.ident, from, to });
}

/**
 * Tokenize a whole `.film` source string. Returns an array of
 * `{ type, from, to }` spans where `from`/`to` are absolute offsets into
 * `source`. Tokens are non-overlapping, ordered, and cover every non-space
 * character.
 */
export function tokenize(source) {
  const tokens = [];
  if (typeof source !== 'string') return tokens;

  const lines = source.split('\n');
  let offset = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const lineStart = offset;
    const trimmed = line.trimStart();
    const indent = line.length - trimmed.length;

    if (trimmed.startsWith('#')) {
      tokens.push({
        type: TOKEN_TYPES.comment,
        from: lineStart + indent,
        to: lineStart + line.length,
      });
    } else {
      let pos = indent;
      let isFirst = true;
      while (pos < line.length) {
        if (/\s/.test(line[pos])) { pos += 1; continue; }
        const { word, end } = readWord(line, pos);
        classifyWord(word, lineStart + pos, lineStart + end, isFirst, tokens);
        isFirst = false;
        pos = end;
      }
    }

    offset += line.length + 1; // +1 for the '\n' separator
  }

  return tokens;
}

// ---------------------------------------------------------------------------
// Diagnostics (reuses the real parser + validator)
// ---------------------------------------------------------------------------

const LINE_MSG_RE = /^.*:(\d+):\s*(.*)$/s;

function positionFromMessage(message) {
  const m = LINE_MSG_RE.exec(message);
  if (m) return { line: Number(m[1]) - 1, column: 0, message: m[2] };
  return { line: 0, column: 0, message };
}

/**
 * Analyze a `.film` source and return diagnostics (errors + warnings).
 * Each diagnostic is `{ severity, line, column, message }` (0-based line).
 */
export function diagnose(source, fileName = 'storyboard.film') {
  const diagnostics = [];
  let spec;
  try {
    spec = parseFilm(source, fileName);
  } catch (err) {
    diagnostics.push({ severity: 1, ...positionFromMessage(err.message) });
    return diagnostics;
  }
  let result;
  try {
    result = validateSpec(spec, { assets: null });
  } catch (err) {
    diagnostics.push({ severity: 1, ...positionFromMessage(err.message) });
    return diagnostics;
  }
  for (const e of result.errors) {
    diagnostics.push({ severity: 1, ...positionFromMessage(e.message || e) });
  }
  for (const w of result.warnings) {
    diagnostics.push({ severity: 2, ...positionFromMessage(w.message || w) });
  }
  return diagnostics;
}

// ---------------------------------------------------------------------------
// Language server object (LSP-flavoured API)
// ---------------------------------------------------------------------------

/**
 * Create a stateful language server for a single `.film` document.
 *
 *   const server = createFilmLanguageServer('my.film');
 *   server.update(source);
 *   server.getTokens()      // → token spans for highlighting
 *   server.getDiagnostics() // → line-scoped diagnostics
 */
export function createFilmLanguageServer(fileName = 'storyboard.film') {
  let text = '';
  let tokens = [];
  let diagnostics = [];

  return {
    name: 'film-language-server',
    version: '0.1.0',

    initialize() {
      return {
        capabilities: {
          syntaxHighlighting: true,
          diagnostics: true,
          hover: true,
        },
      };
    },

    update(newText) {
      text = typeof newText === 'string' ? newText : '';
      tokens = tokenize(text);
      diagnostics = diagnose(text, fileName);
    },

    getText: () => text,
    getTokens: () => tokens,
    getDiagnostics: () => diagnostics,

    /**
     * Given an absolute offset, return a human-friendly description of the
     * token at that position (used for hover / help).
     */
    hoverAt(offset) {
      if (offset == null) return null;
      for (const t of tokens) {
        if (offset >= t.from && offset < t.to) {
          const word = text.slice(t.from, t.to);
          if (t.type === TOKEN_TYPES.keyword) {
            const scope = GLOBAL_KEYWORDS.has(word) ? 'global directive' : 'scene command';
            return { contents: `${word} — ${scope}`, type: t.type };
          }
          if (t.type === TOKEN_TYPES.option) {
            return { contents: `${word} — option key`, type: t.type };
          }
          return { contents: word, type: t.type };
        }
      }
      return null;
    },
  };
}

export const TOKENS = TOKEN_TYPES;
