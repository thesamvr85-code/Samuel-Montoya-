export class Workspace {
  constructor() {
    this.files = new Map();
    this.consoleLines = [];
    this.listeners = new Set();
    this.load();
  }

  onChange(fn) {
    this.listeners.add(fn);
  }

  emit() {
    this.save();
    for (const fn of this.listeners) fn();
  }

  setFile(path, content) {
    const clean = normalizePath(path);
    this.files.set(clean, String(content));
    this.emit();
    return clean;
  }

  getFile(path) {
    return this.files.get(normalizePath(path));
  }

  deleteFile(path) {
    this.files.delete(normalizePath(path));
    this.emit();
  }

  list() {
    return [...this.files.keys()].sort();
  }

  summary() {
    if (this.files.size === 0) return '(espacio de trabajo vacío)';
    const parts = [];
    for (const [path, content] of this.files) {
      parts.push(path + ' (' + content.split('\n').length + ' líneas)');
    }
    return parts.join(', ');
  }

  log(line) {
    this.consoleLines.push(line);
    if (this.consoleLines.length > 300) this.consoleLines.shift();
    this.emit();
  }

  save() {
    try {
      localStorage.setItem('liacloud.ws.v1', JSON.stringify({
        files: [...this.files.entries()].map(([k, v]) => [k, v.slice(0, 40000)]),
        console: this.consoleLines.slice(-100)
      }));
    } catch {}
  }

  load() {
    try {
      const raw = localStorage.getItem('liacloud.ws.v1');
      if (!raw) return;
      const data = JSON.parse(raw);
      this.files = new Map(data.files || []);
      this.consoleLines = data.console || [];
    } catch {}
  }

  clear() {
    this.files.clear();
    this.consoleLines = [];
    this.emit();
  }
}

export function normalizePath(p) {
  let path = String(p || '').trim().replace(/^\.?\//, '');
  if (!path) path = 'sin-nombre.txt';
  return path.slice(0, 200);
}

export function truncate(text, max = 8000) {
  const s = String(text ?? '');
  return s.length > max ? s.slice(0, max) + '\n... [truncado]' : s;
}
