import { chatCompletion } from './providers.js';
import { runJs } from './sandbox.js';
import { truncate } from './workspace.js';

export const BOSS_SYSTEM = `Eres el Jefe del sistema Lía Cloud. El usuario te da una META y diriges a un Ejecutor (otro modelo de IA) que tiene su propia computadora con herramientas: archivos persistentes, consola JavaScript en sandbox, navegación web (búsqueda y lectura de páginas) y GitHub (buscar repos, leer archivos, listar árboles). Tu trabajo es dividir la meta en órdenes CONCRETAS, CORTAS y VERIFICABLES, una a la vez, y decidir si se terminó.

Responde ÚNICAMENTE con un objeto JSON válido, sin texto extra, sin markdown:
{"status":"continue","order":"<una orden concreta para el Ejecutor>"}

Estados posibles:
- "continue": la meta aún no está lista, da la siguiente orden.
- "done": la meta está cumplida según los resultados recibidos.
- "blocked": falta información o es imposible; explica en "order".

Reglas:
- Una orden = un paso pequeño (crear un archivo, escribir una función, investigar algo, probar algo).
- Aprovecha las herramientas del Ejecutor: si la meta requiere información, ordena buscar en la web o en GitHub ANTES de programar.
- Revisa los resultados de las acciones antes de decidir el siguiente paso.
- Si el Ejecutor cometió un error, corrígelo en la siguiente orden con detalle exacto.
- No repitas órdenes ya completadas con éxito.`;

export const WORKER_SYSTEM = `Eres el Ejecutor del sistema Lía Cloud. Recibes UNA orden del Jefe y la cumples usando herramientas, UNA acción por turno. Eres autónomo: nadie pulsa botones por ti; tienes una computadora con archivos, JavaScript, web y GitHub.

Herramientas disponibles (argumentos exactos):
- write_file: {"path":"ruta/archivo.ext","content":"contenido completo"}
- read_file: {"path":"ruta/archivo.ext"}
- list_files: {}
- run_js: {"code":"código JavaScript en sandbox sin red ni DOM; usa return para devolver resultados"}
- web_search: {"query":"palabras clave de búsqueda"}
- http_get: {"url":"https://..."} (descarga la página y devuelve texto limpio + enlaces)
- github_search: {"query":"palabras clave"} (busca repositorios)
- github_read: {"repo":"owner/name","path":"ruta/archivo","ref":"opcional"} (lee un archivo de un repo)
- github_tree: {"repo":"owner/name","ref":"opcional"} (lista la estructura de un repo)
- finish: {"summary":"resumen de lo cumplido"} cuando la orden está completa

Responde ÚNICAMENTE con un objeto JSON válido, sin texto extra, sin markdown:
{"thought":"razonamiento breve en español","action":{"tool":"nombre","args":{...}}}

Reglas:
- Para escribir código o documentos usa SIEMPRE write_file con el contenido completo (no fragmentos ni "...").
- Usa run_js para probar/calcular/verificar antes de dar algo por hecho.
- Si necesitas información externa, usa web_search, http_get o las herramientas de GitHub.
- Cuando la orden esté cumplida llama a finish con un resumen claro del resultado.`;

export function extractJson(text) {
  const cleaned = String(text || '').replace(/```(?:json)?/g, '```').replace(/```/g, '\n').trim();
  const start = cleaned.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(cleaned.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function githubHeaders(token) {
  const h = {
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'lia-cloud'
  };
  if (token) h['Authorization'] = 'Bearer ' + token;
  return h;
}

async function githubApi(path, token) {
  const res = await fetch('https://api.github.com' + path, { headers: githubHeaders(token) });
  if (!res.ok) throw new Error('GitHub HTTP ' + res.status + (res.status === 403 ? ' (límite de peticiones; añade un token de GitHub en Ajustes)' : ''));
  return res.json();
}

function decodeBase64Utf8(b64) {
  const bin = atob(b64.replace(/\n/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function githubRead(args, token) {
  const repo = String(args.repo || '').replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '');
  const ref = args.ref || 'HEAD';
  try {
    const data = await githubApi('/repos/' + repo + '/contents/' + encodeURI(args.path || '') + '?ref=' + encodeURIComponent(ref), token);
    if (data.type !== 'file') return 'ERROR: "' + args.path + '" no es un archivo. Usa github_tree para explorar.';
    if (data.content) {
      return 'OK ' + data.path + ' (' + data.size + ' bytes):\n' + truncate(decodeBase64Utf8(data.content), 12000);
    }
  } catch {}
  const res = await fetch('https://raw.githubusercontent.com/' + repo + '/' + encodeURIComponent(ref) + '/' + (args.path || '').split('/').map(encodeURIComponent).join('/'), { headers: githubHeaders(token) });
  if (!res.ok) return 'ERROR: no se pudo leer ' + repo + '/' + args.path + ' (HTTP ' + res.status + ')';
  return 'OK ' + args.path + ':\n' + truncate(await res.text(), 12000);
}

function htmlToText(html, maxLen) {
  const links = [];
  const re = /<a\s[^>]*href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) && links.length < 40) {
    const label = m[2].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
    if (label) links.push(label + ' → ' + m[1]);
  }
  let text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<\/(p|div|h[1-6]|li|tr|section|article|header|footer)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
  if (maxLen && text.length > maxLen) text = text.slice(0, maxLen) + '\n... [truncado]';
  return { text, links };
}

async function fetchWithFallbacks(url) {
  const attempts = [
    async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    },
    async () => {
      const res = await fetch('https://api.allorigins.win/raw?url=' + encodeURIComponent(url));
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    }
  ];
  let lastErr = null;
  for (const attempt of attempts) {
    try {
      return await attempt();
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('sin ruta de acceso');
}

async function webSearch(args) {
  const q = String(args.query || '').trim();
  if (!q) return 'ERROR: web_search requiere "query".';
  const url = 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q);
  try {
    const html = await fetchWithFallbacks(url);
    const results = [];
    const re = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = re.exec(html)) && results.length < 10) {
      let href = m[1];
      const uddg = href.match(/[?&]uddg=([^&]+)/);
      if (uddg) href = decodeURIComponent(uddg[1]);
      const title = m[2].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
      if (title) results.push((results.length + 1) + '. ' + title + '\n   ' + href);
    }
    if (results.length) return 'Resultados para "' + q + '":\n' + results.join('\n') + '\n\nUsa http_get sobre una URL para leer la página completa.';
    const { text } = htmlToText(html, 3000);
    return 'Búsqueda sin resultados estructurados. Texto bruto:\n' + text;
  } catch (e) {
    return 'ERROR en web_search: ' + (e && e.message || e) + '. Prueba http_get directo a una URL conocida.';
  }
}

async function httpGet(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return 'ERROR: URL inválida: ' + url;
  }
  try {
    const raw = await fetchWithFallbacks(u.href);
    const isHtml = /<html[\s>]|<!doctype html/i.test(raw.slice(0, 1000));
    if (isHtml) {
      const title = (raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
      const { text, links } = htmlToText(raw, 12000);
      return 'OK ' + (title ? '"' + title.trim() + '" ' : '') + '(página web):\n' + text + (links.length ? '\n\nENLACES ENCONTRADOS:\n' + links.join('\n') : '');
    }
    return 'OK (' + raw.length + ' caracteres):\n' + truncate(raw, 12000);
  } catch (e) {
    try {
      const res = await fetch('https://r.jina.ai/' + u.href);
      if (res.ok) return 'OK (vía lector):\n' + truncate(await res.text(), 12000);
    } catch {}
    return 'ERROR: no se pudo descargar ' + url + ' (' + (e && e.message || e) + ').';
  }
}

export class Agent {
  constructor({ settings, workspace, onEvent, shouldStop }) {
    this.settings = settings;
    this.workspace = workspace;
    this.onEvent = onEvent || (() => {});
    this.shouldStop = shouldStop || (() => false);
    this.stopped = false;
  }

  emit(ev) {
    this.onEvent(ev);
  }

  bossMessages(goal, history) {
    const sys = this.settings.bossPrompt ? BOSS_SYSTEM + '\n\nInstrucciones adicionales del usuario para el Jefe: ' + this.settings.bossPrompt : BOSS_SYSTEM;
    const msgs = [{ role: 'system', content: sys }];
    msgs.push({ role: 'user', content: 'META del usuario:\n' + goal });
    for (const h of history) {
      msgs.push({ role: 'user', content: h });
    }
    msgs.push({ role: 'user', content: 'Estado actual del espacio de trabajo: ' + this.workspace.summary() + '\n\nDecide el siguiente paso y responde SOLO el JSON.' });
    return msgs;
  }

  workerMessages(order, results) {
    const sys = this.settings.workerPrompt ? WORKER_SYSTEM + '\n\nEstilo adicional: ' + this.settings.workerPrompt : WORKER_SYSTEM;
    const msgs = [{ role: 'system', content: sys }];
    msgs.push({
      role: 'user',
      content: 'ORDEN DEL JEFE:\n' + order + '\n\nESPACIO DE TRABAJO: ' + this.workspace.summary() + (results.length ? '\n\nRESULTADOS RECIENTES:\n' + results.slice(-3).map((r, i) => (i + 1) + '. ' + truncate(r, 2500)).join('\n') : '')
    });
    return msgs;
  }

  async callBoss(goal, history) {
    const text = await chatCompletion(this.settings, this.settings.boss, this.bossMessages(goal, history), { temperature: 0.4 });
    const parsed = extractJson(text);
    if (!parsed || typeof parsed.order !== 'string') {
      return { status: 'continue', order: truncate(text, 1200) };
    }
    return { status: ['continue', 'done', 'blocked'].includes(parsed.status) ? parsed.status : 'continue', order: parsed.order };
  }

  async callWorker(order, results) {
    const text = await chatCompletion(this.settings, this.settings.worker, this.workerMessages(order, results), { temperature: 0.3 });
    const parsed = extractJson(text);
    if (!parsed || !parsed.action || !parsed.action.tool) {
      return { thought: 'Respuesta no estructurada, se reintenta con instrucción.', action: { tool: 'finish', args: { summary: truncate(text, 800) } } };
    }
    return {
      thought: typeof parsed.thought === 'string' ? parsed.thought : '',
      action: parsed.action
    };
  }

  async executeAction(action) {
    const tool = action.tool;
    const args = action.args || {};
    const ghToken = (this.settings.github || {}).token || '';
    try {
      if (tool === 'write_file') {
        if (typeof args.path !== 'string' || typeof args.content !== 'string') return 'ERROR: write_file requiere "path" y "content" (strings).';
        const saved = this.workspace.setFile(args.path, args.content);
        return 'OK: archivo "' + saved + '" guardado (' + args.content.length + ' caracteres).';
      }
      if (tool === 'read_file') {
        const content = this.workspace.getFile(args.path);
        if (content === undefined) return 'ERROR: no existe el archivo "' + args.path + '". Archivos: ' + (this.workspace.list().join(', ') || '(ninguno)');
        return truncate(content, 8000);
      }
      if (tool === 'list_files') {
        return this.workspace.list().length ? this.workspace.list().join('\n') : '(sin archivos)';
      }
      if (tool === 'run_js') {
        if (typeof args.code !== 'string') return 'ERROR: run_js requiere "code".';
        this.workspace.log('$ run_js (' + args.code.length + ' chars)');
        const out = await runJs(args.code);
        for (const l of out.logs || []) this.workspace.log('[' + l.level + '] ' + l.text);
        if (!out.ok) {
          this.workspace.log('ERROR: ' + out.error);
          return 'ERROR en run_js: ' + out.error + (out.logs && out.logs.length ? '\nLogs:\n' + out.logs.map(l => l.text).join('\n') : '');
        }
        this.workspace.log('OK result: ' + truncate(JSON.stringify(out.result), 200));
        return 'OK. Consola:\n' + ((out.logs || []).map(l => l.text).join('\n') || '(sin logs)') + '\nResultado: ' + truncate(JSON.stringify(out.result), 3000);
      }
      if (tool === 'web_search') {
        this.workspace.log('web_search: ' + args.query);
        return await webSearch(args);
      }
      if (tool === 'http_get') {
        if (typeof args.url !== 'string') return 'ERROR: http_get requiere "url".';
        this.workspace.log('GET ' + args.url);
        return await httpGet(args.url);
      }
      if (tool === 'github_search') {
        const q = String(args.query || '').trim();
        if (!q) return 'ERROR: github_search requiere "query".';
        this.workspace.log('github_search: ' + q);
        const data = await githubApi('/search/repositories?q=' + encodeURIComponent(q) + '&per_page=10&sort=stars', ghToken);
        if (!data.items || !data.items.length) return 'Sin resultados para "' + q + '".';
        return 'Repositorios encontrados:\n' + data.items.map((r, i) => (i + 1) + '. ' + r.full_name + ' ★' + r.stargazers_count + '\n   ' + (r.description || '(sin descripción)') + '\n   default branch: ' + r.default_branch).join('\n');
      }
      if (tool === 'github_read') {
        if (!args.repo || !args.path) return 'ERROR: github_read requiere "repo" (owner/name) y "path".';
        this.workspace.log('github_read: ' + args.repo + '/' + args.path);
        return await githubRead(args, ghToken);
      }
      if (tool === 'github_tree') {
        const repo = String(args.repo || '').replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '');
        if (!repo) return 'ERROR: github_tree requiere "repo" (owner/name).';
        this.workspace.log('github_tree: ' + repo);
        const info = await githubApi('/repos/' + repo, ghToken);
        const ref = args.ref || info.default_branch;
        const tree = await githubApi('/repos/' + repo + '/git/trees/' + encodeURIComponent(ref) + '?recursive=1', ghToken);
        const paths = (tree.tree || []).filter(t => t.type === 'blob').map(t => t.path).slice(0, 300);
        return 'Estructura de ' + repo + ' (rama ' + ref + '):\n' + paths.join('\n') + (tree.truncated ? '\n... [lista truncada]' : '');
      }
      if (tool === 'finish') {
        return { finished: true, summary: String(args.summary || 'Orden completada.') };
      }
      return 'ERROR: herramienta desconocida "' + tool + '". Usa write_file, read_file, list_files, run_js, web_search, http_get, github_search, github_read, github_tree o finish.';
    } catch (e) {
      return 'ERROR inesperado ejecutando ' + tool + ': ' + (e && e.message || e);
    }
  }

  async run(goal) {
    this.stopped = false;
    const history = [];
    try {
      for (let cycle = 1; cycle <= this.settings.maxCycles; cycle++) {
        if (this.stopped || this.shouldStop()) return this.emit({ type: 'stopped' });
        this.emit({ type: 'phase', phase: 'boss', cycle, maxCycles: this.settings.maxCycles });
        const boss = await this.callBoss(goal, history);
        this.emit({ type: 'boss', status: boss.status, order: boss.order, cycle });
        if (boss.status === 'done') {
          this.emit({ type: 'done', summary: boss.order });
          return;
        }
        if (boss.status === 'blocked') {
          this.emit({ type: 'blocked', reason: boss.order });
          return;
        }
        history.push('CICLO ' + cycle + ' — orden dada: ' + boss.order);
        const results = [];
        let finished = null;
        for (let step = 1; step <= this.settings.maxWorkerSteps; step++) {
          if (this.stopped || this.shouldStop()) return this.emit({ type: 'stopped' });
          this.emit({ type: 'phase', phase: 'worker', cycle, step, maxSteps: this.settings.maxWorkerSteps });
          const turn = await this.callWorker(boss.order, results);
          this.emit({ type: 'worker', thought: turn.thought, action: turn.action, cycle, step });
          const out = await this.executeAction(turn.action);
          if (out && typeof out === 'object' && out.finished) {
            finished = out.summary;
            this.emit({ type: 'worker-done', summary: out.summary, cycle });
            break;
          }
          results.push('Acción ' + turn.action.tool + ' → ' + truncate(out, 4000));
          this.emit({ type: 'result', tool: turn.action.tool, text: out, cycle, step });
        }
        if (!finished) finished = 'El Ejecutor llegó al límite de pasos de este ciclo. Últimos resultados:\n' + results.slice(-2).join('\n');
        history.push('CICLO ' + cycle + ' — resultado del Ejecutor: ' + truncate(finished, 2000));
      }
      this.emit({ type: 'max-cycles', maxCycles: this.settings.maxCycles });
    } catch (e) {
      this.emit({ type: 'error', message: e && e.message || String(e) });
    }
  }

  stop() {
    this.stopped = true;
  }
}
