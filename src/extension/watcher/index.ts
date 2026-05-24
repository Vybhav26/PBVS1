import * as vscode from 'vscode';
import * as fs from 'fs';
import { parseFile } from '../parser';
import { applyPatch, buildGraph, patchGraphForFile } from '../graph/builder';
import { isBinaryPath } from '../files';
import { GraphData } from '../types';

const DEBOUNCE_MS = 500;

export class GraphWatcher {
  private watcher: vscode.FileSystemWatcher | undefined;
  private debounceTimer: ReturnType<typeof setTimeout> | undefined;
  private pendingFiles = new Set<string>();

  constructor(
    private readonly projectRoot: string,
    private readonly includePatterns: string[],
    private readonly excludePatterns: string[],
    private readonly maxFiles: number,
    private readonly onGraphUpdated: (graph: GraphData, patch?: ReturnType<typeof patchGraphForFile>) => void,
    private getGraph: () => GraphData | undefined,
    private setGraph: (graph: GraphData) => void
  ) {}

  start(): void {
    this.watcher = vscode.workspace.createFileSystemWatcher('**/*');

    const schedule = (uri: vscode.Uri) => {
      if (isBinaryPath(uri.fsPath)) return;
      this.pendingFiles.add(uri.fsPath);
      if (this.debounceTimer) clearTimeout(this.debounceTimer);
      this.debounceTimer = setTimeout(() => this.flush(), DEBOUNCE_MS);
    };

    this.watcher.onDidChange(schedule);
    this.watcher.onDidCreate(schedule);
    this.watcher.onDidDelete((uri) => {
      if (isBinaryPath(uri.fsPath)) return;
      this.pendingFiles.add(uri.fsPath);
      if (this.debounceTimer) clearTimeout(this.debounceTimer);
      this.debounceTimer = setTimeout(() => this.rebuild(), DEBOUNCE_MS);
    });
  }

  dispose(): void {
    this.watcher?.dispose();
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
  }

  private async flush(): Promise<void> {
    const graph = this.getGraph();
    if (!graph) {
      await this.rebuild();
      return;
    }

    const files = [...this.pendingFiles];
    this.pendingFiles.clear();

    let current = graph;
    const knownFiles = new Set(current.nodes.filter((n) => !n.id.startsWith('external:')).map((n) => n.id));

    for (const filePath of files) {
      if (!fs.existsSync(filePath) || isBinaryPath(filePath)) continue;

      try {
        const content = fs.readFileSync(filePath, 'utf8');
        const parseResult = parseFile(filePath, content, this.projectRoot, knownFiles);
        const patch = patchGraphForFile(current, parseResult);
        current = applyPatch(current, patch);
        this.onGraphUpdated(current, patch);
      } catch {
        await this.rebuild();
        return;
      }
    }

    this.setGraph(current);
  }

  async rebuild(): Promise<void> {
    this.pendingFiles.clear();
    const graph = await buildGraph(
      this.projectRoot,
      this.excludePatterns,
      this.includePatterns,
      this.maxFiles
    );
    this.setGraph(graph);
    this.onGraphUpdated(graph);
  }
}
