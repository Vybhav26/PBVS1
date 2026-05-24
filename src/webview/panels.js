import { sendMessage } from './bridge.js';

const statusEl = () => document.getElementById('status');
const infoEl = () => document.getElementById('info-content');
const chatEl = () => document.getElementById('chat-messages');
const chatForm = () => document.getElementById('chat-form');
const chatInput = () => document.getElementById('chat-input');
const refreshBtn = () => document.getElementById('refresh-btn');

let selectedNodeId = null;
let streamingMessage = null;

export function initPanels() {
  refreshBtn()?.addEventListener('click', () => {
    sendMessage('requestRefresh');
  });

  chatForm()?.addEventListener('submit', (event) => {
    event.preventDefault();
    const input = chatInput();
    const question = input?.value.trim();
    if (!question) return;

    appendChat('user', question);
    input.value = '';
    streamingMessage = appendChat('assistant', '');
    sendMessage('askAI', { question, nodeId: selectedNodeId ?? undefined });
  });
}

export function setStatus(state, message) {
  const el = statusEl();
  if (el) {
    el.textContent = message;
    el.dataset.state = state;
  }
}

export function renderNodeInfo(info) {
  selectedNodeId = info.nodeId;
  const el = infoEl();
  if (!el) return;

  el.innerHTML = `
    <div class="info-card">
      <h3>${escapeHtml(info.label)}</h3>
      <p class="path">${escapeHtml(info.relativePath)}</p>
      <div class="badges">
        <span class="badge type-${info.type}">${info.type}</span>
        <span class="badge risk-${info.riskScore}">risk: ${info.riskScore}</span>
      </div>
      <div class="info-section">
        <h4>Imports (${info.imports.length})</h4>
        <ul>${info.imports.map((i) => `<li>${escapeHtml(i)}</li>`).join('') || '<li class="muted">None</li>'}</ul>
      </div>
      <div class="info-section">
        <h4>Imported by (${info.importedBy.length})</h4>
        <ul>${info.importedBy.map((i) => `<li>${escapeHtml(i)}</li>`).join('') || '<li class="muted">None</li>'}</ul>
      </div>
      <button type="button" id="open-file-btn">Open file</button>
    </div>
  `;

  document.getElementById('open-file-btn')?.addEventListener('click', () => {
    sendMessage('openFile', { filePath: info.nodeId });
  });
}

export function appendAIChunk(text, done) {
  if (!streamingMessage) {
    streamingMessage = appendChat('assistant', '');
  }

  if (text) {
    streamingMessage.textContent += text;
    chatEl()?.scrollTo(0, chatEl().scrollHeight);
  }

  if (done) {
    streamingMessage = null;
  }
}

function appendChat(role, text) {
  const container = chatEl();
  if (!container) return null;

  const msg = document.createElement('div');
  msg.className = `chat-msg chat-${role}`;
  msg.textContent = text;
  container.appendChild(msg);
  container.scrollTop = container.scrollHeight;
  return msg;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
