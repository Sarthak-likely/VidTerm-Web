/**
 * AI agent configuration, stored locally in the browser (localStorage).
 * This mirrors the desktop VidTerm's AI configuration but does NOT read
 * opencode.json — all providers/models/keys live here and never leave the
 * machine except when sent to the Supabase edge function to make a call.
 */

const STORAGE_KEY = 'vidterm.ai.v2';

function defaults() {
  return {
    providers: [],
    selectedProvider: null,
    model: null,
    instructions: '',
    systemPrompt: '',
    thinking: null,       // null | 'low' | 'medium' | 'high'
    search: { provider: 'wikipedia', endpoint: '', key: '' },
  };
}

export function loadAiConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults();
    return { ...defaults(), ...JSON.parse(raw) };
  } catch {
    return defaults();
  }
}

export function saveAiConfig(cfg) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
}

export function newProvider() {
  return {
    id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    name: 'Custom provider',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    models: [],
    detectedAt: null,
  };
}

export function providerModels(provider) {
  return Array.isArray(provider?.models) ? provider.models : [];
}

/** Resolve the effective provider + model + key for an outgoing request. */
export function resolveRequest(provider) {
  return {
    baseUrl: (provider?.baseUrl || '').replace(/\/+$/, ''),
    apiKey: provider?.apiKey || '',
    model: (provider?.model) || '',
  };
}
