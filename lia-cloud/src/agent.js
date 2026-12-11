import { chatCompletion } from './providers.js';
import { runJs } from './sandbox.js';
import { truncate } from './workspace.js';

export const BOSS_SYSTEM = `Eres el Jefe del sistema Lia Cloud. El usuario te da una META y tú diriges a un Ejecutor (otro modelo de IA) que tiene herramientas: archivos, consola JavaScript y acceso web limitado. Tu trabajo es dividir la meta en órdenes CONCRETAS, CORTAS y VERIFICABLES, una a la vez, y decidir si se terminó.

Responde ÚNICAMENTE con un objeto JSON válido, sin texto extra, sin markdown:
{"status":"continue","order":"<una orden concreta para el Ejecutor>"}

Estados posibles:
- "continue": la meta aún no está lista, da la siguiente orden.
- "done": la meta está cumplida según los resultados recibidos.
- "blocked": falta información o es imposible; explica en "order".

Reglas:
- Una orden = un paso pequeño (crear un archivo, escribir una función, probar algo).
- Revisa los resultados de las acciones antes de decidir el siguiente paso.
- Si el Ejecutor cometió un error, corrígelo en la siguiente orden con detalle exacto.
- No repitas órdenes ya completadas con éxito.`;

export const WORKER_SYSTEM = `Eres el Ejecutor del sistema Lia Cloud. Recibes UNA orden del Jefe y la cumples usando herramientas, UNA acción por turno. Eres autónomo: nadie pulsa botones por ti, tú ejecutas.

Herramientas disponibles (argumentos exactos):
- write_file: {"path":"ruta/archivo.ext","content":"contenido completo"}
- read_file: {"path":"ruta/archivo.ext"}
- list_files: {}
- run_js: {"code":"código JavaScript que se ejecuta en sandbox sin acceso a red ni DOM"}
- http_get: {"url":"https://..."} (devuelve texto de la página)
- finish: {"summary":"resumen de lo cumplido"} cuando la orden está completa

Responde ÚNICAMENTE con un objeto JSON válido, sin texto extra, sin markdown:
{"thought":"razonamiento breve en español","action":{"tool":"nombre","args":{...}}}

Reglas:
- Para escribir código o documentos usa SIEMPRE write_file con el contenido completo (no fragmentos ni "...").
- Usa run_js para probar/calcular/verificar antes de dar algo por hecho.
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
      if (tool === 'http_get') {
        if (typeof args.url !== 'string') return 'ERROR: http_get requiere "url".';
        this.workspace.log('GET ' + args.url);
        return await httpGet(args.url);
      }
      if (tool === 'finish') {
        return { finished: true, summary: String(args.summary || 'Orden completada.') };
      }
      return 'ERROR: herramienta desconocida "' + tool + '". Usa write_file, read_file, list_files, run_js, http_get o finish.';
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

async function httpGet(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return 'ERROR: URL inválida: ' + url;
  }
  const attempts = [
    async () => {
      const res = await fetch(u.href);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    },
    async () => {
      const res = await fetch('https://r.jina.ai/' + u.href);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    },
    async () => {
      const res = await fetch('https://api.allorigins.win/raw?url=' + encodeURIComponent(u.href));
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    }
  ];
  for (const attempt of attempts) {
    try {
      const text = await attempt();
      return 'OK (' + text.length + ' caracteres):\n' + truncate(text, 8000);
    } catch {}
  }
  return 'ERROR: no se pudo descargar ' + url + ' (CORS o red). Prueba otra URL o continúa con lo que sabes.';
}
