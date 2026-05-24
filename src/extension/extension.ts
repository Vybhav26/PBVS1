import * as vscode from 'vscode';
import { PreBasePanel } from './panel';

export function activate(context: vscode.ExtensionContext): void {
  const openGraph = vscode.commands.registerCommand('prebase.openGraph', () => {
    void PreBasePanel.createOrShow(context.extensionUri);
  });

  const refreshGraph = vscode.commands.registerCommand('prebase.refreshGraph', () => {
    void PreBasePanel.currentPanel?.refresh();
  });

  context.subscriptions.push(openGraph, refreshGraph);
}

export function deactivate(): void {
  // Cleanup handled by panel dispose
}
