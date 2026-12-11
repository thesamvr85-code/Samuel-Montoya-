export const PROVIDERS = {
  gemini: {
    label: 'Google Gemini',
    base: 'https://generativelanguage.googleapis.com/v1beta/openai',
    keyHint: 'AIza... (aistudio.google.com/apikey)',
    models: ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro', 'gemini-2.0-flash'],
    customModel: true
  },
  grok: {
    label: 'xAI Grok',
    base: 'https://api.x.ai/v1',
    keyHint: 'xai-... (console.x.ai)',
    models: ['grok-4', 'grok-3', 'grok-3-mini'],
    customModel: true
  },
  deepseek: {
    label: 'DeepSeek',
    base: 'https://api.deepseek.com/v1',
    keyHint: 'sk-... (platform.deepseek.com)',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    customModel: true
  },
  qwen: {
    label: 'Qwen (DashScope)',
    base: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
    keyHint: 'sk-... (dashscope.console.aliyun.com)',
    models: ['qwen-max', 'qwen-plus', 'qwen-turbo'],
    customModel: true
  },
  openrouter: {
    label: 'OpenRouter',
    base: 'https://openrouter.ai/api/v1',
    keyHint: 'sk-or-... (openrouter.ai/keys)',
    models: ['deepseek/deepseek-chat-v3.1', 'qwen/qwen3-235b-a22b', 'google/gemini-2.0-flash-001', 'meta-llama/llama-3.3-70b-instruct', 'mistralai/mistral-small-3.2-24b-instruct'],
    customModel: true
  },
  custom: {
    label: 'Personalizado (OpenAI-compatible)',
    base: '',
    keyHint: 'API key del servicio propio',
    models: [],
    customModel: true
  }
};

export function providerBase(settings, providerId) {
  if (providerId === 'custom') return (settings.providers.custom.base || '').replace(/\/+$/, '');
  return PROVIDERS[providerId].base;
}

export function isReady(settings, sel) {
  if (!sel || !PROVIDERS[sel.provider]) return false;
  const conf = settings.providers[sel.provider] || {};
  if (sel.provider === 'custom' && !conf.base) return false;
  if (!sel.id) return false;
  return !!conf.key;
}

export class ProviderError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function chatCompletion(settings, sel, messages, options = {}) {
  const base = providerBase(settings, sel.provider);
  if (!base) throw new ProviderError('Configura la URL base del proveedor personalizado en Ajustes', 0);
  const key = (settings.providers[sel.provider] || {}).key || '';
  if (!key) throw new ProviderError('Falta la API key de ' + PROVIDERS[sel.provider].label + ' en Ajustes', 0);
  const body = {
    model: sel.id,
    messages,
    temperature: options.temperature ?? settings.temperature
  };
  let res;
  try {
    res = await fetch(base + '/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + key
      },
      body: JSON.stringify(body)
    });
  } catch (e) {
    throw new ProviderError('No se pudo conectar con ' + PROVIDERS[sel.provider].label + '. Revisa tu conexión o usa un proveedor con CORS abierto (Gemini u OpenRouter). Detalle: ' + e.message, 0);
  }
  if (!res.ok) {
    let detail = '';
    try {
      const err = await res.json();
      detail = err.error && err.error.message ? err.error.message : JSON.stringify(err).slice(0, 300);
    } catch {
      detail = (await res.text().catch(() => '')).slice(0, 300);
    }
    throw new ProviderError('Error ' + res.status + ' de ' + PROVIDERS[sel.provider].label + ': ' + detail, res.status);
  }
  const data = await res.json();
  const msg = data.choices && data.choices[0] && data.choices[0].message;
  const content = msg && typeof msg.content === 'string' ? msg.content : '';
  if (!content) throw new ProviderError('El modelo devolvió una respuesta vacía', 0);
  return content;
}
