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

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zipStore(files) {
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  const u16 = (v) => new Uint8Array([v & 255, (v >> 8) & 255]);
  const u32 = (v) => new Uint8Array([v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255]);
  const push = (arr) => {
    chunks.push(arr);
    offset += arr.length;
  };
  for (const [name, content] of files) {
    const nameBytes = enc.encode(name);
    const data = enc.encode(content);
    const crc = crc32(data);
    const local = [
      u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0),
      u32(crc), u32(data.length), u32(data.length), u16(nameBytes.length), u16(0)
    ];
    const localLen = local.reduce((s, a) => s + a.length, 0);
    push(new Uint8Array(local.flatMap(a => [...a])));
    push(nameBytes);
    push(data);
    const cd = [
      u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0),
      u32(crc), u32(data.length), u32(data.length), u16(nameBytes.length),
      u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset)
    ];
    const cdLen = cd.reduce((s, a) => s + a.length, 0) + nameBytes.length;
    central.push(new Uint8Array(cd.flatMap(a => [...a])), nameBytes);
    void cdLen;
  }
  let centralSize = 0;
  for (const c of central) centralSize += c.length;
  const eocd = [
    u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length),
    u32(centralSize), u32(offset), u16(0)
  ];
  const parts = [...chunks, ...central, new Uint8Array(eocd.flatMap(a => [...a]))];
  return new Blob(parts, { type: 'application/zip' });
}

export function exportZip(ws) {
  const files = ws.list().map(p => [p, ws.getFile(p) || '']);
  if (!files.length) return null;
  return zipStore(files);
}
