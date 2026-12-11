const KEY = 'liacloud.settings.v1';

export const DEFAULT_SETTINGS = {
  providers: {
    gemini: { key: '', extra: '' },
    grok: { key: '', extra: '' },
    deepseek: { key: '', extra: '' },
    qwen: { key: '', extra: '' },
    openrouter: { key: '', extra: '' },
    custom: { key: '', base: '' }
  },
  github: { token: '' },
  model: { provider: 'gemini', id: 'gemini-2.5-flash' },
  boss: { provider: 'gemini', id: 'gemini-2.5-flash' },
  worker: { provider: 'gemini', id: 'gemini-2.5-flash-lite' },
  temperature: 0.7,
  maxCycles: 10,
  maxWorkerSteps: 6,
  bossPrompt: '',
  workerPrompt: ''
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULT_SETTINGS);
    const parsed = JSON.parse(raw);
    return mergeSettings(DEFAULT_SETTINGS, parsed);
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

function mergeSettings(base, over) {
  const out = structuredClone(base);
  for (const k of Object.keys(over)) {
    if (over[k] === null || over[k] === undefined) continue;
    if (typeof base[k] === 'object' && base[k] !== null && !Array.isArray(base[k])) {
      out[k] = { ...base[k], ...over[k] };
    } else {
      out[k] = over[k];
    }
  }
  return out;
}

export function saveSettings(s) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

export function resetSettings() {
  localStorage.removeItem(KEY);
  return structuredClone(DEFAULT_SETTINGS);
}
