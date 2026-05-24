import * as path from 'path';
import * as fs from 'fs';
import { RESOLVABLE_EXTENSIONS } from '../files';

export function resolveImport(
  importSource: string,
  fromFile: string,
  projectRoot: string,
  knownFiles: Set<string>
): { resolvedPath: string; isExternal: boolean } {
  const isPathLike =
    importSource.startsWith('.') ||
    importSource.startsWith('/') ||
    importSource.includes('/');

  if (!isPathLike) {
    return { resolvedPath: 'external', isExternal: true };
  }

  const fromDir = path.dirname(fromFile);
  const basePath = path.resolve(fromDir, importSource);

  const candidates = buildCandidates(basePath);
  for (const candidate of candidates) {
    if (knownFiles.has(candidate)) {
      return { resolvedPath: candidate, isExternal: false };
    }
    if (fs.existsSync(candidate)) {
      return { resolvedPath: candidate, isExternal: false };
    }
  }

  return { resolvedPath: basePath, isExternal: false };
}

function buildCandidates(basePath: string): string[] {
  const candidates: string[] = [];

  if (path.extname(basePath)) {
    candidates.push(basePath);
  }

  for (const ext of RESOLVABLE_EXTENSIONS) {
    candidates.push(basePath + ext);
  }

  for (const ext of RESOLVABLE_EXTENSIONS) {
    candidates.push(path.join(basePath, 'index' + ext));
  }

  // Python-style: foo/bar -> foo/bar/__init__.py
  candidates.push(path.join(basePath, '__init__.py'));

  return candidates;
}

export function toRelativePath(filePath: string, projectRoot: string): string {
  return path.relative(projectRoot, filePath).replace(/\\/g, '/');
}

export { detectLanguage } from '../files';
