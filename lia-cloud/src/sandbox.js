const WORKER_SOURCE = `
self.onmessage = (e) => {
  const logs = [];
  const push = (level, args) => {
    try { logs.push({ level, text: args.map(a => typeof a === 'string' ? a : JSON.stringify(a)).join(' ').slice(0, 2000) }); }
    catch { logs.push({ level, text: String(args) }); }
  };
  const console = {
    log: (...a) => push('log', a),
    warn: (...a) => push('warn', a),
    error: (...a) => push('error', a),
    info: (...a) => push('log', a)
  };
  let result;
  try {
    const fn = new Function('console', '"use strict";' + e.data);
    result = fn(console);
  } catch (err) {
    self.postMessage({ ok: false, error: String(err && err.message || err), logs });
    return;
  }
  let serial = null;
  if (result !== undefined) {
    try { JSON.stringify(result); serial = result; }
    catch { serial = String(result); }
  }
  self.postMessage({ ok: true, result: serial, logs });
};
`;

export function runJs(code, timeoutMs = 10000) {
  return new Promise((resolve) => {
    const blob = new Blob([WORKER_SOURCE], { type: 'text/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    let settled = false;
    const cleanup = () => {
      if (!settled) {
        settled = true;
        worker.terminate();
        URL.revokeObjectURL(url);
      }
    };
    const timer = setTimeout(() => {
      cleanup();
      resolve({ ok: false, error: 'Timeout: el código tardó más de ' + timeoutMs / 1000 + 's', logs: [] });
    }, timeoutMs);
    worker.onmessage = (e) => {
      clearTimeout(timer);
      cleanup();
      resolve(e.data);
    };
    worker.onerror = (e) => {
      clearTimeout(timer);
      cleanup();
      resolve({ ok: false, error: e.message || 'Error en el Worker', logs: [] });
    };
    worker.postMessage(code);
  });
}
