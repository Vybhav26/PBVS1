const vscode = acquireVsCodeApi();

export function sendMessage(type, payload = {}) {
  vscode.postMessage({ type, payload });
}

export function onMessage(handler) {
  window.addEventListener('message', (event) => {
    handler(event.data);
  });
}
