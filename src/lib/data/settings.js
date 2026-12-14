const STORAGE_KEY = 'vidterm.prefs.v1';

export const THEMES = ['Midnight', 'Daylight', 'Nebula', 'Ember'];

export function defaultPrefs() {
  return {
    theme: 'Midnight',
    width: 1280,
    height: 720,
    fps: 30,
    lineNumbers: true,
    wrap: false,
    syntax: true,
    whitespace: false,
    statusBar: true,
    timeline: true,
    sidePanel: true,
    sounds: false,
    animations: true,
  };
}

export function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultPrefs();
    return { ...defaultPrefs(), ...JSON.parse(raw) };
  } catch {
    return defaultPrefs();
  }
}

export function savePrefs(prefs) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
}
