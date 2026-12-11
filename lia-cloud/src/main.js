import { loadSettings, saveSettings, resetSettings, DEFAULT_SETTINGS } from './storage.js';
import { PROVIDERS, chatCompletion, isReady, ProviderError } from './providers.js';
import { Workspace, truncate } from './workspace.js';
import { Agent } from './agent.js';

const $ = (id) => document.getElementById(id);

const settings = loadSettings();
const workspace = new Workspace();
let mode = 'chat';
let chatBusy = false;
let agentBusy = false;
let stopFlag = false;
let activeFile = null;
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

function modelOptions(providerId, selectedId) {
  const p = PROVIDERS[providerId];
  const ids = [...p.models, ...extraModels(providerId)];
  if (selectedId && !ids.includes(selectedId)) ids.push(selectedId);
  return ids;
}

function fillProviderSelect(sel, current) {
  sel.innerHTML = '';
  for (const [id, p] of Object.entries(PROVIDERS)) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = p.label;
    sel.appendChild(opt);
  }
  sel.value = current;
}

function fillModelSelect(sel, providerId, currentId) {
  sel.innerHTML = '';
  for (const id of modelOptions(providerId, currentId)) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = id;
    sel.appendChild(opt);
  }
  sel.value = currentId || modelOptions(providerId, currentId)[0];
}

function syncCustomInput(customEl, providerId, currentId) {
  const known = PROVIDERS[providerId].models.includes(currentId);
  const isCustom = PROVIDERS[providerId].customModel && (!currentId || !known);
  customEl.classList.toggle('hidden', !isCustom);
  if (isCustom) customEl.value = currentId || '';
}

function wireRole(providerEl, modelEl, customEl, key, agentSelect) {
  fillProviderSelect(providerEl, settings[key].provider);
  fillModelSelect(modelEl, settings[key].provider, settings[key].id);
  syncCustomInput(customEl, settings[key].provider, settings[key].id);
  providerEl.addEventListener('change', () => {
    settings[key] = { provider: providerEl.value, id: modelOptions(providerEl.value, null)[0] };
    fillModelSelect(modelEl, providerEl.value, settings[key].id);
    syncCustomInput(customEl, providerEl.value, settings[key].id);
    saveSettings(settings);
    if (agentSelect) refreshAgentSelects();
    refreshReady();
  });
  modelEl.addEventListener('change', () => {
    customEl.classList.add('hidden');
    settings[key].id = modelEl.value;
    saveSettings(settings);
    if (agentSelect) refreshAgentSelects();
  });
  customEl.addEventListener('change', () => {
    const v = customEl.value.trim();
    if (v) {
      settings[key].id = v;
      saveSettings(settings);
      if (agentSelect) refreshAgentSelects();
    }
  });
}

function refreshAgentSelects() {
  for (const [sel, key] of [[$('sel-boss'), 'boss'], [$('sel-worker'), 'worker']]) {
    const conf = settings[key];
    const ready = isReady(settings, conf);
    sel.textContent = '';
    const opt = document.createElement('option');
    opt.value = conf.provider + '/' + conf.id;
    opt.textContent = (ready ? '' : '⚠ ') + PROVIDERS[conf.provider].label + ' · ' + conf.id;
    sel.appendChild(opt);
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
    dot.dataset.provider = id;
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
        refreshAgentSelects();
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
        rebuildRoleSelects();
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
        refreshAgentSelects();
        refreshReady();
      });
      block.appendChild(keyInput);
    }
    form.appendChild(block);
  }
}

function rebuildRoleSelects() {
  wireRoleStatic();
}

function wireRoleStatic() {
  const defs = [
    [$('set-chat-provider'), $('set-chat-model'), $('set-chat-model-custom'), 'model'],
    [$('set-boss-provider'), $('set-boss-model'), $('set-boss-model-custom'), 'boss'],
    [$('set-worker-provider'), $('set-worker-model'), $('set-worker-model-custom'), 'worker']
  ];
  for (const [p, m, c, key] of defs) {
    p.onchange = null;
    m.onchange = null;
    c.onchange = null;
    p.value = settings[key].provider;
    fillModelSelect(m, settings[key].provider, settings[key].id);
    syncCustomInput(c, settings[key].provider, settings[key].id);
    p.addEventListener('change', () => {
      settings[key] = { provider: p.value, id: modelOptions(p.value, null)[0] };
      fillModelSelect(m, p.value, settings[key].id);
      syncCustomInput(c, p.value, settings[key].id);
      saveSettings(settings);
      refreshAgentSelects();
      refreshReady();
    });
    m.addEventListener('change', () => {
      c.classList.add('hidden');
      settings[key].id = m.value;
      saveSettings(settings);
      refreshAgentSelects();
    });
    c.addEventListener('change', () => {
      const v = c.value.trim();
      if (v) {
        settings[key].id = v;
        saveSettings(settings);
        refreshAgentSelects();
      }
    });
  }
}

function refreshReady() {
  const ok = isReady(settings, settings.model);
  $('btn-send').disabled = !ok;
  if (!ok) {
    $('chat-input').placeholder = 'Configura una API key en ⚙ Ajustes para empezar';
  } else {
    $('chat-input').placeholder = 'Escribe tu mensaje...';
  }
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
    addMessage('assistant', reply, PROVIDERS[settings.model.provider].label + ' · ' + settings.model.id);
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
    card.classList.add('result');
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
  if (action.tool === 'write_file') return 'write_file → ' + a.path + ' (' + String(a.content || '').length + ' chars)';
  if (action.tool === 'read_file') return 'read_file → ' + a.path;
  if (action.tool === 'list_files') return 'list_files';
  if (action.tool === 'run_js') return 'run_js:\n' + truncate(String(a.code || ''), 400);
  if (action.tool === 'http_get') return 'http_get → ' + a.url;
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
        feedCard('err', 'LÍMITE DE CICLOS', 'Se alcanzó el máximo de ' + ev.maxCycles + ' ciclos sin marcar la meta como completada. Puedes aumentar el límite en Ajustes o refinar la meta.');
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

function downloadFile(path, content) {
  const blob = new Blob([content], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = path.split('/').pop() || 'archivo.txt';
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
  if (tab === 'files') refreshWorkspaceUI();
  if (tab === 'console') refreshWorkspaceUI();
}

function setMode(next) {
  mode = next;
  $('mode-chat').classList.toggle('active', next === 'chat');
  $('mode-agent').classList.toggle('active', next === 'agent');
  $('view-chat').classList.toggle('hidden', next !== 'chat');
  $('view-agent').classList.toggle('hidden', next !== 'agent');
}

function openSettings() {
  buildProvidersForm();
  wireRoleStatic();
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
  saveSettings(settings);
  $('settings-modal').classList.add('hidden');
  refreshAgentSelects();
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
  $('btn-send').addEventListener('click', sendChat);
  $('chat-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendChat();
    }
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
  $('btn-file-close').addEventListener('click', () => {
    $('file-viewer').classList.add('hidden');
    activeFile = null;
  });
  $('btn-file-dl').addEventListener('click', () => {
    if (activeFile) downloadFile(activeFile, workspace.getFile(activeFile) || '');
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
  window.addEventListener('unhandledrejection', (e) => {
    console.error(e.reason);
  });
}

function boot() {
  const fatal = $('fatal');
  try {
    wire();
    wireRoleStatic();
    refreshAgentSelects();
    refreshWorkspaceUI();
    renderChatHistory();
    refreshReady();
    if (!chatMessages.length) {
      addMessage('assistant', '¡Hola! Soy Lía Cloud. Configura tus API keys en ⚙ Ajustes (Gemini, Grok, DeepSeek, Qwen u OpenRouter) y empieza a chatear.\n\nEn el modo **Agente** pones una meta y dos modelos trabajan solos: el Jefe planifica y el Ejecutor crea archivos, ejecuta JavaScript y consulta la web hasta cumplirla.');
    }
  } catch (e) {
    fatal.textContent = 'Error al iniciar Lía Cloud:\n' + (e && e.stack || e);
    fatal.classList.remove('hidden');
  }
}

window.addEventListener('error', (e) => {
  const fatal = $('fatal');
  if (fatal && !fatal.classList.contains('hidden')) return;
});

boot();
