import * as vscode from 'vscode';
import * as fs from 'fs';
import {
  buildExcludeGlob,
  DEFAULT_EXCLUDE_PATTERNS,
  DEFAULT_INCLUDE_PATTERNS,
  isBinaryPath,
  isTextFile,
} from './files';

export async function discoverProjectFiles(
  projectRoot: string,
  includePatterns: string[],
  excludePatterns: string[],
  maxFiles: number
): Promise<string[]> {
  const exclude = buildExcludeGlob(excludePatterns);
  const seen = new Set<string>();
  const files: string[] = [];

  for (const pattern of includePatterns) {
    const relativePattern = new vscode.RelativePattern(projectRoot, pattern);
    const uris = await vscode.workspace.findFiles(relativePattern, exclude, maxFiles - files.length);

    for (const uri of uris) {
      const filePath = uri.fsPath;
      if (seen.has(filePath) || isBinaryPath(filePath)) continue;

      try {
        const buf = fs.readFileSync(filePath);
        if (!isTextFile(filePath, buf)) continue;
      } catch {
        continue;
      }

      seen.add(filePath);
      files.push(filePath);
      if (files.length >= maxFiles) {
        return files;
      }
    }
  }

  return files;
}

export function getIndexingConfig(): {
  includePatterns: string[];
  excludePatterns: string[];
  maxFiles: number;
} {
  const config = vscode.workspace.getConfiguration('prebase');
  return {
    includePatterns: config.get<string[]>('includePatterns', DEFAULT_INCLUDE_PATTERNS),
    excludePatterns: config.get<string[]>('excludePatterns', DEFAULT_EXCLUDE_PATTERNS),
    maxFiles: config.get<number>('maxFiles', 500),
  };
}
