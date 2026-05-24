import * as vscode from 'vscode';
import { buildNodeInfo } from './graph/analyzer';
import { buildGraph } from './graph/builder';
import { askAI } from './ai/client';
import { GraphData, AIMessage } from './types';
import { GraphWatcher } from './watcher';
import { getIndexingConfig } from './indexing';

export class PreBasePanel {
  public static currentPanel: PreBasePanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private graph: GraphData | undefined;
  private watcher: GraphWatcher | undefined;
  private conversation: AIMessage[] = [];
  private focusedNodeId: string | undefined;
  private readonly extensionUri: vscode.Uri;

  private constructor(panel: vscode.WebviewPanel, extensionUri: vscode.Uri) {
    this.panel = panel;
    this.extensionUri = extensionUri;

    this.panel.webview.html = this.getHtml();
    this.panel.webview.onDidReceiveMessage((msg) => this.handleMessage(msg));

    this.panel.onDidDispose(() => {
      this.watcher?.dispose();
      PreBasePanel.currentPanel = undefined;
    });
  }

  public static async createOrShow(extensionUri: vscode.Uri): Promise<void> {
    const column = vscode.window.activeTextEditor?.viewColumn ?? vscode.ViewColumn.One;

    if (PreBasePanel.currentPanel) {
      PreBasePanel.currentPanel.panel.reveal(column);
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      'prebaseGraph',
      'PreBase Graph',
      column,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(extensionUri, 'media')],
      }
    );

    PreBasePanel.currentPanel = new PreBasePanel(panel, extensionUri);
    await PreBasePanel.currentPanel.loadGraph();
  }

  public async refresh(): Promise<void> {
    await this.loadGraph();
  }

  private async loadGraph(): Promise<void> {
    const folder = vscode.workspace.workspaceFolders?.[0];
    if (!folder) {
      this.postMessage('status', { state: 'error', message: 'Open a workspace folder first.' });
      return;
    }

    const { includePatterns, excludePatterns, maxFiles } = getIndexingConfig();

    this.postMessage('status', { state: 'loading', message: 'Indexing project…' });

    try {
      this.graph = await buildGraph(folder.uri.fsPath, excludePatterns, includePatterns, maxFiles);
      this.postMessage('graphData', this.graph);
      const langs = this.graph.meta.languages?.length
        ? ` (${this.graph.meta.languages.join(', ')})`
        : '';
      this.postMessage('status', {
        state: 'ready',
        message: `Indexed ${this.graph.meta.fileCount} files${langs}`,
      });

      this.watcher?.dispose();
      this.watcher = new GraphWatcher(
        folder.uri.fsPath,
        includePatterns,
        excludePatterns,
        maxFiles,
        (graph, patch) => {
          this.graph = graph;
          if (patch) {
            this.postMessage('graphPatch', patch);
          } else {
            this.postMessage('graphData', graph);
          }
        },
        () => this.graph,
        (graph) => {
          this.graph = graph;
        }
      );
      this.watcher.start();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to build graph';
      this.postMessage('status', { state: 'error', message });
    }
  }

  private async handleMessage(message: { type: string; payload?: unknown }): Promise<void> {
    switch (message.type) {
      case 'nodeSelected': {
        const { nodeId } = (message.payload ?? {}) as { nodeId: string };
        this.focusedNodeId = nodeId;
        if (this.graph) {
          const info = buildNodeInfo(nodeId, this.graph);
          if (info) {
            this.postMessage('nodeInfo', info);
          }
        }
        break;
      }
      case 'askAI': {
        const { question, nodeId } = (message.payload ?? {}) as {
          question: string;
          nodeId?: string;
        };
        if (!this.graph) {
          this.postMessage('aiResponse', { text: 'Graph not loaded yet.', done: true });
          return;
        }

        const focusId = nodeId ?? this.focusedNodeId;
        let fullResponse = '';

        await askAI(question, this.graph, focusId, this.conversation, (text, done) => {
          if (text) {
            fullResponse += text;
            this.postMessage('aiResponse', { text, done: false });
          }
          if (done) {
            this.conversation.push({ role: 'user', content: question });
            if (fullResponse) {
              this.conversation.push({ role: 'assistant', content: fullResponse });
            }
            this.postMessage('aiResponse', { text: '', done: true });
          }
        });
        break;
      }
      case 'openFile': {
        const { filePath } = (message.payload ?? {}) as { filePath: string };
        if (filePath && !filePath.startsWith('external:')) {
          const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(filePath));
          await vscode.window.showTextDocument(doc);
        }
        break;
      }
      case 'requestRefresh':
        await this.refresh();
        break;
    }
  }

  private postMessage(type: string, payload: unknown): void {
    void this.panel.webview.postMessage({ type, payload });
  }

  private getHtml(): string {
    const nonce = getNonce();
    const scriptUri = this.panel.webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'media', 'webview.js')
    );
    const styleUri = this.panel.webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'media', 'styles.css')
    );

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${this.panel.webview.cspSource}; script-src 'nonce-${nonce}';" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="stylesheet" href="${styleUri}" />
  <title>PreBase</title>
</head>
<body>
  <div id="app">
    <header class="toolbar">
      <h1>PreBase</h1>
      <span id="status">Loading…</span>
      <button id="refresh-btn" type="button">Refresh</button>
    </header>
    <div class="layout">
      <main id="graph-container"></main>
      <aside class="sidebar">
        <section class="panel" id="info-panel">
          <h2>Node Info</h2>
          <div id="info-content"><p class="muted">Click a node to inspect it.</p></div>
        </section>
        <section class="panel" id="ai-panel">
          <h2>AI Assistant</h2>
          <div id="chat-messages"></div>
          <form id="chat-form">
            <textarea id="chat-input" rows="3" placeholder="Ask about this codebase…"></textarea>
            <button type="submit">Send</button>
          </form>
        </section>
      </aside>
    </div>
  </div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}

function getNonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let nonce = '';
  for (let i = 0; i < 32; i++) {
    nonce += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return nonce;
}
