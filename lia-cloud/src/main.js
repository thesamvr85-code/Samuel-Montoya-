import { loadSettings, saveSettings, resetSettings } from './storage.js';
import { PROVIDERS, chatCompletion, isReady, ProviderError } from './providers.js';
import { Workspace, truncate, exportZip } from './workspace.js';
import { Agent } from './agent.js';

const $ = (id) => document.getElementById(id);

const settings = loadSettings();
const workspace = new Workspace();
let mode = 'chat';
let chatBusy = false;
let agentBusy = false;
let stopFlag = false;
let activeFile = null;
let pickerTarget = 'model';
let chatMessages = loadChat();

function loadChat() {
  try {
    const raw = localStorage.getItem('liacloud.chat.v1');
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.slice(-60) : [];
  } catch {
    return [];
  }
}

function saveChat() {
  try {
    localStorage.setItem('liacloud.chat.v1', JSON.stringify(chatMessages.slice(-60)));
  } catch {}
}

function toast(text, ms = 2600) {
  const el = $('toast');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), ms);
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderMarkdown(text) {
  const parts = String(text).split(/```/);
  let html = '';
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 1) {
      const body = parts[i].replace(/^[\w-]*\n/, '');
      html += '<pre>' + escapeHtml(body) + '</pre>';
    } else {
      let seg = escapeHtml(parts[i]);
      seg = seg.replace(/`([^`\n]+)`/g, '<code class="inline">$1</code>');
      seg = seg.replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
      seg = seg.replace(/^### (.+)$/gm, '<b>$1</b>');
      seg = seg.replace(/^## (.+)$/gm, '<b>$1</b>');
      seg = seg.replace(/^# (.+)$/gm, '<b>$1</b>');
      html += seg;
    }
  }
  return html;
}

function extraModels(providerId) {
  const extra = (settings.providers[providerId] || {}).extra || '';
  return extra.split(',').map(s => s.trim()).filter(Boolean);
}

function refreshModelPill() {
  const sel = settings.model;
  const ready = isReady(settings, sel);
  $('model-pill-dot').classList.toggle('on', ready);
  $('model-pill-label').textContent = PROVIDERS[sel.provider].label.split(' ')[0] + ' · ' + sel.id;
}

function refreshTeamPills() {
  for (const key of ['boss', 'worker']) {
    const sel = settings[key];
    const pill = $(key === 'boss' ? 'pill-boss' : 'pill-worker');
    const labelEl = pill.querySelector('span:not(.team-tag):not(.chev)');
    const ready = isReady(settings, sel);
    labelEl.textContent = (ready ? '' : '⚠ ') + PROVIDERS[sel.provider].label.split(' ')[0] + ' · ' + sel.id;
    let dot = pill.querySelector('.pb-dot');
    if (!dot) {
      dot = document.createElement('span');
      dot.className = 'pb-dot';
      pill.insertBefore(dot, pill.firstChild);
    }
    dot.classList.toggle('on', ready);
  }
}

function openPicker(target) {
  pickerTarget = target;
  $('picker-title').textContent = target === 'model' ? 'Modelo de chat' : target === 'boss' ? 'Modelo Jefe (planifica)' : 'Modelo Ejecutor (actúa)';
  renderPicker();
  $('picker-modal').classList.remove('hidden');
}

function closePicker() {
  $('picker-modal').classList.add('hidden');
}

function renderPicker() {
  const current = settings[pickerTarget];
  const list = $('picker-list');
  list.innerHTML = '';
  for (const [pid, p] of Object.entries(PROVIDERS)) {
    const group = document.createElement('div');
    group.className = 'picker-group';
    const head = document.createElement('div');
    head.className = 'picker-provider';
    const dot = document.createElement('span');
    dot.className = 'pb-dot' + ((settings.providers[pid] || {}).key ? ' on' : '');
    const name = document.createElement('span');
    name.textContent = p.label;
    head.appendChild(dot);
    head.appendChild(name);
    group.appendChild(head);
    const models = document.createElement('div');
    models.className = 'picker-models';
    const ids = [...p.models, ...extraModels(pid)];
    for (const id of ids) {
      const btn = document.createElement('button');
      btn.className = 'picker-model' + (current.provider === pid && current.id === id ? ' current' : '');
      btn.textContent = id;
      btn.addEventListener('click', () => {
        settings[pickerTarget] = { provider: pid, id };
        saveSettings(settings);
        refreshModelPill();
        refreshTeamPills();
        closePicker();
      });
      models.appendChild(btn);
    }
    const customRow = document.createElement('div');
    customRow.className = 'picker-custom';
    const input = document.createElement('input');
    input.placeholder = 'otro modelo (' + pid + ')';
    input.autocomplete = 'off';
    const btn = document.createElement('button');
    btn.className = 'mini glass-btn';
    btn.textContent = 'Usar';
    btn.addEventListener('click', () => {
      const v = input.value.trim();
      if (!v) return;
      if (!extraModels(pid).includes(v)) {
        settings.providers[pid].extra = ((settings.providers[pid].extra || '') + ', ' + v).replace(/^, /, '');
      }
      settings[pickerTarget] = { provider: pid, id: v };
      saveSettings(settings);
      refreshModelPill();
      refreshTeamPills();
      closePicker();
    });
    customRow.appendChild(input);
    customRow.appendChild(btn);
    models.appendChild(customRow);
    group.appendChild(models);
    list.appendChild(group);
  }
}

function buildProvidersForm() {
  const form = $('providers-form');
  form.innerHTML = '';
  for (const [id, p] of Object.entries(PROVIDERS)) {
    const conf = settings.providers[id];
    const block = document.createElement('div');
    block.className = 'provider-block';
    const head = document.createElement('div');
    head.className = 'pb-head';
    const dot = document.createElement('span');
    dot.className = 'pb-dot' + (conf.key ? ' on' : '');
    const name = document.createElement('span');
    name.textContent = p.label;
    head.appendChild(dot);
    head.appendChild(name);
    block.appendChild(head);
    if (id !== 'custom') {
      const keyInput = document.createElement('input');
      keyInput.type = 'password';
      keyInput.placeholder = p.keyHint;
      keyInput.value = conf.key;
      keyInput.autocomplete = 'off';
      keyInput.addEventListener('change', () => {
        conf.key = keyInput.value.trim();
        saveSettings(settings);
        dot.classList.toggle('on', !!conf.key);
        refreshModelPill();
        refreshTeamPills();
        refreshReady();
      });
      block.appendChild(keyInput);
      const extra = document.createElement('input');
      extra.placeholder = 'Modelos extra separados por coma (opcional)';
      extra.value = conf.extra || '';
      extra.autocomplete = 'off';
      extra.addEventListener('change', () => {
        conf.extra = extra.value.trim();
        saveSettings(settings);
      });
      block.appendChild(extra);
    } else {
      const base = document.createElement('input');
      base.placeholder = 'https://mi-servidor/v1 (OpenAI-compatible)';
      base.value = conf.base || '';
      base.autocomplete = 'off';
      base.addEventListener('change', () => {
        conf.base = base.value.trim();
        saveSettings(settings);
      });
      block.appendChild(base);
      const keyInput = document.createElement('input');
      keyInput.type = 'password';
      keyInput.placeholder = 'API key';
      keyInput.value = conf.key;
      keyInput.autocomplete = 'off';
      keyInput.addEventListener('change', () => {
        conf.key = keyInput.value.trim();
        saveSettings(settings);
        dot.classList.toggle('on', !!conf.key);
        refreshModelPill();
        refreshTeamPills();
        refreshReady();
      });
      block.appendChild(keyInput);
    }
    form.appendChild(block);
  }
}

function refreshReady() {
  const ok = isReady(settings, settings.model);
  $('btn-send').disabled = !ok;
  $('chat-input').placeholder = ok ? 'Escribe tu mensaje...' : 'Configura una API key en ⚙ Ajustes';
}

function addMessage(role, text, providerLabel) {
  chatMessages.push({ role, text });
  saveChat();
  const wrap = document.createElement('div');
  wrap.className = 'msg ' + role;
  if (role === 'assistant') {
    const head = document.createElement('div');
    head.className = 'msg-head';
    head.textContent = providerLabel || 'Lía';
    wrap.appendChild(head);
  }
  const body = document.createElement('div');
  body.innerHTML = renderMarkdown(text);
  wrap.appendChild(body);
  const copy = document.createElement('button');
  copy.className = 'msg-copy';
  copy.textContent = 'Copiar';
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = '¡Copiado!';
      setTimeout(() => { copy.textContent = 'Copiar'; }, 1400);
    } catch {
      toast('No se pudo copiar');
    }
  });
  wrap.appendChild(copy);
  $('messages').appendChild(wrap);
  $('messages').scrollTop = $('messages').scrollHeight;
  return wrap;
}

function renderChatHistory() {
  $('messages').innerHTML = '';
  for (const m of chatMessages) {
    addMessage(m.role, m.text);
  }
}

async function sendChat() {
  if (chatBusy || agentBusy) return;
  const input = $('chat-input');
  const text = input.value.trim();
  if (!text) return;
  if (!isReady(settings, settings.model)) {
    toast('Configura una API key en ⚙ Ajustes');
    return;
  }
  input.value = '';
  input.style.height = 'auto';
  addMessage('user', text);
  chatBusy = true;
  $('btn-send').disabled = true;
  const waiting = addMessage('assistant', 'Pensando…');
  try {
    const msgs = [
      { role: 'system', content: 'Eres Lía Cloud, una asistente de desarrollo precisa y directa. Respondes en español, con ejemplos de código cuando aporten valor.' },
      ...chatMessages.slice(-20).map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }))
    ];
    const reply = await chatCompletion(settings, settings.model, msgs);
    waiting.remove();
    chatMessages.pop();
    addMessage('assistant', reply, PROVIDERS[settings.model.provider].label.split(' ')[0] + ' · ' + settings.model.id);
  } catch (e) {
    waiting.remove();
    chatMessages.pop();
    const msg = e instanceof ProviderError ? e.message : 'Error inesperado: ' + (e && e.message || e);
    addMessage('error', msg);
  } finally {
    chatBusy = false;
    refreshReady();
    $('chat-input').focus();
  }
}

function feedCard(cls, headText, bodyText, mono) {
  const card = document.createElement('div');
  card.className = 'feed-item ' + cls;
  const head = document.createElement('div');
  head.className = 'feed-head';
  head.textContent = headText;
  card.appendChild(head);
  const body = document.createElement('div');
  if (mono) {
    body.textContent = bodyText;
  } else {
    body.innerHTML = renderMarkdown(bodyText);
  }
  card.appendChild(body);
  $('tab-feed').appendChild(card);
  $('tab-feed').scrollTop = $('tab-feed').scrollHeight;
  return card;
}

function describeAction(action) {
  const a = action.args || {};
  if (action.tool === 'write_file') return 'write_file → ' + a.path + ' (' + String(a.content || '').length + ' caracteres)';
  if (action.tool === 'read_file') return 'read_file → ' + a.path;
  if (action.tool === 'list_files') return 'list_files';
  if (action.tool === 'run_js') return 'run_js:\n' + truncate(String(a.code || ''), 400);
  if (action.tool === 'web_search') return 'web_search → "' + a.query + '"';
  if (action.tool === 'http_get') return 'http_get → ' + a.url;
  if (action.tool === 'github_search') return 'github_search → "' + a.query + '"';
  if (action.tool === 'github_read') return 'github_read → ' + a.repo + '/' + a.path;
  if (action.tool === 'github_tree') return 'github_tree → ' + a.repo;
  if (action.tool === 'finish') return 'finish: ' + (a.summary || '');
  return action.tool + ' ' + truncate(JSON.stringify(a), 200);
}

function setAgentStatus(text) {
  $('agent-status').textContent = text;
}

async function runAgent() {
  if (agentBusy || chatBusy) return;
  const goal = $('agent-goal').value.trim();
  if (!goal) {
    toast('Escribe la meta para el equipo');
    return;
  }
  if (!isReady(settings, settings.boss) || !isReady(settings, settings.worker)) {
    toast('Configura API keys para Jefe y Ejecutor en ⚙ Ajustes');
    return;
  }
  agentBusy = true;
  stopFlag = false;
  $('btn-agent-run').classList.add('hidden');
  $('btn-agent-stop').classList.remove('hidden');
  $('tab-feed').innerHTML = '';
  switchTab('feed');
  feedCard('status', 'plan', 'Meta: ' + goal + '\nJefe: ' + settings.boss.id + ' · Ejecutor: ' + settings.worker.id);
  const agent = new Agent({
    settings,
    workspace,
    shouldStop: () => stopFlag,
    onEvent: (ev) => {
      if (ev.type === 'phase') {
        setAgentStatus(ev.phase === 'boss'
          ? 'Ciclo ' + ev.cycle + '/' + ev.maxCycles + ' — el Jefe está pensando…'
          : 'Ciclo ' + ev.cycle + ' — Ejecutor paso ' + ev.step + '/' + ev.maxSteps);
      } else if (ev.type === 'boss') {
        feedCard('boss', 'Jefe · ' + ev.status.toUpperCase() + ' (ciclo ' + ev.cycle + ')', ev.order);
        switchTab('feed');
      } else if (ev.type === 'worker') {
        feedCard('worker', 'Ejecutor · ' + ev.action.tool + ' (paso ' + ev.step + ')', (ev.thought ? ev.thought + '\n\n' : '') + describeAction(ev.action));
        switchTab('feed');
      } else if (ev.type === 'result') {
        feedCard('result', 'Resultado · ' + ev.tool, truncate(ev.text, 2500), true);
      } else if (ev.type === 'worker-done') {
        feedCard('done', 'Ejecutor terminó la orden', ev.summary);
      } else if (ev.type === 'done') {
        feedCard('done', 'META CUMPLIDA', ev.summary);
        setAgentStatus('Terminado');
      } else if (ev.type === 'blocked') {
        feedCard('err', 'BLOQUEADO', ev.reason);
        setAgentStatus('Bloqueado');
      } else if (ev.type === 'stopped') {
        feedCard('status', 'detenido', 'El equipo fue detenido.');
        setAgentStatus('Detenido');
      } else if (ev.type === 'max-cycles') {
        feedCard('err', 'LÍMITE DE CICLOS', 'Se alcanzó el máximo de ' + ev.maxCycles + ' ciclos sin marcar la meta como completada. Aumenta el límite en Ajustes o refina la meta.');
        setAgentStatus('Límite alcanzado');
      } else if (ev.type === 'error') {
        feedCard('err', 'ERROR', ev.message);
        setAgentStatus('Error');
      }
    }
  });
  try {
    await agent.run(goal);
  } finally {
    agentBusy = false;
    $('btn-agent-run').classList.remove('hidden');
    $('btn-agent-stop').classList.add('hidden');
    refreshWorkspaceUI();
  }
}

function refreshWorkspaceUI() {
  const list = $('files-list');
  list.innerHTML = '';
  for (const path of workspace.list()) {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = path;
    const size = document.createElement('span');
    size.textContent = (workspace.getFile(path) || '').length + ' B';
    li.appendChild(name);
    li.appendChild(size);
    li.addEventListener('click', () => openFile(path));
    list.appendChild(li);
  }
  if (!workspace.list().length) {
    const li = document.createElement('li');
    li.textContent = '(sin archivos aún — el Ejecutor los creará)';
    list.appendChild(li);
  }
  const lines = workspace.consoleLines;
  $('console-view').textContent = lines.length ? lines.join('\n') : '(sin actividad)';
  if (activeFile) {
    const content = workspace.getFile(activeFile);
    if (content === undefined) {
      activeFile = null;
      $('file-viewer').classList.add('hidden');
    } else {
      $('file-viewer-code').textContent = content;
    }
  }
}

function openFile(path) {
  activeFile = path;
  $('file-viewer').classList.remove('hidden');
  $('file-viewer-name').textContent = path;
  $('file-viewer-code').textContent = workspace.getFile(path) || '';
}

function downloadBlob(name, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

function switchTab(tab) {
  for (const b of document.querySelectorAll('.tab')) {
    b.classList.toggle('active', b.dataset.tab === tab);
  }
  $('tab-feed').classList.toggle('hidden', tab !== 'feed');
  $('tab-files').classList.toggle('hidden', tab !== 'files');
  $('tab-console').classList.toggle('hidden', tab !== 'console');
  if (tab === 'files' || tab === 'console') refreshWorkspaceUI();
}

function setMode(next) {
  mode = next;
  void mode;
  $('mode-chat').classList.toggle('active', next === 'chat');
  $('mode-agent').classList.toggle('active', next === 'agent');
  $('view-chat').classList.toggle('hidden', next !== 'chat');
  $('view-agent').classList.toggle('hidden', next !== 'agent');
}

function openSettings() {
  buildProvidersForm();
  $('set-gh-token').value = (settings.github || {}).token || '';
  $('set-temperature').value = settings.temperature;
  $('set-max-cycles').value = settings.maxCycles;
  $('set-max-steps').value = settings.maxWorkerSteps;
  $('set-boss-prompt').value = settings.bossPrompt;
  $('set-worker-prompt').value = settings.workerPrompt;
  $('settings-modal').classList.remove('hidden');
}

function closeSettings() {
  const t = parseFloat($('set-temperature').value);
  const c = parseInt($('set-max-cycles').value, 10);
  const s = parseInt($('set-max-steps').value, 10);
  if (!isNaN(t)) settings.temperature = Math.min(2, Math.max(0, t));
  if (!isNaN(c)) settings.maxCycles = Math.min(40, Math.max(1, c));
  if (!isNaN(s)) settings.maxWorkerSteps = Math.min(20, Math.max(1, s));
  settings.bossPrompt = $('set-boss-prompt').value.trim();
  settings.workerPrompt = $('set-worker-prompt').value.trim();
  settings.github = { token: $('set-gh-token').value.trim() };
  saveSettings(settings);
  $('settings-modal').classList.add('hidden');
  refreshTeamPills();
  refreshReady();
}

function wire() {
  $('mode-chat').addEventListener('click', () => setMode('chat'));
  $('mode-agent').addEventListener('click', () => setMode('agent'));
  $('btn-settings').addEventListener('click', openSettings);
  $('btn-settings-close').addEventListener('click', closeSettings);
  $('settings-modal').addEventListener('click', (e) => {
    if (e.target === $('settings-modal')) closeSettings();
  });
  $('model-pill').addEventListener('click', () => openPicker('model'));
  $('pill-boss').addEventListener('click', () => openPicker('boss'));
  $('pill-worker').addEventListener('click', () => openPicker('worker'));
  $('picker-close').addEventListener('click', closePicker);
  $('picker-modal').addEventListener('click', (e) => {
    if (e.target === $('picker-modal')) closePicker();
  });
  $('btn-send').addEventListener('click', sendChat);
  $('chat-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendChat();
    }
  });
  $('chat-input').addEventListener('input', () => {
    const el = $('chat-input');
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  });
  $('btn-agent-run').addEventListener('click', runAgent);
  $('btn-agent-stop').addEventListener('click', () => { stopFlag = true; });
  for (const b of document.querySelectorAll('.tab')) {
    b.addEventListener('click', () => switchTab(b.dataset.tab));
  }
  $('btn-ws-clear').addEventListener('click', () => {
    if (confirm('¿Vaciar todo el espacio de trabajo?')) {
      workspace.clear();
      refreshWorkspaceUI();
    }
  });
  $('btn-ws-export').addEventListener('click', () => {
    const blob = exportZip(workspace);
    if (!blob) {
      toast('No hay archivos para exportar');
      return;
    }
    downloadBlob('lia-cloud-workspace.zip', blob);
  });
  $('btn-file-close').addEventListener('click', () => {
    $('file-viewer').classList.add('hidden');
    activeFile = null;
  });
  $('btn-file-dl').addEventListener('click', () => {
    if (!activeFile) return;
    downloadBlob(activeFile.split('/').pop() || 'archivo.txt', new Blob([workspace.getFile(activeFile) || ''], { type: 'text/plain' }));
  });
  $('btn-file-copy').addEventListener('click', async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(workspace.getFile(activeFile) || '');
      toast('Copiado');
    } catch {
      toast('No se pudo copiar');
    }
  });
  $('btn-reset').addEventListener('click', () => {
    if (!confirm('Esto borra API keys, chats y archivos. ¿Continuar?')) return;
    resetSettings();
    localStorage.removeItem('liacloud.chat.v1');
    localStorage.removeItem('liacloud.ws.v1');
    location.reload();
  });
  workspace.onChange(refreshWorkspaceUI);
}

function boot() {
  const fatal = $('fatal');
  try {
    wire();
    refreshModelPill();
    refreshTeamPills();
    refreshWorkspaceUI();
    renderChatHistory();
    refreshReady();
    if (!chatMessages.length) {
      addMessage('assistant', '¡Hola! Soy **Lía Cloud**.\n\n1. Toca el selector de arriba y elige tu modelo.\n2. Si aún no tienes clave, abre ⚙ Ajustes y pega tu API key (Gemini tiene nivel gratuito).\n3. En el modo **Agente**, el Jefe planifica y el Ejecutor trabaja solo: crea archivos, ejecuta JavaScript, busca en la web y lee repos de GitHub hasta cumplir tu meta.');
    }
  } catch (e) {
    fatal.textContent = 'Error al iniciar Lía Cloud:\n' + (e && e.stack || e);
    fatal.classList.remove('hidden');
  }
}

window.addEventListener('error', () => {});

boot();
